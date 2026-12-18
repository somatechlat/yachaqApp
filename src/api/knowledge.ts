import * as Crypto from 'expo-crypto';

import { signWithDeviceKey } from '@/auth/device-keys';
import { bytesToBase64Url, bytesToHex, utf8ToBytes } from '@/auth/encoding';
import { randomBytes } from '@/auth/hash';
import { getDeviceId, loadSession, peekSession } from '@/auth/token-store';
import { apiRequest, refreshSession, type ApiResult } from './client';
import { apiFailure, failureFromPayload, type ApiFailure } from './errors';

/**
 * Real knowledge API — the `_memory` plugin on the paired agent.
 *
 * Nothing here is mocked. Every value is exactly what the connected agent
 * reports via the same handlers the web UI calls. Shapes are validated at
 * runtime so a server contract change fails loudly rather than rendering
 * invented collections, counts or paths.
 *
 * Endpoint map (agent server `plugins/_memory/api/<name>.py`):
 *  - `POST /api/plugins/_memory/memory_dashboard`
 *      `{ action: 'get_memory_subdirs' }`                     → `{ success, subdirs }`
 *      `{ action: 'get_current_memory_subdir', context_id }`  → `{ success, memory_subdir }`
 *      `{ action: 'search', memory_subdir, search, limit, … }` → `{ success, memories,
 *          total_count, total_db_count, knowledge_count, conversation_count, … }`
 *  - `POST /api/plugins/_memory/knowledge_path_get`  `{ ctxid }` → `{ ok, path }`
 *  - `POST /api/plugins/_memory/knowledge_reindex`   `{ ctxid }` → `{ ok, message }`
 *  - `POST /api/plugins/_memory/import_knowledge`   multipart `files[]` + `ctxid`
 *                                                  → `{ message, filenames }`
 *
 * `import_knowledge` is the one non-JSON call: the handler reads Flask
 * `request.files` / `request.form`, so the body is a hand-built multipart
 * payload sent as exact bytes. The proof-of-possession signature covers those
 * exact bytes (`sha256(raw body)` — see `helpers/mobile_auth.build_proof_message`),
 * which is why the body is assembled here instead of letting `fetch` serialize
 * a `FormData` we could not sign.
 */

/* ------------------------------------------------------------------ shapes */

/** One memory / knowledge chunk as reported by `memory_dashboard` `_format_memory_for_dashboard`. */
export interface KnowledgeMemory {
  id: string;
  /** `main` / `solutions` knowledge area, or the memory area. */
  area: string;
  timestamp: string;
  /** Real chunk content (`content_full`). */
  content: string;
  /** True for documents ingested from the knowledge folders. */
  knowledgeSource: boolean;
  /** Real knowledge file name (`source_file` metadata). */
  sourceFile: string;
  /** Real server-side path of the source file (`metadata.source_path`). */
  sourcePath: string;
  /** Real file extension (`file_type` metadata), e.g. `pdf`, `md`. */
  fileType: string;
  tags: string[];
}

/** The full `memory_dashboard { action: 'search' }` envelope (fields optional on error). */
export interface MemorySearchSnapshot {
  /** Parsed `memories` rows (already runtime-validated). */
  memories: KnowledgeMemory[];
  /** Server `total_count` — number of rows the agent returned (post-`limit`). */
  totalCount: number;
  /** Server `total_db_count` — documents in the collection's whole index; `null` when the agent omits it. */
  totalDbCount: number | null;
  /** Server `knowledge_count` — knowledge rows among the returned set. */
  knowledgeCount: number;
  /** Server `conversation_count` — conversation memories among the returned set. */
  conversationCount: number;
  /** The `memory_subdir` the agent searched. */
  memorySubdir: string;
}

/** One file to upload through `import_knowledge` (bytes already read from disk). */
export interface ImportFileInput {
  /** Real file name as picked by the user (sanitised for the wire). */
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

/** `import_knowledge` success payload. */
export interface ImportKnowledgeResult {
  message: string;
  filenames: string[];
}

/** `knowledge_reindex` success payload. */
export interface ReindexResult {
  message: string;
}

/* --------------------------------------------------------- runtime parsing */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function asOptionalCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

function parseMemory(value: unknown): KnowledgeMemory | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = asString(rec.id);
  if (!id) return null;
  const metadata = asRecord(rec.metadata) ?? {};
  return {
    id,
    area: asString(rec.area),
    timestamp: asString(rec.timestamp),
    content: asString(rec.content_full),
    knowledgeSource: rec.knowledge_source === true,
    sourceFile: asString(rec.source_file) || asString(metadata.source_file),
    sourcePath: asString(metadata.source_path),
    fileType: asString(rec.file_type) || asString(metadata.file_type),
    tags: Array.isArray(rec.tags) ? rec.tags.filter((tag): tag is string => typeof tag === 'string') : [],
  };
}

