/**
 * Signed transport for the agent's File Browser endpoints — the wire half
 * of the Files API.
 *
 * - GET JSON with proof-of-possession over the **bare** endpoint path
 *   (`client.ts` is JSON-only and signs `request.path` without the query).
 * - Multipart upload whose signature covers `sha256(raw body bytes)`: the
 *   body is assembled byte-by-byte, never a `FormData` round-trip (exactly
 *   as `api/knowledge.ts` does).
 * - Raw byte downloads (`download_work_dir_file` streams the file, or a ZIP
 *   for a directory), delivered to the platform downloader (web) or the app
 *   cache (native) — a real file URI comes back.
 *
 * Auth mirrors `api/client.ts`: PoP headers + `Authorization: Bearer`, and
 * exactly one refresh-and-retry on 401. Split out of `api/files.ts`
 * (`docs/code/api.md`) under the 650-line rule.
 */
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { signWithDeviceKey } from '@/auth/device-keys';
import { bytesToBase64Url, bytesToHex, utf8ToBytes } from '@/auth/encoding';
import { randomBytes } from '@/auth/hash';
import { NotPairedError, signRequest } from '@/auth/pop';
import { getDeviceId, loadSession, peekSession } from '@/auth/token-store';
import { refreshSession, type ApiResult } from './client';
import { apiFailure, failureFromPayload, type ApiFailure } from './errors';
import { toWorkDirPath, type WorkDirUploadFile } from './files-core';

export const GET_WORK_DIR_FILES = '/api/get_work_dir_files';
export const UPLOAD_WORK_DIR_FILES = '/api/upload_work_dir_files';
export const DOWNLOAD_WORK_DIR_FILE = '/api/download_work_dir_file';
export const FILE_INFO = '/api/file_info';
export const DELETE_WORK_DIR_FILE = '/api/delete_work_dir_file';
export const RENAME_WORK_DIR_FILE = '/api/rename_work_dir_file';

/* ------------------------------------------------------- GET byte transport */

export type DownloadAttempt =
  | { ok: true; response: Response }
  | { ok: false; failure: ApiFailure };

/**
 * GET with proof-of-possession over the **bare** path: the server verifies the
 * signature against `request.path`, without the query string.
 */
export async function requestDownload(query: string, isRetry: boolean): Promise<DownloadAttempt> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
  }
  const headers: Record<string, string> = { Accept: '*/*' };
  try {
    const pop = await signRequest('GET', DOWNLOAD_WORK_DIR_FILE, '');
    headers['X-Device-Id'] = pop['X-Device-Id'];
    headers['X-Timestamp'] = pop['X-Timestamp'];
    headers['X-Nonce'] = pop['X-Nonce'];
    headers['X-Signature'] = pop['X-Signature'];
  } catch (error) {
    return { ok: false, failure: signFailure(error) };
  }
  headers['Authorization'] = `Bearer ${session.accessToken}`;

  try {
    const response = await fetch(`${trimTrailingSlash(session.serverUrl)}${DOWNLOAD_WORK_DIR_FILE}${query}`, {
      method: 'GET',
      headers,
    });
    if (response.status === 401 && !isRetry) {
      const refreshed = await refreshSession();
      if (!refreshed.ok) return { ok: false, failure: refreshed.failure };
      return requestDownload(query, true);
    }
    return { ok: true, response };
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }
}

export async function signedGet<T>(
  path: string,
  query: string,
  parse: (value: unknown) => T | null,
  isRetry: boolean,
  signal?: AbortSignal,
): Promise<ApiResult<T>> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  try {
    // Empty body: GET carries none, and the hash covers `''`.
    const pop = await signRequest('GET', path, '');
    headers['X-Device-Id'] = pop['X-Device-Id'];
    headers['X-Timestamp'] = pop['X-Timestamp'];
    headers['X-Nonce'] = pop['X-Nonce'];
    headers['X-Signature'] = pop['X-Signature'];
  } catch (error) {
    return { ok: false, failure: signFailure(error) };
  }
  headers['Authorization'] = `Bearer ${session.accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${trimTrailingSlash(session.serverUrl)}${path}${query}`, {
      method: 'GET',
      headers,
      signal: signal ?? null,
    });
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  const payload = await readJson(response);

  if (response.status === 401 && !isRetry) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) return { ok: false, failure: refreshed.failure };
    return signedGet<T>(path, query, parse, true, signal);
  }

  if (!response.ok) {
    const failure =
      failureFromPayload(payload, response.status) ??
      apiFailure('server_error', `HTTP ${response.status}`, response.status);
    return { ok: false, failure };
  }

  const value = parse(payload);
  if (value === null) {
    return {
      ok: false,
      failure: apiFailure('invalid_response', 'Response did not match the expected shape', response.status),
    };
  }
  return { ok: true, value };
}

/* ------------------------------------------------------- multipart plumbing */

function sanitizeFilename(name: string): string {
  // The multipart header is ASCII; the agent re-sanitises with `safe_filename`.
  return name
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
    .trim() || 'file';
}

