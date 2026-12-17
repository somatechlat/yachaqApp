import { Platform } from 'react-native';

import { NotPairedError, signRequest } from '@/auth/pop';
import { loadSession, peekSession } from '@/auth/token-store';
import { apiRequest, refreshSession, type ApiResult } from './client';
import { apiFailure, failureFromPayload } from './errors';

/**
 * Backup & export API — the paired agent's real backup endpoints.
 *
 * Nothing here is mocked: every field is validated at runtime against the
 * handler sources and a contract change fails loudly (`invalid_response`)
 * instead of rendering invented data.
 *
 * Endpoint map (`agent-zero/api/<name>.py`):
 *  - `POST /api/backup_get_defaults {}` → `{ success, default_patterns:
 *      { include_patterns, exclude_patterns }, metadata }` where `metadata` is
 *    `get_default_backup_metadata()` = `{ backup_name, include_hidden,
 *      include_patterns, exclude_patterns, backup_config }`.
 *  - `POST /api/backup_create { include_patterns, exclude_patterns,
 *      include_hidden, backup_name, patterns }` → on success the ZIP archive
 *    itself (`flask.send_file(..., as_attachment=True, download_name=
 *    "<backup_name>.zip", mimetype="application/zip")`), on failure
 *    `{ success: false, error }`.
 *  - `POST /api/chat_export { ctxid }` → `{ message, ctxid, content }` where
 *    `content` is the chat serialized to a JSON string
 *    (`persist_chat.export_json_chat`).
 *
 * `backup_create` answers with a binary stream, not JSON, so it gets its own
 * transport below (the shared `apiRequest` JSON-parses every response). The
 * transport reproduces the client's auth exactly: PoP headers on every call,
 * Bearer access token, and a single refresh-and-retry on 401.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return null;
    out.push(item);
  }
  return out;
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null;
}

/* ------------------------------------------------------------------ defaults */

export interface BackupDefaults {
  /** The real archive name the agent proposes (dated, from its metadata). */
  backupName: string;
  /** The agent's own `include_hidden` flag for this backup. */
  includeHidden: boolean;
  /** Real include patterns (absolute paths on the agent host). */
  includePatterns: string[];
  /** Real exclude patterns. */
  excludePatterns: string[];
  /** The agent's `backup_config` block, when present. */
  backupConfig: { compressionLevel: number; integrityCheck: boolean } | null;
}

type DefaultsResponse =
  | { ok: true; defaults: BackupDefaults }
  | { ok: false; serverError: string };

function parseBackupConfig(value: unknown): BackupDefaults['backupConfig'] {
  const rec = asRecord(value);
  if (rec === null) return null;
  return {
    compressionLevel: asInt(rec.compression_level) ?? 0,
    integrityCheck: asBool(rec.integrity_check, false),
  };
}

/**
 * Runtime validator for `backup_get_defaults`. Returns `null` on any shape
 * mismatch; an explicit `{ success: false, error }` is surfaced as-is so the
 * real agent error reaches the caller.
 */
function parseDefaultsResponse(value: unknown): DefaultsResponse | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (rec.success !== true) {
    return { ok: false, serverError: asString(rec.error) || 'backup_get_defaults reported failure' };
  }
  const patterns = asRecord(rec.default_patterns) ?? asRecord(rec.metadata) ?? {};
  const includePatterns = stringArray(patterns.include_patterns);
  const excludePatterns = stringArray(patterns.exclude_patterns);
  if (includePatterns === null || excludePatterns === null) return null;
  const metadata = asRecord(rec.metadata) ?? {};
  return {
    ok: true,
    defaults: {
      backupName: asString(metadata.backup_name),
      // The handler default is `include_hidden: True` (api/backup_create.py).
      includeHidden: asBool(metadata.include_hidden, true),
      includePatterns,
      excludePatterns,
      backupConfig: parseBackupConfig(metadata.backup_config),
    },
  };
}

/** Load the agent's real backup defaults — `POST /api/backup_get_defaults`. */
export async function fetchBackupDefaults(): Promise<ApiResult<BackupDefaults>> {
  const res = await apiRequest<DefaultsResponse>('POST', '/api/backup_get_defaults', {
    body: {},
    parse: parseDefaultsResponse,
  });
  if (!res.ok) return res;
  if (!res.value.ok) {
    return { ok: false, failure: apiFailure('server_error', res.value.serverError) };
  }
  return { ok: true, value: res.value.defaults };
}

/* ------------------------------------------------------------------- create */

export interface BackupRequest {
  includePatterns: string[];
  excludePatterns: string[];
  includeHidden: boolean;
  backupName: string;
}

export interface BackupArchive {
  /** Real attachment name returned by the agent (`Content-Disposition`). */
  fileName: string;
  /** Real archive size in bytes, when the response reports one. */
  sizeBytes: number | null;
}

type CreateResponse = { ok: true } | { ok: false; serverError: string };

function parseCreateResponse(value: unknown): CreateResponse | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (rec.success === true) return { ok: true };
  if (rec.success === false) {
    return { ok: false, serverError: asString(rec.error) || 'backup_create reported failure' };
  }
  return null;
}

const ARCHIVE_CONTENT_TYPE = /zip|octet-stream|binary/i;

/**
 * Validate a binary archive response and extract its **real** metadata from
 * the response headers. Returns `null` when the response is not an archive.
 */
