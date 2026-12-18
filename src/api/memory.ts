import { randomBytes } from '@/auth/hash';
import { apiRequest, type ApiResult } from './client';
import { apiFailure, type ApiFailure } from './errors';

/**
 * Real memory-manager API — the `_memory` plugin on the paired agent.
 *
 * Nothing here is mocked. Every value is exactly what the connected agent
 * reports via the same handler the web memory panel calls
 * (`agent server plugins/_memory/api/memory_dashboard.py`). Shapes are validated
 * at runtime so a server contract change fails loudly rather than rendering
 * invented memories, counts or timestamps.
 *
 * Endpoint map (`POST /api/plugins/_memory/memory_dashboard`, JSON body):
 *  - `{ action: 'get_memory_subdirs' }`
 *        → `{ success, subdirs }`
 *  - `{ action: 'get_current_memory_subdir', context_id }`
 *        → `{ success, memory_subdir }`
 *  - `{ action: 'search', memory_subdir, search, limit, area }`
 *        → `{ success, memories[], total_count, total_db_count,
 *            knowledge_count, conversation_count, search_query,
 *            area_filter, memory_subdir }`
 *  - `{ action: 'delete', memory_subdir, memory_id }`
 *        → `{ success, message }` | `{ success: false, error }`
 *  - `{ action: 'bulk_delete', memory_subdir, memory_ids[] }`
 *        → `{ success, message }` | `{ success: false, error }`
 *  - `{ action: 'update', memory_subdir, original, edited }`
 *        → `{ success, memory }` | `{ success: false, error, memory: null }`
 *
 * `update` is the handler's upsert (`plugins/_memory/helpers/memory.py`
 * `Memory.update_documents`): it writes exactly `edited.content_full` +
 * `edited.metadata`, keyed by `edited.metadata.id` (delete-then-add under that
 * id). The web panel's edit sends the full original row as `original` and the
 * edited row as `edited`; the handler only reads `edited` (but requires
 * `original` to be present). Editing therefore round-trips the real metadata
 * the agent reported, changing only the content. Creating sends an `original`
 * that honestly encodes "there was nothing before" (`content_full: ''`).
 *
 * NOTE on create: a brand-new record needs a fresh `edited.metadata.id` (the
 * same 10-char id shape the agent generates in `helpers/guids.generate_id`)
 * plus a real creation `timestamp`, because `update_documents` never stamps
 * them itself. See the memory-manager notes: the pinned FAISS store raises on
 * delete-by-unknown-id, so `update` create depends on the agent's upsert
 * tolerating a new id — a failure there surfaces as an honest error here, not
 * as a locally invented row.
 */

/* ------------------------------------------------------------------ shapes */

/** One memory as reported by `memory_dashboard` `_format_memory_for_dashboard`. */
export interface MemoryRecord {
  /** Real record id (`metadata.id`) — the key `delete` / `update` operate on. */
  id: string;
  /** Real memory area (`metadata.area`), e.g. `main`, `fragments`, `solutions`. */
  area: string;
  /** Real serialized timestamp exactly as the agent reports it. */
  timestamp: string;
  /** Real full memory text (`content_full`). */
  content: string;
  /** True for memories ingested from the knowledge folders. */
  knowledgeSource: boolean;
  /** Real source file name (`metadata.source_file`), '' when none. */
  sourceFile: string;
  /** Real file extension (`metadata.file_type`), e.g. `pdf`, `md`. */
  fileType: string;
  tags: string[];
  /**
   * The full metadata record exactly as the agent reports it (JSON-safe). It is
   * round-tripped verbatim on edit so nothing real is dropped or invented.
   */
  metadata: Record<string, unknown>;
}

/** The `memory_dashboard { action: 'search' }` envelope (post-parse). */
export interface MemorySearchSnapshot {
  /** Real returned rows (already runtime-validated). */
  memories: MemoryRecord[];
  /** Server `total_count` — rows the agent returned (post-`limit`). */
  totalCount: number;
  /** Server `total_db_count` — documents in the scope's whole index; `null` when omitted. */
  totalDbCount: number | null;
  /** Server `knowledge_count` — knowledge rows among the returned set. */
  knowledgeCount: number;
  /** Server `conversation_count` — conversation memories among the returned set. */
  conversationCount: number;
  /** The `memory_subdir` the agent searched. */
  memorySubdir: string;
  /** The query the agent searched for (`search_query`). */
  searchQuery: string;
  /** The area filter the agent applied (`area_filter`). */
  areaFilter: string;
}