export function buildUploadBody(
  boundary: string,
  path: string,
  files: WorkDirUploadFile[],
): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const file of files) {
    chunks.push(
      utf8ToBytes(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="files[]"; filename="${sanitizeFilename(file.name)}"\r\n` +
          `Content-Type: ${file.mimeType || 'application/octet-stream'}\r\n\r\n`,
      ),
    );
    chunks.push(file.bytes);
    chunks.push(utf8ToBytes('\r\n'));
  }
  chunks.push(
    utf8ToBytes(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="path"\r\n\r\n` +
        `${path}\r\n` +
        `--${boundary}--\r\n`,
    ),
  );
  return concatBytes(chunks);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Plain `ArrayBuffer` copy of the bytes (typed arrays may share a larger buffer). */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

/**
 * `fetch` with byte-exact proof-of-possession signing — the multipart twin of
 * `client.request`. Mirrors its auth behaviour: PoP headers + Bearer token, and
 * exactly one refresh-and-retry on 401.
 */
export async function multipartRequest<T>(
  path: string,
  body: Uint8Array,
  boundary: string,
  parse: (value: unknown) => T | null,
  isRetry: boolean,
): Promise<ApiResult<T>> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
  }

  // Convert once: the hashed bytes must be exactly the sent bytes.
  const bodyBuffer = toArrayBuffer(body);

  let headers: Record<string, string>;
  try {
    const deviceId = await getDeviceId();
    if (deviceId === null) {
      return { ok: false, failure: apiFailure('unauthorized', 'No paired device id') };
    }
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = bytesToBase64Url(await randomBytes(16));
    const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bodyBuffer);
    const bodyHash = bytesToHex(new Uint8Array(digest));
    const canonical = ['POST', path, timestamp, nonce, bodyHash].join('\n');
    const signature = await signWithDeviceKey(canonical);
    headers = {
      Accept: 'application/json',
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'X-Device-Id': deviceId,
      'X-Timestamp': timestamp,
      'X-Nonce': nonce,
      'X-Signature': signature,
      Authorization: `Bearer ${session.accessToken}`,
    };
  } catch (error) {
    return { ok: false, failure: signFailure(error) };
  }

  let response: Response;
  try {
    response = await fetch(`${trimTrailingSlash(session.serverUrl)}${path}`, {
      method: 'POST',
      headers,
      body: bodyBuffer,
    });
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  const payload = await readJson(response);

  if (response.status === 401 && !isRetry) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) return { ok: false, failure: refreshed.failure };
    return multipartRequest<T>(path, body, boundary, parse, true);
  }

  if (!response.ok) {
    const failure =
      failureFromPayload(payload, response.status) ??
      apiFailure('server_error', `HTTP ${response.status}`, response.status);
    return { ok: false, failure };
  }

  const value = parse(payload);
  if (value === null) {
    return {
      ok: false,
      failure: apiFailure('invalid_response', 'Response did not match the expected shape', response.status),
    };
  }
  return { ok: true, value };
}

/* ------------------------------------------------------ download delivering */

export async function deliverDownload(fileName: string, bytes: Uint8Array): Promise<string | null> {
  if (Platform.OS === 'web') {
    const blob = new Blob([toArrayBuffer(bytes)]);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return null;
  }

  const file = new File(Paths.cache, cacheSafeName(fileName));
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  await file.write(bytes);
  return file.uri;
}

function cacheSafeName(name: string): string {
  const base = lastSegment(name).replace(/[^\w.\- ]/g, '_').trim();
  return base === '' ? 'download.bin' : base;
}

export function lastSegment(path: string): string {
  const parts = toWorkDirPath(path).split('/').filter((segment) => segment !== '');
  return parts.length === 0 ? 'download.bin' : (parts[parts.length - 1] ?? 'download.bin');
}

export function fileNameFromDisposition(disposition: string | null): string | null {
  if (disposition === null) return null;
  // The agent sends both `filename="…"` (ASCII-fallback) and the exact RFC 5987
  // `filename*=UTF-8''…` — prefer the exact one.
  const starred = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (starred !== null) {
    try {
      const name = decodeURIComponent((starred[1] ?? '').trim());
      if (name !== '') return name;
    } catch {
      // Malformed escaping — fall through to the plain filename.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  const name = (plain?.[1] ?? '').trim();
  return name === '' ? null : name;
}

/* ------------------------------------------------------------------ helpers */

/** Status → typed failure code for the download handler's `text/plain` errors. */
export function downloadFailureCode(status: number): ApiFailure['code'] {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  return status >= 500 ? 'server_error' : 'bad_request';
}

function signFailure(error: unknown): ApiFailure {
  if (error instanceof NotPairedError) {
    return apiFailure('unauthorized', error.message);
  }
  return apiFailure('network_error', describeError(error));
}

export function safeJson(text: string): unknown {
  if (text.trim() === '') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  return safeJson(text);
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