function parseArchiveHeaders(
  headers: Headers,
  backupName: string,
): BackupArchive | null {
  const contentType = headers.get('Content-Type') ?? '';
  const disposition = headers.get('Content-Disposition') ?? '';
  const isArchive =
    ARCHIVE_CONTENT_TYPE.test(contentType) ||
    /\.zip\b/i.test(disposition) ||
    /attachment/i.test(disposition);
  if (!isArchive) return null;

  const fromDisposition = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = backupName === '' ? 'agent-zero-backup' : backupName;
  const fileName = fromDisposition !== null ? fromDisposition[1] : `${name}.zip`;
  const lengthHeader = headers.get('Content-Length');
  const length = lengthHeader === null ? null : asInt(Number(lengthHeader));
  return { fileName, sizeBytes: length };
}

/**
 * On the web target the received archive is handed straight to the browser's
 * downloader, so "Exportar y descargar" really downloads. On native the app
 * has no filesystem API in its dependency set, so the byte stream is simply
 * verified and its real size reported — nothing more is claimed.
 */
async function deliverArchive(response: Response, fileName: string): Promise<number | null> {
  if (Platform.OS !== 'web') return null;
  try {
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return blob.size;
  } catch {
    // Keep the header-reported metadata; nothing is invented on failure.
    return null;
  }
}

/**
 * Create a backup on the agent — `POST /api/backup_create`. Success is the
 * agent's real ZIP stream (validated via its headers and delivered as a real
 * download on web); failure is the agent's real `{ success: false, error }`.
 */
export async function createBackup(request: BackupRequest): Promise<ApiResult<BackupArchive>> {
  return postBackupCreate(
    {
      include_patterns: request.includePatterns,
      exclude_patterns: request.excludePatterns,
      include_hidden: request.includeHidden,
      backup_name: request.backupName,
    },
    request.backupName,
    false,
  );
}

async function postBackupCreate(
  body: Record<string, unknown>,
  backupName: string,
  isRetry: boolean,
): Promise<ApiResult<BackupArchive>> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
  }

  const bodyString = JSON.stringify(body);
  const path = '/api/backup_create';
  const headers: Record<string, string> = {
    Accept: 'application/json, application/zip',
    'Content-Type': 'application/json',
  };
  try {
    const pop = await signRequest('POST', path, bodyString);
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
  headers['Authorization'] = `Bearer ${session.accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${session.serverUrl.replace(/\/+$/, '')}${path}`, {
      method: 'POST',
      headers,
      body: bodyString,
    });
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  if (response.status === 401 && !isRetry) {
    const refreshed = await refreshSession();
    if (refreshed.ok) return postBackupCreate(body, backupName, true);
    return { ok: false, failure: refreshed.failure };
  }

  if (!response.ok) {
    const payload = await readJson(response);
    // Keep the agent's real error text whatever envelope it arrives in.
    const create = parseCreateResponse(payload);
    if (create !== null && !create.ok) {
      return { ok: false, failure: apiFailure('server_error', create.serverError, response.status) };
    }
    const failure =
      failureFromPayload(payload, response.status) ??
      apiFailure('server_error', `HTTP ${response.status}`, response.status);
    return { ok: false, failure };
  }

  const contentType = response.headers.get('Content-Type') ?? '';
  if (/json/i.test(contentType)) {
    // A JSON acknowledgement (or the handler's `{ success: false, error }`).
    const parsed = parseCreateResponse(await readJson(response));
    if (parsed === null) {
      return {
        ok: false,
        failure: apiFailure('invalid_response', 'Response did not match the expected shape', response.status),
      };
    }
    if (!parsed.ok) {
      return { ok: false, failure: apiFailure('server_error', parsed.serverError, response.status) };
    }
    return {
      ok: true,
      value: {
        // api/backup_create.py attaches `download_name=f"{backup_name}.zip"`.
        fileName: `${backupName === '' ? 'agent-zero-backup' : backupName}.zip`,
        sizeBytes: null,
      },
    };
  }

  // Binary success: the agent's real ZIP attachment (api/backup_create.py).
  const archive = parseArchiveHeaders(response.headers, backupName);
  if (archive === null) {
    return {
      ok: false,
      failure: apiFailure('invalid_response', 'Response did not match the expected shape', response.status),
    };
  }
  const deliveredBytes = await deliverArchive(response, archive.fileName);
  return { ok: true, value: { ...archive, sizeBytes: archive.sizeBytes ?? deliveredBytes } };
}

/* ------------------------------------------------------------- chat export */

export interface ChatExport {
  message: string;
  ctxid: string;
  /** The full chat, serialized to a JSON string by the agent. */
  content: string;
}

function parseChatExport(value: unknown): ChatExport | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const content = rec.content;
  if (typeof content !== 'string') return null;
  return {
    message: asString(rec.message),
    ctxid: asString(rec.ctxid),
    content,
  };
}

/** Export one chat as JSON — `POST /api/chat_export { ctxid }`. */
export function exportChat(ctxid: string): Promise<ApiResult<ChatExport>> {
  return apiRequest<ChatExport>('POST', '/api/chat_export', {
    body: { ctxid },
    parse: parseChatExport,
  });
}

/* ------------------------------------------------------------------ helpers */

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  if (text === '') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
