import { create } from 'zustand';

import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';
import { pairExchange } from '@/api/client';
import { currentDeviceInfo } from '@/api/device-info';
import { DEFAULT_SCOPES, parseQrPayload } from '@/api/types';
import { DeviceKeyError, deleteDeviceKey, generateDeviceKey } from '@/auth/device-keys';
import { computeKeyBinding } from '@/auth/key-binding';
import {
  initialPairingState,
  isConfirmationCode,
  pairingFailure,
  pairingReducer,
  type ExchangeOutcome,
  type PairingEvent,
  type PairingFailure,
  type PairingFailureCode,
  type PairingState,
  type ScannedChallenge,
} from '@/auth/pairing-machine';
import { fingerprintsMatch, getTrustedServerCert, normalizeFingerprint } from '@/auth/trust';
import { useSessionStore } from '@/state/session-store';

/**
 * Drives the pairing state machine (design doc §4, §7) with the real work:
 * QR parsing, hardware key generation, the `pair_exchange` call, and the
 * trust-on-first-use certificate step. Every state change goes through
 * `pairingReducer` — this store only runs effects and dispatches events.
 *
 * The device key is created **per pairing attempt** and is bound to the
 * challenge by the server (§4.2 check 5: `sha256(pair_id || token ||
 * canonical(public_key))`), so an abandoned attempt simply starts over with a
 * fresh key.
 */

interface PairingStoreState {
  machine: PairingState;
  /** Public half of the device key created for this pairing attempt. */
  devicePublicKey: DevicePublicKeyJwk | null;
  /** Camera handed us a QR payload. `true` when it was accepted. */
  handleScannedQr: (raw: string) => boolean;
  /** User typed the 6-digit code shown by the Yachaq.ai web UI. */
  submitCode: (code: string) => Promise<void>;
  /** User confirmed the server fingerprint — pins it and commits the session. */
  confirmFingerprint: () => Promise<void>;
  /** User marked the fingerprint as wrong — hard block (§8). */
  rejectFingerprint: () => void;
  /** Retry the fingerprint step (only possible after an exchange succeeded). */
  retry: () => void;
  /** Back to a fresh scan — a new QR is needed (`pair_id` is consumed). */
  startScanning: () => void;
  reset: () => void;
}

