import { io, type Socket } from 'socket.io-client';

import { signSocketHandshake } from '@/auth/pop';
import { useConnectionStore } from '@/state/connection-store';

/**
 * Socket.IO client (design doc §5). The handshake carries the same
 * proof-of-possession credentials as HTTP: `X-Device-Id` + `X-Signature`
 * (plus `X-Timestamp` / `X-Nonce`). They travel in `extraHeaders` on native and
 * in the handshake `auth` packet everywhere (browsers cannot set WebSocket
 * headers) — the server validates whichever arrived.
 */

export interface ServerToClientEvents {
  /** §6: "the Socket.IO state-sync event reconciles it". */
  state_sync: (payload: unknown) => void;
  /** §7: the Yachaq.ai web UI chat channel. */
  ws_webui: (payload: unknown) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ClientToServerEvents {}

export type AgentSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AgentSocket | null = null;

/** Opens (or returns) the live connection to the paired Yachaq.ai server. */
export async function connectAgentSocket(serverUrl: string): Promise<AgentSocket> {
  if (socket !== null) {
    return socket;
  }
  const store = useConnectionStore.getState();
  store.setStatus('connecting');

  const handshake = await signSocketHandshake();

  socket = io(serverUrl, {
    path: '/socket.io',
    transports: ['websocket'],
    // Native: real HTTP headers on the handshake. Browser: ignored.
    extraHeaders: { ...handshake },
    // All platforms: the same credentials in the handshake auth packet.
    auth: { ...handshake },
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 10000,
  });

  socket.on('connect', () => {
    useConnectionStore.getState().setStatus('connected');
    useConnectionStore.getState().pushEvent('connect', 'socket.io connected');
  });
  socket.on('disconnect', (reason) => {
    useConnectionStore.getState().setStatus('disconnected');
    useConnectionStore.getState().pushEvent('disconnect', reason);
  });
  socket.on('connect_error', (error) => {
    useConnectionStore.getState().setStatus('disconnected');
    useConnectionStore.getState().pushEvent('error', error.message);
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