/**
 * Row window for `search`. The agent returns at most `limit` rows with their
 * full text; views must treat counts derived from the rows as exact only while
 * fewer rows than this come back (see `total_db_count` for the true index size).
 */
export const MEMORY_SEARCH_LIMIT = 200;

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

function parseMemoryRecord(value: unknown): MemoryRecord | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = asString(rec.id);
  if (id === '') return null;
  return {
    id,
    area: asString(rec.area),
    timestamp: asString(rec.timestamp),
    content: asString(rec.content_full),
    knowledgeSource: rec.knowledge_source === true,
    sourceFile: asString(rec.source_file),
    fileType: asString(rec.file_type),
    tags: Array.isArray(rec.tags) ? rec.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    // Keep the real metadata record verbatim — edit round-trips it.
    metadata: asRecord(rec.metadata) ?? {},
  };
}

/**
 * Runtime validator for every `memory_dashboard` response: all actions share one
 * envelope (`success: false` + `error` on failure; per-action fields otherwise).
 */
function parseMemoryEnvelope(value: unknown): MemoryEnvelope | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.success !== 'boolean') return null;
  const memories: MemoryRecord[] = [];
  if (Array.isArray(rec.memories)) {
    for (const row of rec.memories) {
      const item = parseMemoryRecord(row);
      if (item !== null) memories.push(item);
    }
  }
  return {
    success: rec.success,
    error: asString(rec.error),
    message: asString(rec.message),
    subdirs: Array.isArray(rec.subdirs)
      ? rec.subdirs.filter((row): row is string => typeof row === 'string')
      : [],
    memories,
    memory: rec.memory === null || rec.memory === undefined ? null : parseMemoryRecord(rec.memory),
    totalCount: asCount(rec.total_count),
    totalDbCount: asOptionalCount(rec.total_db_count),
    knowledgeCount: asCount(rec.knowledge_count),
    conversationCount: asCount(rec.conversation_count),
    memorySubdir: asString(rec.memory_subdir),
    searchQuery: asString(rec.search_query),
    areaFilter: asString(rec.area_filter),
  };
}