export const usePairingStore = create<PairingStoreState>((set, get) => {
  const dispatch = (event: PairingEvent): void => {
    set((state) => ({ machine: pairingReducer(state.machine, event) }));
  };

  const fail = (code: PairingFailureCode, detail: string, apiCode: string | null = null): void => {
    const failure: PairingFailure = pairingFailure(code, detail, apiCode);
    dispatch({ type: 'FAILED', failure });
  };

  return {
    machine: initialPairingState,
    devicePublicKey: null,

    handleScannedQr: (raw) => {
      const payload = parseQrPayload(raw);
      if (payload === null || !isServerUrl(payload.url)) {
        dispatch({ type: 'QR_INVALID' });
        return false;
      }
      set({ devicePublicKey: null });
      const challenge: ScannedChallenge = {
        serverUrl: payload.url,
        pairId: payload.pair,
        token: payload.t,
      };
      dispatch({ type: 'QR_SCANNED', challenge });
      return true;
    },

    submitCode: async (code) => {
      const state = get();
      const challenge = state.machine.challenge;
      if (challenge === null) {
        fail('incomplete', 'no scanned challenge to exchange');
        return;
      }
      if (!isConfirmationCode(code)) {
        // The input enforces 6 digits; this guard keeps the store safe on its own.
        fail('incomplete', 'confirmation code is not 6 digits');
        return;
      }

      dispatch({ type: 'CODE_SUBMITTED' });

      let publicKey: DevicePublicKeyJwk;
      try {
        // Replace any device key left by an earlier attempt so we always bind
        // the exchange to a freshly generated key (§4.2). Ignore delete errors:
        // there may be no prior key.
        await deleteDeviceKey().catch(() => undefined);
        // An assistant that syncs over Socket.IO + many API calls must sign
        // programmatically in the background. Gating _every_ signature behind a
        // fingerprint (`requireUserAuth: true` → per-op Keystore auth) makes the
        // sync client unusable and surfaces as "Call to function 'sign' has been
        // rejected" on any missed prompt. So the key is generated WITHOUT
        // per-operation user auth: it is still an Android Keystore
        // hardware-backed (TEE/StrongBox), non-extractable key — the private key
        // never leaves the secure element — but it signs on demand. Access
        // control belongs at the app layer (device lock / app lock), not
        // per-request. See modules/yachaq-device-keys generateKeyPair.
        const key = await generateDeviceKey({ requireUserAuth: false });
        publicKey = key.publicKey;
      } catch (error) {
        fail(...deviceKeyFailure(error));
        return;
      }
      set({ devicePublicKey: publicKey });

      let keyBinding: string;
      try {
        keyBinding = await computeKeyBinding(challenge.pairId, challenge.token, publicKey);
      } catch (error) {
        fail('exchange_failed', describeError(error));
        return;
      }

      const result = await pairExchange(challenge.serverUrl, {
        pair_id: challenge.pairId,
        token: challenge.token,
        confirm_code: code,
        key_binding: keyBinding,
        device: currentDeviceInfo(),
        public_key: publicKey,
        scopes: [...DEFAULT_SCOPES],
      });

      if (!result.ok) {
        fail(
          result.failure.code === 'network_error' ? 'network' : 'exchange_failed',
          result.failure.message,
          result.failure.code,
        );
        return;
      }

      const outcome: ExchangeOutcome = {
        deviceId: result.value.device_id,
        accessToken: result.value.access_token,
        refreshToken: result.value.refresh_token,
        serverCertSha256: result.value.server_cert_sha256,
        issuedScopes: result.value.issued_scopes,
      };
      dispatch({ type: 'EXCHANGE_SUCCEEDED', outcome });

      // TOFU (§8): a fingerprint that differs from the pinned one is a hard
      // block — never a silent continue. `fingerprintsMatch` FAILS CLOSED, so
      // this also hard-blocks when a previously-pinned cert is later withheld
      // (presented null) — that is a downgrade/MITM signal, not a pass.
      //
      // Only when there is NO prior pin AND the server publishes no fingerprint
      // do we fall through to first-use trust of the CA-validated TLS
      // connection (the documented proxy case, verified live on manari).
      try {
        const pinned = await getTrustedServerCert();
        const presented = outcome.serverCertSha256;
        if (pinned !== null && !fingerprintsMatch(pinned, presented)) {
          dispatch({
            type: 'CERT_MISMATCH',
            mismatch: {
              pinned,
              presented: normalizeFingerprint(presented),
            },
          });
        }
      } catch (error) {
        fail('exchange_failed', describeError(error));
      }
    },

    confirmFingerprint: async () => {
      const state = get();
      const { challenge, exchange } = state.machine;
      const publicKey = state.devicePublicKey;
      if (challenge === null || exchange === null || publicKey === null) {
        fail('incomplete', 'nothing to confirm');
        return;
      }
      try {
        await useSessionStore.getState().commitPairing({
          serverUrl: challenge.serverUrl,
          deviceId: exchange.deviceId,
          scopes: exchange.issuedScopes,
          accessToken: exchange.accessToken,
          refreshToken: exchange.refreshToken,
          serverCertSha256: exchange.serverCertSha256,
          publicKey,
        });
        dispatch({ type: 'PAIR_CONFIRMED' });
      } catch (error) {
        fail('exchange_failed', describeError(error));
      }
    },

    rejectFingerprint: () => {
      dispatch({ type: 'PAIR_REJECTED' });
    },

    retry: () => {
      dispatch({ type: 'RETRY' });
    },

    startScanning: () => {
      set({ devicePublicKey: null });
      dispatch({ type: 'SCAN_STARTED' });
    },

    reset: () => {
      set({ devicePublicKey: null });
      dispatch({ type: 'RESET' });
    },
  };
});

/* ------------------------------------------------------------------ helpers */

function isServerUrl(url: string): boolean {
  // Self-hosted Yachaq.ai commonly runs over plain http on the LAN — both
  // schemes are legitimate; anything else is not a pairing QR.
  return /^https?:\/\/[^\s]+$/i.test(url);
}

/**
 * Maps a device-key failure to the pairing failure codes. The hardware paths
 * fail loudly (`DeviceKeyError`) — there is no software-key fallback to hide a
 * missing secure element (§3).
 */
function deviceKeyFailure(error: unknown): [PairingFailureCode, string] {
  const detail = describeError(error);
  if (error instanceof DeviceKeyError) {
    switch (error.code) {
      case 'hardware_unavailable':
      case 'module_unavailable':
        return ['hardware_key', detail];
      case 'user_auth_required':
        return ['user_auth', detail];
      case 'user_cancelled':
        return ['user_cancelled', detail];
      default:
        return ['exchange_failed', detail];
    }
  }
  return ['exchange_failed', detail];
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
