import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';

/**
 * Mobile pairing contract — transcribed from the mobile design doc, §4
 * "Pairing protocol". Keep this file in sync with that contract exactly.
 */

/* -------------------------------------------------- 4.1 GET /api/mobile/pair_challenge */

/** Response of `GET /api/mobile/pair_challenge` (guarded by web session/loopback). */
export interface PairChallengeResponse {
  ok: true;
  pair_id: string;
  /** 32 random bytes, base64url. The server only stores `sha256(token)`. */
  token: string;
  /** 6-digit code shown in the Yachaq.ai web UI. */
  confirm_code: string;
  /** Seconds until the challenge expires (60). */
  expires_in: number;
  /** JSON string — see `QrPayload`. */
  qr_payload: string;
}

/** Contents of `qr_payload` (encoded as a JSON string in the challenge). */
export interface QrPayload {
  url: string;
  pair: string;
  t: string;
}

/* ------------------------------------------------- 4.2 POST /api/mobile/pair_exchange */

export interface DeviceInfo {
  name: string;
  platform: string;
  app_version: string;
}

export interface PairExchangeRequest {
  pair_id: string;
  token: string;
  confirm_code: string;
  device: DeviceInfo;
  /** JWK coordinates of the device key — private key never leaves the phone. */
  public_key: DevicePublicKeyJwk;
  /** Lowercase hex `sha256(pair_id ‖ token ‖ canonical(public_key_jwk))` — binds the exchange to this device key (§4.2 check 5). */
  key_binding: string;
  scopes: string[];
}

export interface PairExchangeResponse {
  ok: true;
  device_id: string;
  /** JWT, 10 min. */
  access_token: string;
  /** Opaque, rotating. */
  refresh_token: string;
  /**
   * SHA-256 fingerprint of the server cert (TOFU pinning). `null` when the
   * server has no TLS cert configured (e.g. TLS terminates at a reverse proxy)
   * — the app then falls back to trust-on-first-use of the connection it sees.
   */
  server_cert_sha256: string | null;
  issued_scopes: string[];
}

/* ------------------------------------------------------- 4.3 POST /api/mobile/refresh */

/**
 * §4.3: "`POST /api/mobile/refresh` rotates the refresh token. Presenting an
 * already-rotated token revokes the device and writes an audit entry." The doc
 * pins no request/response body for this endpoint, so the minimal shape implied
 * by the rotation semantics is defined here — see README.md ("Contract notes").
 */
export interface RefreshRequest {
  refresh_token: string;
}

export interface RefreshResponse {
  ok: true;
  access_token: string;
  refresh_token: string;
}

/* ------------------------------------------------------------------ error envelope */

/** All API errors are `{ ok: false, error: { code, message } }` (§8). */
export interface ApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

/* ----------------------------------------------------------------------- scopes */

/**
 * Default request scopes (§4.2 example body). Threat model: "default `chat` +
 * `files:read`" for restricted devices — the exchange asks for the full set and
 * the server grants `issued_scopes`.
 */
export const DEFAULT_SCOPES = [
  'chat',
  'files:read',
  'files:write',
  'notifications',
] as const;

export type KnownScope = (typeof DEFAULT_SCOPES)[number];

/* --------------------------------------------------------- runtime validators */

export function parseQrPayload(raw: string): QrPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.url !== 'string' ||
    typeof candidate.pair !== 'string' ||
    typeof candidate.t !== 'string'
  ) {
    return null;
  }
  return { url: candidate.url, pair: candidate.pair, t: candidate.t };
}

export function parsePairChallengeResponse(value: unknown): PairChallengeResponse | null {
  const candidate = asRecord(value);
  if (candidate === null || candidate.ok !== true) return null;
  if (
    typeof candidate.pair_id !== 'string' ||
    typeof candidate.token !== 'string' ||
    typeof candidate.confirm_code !== 'string' ||
    typeof candidate.expires_in !== 'number' ||
    typeof candidate.qr_payload !== 'string'
  ) {
    return null;
  }
  return {
    ok: true,
    pair_id: candidate.pair_id,
    token: candidate.token,
    confirm_code: candidate.confirm_code,
    expires_in: candidate.expires_in,
    qr_payload: candidate.qr_payload,
  };
}

export function parsePairExchangeResponse(value: unknown): PairExchangeResponse | null {
  const candidate = asRecord(value);
  if (candidate === null || candidate.ok !== true) return null;
  const cert = candidate.server_cert_sha256;
  if (
    typeof candidate.device_id !== 'string' ||
    typeof candidate.access_token !== 'string' ||
    typeof candidate.refresh_token !== 'string' ||
    (cert !== null && typeof cert !== 'string') ||
    !isStringArray(candidate.issued_scopes)
  ) {
    return null;
  }
  return {
    ok: true,
    device_id: candidate.device_id,
    access_token: candidate.access_token,
    refresh_token: candidate.refresh_token,
    server_cert_sha256: typeof cert === 'string' ? cert : null,
    issued_scopes: candidate.issued_scopes,
  };
}

export function parseRefreshResponse(value: unknown): RefreshResponse | null {
  const candidate = asRecord(value);
  if (candidate === null || candidate.ok !== true) return null;
  if (
    typeof candidate.access_token !== 'string' ||
    typeof candidate.refresh_token !== 'string'
  ) {
    return null;
  }
  return {
    ok: true,
    access_token: candidate.access_token,
    refresh_token: candidate.refresh_token,
  };
}

export function parseApiErrorBody(value: unknown): ApiErrorBody | null {
  const candidate = asRecord(value);
  if (candidate === null || candidate.ok !== false) return null;
  const error = asRecord(candidate.error);
  if (error === null || typeof error.code !== 'string' || typeof error.message !== 'string') {
    return null;
  }
  return { ok: false, error: { code: error.code, message: error.message } };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
