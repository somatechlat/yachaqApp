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
import type { ApiFailure } from '@/api/errors';
import { apiFailure } from '@/api/errors';
import { useSessionStore } from '@/state/session-store';

/**
 * Real chat state — the conversation is the connected agent's own log.
 *
 * Every message rendered comes from a real `SnapshotV1` (`/api/poll` or
 * `state_push`): logs are merged by their stable `no` and shown in order. There
 * are no optimistic bubbles, no simulated turns, and no fabricated content — a
 * send is reflected only when the agent reports it back in a snapshot. Real
 * server states (paused, model-not-configured, failures) are surfaced as-is.
 */

function newMessageId(): string {
  // Stable unique id for the server's `message_id` (used for dedupe/queueing).
  return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export type ChatStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ChatState {
  /** Active agent context id (real ctxid from `chat_create` / snapshot). */
  contextId: string | null;
  /** Real agent log items, merged and ordered by `no`. */
  messages: AgentLogItem[];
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
  send: (text: string) => Promise<void>;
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

export const useChatStore = create<ChatState>((set, get) => ({
  contextId: null,
  messages: [],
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
    set({
      contextId: snapshot.context !== '' ? snapshot.context : contextId,
      messages: sortedMessages(merged),
      contexts: snapshot.contexts ?? get().contexts,
      paused: snapshot.paused,
      status: 'ready',
      error: null,
      _logByNo: merged,
      _cursor: snapshot.logVersion,
    });
  },

  /**
   * Send a real message to the agent, then sync so the user turn and the
   * agent's work appear from real snapshot data.
   */
  send: async (text: string) => {
    const trimmed = text.trim();
    if (trimmed === '') return;
    const { contextId } = get();

    set({ sending: true, error: null });

    // Ensure there is a real context to send to.
    let ctxid = contextId;
    if (ctxid === null) {
      const created = await createChat();
      if (!created.ok) {
        set({ sending: false, status: 'error', error: created.failure });
        return;
      }
      ctxid = created.value;
      set({ contextId: ctxid });
    }

    const result = await sendMessage(trimmed, ctxid, newMessageId());
    if (!result.ok) {
      set({ sending: false, status: 'error', error: result.failure });
      return;
    }

    if (result.value.modelNotConfigured) {
      set({ sending: false, modelNotConfigured: true });
    }

    // Pull the real user log entry + agent progress back from the server.
    await get().sync();
    set({ sending: false });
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
