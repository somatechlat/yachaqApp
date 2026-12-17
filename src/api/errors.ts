import { messageKeyForApiCode, translate, type Locale } from '@/i18n/messages';
import { parseApiErrorBody } from './types';

/**
 * API failures (design doc §8). The server `message` is kept for the log and
 * never shown raw — the UI shows `localizeApiFailure`, which maps the `code`.
 */

export const KNOWN_API_ERROR_CODES = [
  'network_error',
  'invalid_response',
  'unauthorized',
  'forbidden',
  'not_found',
  'bad_request',
  'rate_limited',
  'server_error',
  'pair_id_unknown',
  'pair_id_used',
  'pair_expired',
  'pair_token_mismatch',
  'pair_code_mismatch',
  'pair_locked',
  'pair_binding_mismatch',
  'nonce_reuse',
  'clock_skew',
  'refresh_invalid',
  'refresh_reuse',
  'device_revoked',
  'cert_mismatch',
] as const;

export type KnownApiErrorCode = (typeof KNOWN_API_ERROR_CODES)[number];

export interface ApiFailure {
  /** Server `error.code`, or a client-side code such as `network_error`. */
  code: KnownApiErrorCode | (string & {});
  /** Log-only detail (server `error.message` or the client error text). */
  message: string;
  /** HTTP status when one was received. */
  status: number | null;
}

export function apiFailure(
  code: KnownApiErrorCode | (string & {}),
  message: string,
  status: number | null = null,
): ApiFailure {
  return { code, message, status };
}

/** Localized, user-facing text for a failure (§8: never show `message` raw). */
export function localizeApiFailure(failure: ApiFailure, locale: Locale): string {
  return translate(locale, messageKeyForApiCode(failure.code));
}

/** Extract the `{ ok: false, error: { code, message } }` envelope. */
export function failureFromPayload(
  value: unknown,
  status: number,
  rawText = '',
): ApiFailure | null {
  const body = parseApiErrorBody(value);
  if (body === null) {
    if (status < 400) return null;
    // Non-envelope error body (e.g. a 500 traceback as text): keep the server's
    // real text as the log/detail line, bounded and whitespace-normalized. The
    // UI headline stays localized (`localizeApiFailure`); this detail is only
    // the sanctioned small secondary line (`describeApiFailure`).
    const detail = rawText.replace(/\s+/g, ' ').trim().slice(0, 400);
    return apiFailure(
      status >= 500 ? 'server_error' : 'bad_request',
      detail === '' ? `HTTP ${status}` : detail,
      status,
    );
  }
  return apiFailure(body.error.code, body.error.message, status);
}

/** Log-only line for the console (never rendered in the UI). */
export function describeApiFailure(failure: ApiFailure): string {
  return `[${failure.code}] ${failure.message}${failure.status !== null ? ` (HTTP ${failure.status})` : ''}`;
}
