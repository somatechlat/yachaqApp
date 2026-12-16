import { NotPairedError, signRequest } from '@/auth/pop';
import { clearSession, loadSession, peekSession, saveSession } from '@/auth/token-store';
import {
  apiFailure,
  describeApiFailure,
  failureFromPayload,
  type ApiFailure,
} from './errors';
import {
  parsePairChallengeResponse,
  parsePairExchangeResponse,
  parseRefreshResponse,
  type PairChallengeResponse,
  type PairExchangeRequest,
  type PairExchangeResponse,
  type RefreshRequest,
  type RefreshResponse,
} from './types';

/**
 * Typed HTTP client for the Yachaq.ai mobile API.
 *
 * - Attaches proof-of-possession headers on every call once a device key
 *   exists (§4.3), plus `Authorization: Bearer <access_token>` in `session`
 *   mode.
 * - On 401 it attempts **one** refresh (`POST /api/mobile/refresh`, which
 *   rotates the refresh token) and retries the call once; a failed refresh
 *   clears the session and reports a typed failure (§8).
 * - Parses the `{ ok, error: { code, message } }` envelope (§8).
 */

export type ApiResult<T> = { ok: true; value: T } | { ok: false; failure: ApiFailure };

export type HttpMethod = 'GET' | 'POST';

export type AuthMode =
  /** PoP headers + Bearer access token + refresh-on-401 (normal calls). */
  | 'session'
  /** PoP headers only, no Bearer (token refresh carries the secret in the body). */
  | 'pop'
  /** No auth at all (pairing endpoints, before a device key exists). */
  | 'none';

export interface ApiRequestOptions<T> {
  /** Explicit server base URL (pairing); defaults to the paired session's URL. */
  baseUrl?: string;
  /** JSON request body — serialized exactly once, so its hash is stable. */
  body?: unknown;
  auth?: AuthMode;
  /** Runtime validator for the success payload. */
  parse: (value: unknown) => T | null;
  signal?: AbortSignal;
}

export async function apiRequest<T>(
  method: HttpMethod,
  path: string,
  options: ApiRequestOptions<T>,
): Promise<ApiResult<T>> {
  return request(method, path, options, false);
}

async function request<T>(
  method: HttpMethod,
  path: string,
  options: ApiRequestOptions<T>,
  isRetry: boolean,
): Promise<ApiResult<T>> {
  const auth = options.auth ?? 'session';
  const needsSession = auth === 'session';
  const session = peekSession() ?? (needsSession ? await loadSession() : null);

  const baseUrl = options.baseUrl ?? session?.serverUrl;
  if (baseUrl === undefined) {
    return {
      ok: false,
      failure: apiFailure('unauthorized', 'No paired session and no base URL provided'),
    };
  }

  const bodyString = options.body === undefined ? '' : JSON.stringify(options.body);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (bodyString !== '') {
    headers['Content-Type'] = 'application/json';
  }

  if (auth !== 'none') {
    // §4.3: proof-of-possession headers on every call.
    try {
      const pop = await signRequest(method, path, bodyString);
      headers['X-Device-Id'] = pop['X-Device-Id'];
      headers['X-Timestamp'] = pop['X-Timestamp'];
      headers['X-Nonce'] = pop['X-Nonce'];
      headers['X-Signature'] = pop['X-Signature'];
    } catch (error) {
      if (error instanceof NotPairedError) {
        return { ok: false, failure: apiFailure('unauthorized', error.message) };
      }
      return { ok: false, failure: apiFailure('network_error', describeError(error)) };
    }
    if (auth === 'session') {
      if (session === null) {
        return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
      }
      headers['Authorization'] = `Bearer ${session.accessToken}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${trimTrailingSlash(baseUrl)}${path}`, {
      method,
      headers,
      body: bodyString === '' ? undefined : bodyString,
      signal: options.signal ?? null,
    });
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  const payload = await readJson(response);

  if (response.status === 401 && auth === 'session' && !isRetry) {
    const refreshed = await refreshSession();
    if (refreshed.ok) {
      return request(method, path, options, true);
    }
    return { ok: false, failure: refreshed.failure };
  }

  if (!response.ok) {
    const failure =
      failureFromPayload(payload, response.status) ??
      apiFailure('server_error', `HTTP ${response.status}`, response.status);
    logFailure(failure);
    return { ok: false, failure };
  }

  const value = options.parse(payload);
  if (value === null) {
    const failure = apiFailure(
      'invalid_response',
      'Response did not match the expected shape',
      response.status,
    );
    logFailure(failure);
    return { ok: false, failure };
  }
  return { ok: true, value };
}

/* ------------------------------------------------------------------- refresh */

let refreshInFlight: Promise<ApiResult<RefreshResponse>> | null = null;

/**
 * `POST /api/mobile/refresh` — rotates the refresh token. Single-flight: all
 * concurrent 401s share one rotation (presenting a rotated token revokes the
 * device, §4.3, so two parallel rotations must never happen).
 */
export function refreshSession(): Promise<ApiResult<RefreshResponse>> {
  if (refreshInFlight !== null) {
    return refreshInFlight;
  }
  refreshInFlight = rotateRefreshToken().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function rotateRefreshToken(): Promise<ApiResult<RefreshResponse>> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No session to refresh') };
  }

  const body: RefreshRequest = { refresh_token: session.refreshToken };
  const result = await request(
    'POST',
    '/api/mobile/refresh',
    {
      baseUrl: session.serverUrl,
      body,
      // PoP headers, but no Bearer: the refresh token in the body is the
      // credential, and the access token may already be expired.
      auth: 'pop',
      parse: parseRefreshResponse,
    },
    true,
  );

  if (!result.ok) {
    // §8: one refresh attempt, then back to pairing with a clear reason.
    await clearSession();
    return result;
  }

  await saveSession({
    ...session,
    accessToken: result.value.access_token,
    refreshToken: result.value.refresh_token,
  });
  return result;
}

/* -------------------------------------------------- contract endpoint helpers */

/** `GET /api/mobile/pair_challenge` (§4.1) — normally called by the web UI. */
export function pairChallenge(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<ApiResult<PairChallengeResponse>> {
  return request(
    'GET',
    '/api/mobile/pair_challenge',
    {
      baseUrl,
      auth: 'none',
      parse: parsePairChallengeResponse,
      signal,
    },
    false,
  );
}

/** `POST /api/mobile/pair_exchange` (§4.2). */
export function pairExchange(
  baseUrl: string,
  request_: PairExchangeRequest,
  signal?: AbortSignal,
): Promise<ApiResult<PairExchangeResponse>> {
  return request(
    'POST',
    '/api/mobile/pair_exchange',
    {
      baseUrl,
      body: request_,
      auth: 'none',
      parse: parsePairExchangeResponse,
      signal,
    },
    false,
  );
}

/* -------------------------------------------------------------------- helpers */

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  if (text === '') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function logFailure(failure: ApiFailure): void {
  // Log-only: the raw server message is never shown in the UI (§8).
  console.warn(describeApiFailure(failure));
}
