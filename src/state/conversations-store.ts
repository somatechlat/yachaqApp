import { create } from 'zustand';

import { apiRequest, type ApiResult } from '@/api/client';
import { localTimeZone, pollSnapshot, removeChat as removeChatApi, type SnapshotContext } from '@/api/chat';
import { apiFailure, type ApiFailure } from '@/api/errors';
import { useChatStore } from '@/state/chat-store';
import { useSessionStore } from '@/state/session-store';

/**
 * Real conversation-list state shared by the Home and Conversations screens.
 *
 * Every entry comes from the connected agent's own state snapshot — the same
 * `POST /api/poll` `contexts[]` the web UI's sidebar renders
 * (`AgentContext.output()`, feature inventory §2.3/§2.5): `id`, `name`,
 * `created_at`, `last_message`, `log_length`, `paused`, `running`, `type`.
 * Nothing is mocked or derived from invented data; fields the server does not
 * send stay `null` and render as absent, never as a guessed value.
 *
 * Pins are the real server-side pins of the bundled `_pin_to_top` plugin
 * (`POST /api/plugins/_pin_to_top/get_pins` / `toggle_pin`, `kind: 'chat'`).
 * There is no "archived" concept anywhere on the agent, so none is invented:
 * the list simply has no archived chats, which is exactly what the UI reflects.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/* ------------------------------------------------------------- list model */

export type ConversationKind = 'user' | 'task' | 'background';

export interface ConversationEntry {
  id: string;
  name: string;
  /** Epoch ms of the real `created_at` (`null` when the server sent none). */
  createdAt: number | null;
  /** Epoch ms of the real `last_message` activity timestamp. */
  lastMessageAt: number | null;
  /** Real `log_length`: the messages the agent renders for this chat. */
  logLength: number | null;
  paused: boolean;
  running: boolean;
  kind: ConversationKind;
}

/**
 * Parse a server datetime (`Localization.serialize_datetime` → a naive local
 * ISO string) into epoch ms. Returns `null` rather than a wrong guess when the
 * value is not a parseable timestamp.
 */
export function parseServerDateTime(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (match === null) return null;
  const epoch = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  ).getTime();
  return Number.isFinite(epoch) ? epoch : null;
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Honest human label for a real chat name. The agent's `name` may be empty or
 * simply echo the context id (and the API parser falls back to the id when the
 * server sends none) — a raw id is never rendered as a title. When the server
 * provides no human name the label is the honest generic "Conversación"; the
 * real name is always preferred when there is one.
 */
export function humanConversationName(name: unknown, id: string): string {
  const text = typeof name === 'string' ? name.trim() : '';
  if (text === '' || text === id || UUID_SHAPE.test(text)) return 'Conversación';
  return text;
}

function parseEntry(context: SnapshotContext): ConversationEntry | null {
  const id = context.id;
  if (typeof id !== 'string' || id === '') return null;
  const rawType = context.type;
  const kind: ConversationKind =
    rawType === 'task' || rawType === 'background' ? rawType : 'user';
  const rawLength = context.log_length;
  return {
    id,
    name: humanConversationName(context.name, id),
    createdAt: parseServerDateTime(context.created_at),
    lastMessageAt: parseServerDateTime(context.last_message),
    logLength:
      typeof rawLength === 'number' && Number.isFinite(rawLength)
        ? Math.max(0, Math.floor(rawLength))
        : null,
    paused: context.paused === true,
    running: context.running === true,
    kind,
  };
}

function recencyOf(entry: ConversationEntry): number {
  return entry.lastMessageAt ?? entry.createdAt ?? 0;
}

/** Most-recently-active first (real `last_message`, falling back to `created_at`). */
export function sortByRecency(entries: ConversationEntry[]): ConversationEntry[] {
  return [...entries].sort((a, b) => recencyOf(b) - recencyOf(a));
}

/** Real pinned chats first (server pins), then most-recently-active. */
export function sortWithPinsFirst(
  entries: ConversationEntry[],
  pinnedIds: readonly string[],
): ConversationEntry[] {
  const pinned = new Set(pinnedIds);
  return [...entries].sort((a, b) => {
    const aPinned = pinned.has(a.id) ? 1 : 0;
    const bPinned = pinned.has(b.id) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    return recencyOf(b) - recencyOf(a);
  });
}

/* ------------------------------------------------------- presentation text */

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Spanish relative timestamp for a real server time: `Hace 12 min` / `Hace 2 h`
 * (today), the caller's "Ayer" label (yesterday), or `12 dic`-style dates.
 * Returns an empty string when there is no real timestamp to show.
 */
