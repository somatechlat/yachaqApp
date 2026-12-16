import { create } from 'zustand';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

export interface ConnectionEvent {
  id: number;
  kind: 'connect' | 'disconnect' | 'error' | 'event';
  detail: string;
  at: number;
}

interface ConnectionState {
  status: ConnectionStatus;
  events: ConnectionEvent[];
  setStatus: (status: ConnectionStatus) => void;
  pushEvent: (kind: ConnectionEvent['kind'], detail: string) => void;
  reset: () => void;
}

let eventSequence = 0;
const MAX_EVENTS = 20;

export const useConnectionStore = create<ConnectionState>((set) => ({
  status: 'idle',
  events: [],
  setStatus: (status) => set({ status }),
  pushEvent: (kind, detail) =>
    set((state) => ({
      events: [
        { id: (eventSequence += 1), kind, detail, at: Date.now() },
        ...state.events,
      ].slice(0, MAX_EVENTS),
    })),
  reset: () => set({ status: 'idle', events: [] }),
}));
