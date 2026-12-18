/**
 * UI + error strings. Spanish (Ecuador) first, English second — the brand
 * voice (BRANDING.md, "Voice"): short, declarative, no exclamation marks.
 * Error `code`s from the API are mapped here; the raw server `message` is for
 * the log only (design doc §8).
 *
 * The catalogue itself is split per area in `./catalog/*` (compiler-checked
 * ES/EN parity per area); this file assembles it and holds the runtime.
 */


import { es as shellEs, en as shellEn } from './catalog/shell';
import { es as authEs, en as authEn } from './catalog/auth';
import { es as chatEs, en as chatEn } from './catalog/chat';
import { es as agentEs, en as agentEn } from './catalog/agent';
import { es as settingsEs, en as settingsEn } from './catalog/settings';
import { es as projectsEs, en as projectsEn } from './catalog/projects';
import { es as integrationsEs, en as integrationsEn } from './catalog/integrations';

export type Locale = 'es' | 'en';

export const es = {
  ...shellEs,
  ...authEs,
  ...chatEs,
  ...agentEs,
  ...settingsEs,
  ...projectsEs,
  ...integrationsEs,
} as const;

export type MessageKey = keyof typeof es;

export const en: Record<MessageKey, string> = {
  ...shellEn,
  ...authEn,
  ...chatEn,
  ...agentEn,
  ...settingsEn,
  ...projectsEn,
  ...integrationsEn,
};

export const messages: Record<Locale, Record<MessageKey, string>> = { es, en };

export type Translate = (key: MessageKey) => string;

export function translate(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}

/**
 * Canonical map from an API `error.code` (design doc §8) to its message key.
 * Unknown codes fall back to `error.unknown` — the raw server `message` is
 * never shown (log only).
 */
const apiCodeKeys: Record<string, MessageKey> = {
  network_error: 'error.network_error',
  invalid_response: 'error.invalid_response',
  transcription_required: 'error.transcription_required',
  unauthorized: 'error.unauthorized',
  forbidden: 'error.forbidden',
  not_found: 'error.not_found',
  bad_request: 'error.bad_request',
  rate_limited: 'error.rate_limited',
  server_error: 'error.server_error',
  pair_id_unknown: 'error.pair_id_unknown',
  pair_id_used: 'error.pair_id_used',
  pair_expired: 'error.pair_expired',
  pair_token_mismatch: 'error.pair_token_mismatch',
  pair_code_mismatch: 'error.pair_code_mismatch',
  pair_locked: 'error.pair_locked',
  pair_binding_mismatch: 'error.pair_binding_mismatch',
  nonce_reuse: 'error.nonce_reuse',
  clock_skew: 'error.clock_skew',
  refresh_invalid: 'error.refresh_invalid',
  refresh_reuse: 'error.refresh_reuse',
  device_revoked: 'error.device_revoked',
  cert_mismatch: 'error.cert_mismatch',
  // Server-side codes (helpers/mobile_auth.MobileAuthError) — UPPERCASE. The
  // server emits these; map them to their localized text so the UI is specific.
  CHALLENGE_UNKNOWN: 'error.pair_id_unknown',
  CHALLENGE_INVALID: 'error.bad_request',
  CHALLENGE_EXPIRED: 'error.pair_expired',
  CONFIRM_CODE_INVALID: 'error.pair_code_mismatch',
  KEY_BINDING_MISMATCH: 'error.pair_binding_mismatch',
  TOKEN_MISSING: 'error.pair_token_mismatch',
  TOKEN_INVALID: 'error.pair_token_mismatch',
  TOKEN_EXPIRED: 'error.pair_expired',
  INVALID_PUBLIC_KEY: 'error.bad_request',
  INVALID_REQUEST: 'error.bad_request',
  INVALID_SCOPE: 'error.bad_request',
  NONCE_REUSED: 'error.nonce_reuse',
  TIMESTAMP_SKEW: 'error.clock_skew',
  REFRESH_TOKEN_INVALID: 'error.refresh_invalid',
  DEVICE_REVOKED: 'error.device_revoked',
  STORE_UNREADABLE: 'error.server_error',
};

export function messageKeyForApiCode(code: string): MessageKey {
  return apiCodeKeys[code] ?? 'error.unknown';
}
