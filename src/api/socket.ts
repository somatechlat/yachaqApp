import { io, type Socket } from 'socket.io-client';

import { localTimeZone, parseSnapshotV1 } from '@/api/chat';
import { signSocketHandshake } from '@/auth/pop';
import { useChatStore } from '@/state/chat-store';
import { useConnectionStore } from '@/state/connection-store';

/**
 * Socket.IO client for the agent's `/ws` namespace (agent server `helpers/ws.py`).
 *
 * The handshake carries device proof-of-possession (§4.3) via HTTP headers on
 * native and the handshake `auth` packet (browsers cannot set WebSocket
 * headers). The `auth` packet also declares `handlers: ['ws_webui']` so the
 * server activates the state-sync handler (without it the server pushes
 * nothing). Once active, the client emits `state_request` and receives real
 * `state_push` snapshots, which are merged into the chat store — the same real
 * data `/api/poll` returns.
 *
 * Contracts (agent server source of truth):
 *  - emit `state_request`: `{ ts, data: {context, log_from, notifications_from,
 *    timezone, collections_delta}, correlationId }`
 *  - recv `state_push`: `{ handlerId, eventId, correlationId, ts,
 *    data: { runtime_epoch, seq, snapshot } }` → `snapshot` is SnapshotV1
 *  - recv `server_restart`: the backend rotated; re-request state.
 */

export interface ServerToClientEvents {
  state_push: (envelope: unknown) => void;
  server_restart: (payload: unknown) => void;
}

export interface ClientToServerEvents {
  state_request: (payload: unknown) => void;
}

export type AgentSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const WS_NAMESPACE = '/ws';
const WS_HANDLERS = ['ws_webui'];

let socket: AgentSocket | null = null;

function newCorrelationId(): string {
  return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Subscribe the connection to a context's state stream. Emits `state_request`
 * (the server only pushes after a successful request — INVARIANT.STATE.GATING).
 */
export function requestState(options?: {
  context?: string | null;
  logFrom?: number;
  notificationsFrom?: number;
}): void {
  if (socket === null || !socket.connected) return;
  const chat = useChatStore.getState();
  const context = options?.context !== undefined ? options.context : chat.contextId;
  socket.emit('state_request', {
    ts: new Date().toISOString(),
    data: {
      context,
      log_from: Math.max(0, Math.floor(options?.logFrom ?? chat._cursor)),
      notifications_from: Math.max(0, Math.floor(options?.notificationsFrom ?? 0)),
      timezone: localTimeZone(),
      collections_delta: false,
    },
    correlationId: newCorrelationId(),
  });
}

/** Parse a `state_push` delivery envelope and merge its real snapshot. */
function handleStatePush(envelope: unknown): void {
  const outer =
    typeof envelope === 'object' && envelope !== null
      ? (envelope as Record<string, unknown>)
      : {};
  // Snapshot lives at `data.snapshot`; tolerate a raw snapshot too.
  const data =
    typeof outer.data === 'object' && outer.data !== null
      ? (outer.data as Record<string, unknown>)
      : outer;
  const raw = data.snapshot !== undefined ? data.snapshot : data;
  const snapshot = parseSnapshotV1(raw);
  if (snapshot === null) {
    useConnectionStore.getState().pushEvent('error', 'invalid state_push payload');
    return;
  }
  useChatStore.getState().mergeSnapshot(snapshot);
}

/** Opens (or returns) the live `/ws` connection to the paired server. */
export async function connectAgentSocket(serverUrl: string): Promise<AgentSocket> {
  if (socket !== null) {
    return socket;
  }
  const store = useConnectionStore.getState();
  store.setStatus('connecting');

  const handshake = await signSocketHandshake();
  const base = serverUrl.replace(/\/+$/, '');

  socket = io(`${base}${WS_NAMESPACE}`, {
    path: '/socket.io',
    transports: ['websocket'],
    // Native: real HTTP headers on the handshake. Browser: ignored.
    extraHeaders: { ...handshake },
    // All platforms: PoP fields + the handlers to activate.
    auth: { handlers: WS_HANDLERS, ...handshake },
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 10000,
  });

  socket.on('connect', () => {
    useConnectionStore.getState().setStatus('connected');
    useConnectionStore.getState().pushEvent('connect', 'socket.io /ws connected');
    requestState();
  });
  socket.on('disconnect', (reason) => {
    useConnectionStore.getState().setStatus('disconnected');
    useConnectionStore.getState().pushEvent('disconnect', reason);
  });
  socket.on('connect_error', (error) => {
    useConnectionStore.getState().setStatus('disconnected');
    useConnectionStore.getState().pushEvent('error', error.message);
  });
  socket.on('state_push', handleStatePush);
  socket.on('server_restart', () => {
    useConnectionStore.getState().pushEvent('event', 'server_restart');
    requestState();
  });

  return socket;
}

export function disconnectAgentSocket(): void {
  if (socket !== null) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    useConnectionStore.getState().reset();
  }
}

export function getAgentSocket(): AgentSocket | null {
  return socket;
}