interface MemoryEnvelope {
  success: boolean;
  error: string;
  /** Real server message (`delete` / `bulk_delete`). */
  message: string;
  subdirs: string[];
  memories: MemoryRecord[];
  /** Real echo of the stored row (`update`). */
  memory: MemoryRecord | null;
  totalCount: number;
  totalDbCount: number | null;
  knowledgeCount: number;
  conversationCount: number;
  memorySubdir: string;
  searchQuery: string;
  areaFilter: string;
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

function callDashboard<T>(
  body: Record<string, unknown>,
  pick: (envelope: MemoryEnvelope) => T,
): Promise<ApiResult<T>> {
  return apiRequest<MemoryEnvelope>('POST', MEMORY_DASHBOARD, {
    body,
    parse: parseMemoryEnvelope,
  }).then((result) => fromEnvelope(result, pick));
}

/* ------------------------------------------------------------------- calls */

/** `memory_dashboard { action: 'get_memory_subdirs' }` — the agent's real memory scopes. */
export async function fetchMemorySubdirs(): Promise<ApiResult<string[]>> {
  return callDashboard({ action: 'get_memory_subdirs' }, (envelope) => envelope.subdirs);
}

/** `memory_dashboard { action: 'get_current_memory_subdir' }` — the live memory scope of a context. */
export async function fetchCurrentMemorySubdir(contextId: string): Promise<ApiResult<string>> {
  return callDashboard(
    { action: 'get_current_memory_subdir', context_id: contextId },
    (envelope) => envelope.memorySubdir,
  );
}

/** `memory_dashboard { action: 'search' }` — real memories + real counts. */
export async function searchMemoryRecords(options: {
  memorySubdir: string;
  query?: string;
  limit?: number;
  area?: string;
}): Promise<ApiResult<MemorySearchSnapshot>> {
  return callDashboard(
    {
      action: 'search',
      memory_subdir: options.memorySubdir,
      search: options.query ?? '',
      limit: options.limit ?? MEMORY_SEARCH_LIMIT,
      area: options.area ?? '',
    },
    (envelope) => ({
      memories: envelope.memories,
      totalCount: envelope.totalCount,
      totalDbCount: envelope.totalDbCount,
      knowledgeCount: envelope.knowledgeCount,
      conversationCount: envelope.conversationCount,
      memorySubdir: envelope.memorySubdir,
      searchQuery: envelope.searchQuery,
      areaFilter: envelope.areaFilter,
    }),
  );
}

/**
 * `memory_dashboard { action: 'delete' }` — delete one memory by its real id.
 * Resolves to the agent's own success message.
 */
export async function deleteMemoryRecord(
  memorySubdir: string,
  memoryId: string,
): Promise<ApiResult<string>> {
  return callDashboard(
    { action: 'delete', memory_subdir: memorySubdir, memory_id: memoryId },
    (envelope) => envelope.message,
  );
}

/**
 * `memory_dashboard { action: 'bulk_delete' }` — delete many memories by id.
 * Resolves to the agent's own message (it carries the real deleted/failure
 * counts, e.g. `Successfully deleted 3 memories. 1 failed.`).
 */
export async function bulkDeleteMemoryRecords(
  memorySubdir: string,
  memoryIds: string[],
): Promise<ApiResult<string>> {
  return callDashboard(
    { action: 'bulk_delete', memory_subdir: memorySubdir, memory_ids: memoryIds },
    (envelope) => envelope.message,
  );
}

/**
 * `memory_dashboard { action: 'update' }` — edit an existing memory.
 *
 * `memory.metadata` is the real metadata record the agent reported for the row
 * and is sent back verbatim (only `content` changes), so the upsert rewrites
 * the document under its own real id.
 */
export async function updateMemoryRecord(options: {
  memorySubdir: string;
  memory: MemoryRecord;
  content: string;
}): Promise<ApiResult<MemoryRecord | null>> {
  const edited = {
    content_full: options.content,
    metadata: options.memory.metadata,
  };
  return callDashboard(
    {
      action: 'update',
      memory_subdir: options.memorySubdir,
      original: {
        content_full: options.memory.content,
        metadata: options.memory.metadata,
      },
      edited,
    },
    (envelope) => envelope.memory,
  );
}

/**
 * `memory_dashboard { action: 'update' }` — create a new memory (upsert with a
 * fresh id).
 *
 * `update_documents` never assigns `id` / `timestamp`, so the record carries a
 * freshly generated 10-char id in the exact shape of the agent's own
 * `helpers/guids.generate_id(10)`, and a real creation timestamp (the current
 * instant). `original` encodes "there was nothing here before" — the handler
 * requires the field to be present but never reads it for create. The response
 * echo (`memory`) comes back from the agent's own store, never from local state.
 */
export async function createMemoryRecord(options: {
  memorySubdir: string;
  content: string;
}): Promise<ApiResult<MemoryRecord | null>> {
  const id = await generateMemoryId();
  const edited = {
    content_full: options.content,
    metadata: {
      area: 'main',
      id,
      timestamp: new Date().toISOString(),
    } satisfies Record<string, unknown>,
  };
  return callDashboard(
    {
      action: 'update',
      memory_subdir: options.memorySubdir,
      original: { content_full: '', metadata: {} },
      edited,
    },
    (envelope) => envelope.memory,
  );
}

/** Same shape as the agent's `helpers/guids.generate_id(10)` (10 alnum chars). */
async function generateMemoryId(): Promise<string> {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = await randomBytes(10);
  let id = '';
  for (const byte of bytes) {
    id += alphabet[byte % alphabet.length];
  }
  return id;
}

const MEMORY_DASHBOARD = '/api/plugins/_memory/memory_dashboard';

export type { ApiFailure };
