import { create } from 'zustand';

import {
  createChat,
  localTimeZone,
  pollSnapshot,
  removeChat,
  resetChat,
  sendMessage,
  type AgentLogItem,
  type SnapshotContext,
  type SnapshotV1,
} from '@/api/chat';
import { transcribeWavUri } from '@/api/chat-media';
import type { ApiFailure } from '@/api/errors';
import { apiFailure } from '@/api/errors';
import { sendMessageWithAttachments } from '@/features/chat/attachments/attachmentsApi';
import type { PendingAttachment } from '@/features/chat/attachments/types';
import { useSessionStore } from '@/state/session-store';

/**
 * Real chat state — the conversation is the connected agent's own log.
 *
 * Every message rendered comes from a real `SnapshotV1` (`/api/poll` or
 * `state_push`): logs are merged by their stable `no` and shown in order. Real
 * server states (paused, model-not-configured, failures) are surfaced as-is.
 *
 * The one deliberate addition to the log mirror is the **pending message**:
 * the moment a send is dispatched, the exact payload being sent (the real local
 * attachment files and the real text) is rendered as an optimistic bubble, and
 * it retires as soon as the agent reports the real user turn in a snapshot (the
 * log item carries the same `message_id` — `helpers/message_queue.py::
 * log_user_message`). Nothing in it is invented: it is the very bytes and text
 * travelling to the agent. Voice notes are transcribed first (real Whisper) so
 * the note's bubble carries its transcript as the message text — the transcript
 * is the only way the agent can hear audio, so a failed transcription holds
 * the note honestly ("Sin transcripción" with a real retry) instead of sending
 * an empty turn the agent cannot understand.
 */

