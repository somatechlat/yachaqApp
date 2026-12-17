import { create } from 'zustand';

import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';
import { isAppLocked, resetAppLock } from '@/auth/app-lock';
import { deleteDeviceKey } from '@/auth/device-keys';
import {
  clearSession,
  loadSession,
  saveSession,
  type PairedSession,
} from '@/auth/token-store';
import { clearTrustedServerCert, pinServerCert } from '@/auth/trust';

export type SessionStatus = 'unknown' | 'unpaired' | 'paired' | 'locked';

export interface CommitPairingParams {
  serverUrl: string;
  deviceId: string;
  scopes: string[];
  accessToken: string;
  refreshToken: string;
  /** Pinned only after the user has confirmed the fingerprint (TOFU, §3). `null` when the server publishes none. */
  serverCertSha256: string | null;
  publicKey: DevicePublicKeyJwk;
}

interface SessionState {
  status: SessionStatus;
  serverUrl: string | null;
  deviceId: string | null;
  scopes: string[];
  serverCertSha256: string | null;
  publicKey: DevicePublicKeyJwk | null;
  hydrate: () => Promise<void>;
  /** Re-prompt the app lock and re-hydrate (used by the "Unlock" action). */
  unlock: () => Promise<void>;
  commitPairing: (params: CommitPairingParams) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: 'unknown',
  serverUrl: null,
  deviceId: null,
  scopes: [],
  serverCertSha256: null,
  publicKey: null,

  hydrate: async () => {
    const session = await loadSession();
    if (session === null) {
      // Distinguish a locked device (paired, but the prompt was refused) from a
      // genuinely unpaired one, so the UI never claims "not paired" falsely.
      set({ status: isAppLocked() ? 'locked' : 'unpaired' });
      return;
    }
    set({
      status: 'paired',
      serverUrl: session.serverUrl,
      deviceId: session.deviceId,
      scopes: session.scopes,
      serverCertSha256: session.serverCertSha256,
      publicKey: session.publicKey,
    });
  },

  unlock: async () => {
    resetAppLock();
    await get().hydrate();
  },

  commitPairing: async (params) => {
    const session: PairedSession = {
      serverUrl: params.serverUrl,
      deviceId: params.deviceId,
      scopes: params.scopes,
      accessToken: params.accessToken,
      refreshToken: params.refreshToken,
      serverCertSha256: params.serverCertSha256,
      publicKey: params.publicKey,
    };
    await saveSession(session);
    await pinServerCert(params.serverCertSha256);
    set({
      status: 'paired',
      serverUrl: session.serverUrl,
      deviceId: session.deviceId,
      scopes: session.scopes,
      serverCertSha256: params.serverCertSha256,
      publicKey: params.publicKey,
    });
  },

  signOut: async () => {
    // Lazy import avoids a module-load cycle (session-store → socket → chat-store).
    const { disconnectAgentSocket } = await import('@/api/socket');
    disconnectAgentSocket();
    await clearSession();
    await clearTrustedServerCert();
    await deleteDeviceKey();
    set({
      status: 'unpaired',
      serverUrl: null,
      deviceId: null,
      scopes: [],
      serverCertSha256: null,
      publicKey: null,
    });
  },
}));