export function formatRelativeTime(epochMs: number | null, yesterdayLabel: string): string {
  if (epochMs === null || !Number.isFinite(epochMs)) return '';
  const now = Date.now();
  const diff = now - epochMs;
  const date = new Date(epochMs);
  const stamp = `${date.getDate()} ${MONTHS_ES[date.getMonth()]}${
    date.getFullYear() === new Date(now).getFullYear() ? '' : ` ${date.getFullYear()}`
  }`;
  if (diff < 0) return stamp; // clock skew: show the real date rather than "in X"
  if (diff < 60_000) return 'Ahora';
  if (diff < 3_600_000) return `Hace ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `Hace ${Math.floor(diff / 3_600_000)} h`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return yesterdayLabel;
  }
  return stamp;
}

/** `N mensajes` for a real `log_length`; empty when the server sent none. */
export function formatMessageCount(logLength: number | null): string {
  if (logLength === null || logLength < 0) return '';
  return logLength === 1 ? '1 mensaje' : `${logLength} mensajes`;
}

/* ------------------------------------------------------------- pin plugin */

interface ChatPins {
  /** Real chat id → server pin timestamp. */
  [id: string]: number;
}

function parseGetPins(value: unknown): ChatPins | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  const pins = asRecord(rec.pins);
  if (pins === null) return null;
  const chat = asRecord(pins.chat) ?? {};
  const out: ChatPins = {};
  for (const [id, timestamp] of Object.entries(chat)) {
    if (id !== '' && typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp > 0) {
      out[id] = timestamp;
    }
  }
  return out;
}

function parseTogglePin(value: unknown): boolean | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  return typeof rec.pinned === 'boolean' ? rec.pinned : null;
}

function fetchChatPins(): Promise<ApiResult<ChatPins>> {
  return apiRequest<ChatPins>('POST', '/api/plugins/_pin_to_top/get_pins', {
    body: {},
    parse: parseGetPins,
  });
}

/** Toggle one chat pin — returns the server's own new pinned state. */
function toggleChatPin(contextId: string): Promise<ApiResult<boolean>> {
  return apiRequest<boolean>('POST', '/api/plugins/_pin_to_top/toggle_pin', {
    body: { kind: 'chat', item_id: contextId },
    parse: parseTogglePin,
  });
}

/* ------------------------------------------------------------------ store */

export type ConversationsStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ConversationsState {
  status: ConversationsStatus;
  /** Failure of the conversation-list load (never a fabricated list). */
  error: ApiFailure | null;
  /** Real conversations from the agent's snapshot `contexts[]`. */
  entries: ConversationEntry[];
  /** Real chat ids the agent reports as pinned (`_pin_to_top`). */
  pinnedIds: string[];
  /** Whether the real pin store answered (the plugin may be absent/disabled). */
  pinsAvailable: boolean;

  /** Reload the real conversation list and the real pins. */
  refresh: () => Promise<void>;
  /** Create a real chat (`/api/chat_create` via the chat store). */
  newChat: () => Promise<ApiFailure | null>;
  /** Make a real context the active conversation (opens in the Chat tab). */
  openChat: (contextId: string) => void;
  /** Delete a real context (`/api/chat_remove`). */
  removeChat: (contextId: string) => Promise<ApiFailure | null>;
  /** Toggle a real server-side pin (`_pin_to_top/toggle_pin`). */
  togglePin: (contextId: string) => Promise<ApiFailure | null>;
}

export const useConversationsStore = create<ConversationsState>((set, get) => ({
  status: 'idle',
  error: null,
  entries: [],
  pinnedIds: [],
  pinsAvailable: true,

  refresh: async () => {
    const session = useSessionStore.getState();
    if (session.status !== 'paired') {
      set({
        status: 'error',
        error: apiFailure('unauthorized', 'device is not paired'),
      });
      return;
    }

    set({ status: get().entries.length === 0 ? 'loading' : 'ready', error: null });

    const [snapshot, pins] = await Promise.all([
      pollSnapshot({ context: null, logFrom: 0, notificationsFrom: 0, timezone: localTimeZone() }),
      fetchChatPins(),
    ]);

    if (!snapshot.ok) {
      set({ status: 'error', error: snapshot.failure });
      return;
    }

    const contexts = snapshot.value.contexts ?? [];
    const entries: ConversationEntry[] = [];
    for (const context of contexts) {
      const entry = parseEntry(context);
      if (entry !== null) entries.push(entry);
    }

    set({
      status: 'ready',
      error: null,
      entries,
      pinnedIds: pins.ok ? Object.keys(pins.value) : get().pinnedIds,
      pinsAvailable: pins.ok,
    });
  },

  newChat: async () => {
    const chat = useChatStore.getState();
    await chat.startNewChat();
    const after = useChatStore.getState();
    if (after.error !== null || after.contextId === null) {
      return after.error ?? apiFailure('server_error', 'the agent did not create a chat');
    }
    await get().refresh();
    return null;
  },

  openChat: (contextId) => {
    void useChatStore.getState().switchChat(contextId);
  },

  removeChat: async (contextId) => {
    const result = await removeChatApi(contextId);
    if (!result.ok) return result.failure;
    const chat = useChatStore.getState();
    if (chat.contextId === contextId) chat.reset();
    await get().refresh();
    return null;
  },

  togglePin: async (contextId) => {
    const result = await toggleChatPin(contextId);
    if (!result.ok) return result.failure;
    // The plugin is the source of truth: adopt the state it reports.
    const pinnedNow = result.value;
    const { pinnedIds } = get();
    set({
      pinnedIds: pinnedNow
        ? pinnedIds.includes(contextId)
          ? pinnedIds
          : [...pinnedIds, contextId]
        : pinnedIds.filter((id) => id !== contextId),
    });
    return null;
  },
}));