/**
 * Runtime validator for every `memory_dashboard` response (all actions share
 * the same envelope; error responses report `success: false` + `error`).
 */
function parseMemoryEnvelope(value: unknown): MemoryEnvelope | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.success !== 'boolean') return null;
  const memories: KnowledgeMemory[] = [];
  if (Array.isArray(rec.memories)) {
    for (const row of rec.memories) {
      const item = parseMemory(row);
      if (item !== null) memories.push(item);
    }
  }
  return {
    success: rec.success,
    error: asString(rec.error),
    subdirs: Array.isArray(rec.subdirs)
      ? rec.subdirs.filter((row): row is string => typeof row === 'string')
      : [],
    memories,
    totalCount: asCount(rec.total_count),
    totalDbCount: asOptionalCount(rec.total_db_count),
    knowledgeCount: asCount(rec.knowledge_count),
    conversationCount: asCount(rec.conversation_count),
    memorySubdir: asString(rec.memory_subdir),
  };
}

interface MemoryEnvelope {
  success: boolean;
  error: string;
  subdirs: string[];
  memories: KnowledgeMemory[];
  totalCount: number;
  totalDbCount: number | null;
  knowledgeCount: number;
  conversationCount: number;
  memorySubdir: string;
}

function fromEnvelope<T>(
  result: ApiResult<MemoryEnvelope>,
  pick: (envelope: MemoryEnvelope) => T,
): ApiResult<T> {
  if (!result.ok) return result;
  if (!result.value.success) {
    return {
      ok: false,
      failure: apiFailure(
        'server_error',
        result.value.error || 'memory_dashboard reported an unsuccessful result',
      ),
    };
  }
  return { ok: true, value: pick(result.value) };
}

/** Runtime validator for `knowledge_path_get` → `{ ok: true, path }`. */
function parseKnowledgePath(value: unknown): { path: string } | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  if (typeof rec.path !== 'string') return null;
  return { path: rec.path };
}

/** Runtime validator for `knowledge_reindex` → `{ ok: true, message }`. */
function parseReindexResult(value: unknown): ReindexResult | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  return { message: asString(rec.message) };
}

/** Runtime validator for `import_knowledge` → `{ message, filenames }`. */
function parseImportResult(value: unknown): ImportKnowledgeResult | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.message !== 'string' || !Array.isArray(rec.filenames)) return null;
  return {
    message: rec.message,
    filenames: rec.filenames.filter((row): row is string => typeof row === 'string'),
  };
}

/* ------------------------------------------------------------------- calls */

/** `memory_dashboard { action: 'get_memory_subdirs' }` — the agent's real knowledge collections. */
export async function fetchMemorySubdirs(): Promise<ApiResult<string[]>> {
  const result = await apiRequest<MemoryEnvelope>('POST', MEMORY_DASHBOARD, {
    body: { action: 'get_memory_subdirs' },
    parse: parseMemoryEnvelope,
  });
  return fromEnvelope(result, (envelope) => envelope.subdirs);
}

/** `memory_dashboard { action: 'get_current_memory_subdir' }` — the live memory scope of a context. */
export async function fetchCurrentMemorySubdir(contextId: string): Promise<ApiResult<string>> {
  const result = await apiRequest<MemoryEnvelope>('POST', MEMORY_DASHBOARD, {
    body: { action: 'get_current_memory_subdir', context_id: contextId },
    parse: parseMemoryEnvelope,
  });
  return fromEnvelope(result, (envelope) => envelope.memorySubdir);
}

/**
 * Row window for `memory_dashboard { action: 'search' }`. The agent returns at
 * most `limit` rows (with their full chunk text), so views must treat counts
 * derived from the rows as exact only while fewer rows than this come back.
 */
export const SEARCH_RESULT_LIMIT = 200;

