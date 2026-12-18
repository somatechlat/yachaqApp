import { apiRequest, type ApiResult } from './client';

/**
 * Real Agent-Zero / Yachaq chat API.
 *
 * Everything here talks to the live `/api/<name>` handlers the web UI uses over
 * the device's proof-of-possession session. Nothing is mocked or simulated: the
 * conversation rendered in the app is exactly the log the connected agent
 * reports. Response shapes are validated at runtime (`parse*` validators) so a
 * contract change fails loudly instead of rendering wrong data.
 *
 * Contract (agent server source of truth):
 *  - `POST /api/chat_create { project_name?, context_id? }` → `{ ok, ctxid, message }`
 *  - `POST /api/message_async { text, context, message_id }` →
 *      `{ message, context }` or `{ message, model_not_configured: true, context }`
 *  - `POST /api/poll { context, log_from, notifications_from, timezone }` → SnapshotV1
 *  - SnapshotV1.logs[] = LogItem `{ no, id, type, heading, content, kvps, timestamp, agentno }`
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Device IANA timezone (the API requires a valid name). */
export function localTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz.trim() !== '' ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

/* ------------------------------------------------------------------ log items */

/**
 * Log item types (agent server `helpers/log.py` `Type`). `PROCESS_STEP_TYPES`
 * (agent, tool, mcp, subagent, info) render as collapsible tool rows grouped
 * under an agent bubble in the web UI; `user` is the human turn; `response` is
 * the agent's prose. The rest are inline annotations.
 */
export type LogItemType =
  | 'agent'
  | 'browser'
  | 'code_exe'
  | 'subagent'
  | 'error'
  | 'hint'
  | 'info'
  | 'progress'
  | 'response'
  | 'tool'
  | 'mcp'
  | 'input'
  | 'user'
  | 'util'
  | 'warning';

const KNOWN_TYPES: ReadonlySet<string> = new Set<LogItemType>([
  'agent',
  'browser',
  'code_exe',
  'subagent',
  'error',
  'hint',
  'info',
  'progress',
  'response',
  'tool',
  'mcp',
  'input',
  'user',
  'util',
  'warning',
]);

export interface AgentLogItem {
  no: number;
  id: string | null;
  type: LogItemType;
  heading: string;
  content: string;
  kvps: Record<string, unknown> | null;
  timestamp: number;
  agentno: number;
}

function parseLogItem(value: unknown): AgentLogItem | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const no = typeof rec.no === 'number' ? rec.no : Number.NaN;
  if (!Number.isFinite(no)) return null;
  const rawType = typeof rec.type === 'string' ? rec.type : '';
  // Unknown types are kept (with a stable fallback type) rather than dropped —
  // the agent may add types; we render them honestly instead of hiding data.
  const type: LogItemType = (KNOWN_TYPES.has(rawType) ? rawType : 'info') as LogItemType;
  return {
    no,
    id: typeof rec.id === 'string' && rec.id !== '' ? rec.id : null,
    type,
    heading: typeof rec.heading === 'string' ? rec.heading : '',
    content: typeof rec.content === 'string' ? rec.content : '',
    kvps: asRecord(rec.kvps),
    timestamp: typeof rec.timestamp === 'number' ? rec.timestamp : 0,
    agentno: typeof rec.agentno === 'number' ? rec.agentno : 0,
  };
}

/* ------------------------------------------------------------------ snapshot */

export interface SnapshotContext {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface SnapshotV1 {
  deselectChat: boolean;
  context: string;
  contexts: SnapshotContext[] | null;
  logs: AgentLogItem[];
  logGuid: string;
  logVersion: number;
  logProgress: string | number;
  logProgressActive: boolean;
  paused: boolean;
}

function parseContext(value: unknown): SnapshotContext | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = typeof rec.id === 'string' ? rec.id : '';
  if (id === '') return null;
  return {
    ...rec,
    id,
    name: typeof rec.name === 'string' && rec.name !== '' ? rec.name : id,
  };
}

/** Runtime validator for the `SnapshotV1` payload (`/api/poll`, `state_push`). */
export function parseSnapshotV1(value: unknown): SnapshotV1 | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (!Array.isArray(rec.logs)) return null;
  const logs: AgentLogItem[] = [];
  for (const row of rec.logs) {
    const item = parseLogItem(row);
    if (item !== null) logs.push(item);
  }
  const contexts: SnapshotContext[] = [];
  if (Array.isArray(rec.contexts)) {
    for (const row of rec.contexts) {
      const ctx = parseContext(row);
      if (ctx !== null) contexts.push(ctx);
    }
  }
  return {
    deselectChat: rec.deselect_chat === true,
    context: typeof rec.context === 'string' ? rec.context : '',
    contexts: rec.contexts === null ? null : contexts,
    logs,
    logGuid: typeof rec.log_guid === 'string' ? rec.log_guid : '',
    logVersion: typeof rec.log_version === 'number' ? rec.log_version : 0,
    logProgress: typeof rec.log_progress === 'string' || typeof rec.log_progress === 'number' ? rec.log_progress : 0,
    logProgressActive: rec.log_progress_active === true,
    paused: rec.paused === true,
  };
}