function newMessageId(): string {
  // Stable unique id for the server's `message_id` (used for dedupe/queueing).
  return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export type ChatStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Real Whisper state of a pending voice note's transcript. */
export interface PendingVoiceState {
  status: 'running' | 'done' | 'failed';
  /** Real transcription phase: model warm-up vs. actual transcription. */
  phase: 'preparing' | 'transcribing';
  /** The real Whisper transcript (empty until produced). */
  transcript: string;
}

/** One optimistic bubble: the exact real payload in flight to the agent. */
export interface PendingMessage {
  /** Local React key. */
  key: string;
  /** The real `message_id` sent to the agent (matches the logged user turn). */
  messageId: string;
  /** The real text sent (the voice note's transcript when transcribed). */
  text: string;
  /** The real local files sent with the message. */
  attachments: PendingAttachment[];
  /** Voice-note transcription state (`null` for non-voice messages). */
  voice: PendingVoiceState | null;
  /** Lifecycle of the real network send. */
  sendState: 'sending' | 'sent' | 'failed';
  /** Real transport failure when `sendState === 'failed'`. */
  error: ApiFailure | null;
  /** User turns already in the log at send time (drives optimistic retire). */
  userCountAtSend: number;
}

interface ChatState {
  /** Active agent context id (real ctxid from `chat_create` / snapshot). */
  contextId: string | null;
  /** Real agent log items, merged and ordered by `no`. */
  messages: AgentLogItem[];
  /** Optimistic bubbles for real payloads in flight (see module docs). */
  pendingMessages: PendingMessage[];
  /** Other contexts the agent reports (for the picker). */
  contexts: SnapshotContext[];
  paused: boolean;
  modelNotConfigured: boolean;
  status: ChatStatus;
  sending: boolean;
  error: ApiFailure | null;

  /** Internal merge map + incremental cursor (not for render). */
  _logByNo: Map<number, AgentLogItem>;
  _cursor: number;

  sync: () => Promise<void>;
  /** Merge a real snapshot (from `/api/poll` or `state_push`) into state. */
  mergeSnapshot: (snapshot: SnapshotV1) => void;
  send: (text: string, attachments?: PendingAttachment[]) => Promise<void>;
  /** Re-dispatch a failed pending send (same real payload; a held voice note re-transcribes first). */
  retrySend: (key: string) => Promise<void>;
  startNewChat: () => Promise<void>;
  /** Switch the active conversation to another real context and load its log. */
  switchChat: (contextId: string) => Promise<void>;
  /** Delete a real agent context (`/api/chat_remove`). */
  deleteChat: (contextId: string) => Promise<void>;
  /** Reset / restart a real agent context (`/api/chat_reset`). */
  resetChat: (contextId: string) => Promise<void>;
  reset: () => void;
}

function sortedMessages(logByNo: Map<number, AgentLogItem>): AgentLogItem[] {
  return [...logByNo.values()].sort((a, b) => a.no - b.no);
}

/* ------------------------------------------------------- pending lifecycle */

function patchPending(messageId: string, patch: (pending: PendingMessage) => PendingMessage): void {
  useChatStore.setState((state) => ({
    pendingMessages: state.pendingMessages.map((item) =>
      item.messageId === messageId ? patch(item) : item,
    ),
  }));
}

function normalizeAttachmentName(name: string): string {
  const segments = name.split('/').filter((segment) => segment !== '');
  return (segments[segments.length - 1] ?? '').toLowerCase();
}

/**
 * Whether the agent's real user turn for this pending payload has arrived.
 * Primary key is the real `message_id` the agent logs (`id`); the content /
 * attachment-name comparison is a safety net for the same real payload.
 */
function isRealTurnFor(pending: PendingMessage, item: AgentLogItem): boolean {
  if (item.type !== 'user') return false;
  if (item.id !== null && item.id === pending.messageId) return true;
  if (pending.text !== '' && item.content === pending.text) return true;
  if (pending.text === '') {
    const raw = item.kvps === null ? undefined : item.kvps.attachments;
    if (Array.isArray(raw)) {
      const logged = raw
        .filter((name): name is string => typeof name === 'string')
        .map(normalizeAttachmentName);
      const local = pending.attachments.map((attachment) => normalizeAttachmentName(attachment.name));
      return local.length > 0 && local.some((name) => logged.includes(name));
    }
  }
  return false;
}

/**
 * Retire optimistic bubbles whose real user turn the agent has now reported
 * (`message_id` match within the turns that appeared after the send). Sent
 * pendings whose turn has not arrived yet stay until it does.
 */
function retireConfirmedPendings(messages: AgentLogItem[], pendings: PendingMessage[]): PendingMessage[] {
  const userItems = messages.filter((item) => item.type === 'user');
  const consumed = new Set<number>();
  const remaining: PendingMessage[] = [];
  for (const pending of pendings) {
    if (pending.sendState !== 'sent') {
      remaining.push(pending);
      continue;
    }
    const candidates = userItems.slice(pending.userCountAtSend);
    const hit = candidates.find((item) => !consumed.has(item.no) && isRealTurnFor(pending, item));
    if (hit !== undefined) {
      consumed.add(hit.no);
      continue;
    }
    remaining.push(pending);
  }
  return remaining;
}

/**
 * Deliver one real payload over the real transport (multipart when it carries
 * files) and mark the optimistic bubble accordingly. Failures are kept on the
 * bubble (with a real retry) and surfaced through the store's real error state.
 */
async function deliverPending(pending: PendingMessage): Promise<void> {
  const ctxid = useChatStore.getState().contextId;
  if (ctxid === null) return;

  const result =
    pending.attachments.length > 0
      ? await sendMessageWithAttachments({
          text: pending.text,
          context: ctxid,
          messageId: pending.messageId,
          attachments: pending.attachments,
        })
      : await sendMessage(pending.text, ctxid, pending.messageId);

  if (!result.ok) {
    patchPending(pending.messageId, (item) => ({ ...item, sendState: 'failed', error: result.failure }));
    useChatStore.setState({ status: 'error', error: result.failure });
    return;
  }
  if (result.value.modelNotConfigured) {
    useChatStore.setState({ modelNotConfigured: true });
  }
  patchPending(pending.messageId, (item) => ({ ...item, sendState: 'sent', error: null }));
  await useChatStore.getState().sync();
}

export const useChatStore = create<ChatState>((set, get) => ({
  contextId: null,
  messages: [],
  pendingMessages: [],
  contexts: [],
  paused: false,
  modelNotConfigured: false,
  status: 'idle',
  sending: false,
  error: null,
  _logByNo: new Map(),
  _cursor: 0,

  /**
   * Fetch the real snapshot from the cursor and merge it. The next cursor is
   * the server's `log_version` (matches the server's own
   * `advance_state_request_after_snapshot`).
   */
  sync: async () => {
    const session = useSessionStore.getState();
    if (session.status !== 'paired') {
      set({
        status: 'error',
        error: apiFailure('unauthorized', 'device is not paired'),
      });
      return;
    }

    const { contextId, _cursor } = get();
    set({ status: get().status === 'ready' ? 'ready' : 'loading' });

    const result = await pollSnapshot({
      context: contextId,
      logFrom: _cursor,
      timezone: localTimeZone(),
    });

    if (!result.ok) {
      set({ status: 'error', error: result.failure });
      return;
    }

    const snapshot = result.value;
    get().mergeSnapshot(snapshot);
    set({ status: 'ready', error: null });
  },

  /** Merge a real snapshot's logs (by `no`) and adopt its live state. */
  mergeSnapshot: (snapshot: SnapshotV1) => {
    const { _logByNo, contextId } = get();
    const merged = new Map(_logByNo);
    for (const item of snapshot.logs) {
      merged.set(item.no, item);
    }
    const messages = sortedMessages(merged);
    set({
      contextId: snapshot.context !== '' ? snapshot.context : contextId,
      messages,
      pendingMessages: retireConfirmedPendings(messages, get().pendingMessages),
      contexts: snapshot.contexts ?? get().contexts,
      paused: snapshot.paused,
      status: 'ready',
      error: null,
      _logByNo: merged,
      _cursor: snapshot.logVersion,
    });
  },

  /**
   * Send a real message (with optional real file attachments). The exact
   * payload renders as a pending bubble immediately; a voice note is
   * transcribed first (real Whisper) and its transcript is the message the
   * agent receives — the agent has no audio tool, so a note is only delivered
   * once it carries text the agent can understand. A failed transcription
   * holds the note honestly with a real retry (never a dead empty send).
   */
  send: async (text, attachments) => {
    const trimmed = text.trim();
    const files = attachments ?? [];
    if (trimmed === '' && files.length === 0) return;
    set({ sending: true, error: null });

    // Ensure there is a real context to send to.
    let ctxid = get().contextId;
    if (ctxid === null) {
      const created = await createChat();
      if (!created.ok) {
        set({ sending: false, status: 'error', error: created.failure });
        return;
      }
      ctxid = created.value;
      set({ contextId: ctxid });
    }

    const messageId = newMessageId();
    const voice = files.find(
      (file) => file.kind === 'voice' || file.mimeType.startsWith('audio/'),
    );
    // The transcript becomes the message text when the note is all there is —
    // so the bubble shows "player + transcript" exactly as the agent logged it.
    const transcribeFirst = voice !== undefined && trimmed === '';

    const pending: PendingMessage = {
      key: messageId,
      messageId,
      text: transcribeFirst ? '' : trimmed,
      attachments: files,
      voice: transcribeFirst ? { status: 'running', phase: 'preparing', transcript: '' } : null,
      sendState: 'sending',
      error: null,
      userCountAtSend: get().messages.filter((item) => item.type === 'user').length,
    };
    set({ pendingMessages: [...get().pendingMessages, pending] });

    let outgoingText = trimmed;
    if (transcribeFirst && voice !== undefined) {
      // Real WAV → the agent's real `_whisper_stt` plugin. The transcript is
      // the message the agent reads — without it the note is only a file path.
      let transcript = '';
      try {
        const result = await transcribeWavUri(voice.uri, ctxid, {
          // Honest phases: the model warm-up is slow on first use — the bubble
          // says which real step is happening instead of a dead spinner.
          onPhase: (phase) =>
            patchPending(messageId, (item) => ({
              ...item,
              voice: item.voice === null ? null : { ...item.voice, phase },
            })),
        });
        if (result.ok && result.value.success) transcript = result.value.text.trim();
      } catch {
        // Honest failure state below — never a fabricated transcript.
      }
      if (transcript !== '') {
        patchPending(messageId, (item) => ({
          ...item,
          text: transcript,
          voice: { status: 'done', phase: 'transcribing', transcript },
        }));
        await deliverPending({ ...pending, text: transcript });
      } else {
        // No dead send: the transcript is the message the agent reads — an
        // empty turn plus a WAV is a turn it cannot understand. Hold the note
        // honestly with a real retry (`retrySend` re-runs the real
        // transcription and delivers on success) instead of shipping a message
        // nobody can understand.
        patchPending(messageId, (item) => ({
          ...item,
          voice: { status: 'failed', phase: 'transcribing', transcript: '' },
          sendState: 'failed',
          error: apiFailure(
            'transcription_required',
            'Sin transcripción el agente no puede escuchar la nota. Reintenta la transcripción para enviarla.',
          ),
        }));
      }
    } else {
      await deliverPending({ ...pending, text: outgoingText });
    }
    set({ sending: false });
  },

  /** Re-dispatch a failed send with the same real payload (voice notes re-transcribe first). */
  retrySend: async (key) => {
    const pending = get().pendingMessages.find((item) => item.key === key && item.sendState === 'failed');
    if (pending === undefined) return;
    set({ pendingMessages: get().pendingMessages.filter((item) => item.key !== key) });
    await get().send(pending.text, pending.attachments);
  },

  /** Start a fresh agent context and load its (empty) real log. */
  startNewChat: async () => {
    set({ status: 'loading', error: null });
    const created = await createChat();
    if (!created.ok) {
      set({ status: 'error', error: created.failure });
      return;
    }
    set({
      contextId: created.value,
      messages: [],
      pendingMessages: [],
      paused: false,
      modelNotConfigured: false,
      _logByNo: new Map(),
      _cursor: 0,
    });
    await get().sync();
  },

  /** Switch to another real context: clear the local log and load the target. */
  switchChat: async (contextId: string) => {
    if (contextId === get().contextId) return;
    set({
      contextId,
      messages: [],
      pendingMessages: [],
      paused: false,
      modelNotConfigured: false,
      status: 'loading',
      error: null,
      _logByNo: new Map(),
      _cursor: 0,
    });
    await get().sync();
  },

  /** Delete a real context, then fall back to a fresh one. */
  deleteChat: async (contextId: string) => {
    const result = await removeChat(contextId);
    if (!result.ok) {
      set({ status: 'error', error: result.failure });
      return;
    }
    if (contextId === get().contextId) {
      await get().startNewChat();
    } else {
      set({ contexts: get().contexts.filter((ctx) => ctx.id !== contextId) });
    }
  },

  /** Reset / restart a real context and reload its log. */
  resetChat: async (contextId: string) => {
    const result = await resetChat(contextId);
    if (!result.ok) {
      set({ status: 'error', error: result.failure });
      return;
    }
    set({
      messages: [],
      pendingMessages: [],
      paused: false,
      modelNotConfigured: false,
      _logByNo: new Map(),
      _cursor: 0,
    });
    await get().sync();
  },

  reset: () =>
    set({
      contextId: null,
      messages: [],
      pendingMessages: [],
      contexts: [],
      paused: false,
      modelNotConfigured: false,
      status: 'idle',
      sending: false,
      error: null,
      _logByNo: new Map(),
      _cursor: 0,
    }),
}));