/** `memory_dashboard { action: 'search' }` — real memories/knowledge chunks + real counts. */
export async function searchMemories(options: {
  memorySubdir: string;
  query?: string;
  limit?: number;
  area?: string;
}): Promise<ApiResult<MemorySearchSnapshot>> {
  const result = await apiRequest<MemoryEnvelope>('POST', MEMORY_DASHBOARD, {
    body: {
      action: 'search',
      memory_subdir: options.memorySubdir,
      search: options.query ?? '',
      limit: options.limit ?? SEARCH_RESULT_LIMIT,
      area: options.area ?? '',
    },
    parse: parseMemoryEnvelope,
  });
  return fromEnvelope(result, (envelope) => ({
    memories: envelope.memories,
    totalCount: envelope.totalCount,
    totalDbCount: envelope.totalDbCount,
    knowledgeCount: envelope.knowledgeCount,
    conversationCount: envelope.conversationCount,
    memorySubdir: envelope.memorySubdir,
  }));
}

/** `knowledge_path_get { ctxid }` — the agent's real knowledge folder path. */
export async function fetchKnowledgePath(contextId: string): Promise<ApiResult<string>> {
  const result = await apiRequest<{ path: string }>('POST', KNOWLEDGE_PATH_GET, {
    body: { ctxid: contextId },
    parse: parseKnowledgePath,
  });
  if (!result.ok) return result;
  return { ok: true, value: result.value.path };
}

/** `knowledge_reindex { ctxid }` — re-import / re-embed the knowledge folder. */
export async function reindexKnowledge(contextId: string): Promise<ApiResult<ReindexResult>> {
  return apiRequest<ReindexResult>('POST', KNOWLEDGE_REINDEX, {
    body: { ctxid: contextId },
    parse: parseReindexResult,
  });
}

/**
 * `import_knowledge` — upload real user files (multipart `files[]` + `ctxid`).
 *
 * The handler saves the files into the agent's knowledge folder and reloads
 * the memory index; it answers `{ message, filenames }` (at most five names).
 */
export async function importKnowledgeFiles(
  contextId: string,
  files: ImportFileInput[],
): Promise<ApiResult<ImportKnowledgeResult>> {
  if (contextId === '') {
    return { ok: false, failure: apiFailure('bad_request', 'No agent context id for the import') };
  }
  if (files.length === 0) {
    return { ok: false, failure: apiFailure('bad_request', 'No files selected for the import') };
  }

  const boundaryBytes = await randomBytes(12);
  const boundary = `----YachaqKnowledge${bytesToHex(boundaryBytes)}`;
  const body = buildMultipartBody(boundary, contextId, files);
  return multipartRequest<ImportKnowledgeResult>(IMPORT_KNOWLEDGE, body, boundary, parseImportResult, false);
}

/* ------------------------------------------------------- multipart plumbing */

function sanitizeFilename(name: string): string {
  // The multipart header is ASCII; the server re-sanitises with `safe_filename`.
  return name
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
    .trim() || 'file';
}

function buildMultipartBody(
  boundary: string,
  contextId: string,
  files: ImportFileInput[],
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
        `Content-Disposition: form-data; name="ctxid"\r\n\r\n` +
        `${contextId}\r\n` +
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

const MEMORY_DASHBOARD = '/api/plugins/_memory/memory_dashboard';
const KNOWLEDGE_PATH_GET = '/api/plugins/_memory/knowledge_path_get';
const KNOWLEDGE_REINDEX = '/api/plugins/_memory/knowledge_reindex';
const IMPORT_KNOWLEDGE = '/api/plugins/_memory/import_knowledge';

/**
 * `fetch` with byte-exact proof-of-possession signing — the multipart twin of
 * `client.request`. Mirrors its auth behaviour: PoP headers + Bearer token, and
 * exactly one refresh-and-retry on 401.
 */
async function multipartRequest<T>(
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
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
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

  const { payload, text } = await readBody(response);

  if (response.status === 401 && !isRetry) {
    const refreshed = await refreshSession();
    if (refreshed.ok) {
      return multipartRequest<T>(path, body, boundary, parse, true);
    }
    return { ok: false, failure: refreshed.failure };
  }

  if (!response.ok) {
    return {
      ok: false,
      failure:
        failureFromPayload(payload, response.status) ??
        apiFailure(
          'server_error',
          text.trim() !== '' ? text.trim() : `HTTP ${response.status}`,
          response.status,
        ),
    };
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

/**
 * Read the response body once. Plugin handlers report raised errors as
 * `text/plain` (`helpers.api.ApiHandler.handle_request`), so keep the raw text
 * as log-only failure detail while still parsing JSON envelopes.
 */
async function readBody(response: Response): Promise<{ payload: unknown; text: string }> {
  const text = await response.text().catch(() => '');
  if (text === '') return { payload: null, text: '' };
  try {
    return { payload: JSON.parse(text) as unknown, text };
  } catch {
    return { payload: null, text };
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export type { ApiFailure };