/* ------------------------------------------------------------------ endpoints */

interface CreateChatEnvelope {
  ok: boolean;
  ctxid: string;
  message: string;
}

function parseCreateChat(value: unknown): CreateChatEnvelope | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true || typeof rec.ctxid !== 'string') return null;
  return { ok: true, ctxid: rec.ctxid, message: typeof rec.message === 'string' ? rec.message : '' };
}

/** Create a fresh agent context — `POST /api/chat_create`. Returns the new ctxid. */
export async function createChat(options?: {
  projectName?: string;
  contextId?: string;
}): Promise<ApiResult<string>> {
  const body: Record<string, unknown> = {};
  if (options?.projectName !== undefined) body.project_name = options.projectName;
  if (options?.contextId !== undefined) body.context_id = options.contextId;
  const res = await apiRequest<CreateChatEnvelope>('POST', '/api/chat_create', {
    body,
    parse: parseCreateChat,
  });
  if (!res.ok) return res;
  return { ok: true, value: res.value.ctxid };
}

interface SimpleEnvelope {
  message: string;
}

function parseSimple(value: unknown): SimpleEnvelope | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  return { message: typeof rec.message === 'string' ? rec.message : '' };
}

/** Delete a real agent context — `POST /api/chat_remove`. */
export async function removeChat(context: string): Promise<ApiResult<string>> {
  const res = await apiRequest<SimpleEnvelope>('POST', '/api/chat_remove', {
    body: { context },
    parse: parseSimple,
  });
  if (!res.ok) return res;
  return { ok: true, value: res.value.message };
}

/** Reset (restart) a real agent context — `POST /api/chat_reset`. */
export async function resetChat(context: string): Promise<ApiResult<string>> {
  const res = await apiRequest<SimpleEnvelope>('POST', '/api/chat_reset', {
    body: { context },
    parse: parseSimple,
  });
  if (!res.ok) return res;
  return { ok: true, value: res.value.message };
}

interface SendMessageEnvelope {
  message: string;
  context: string;
  modelNotConfigured: boolean;
}

function parseSendMessage(value: unknown): SendMessageEnvelope | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.context !== 'string') return null;
  return {
    message: typeof rec.message === 'string' ? rec.message : '',
    context: rec.context,
    modelNotConfigured: rec.model_not_configured === true,
  };
}

/**
 * Send a user message to the agent — `POST /api/message_async`.
 * The agent works asynchronously; the reply arrives via `/api/poll` or
 * `state_push`. `modelNotConfigured` is a real server state (no model set) and
 * must be surfaced, not hidden.
 */
export async function sendMessage(
  text: string,
  context: string,
  messageId: string,
): Promise<ApiResult<SendMessageEnvelope>> {
  return apiRequest<SendMessageEnvelope>('POST', '/api/message_async', {
    body: { text, context, message_id: messageId },
    parse: parseSendMessage,
  });
}

/**
 * Fetch the real conversation snapshot — `POST /api/poll`.
 * `logFrom` is the next expected log index (incremental cursor); pass 0 to load
 * the full history. `timezone` must be a valid IANA name.
 */
export async function pollSnapshot(options: {
  context: string | null;
  logFrom: number;
  notificationsFrom?: number;
  timezone: string;
  signal?: AbortSignal;
}): Promise<ApiResult<SnapshotV1>> {
  return apiRequest<SnapshotV1>('POST', '/api/poll', {
    body: {
      context: options.context,
      log_from: Math.max(0, Math.floor(options.logFrom)),
      notifications_from: Math.max(0, Math.floor(options.notificationsFrom ?? 0)),
      timezone: options.timezone,
    },
    parse: parseSnapshotV1,
    signal: options.signal,
  });
}

/* ------------------------------------------------------------------ render model */

/** How a real log item maps to the chat render (faithful to the web UI). */
export type RenderKind = 'user' | 'agent' | 'step' | 'note';

/**
 * Map a real log item to a render kind + the tools grouped under an agent
 * bubble. Mirrors the web UI: `PROCESS_STEP_TYPES = {agent, tool, mcp, subagent,
 * info}` (+ the `code_exe`/`browser` tool families) become collapsible step rows;
 * `user` is the human turn; `response` is the agent's prose; the rest are notes.
 */
export function renderKindFor(item: AgentLogItem): RenderKind {
  switch (item.type) {
    case 'user':
      return 'user';
    case 'response':
      return 'agent';
    case 'agent':
    case 'tool':
    case 'mcp':
    case 'subagent':
    case 'info':
    case 'code_exe':
    case 'browser':
      return 'step';
    default:
      return 'note';
  }
}

/** Short label for a step row's leading glyph (its real tool name). */
export function stepLabel(item: AgentLogItem): string {
  return item.heading || item.type;
}
