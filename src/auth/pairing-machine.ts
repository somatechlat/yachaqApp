import { messageKeyForApiCode, type MessageKey } from '@/i18n/messages';

/**
 * Pairing state machine (design doc §7, slice 1). Pure reducer — the async work
 * (key generation, exchange, pinning) lives in `@/state/pairing-store`.
 *
 *   idle → scanning → confirming → exchanging → paired / failed
 *
 * `exchanging` also covers the moment the exchange result is back but the
 * server-cert fingerprint still has to be confirmed by the user (TOFU, §3).
 *
 * Design-doc semantics that shape the transitions:
 * - §4.2: `pair_id` is **marked used before any other check**, so a failed
 *   exchange can never be retried — a new QR must be scanned. `RETRY` therefore
 *   only re-shows the fingerprint step when an exchange result exists.
 * - §8: a cert fingerprint mismatch is a hard block; only the user, seeing both
 *   fingerprints, can accept the new one (never a silent continue).
 */

export type PairingStatus = 'idle' | 'scanning' | 'confirming' | 'exchanging' | 'paired' | 'failed';

export interface ScannedChallenge {
  serverUrl: string;
  pairId: string;
  token: string;
}

export type PairingFailureCode =
  | 'bad_payload'
  | 'incomplete'
  | 'exchange_failed'
  | 'hardware_key'
  | 'user_auth'
  | 'user_cancelled'
  | 'network'
  | 'cert_rejected';

export interface PairingFailure {
  code: PairingFailureCode;
  /** User-facing message key — resolved once, rendered by the screens. */
  messageKey: MessageKey;
  /** Log-only detail (never rendered). */
  detail: string;
  /** API `error.code` when the failure came from the server (§8). */
  apiCode: string | null;
}

export function pairingFailure(
  code: PairingFailureCode,
  detail: string,
  apiCode: string | null = null,
): PairingFailure {
  return {
    code,
    messageKey: messageKeyForFailureCode(code, apiCode),
    detail,
    apiCode,
  };
}

function messageKeyForFailureCode(code: PairingFailureCode, apiCode: string | null): MessageKey {
  switch (code) {
    case 'bad_payload':
      return 'pairing.error.bad_payload';
    case 'incomplete':
      return 'pairing.error.incomplete';
    case 'exchange_failed':
      return apiCode !== null ? messageKeyForApiCode(apiCode) : 'pairing.error.exchange_failed';
    case 'hardware_key':
      return 'pairing.error.hardware_key';
    case 'user_auth':
      return 'pairing.error.user_auth';
    case 'user_cancelled':
      return 'pairing.error.user_cancelled';
    case 'network':
      return 'pairing.error.network';
    case 'cert_rejected':
      return 'pairing.error.cert_rejected';
  }
}

export interface ExchangeOutcome {
  deviceId: string;
  accessToken: string;
  refreshToken: string;
  /** `null` when the server publishes no cert fingerprint (TOFU fallback). */
  serverCertSha256: string | null;
  issuedScopes: string[];
}

export interface CertMismatch {
  /** The fingerprint already pinned on this device (TOFU). */
  pinned: string;
  /** The fingerprint the server just presented. */
  presented: string;
}

export interface PairingState {
  status: PairingStatus;
  challenge: ScannedChallenge | null;
  exchange: ExchangeOutcome | null;
  certMismatch: CertMismatch | null;
  failure: PairingFailure | null;
}

export type PairingEvent =
  | { type: 'SCAN_STARTED' }
  | { type: 'QR_SCANNED'; challenge: ScannedChallenge }
  | { type: 'QR_INVALID' }
  | { type: 'CODE_SUBMITTED' }
  | { type: 'EXCHANGE_SUCCEEDED'; outcome: ExchangeOutcome }
  | { type: 'CERT_MISMATCH'; mismatch: CertMismatch }
  | { type: 'PAIR_CONFIRMED' }
  | { type: 'PAIR_REJECTED' }
  | { type: 'FAILED'; failure: PairingFailure }
  | { type: 'RETRY' }
  | { type: 'RESET' };

export const initialPairingState: PairingState = {
  status: 'idle',
  challenge: null,
  exchange: null,
  certMismatch: null,
  failure: null,
};

export function pairingReducer(state: PairingState, event: PairingEvent): PairingState {
  switch (event.type) {
    case 'SCAN_STARTED':
      return { ...initialPairingState, status: 'scanning' };

    case 'QR_SCANNED':
      return {
        ...state,
        status: 'confirming',
        challenge: event.challenge,
        exchange: null,
        certMismatch: null,
        failure: null,
      };

    case 'QR_INVALID':
      // A stray QR must not end the scan session — report and keep scanning.
      return {
        ...state,
        status: 'scanning',
        failure: pairingFailure('bad_payload', 'QR payload is not a pairing challenge'),
      };

    case 'CODE_SUBMITTED':
      return { ...state, status: 'exchanging', failure: null, certMismatch: null };

    case 'EXCHANGE_SUCCEEDED':
      // Stay in `exchanging`: the fingerprint confirmation gates `paired`.
      return { ...state, status: 'exchanging', exchange: event.outcome, failure: null };

    case 'CERT_MISMATCH':
      return {
        ...state,
        status: 'exchanging',
        certMismatch: event.mismatch,
        failure: pairingFailure(
          'exchange_failed',
          'server cert fingerprint mismatch with the pinned one',
          'cert_mismatch',
        ),
      };

    case 'PAIR_CONFIRMED':
      return { ...state, status: 'paired', failure: null };

    case 'PAIR_REJECTED':
      // Keep `exchange`: the fingerprint step can be shown again (RETRY).
      return {
        ...state,
        status: 'failed',
        failure: pairingFailure('cert_rejected', 'server fingerprint rejected by the user'),
      };

    case 'FAILED':
      return { ...state, status: 'failed', failure: event.failure };

    case 'RETRY': {
      if (state.status !== 'failed') {
        return state;
      }
      if (state.exchange !== null) {
        // The exchange already happened — only the fingerprint step is left.
        return { ...state, status: 'exchanging', failure: null };
      }
      if (state.failure?.code === 'network') {
        // The request may never have reached the server (§4.2 consumes
        // `pair_id` only once the exchange is processed) — try the code again.
        return { ...state, status: 'confirming', failure: null };
      }
      // Any processed exchange consumes `pair_id` (§4.2) — start over with a
      // fresh QR.
      return { ...initialPairingState, status: 'scanning' };
    }

    case 'RESET':
      return { ...initialPairingState };
  }
}

/** Strictly validates the 6-digit confirmation code typed by the user. */
export function isConfirmationCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}
