import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { signWithDeviceKey } from '@/auth/device-keys';
import { bytesToBase64Url, bytesToHex, utf8ToBytes } from '@/auth/encoding';
import { randomBytes } from '@/auth/hash';
import { NotPairedError, signRequest } from '@/auth/pop';
import { getDeviceId, loadSession, peekSession } from '@/auth/token-store';
import { fetchAgentSettings } from './agent';
import { apiRequest, refreshSession, type ApiResult } from './client';
import { apiFailure, failureFromPayload, type ApiFailure } from './errors';

/**
 * Real work-dir file API — the paired agent's File Browser (`agent server api/`).
 *
 * Nothing here is mocked: every folder and file comes from the agent's own
 * handlers, and the response shapes are validated at runtime so a server
 * contract change fails loudly (`invalid_response`) instead of rendering
 * invented entries. Field names (entry `name` / `path` / `is_dir` / `size` /
 * `modified` / `type`, `current_path` / `parent_path`, `file_info`'s
 * `abs_path` / `modified` / `created` / `permissions`, …) are exactly the ones
 * `helpers/file_browser.py`, `helpers/file_browser._get_files_via_ls` and
 * `api/file_info.py` put on the wire.
 *
 * Endpoint map (`agent server api/<name>.py`):
 *  - `GET  /api/get_work_dir_files?path=<p>`    → `{ data: { entries,
 *      current_path, parent_path }, limits }`; `data.error` carries
 *      `FileBrowser.get_files`' own error text (still HTTP 200). Omitting
 *      `path` lands in the agent's work dir (`$WORK_DIR`).
 *  - `POST /api/upload_work_dir_files`          multipart `files[]` parts +
 *      `path` form field → `{ message, data, successful[], failed[] }`, or
 *      `{ error, successful[], failed[] }` (HTTP 413 when over the agent's
 *      `max_file_bytes`).
 *  - `GET  /api/download_work_dir_file?path=<p>` → the real file bytes (or a
 *      ZIP of a directory), as `Content-Disposition: attachment`.
 *  - `POST /api/file_info`            `{ path }` → `FileInfo` (see
 *      `WorkDirFileInfo`).
 *  - `POST /api/delete_work_dir_file` `{ path, currentPath }` → `{ data }` |
 *      `{ error }`.
 *  - `POST /api/rename_work_dir_file` `{ action: 'rename', path, newName,
 *      currentPath }` → `{ data }` | `{ error }`.
 *
 * ROOT LOCKING (product decision — the Files experience never shows the
 * agent's internal `/a0` machinery):
 *  - The only browsable roots are the agent's working directory (the real
 *    `workdir_path` setting — `POST /api/settings_get` → `settings.workdir_path`,
 *    `helpers/settings.py`; its default is the agent's `usr/workdir` folder) or
 *    one real project folder (`helpers/projects.py` `PROJECTS_PARENT_DIR =
 *    "usr/projects"` → `/a0/usr/projects/<name>` in File-Browser paths).
 *  - `normalizeWorkDirPath` / `isUnderRoot` / `resolveUnderRoot` lexically
 *    resolve `.`/`..` and reject anything outside the chosen root — the UI
 *    guards every navigation, download, detail, rename, delete, upload and
 *    search call site with them. `resolveWorkDirSymlink` does the same for
 *    symlink targets so browsing can never escape through a link.
 *  - `fetchWorkDirListing` therefore requires a concrete folder path: the
 *    handler maps `''`/`$WORK_DIR` to the whole `/a0` root, which must never
 *    be landed on.
 *
 * TRANSPORT NOTES
 * - `src/api/client.ts` is JSON-only and signs the path it is given. The
 *   proof-of-possession covers `request.path` **without** the query string
 *   (`helpers/mobile_auth.build_proof_message` over `verify_flask_request`'s
 *   `request.path`), so the GET callers here sign the bare endpoint path.
 * - Upload is multipart: the signature covers `sha256(raw body bytes)`, so the
 *   body is assembled byte-by-byte (never a `FormData` round-trip) exactly as
 *   `src/api/knowledge.ts` does. Auth mirrors `src/api/client.ts`: PoP headers
 *   + `Authorization: Bearer`, and exactly one refresh-and-retry on 401.
 */

/* ------------------------------------------------------------------ shapes */

/** Entry types exactly as `FileBrowser._get_file_type` / `_get_files_via_ls` emit them. */
export type WorkDirEntryType = 'folder' | 'image' | 'code' | 'document' | 'unknown';

/**
 * One real directory entry — `helpers/file_browser.py::_get_files_via_ls`.
 * Field names are verbatim: `name`, `path` (relative to the browser root),
 * `modified` (ISO timestamp), `type`, `size` (bytes; `0` for folders),
 * `is_dir`, plus `is_symlink` / `symlink_target` for symlinks.
 */
export interface WorkDirEntry {
  name: string;
  path: string;
  modified: string;
  type: WorkDirEntryType;
  size: number;
  is_dir: boolean;
  is_symlink?: boolean;
  symlink_target?: string;
}

/** `FileBrowser.get_files` result — `entries`, `current_path`, `parent_path`, `error`. */
export interface WorkDirListing {
  entries: WorkDirEntry[];
  current_path: string;
  parent_path: string;
  /** The agent's own error text when the directory could not be read. */
  error: string | null;
}

/** `FileBrowser.limits()` — the agent's real transfer limits (bytes / counts). */
export interface WorkDirLimits {
  max_file_bytes: number;
  max_text_bytes: number;
  max_extract_bytes: number;
  max_archive_entries: number;
}

/**
 * `POST /api/file_info` — `helpers.file_browser`-backed `FileInfo` TypedDict.
 * `modified` / `created` are POSIX epoch seconds (floats); `permissions` is
 * the raw `os.stat().st_mode`.
 */
export interface WorkDirFileInfo {
  input_path: string;
  abs_path: string;
  exists: boolean;
  is_dir: boolean;
  is_file: boolean;
  is_link: boolean;
  size: number;
  modified: number;
  created: number;
  permissions: number;
  dir_path: string;
  file_name: string;
  file_ext: string;
  message: string;
}

/** One real file to upload (bytes already read from disk). */
export interface WorkDirUploadFile {
  /** Real file name as picked by the user (the agent re-sanitises it). */
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

/** `upload_work_dir_files` result — every field is the agent's own report. */
export interface UploadWorkDirFilesResult {
  /** The agent's `message` (`'Files uploaded successfully'` / partial). */
  message: string;
  /** Fresh listing of the destination folder (the agent re-reads it). */
  data: WorkDirListing;
  /** Real names that landed on the agent. */
  successful: string[];
  /** Real names the agent refused or failed to write. */
  failed: string[];
  /** The agent's own error text when nothing could be uploaded. */
  error: string | null;
}

/** What a real download produced. */
export interface DownloadedWorkDirFile {
  /** Real attachment name (from `Content-Disposition`, else the entry name). */
  fileName: string;
  /** Bytes actually received (the agent streams the file / a ZIP of a folder). */
  sizeBytes: number;
  /** Native: where the bytes were written inside the app sandbox. Web: `null` (handed to the browser's downloader). */
  localUri: string | null;
}

/* --------------------------------------------------------- runtime parsing */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const row of value) {
    if (typeof row === 'string') out.push(row);
  }
  return out;
}

const ENTRY_TYPES: readonly WorkDirEntryType[] = ['folder', 'image', 'code', 'document', 'unknown'];

function parseEntry(value: unknown): WorkDirEntry | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const name = asString(rec.name);
  const path = asString(rec.path);
  if (name === '' || path === '') return null;
  const type = asString(rec.type);
  const symlinkTarget = asString(rec.symlink_target);
  return {
    name,
    path,
    modified: asString(rec.modified),
    type: ENTRY_TYPES.includes(type as WorkDirEntryType) ? (type as WorkDirEntryType) : 'unknown',
    size: asNumber(rec.size) ?? 0,
    is_dir: rec.is_dir === true || type === 'folder',
    ...(rec.is_symlink === true ? { is_symlink: true } : null),
    ...(symlinkTarget !== '' ? { symlink_target: symlinkTarget } : null),
  };
}

function parseListing(value: unknown): WorkDirListing | null {
  const rec = asRecord(value);
  if (rec === null || !Array.isArray(rec.entries)) return null;
  const entries: WorkDirEntry[] = [];
  for (const row of rec.entries) {
    const entry = parseEntry(row);
    if (entry !== null) entries.push(entry);
  }
  const error = asString(rec.error);
  return {
    entries,
    current_path: asString(rec.current_path),
    parent_path: asString(rec.parent_path),
    error: error === '' ? null : error,
  };
}

function parseLimits(value: unknown): WorkDirLimits | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const maxFileBytes = asNumber(rec.max_file_bytes);
  const maxTextBytes = asNumber(rec.max_text_bytes);
  const maxExtractBytes = asNumber(rec.max_extract_bytes);
  const maxArchiveEntries = asNumber(rec.max_archive_entries);
  if (maxFileBytes === null || maxTextBytes === null || maxExtractBytes === null || maxArchiveEntries === null) {
    return null;
  }
  return {
    max_file_bytes: maxFileBytes,
    max_text_bytes: maxTextBytes,
    max_extract_bytes: maxExtractBytes,
    max_archive_entries: maxArchiveEntries,
  };
}

function parseListingResponse(value: unknown): WorkDirListing | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  return parseListing(rec.data);
}

function parseFileInfo(value: unknown): WorkDirFileInfo | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.exists !== 'boolean' || typeof rec.file_name !== 'string') return null;
  return {
    input_path: asString(rec.input_path),
    abs_path: asString(rec.abs_path),
    exists: rec.exists,
    is_dir: rec.is_dir === true,
    is_file: rec.is_file === true,
    is_link: rec.is_link === true,
    size: asNumber(rec.size) ?? 0,
    modified: asNumber(rec.modified) ?? 0,
    created: asNumber(rec.created) ?? 0,
    permissions: asNumber(rec.permissions) ?? 0,
    dir_path: asString(rec.dir_path),
    file_name: asString(rec.file_name),
    file_ext: asString(rec.file_ext),
    message: asString(rec.message),
  };
}

function parseUploadResult(value: unknown): UploadWorkDirFilesResult | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const data = parseListing(rec.data);
  if (data === null) return null;
  const error = asString(rec.error);
  return {
    message: asString(rec.message),
    data,
    successful: asStringArray(rec.successful),
    failed: asStringArray(rec.failed),
    error: error === '' ? null : error,
  };
}

/** `{ data: <fresh tree> }` on success, `{ error }` on refusal — both HTTP 200. */
type WorkDirMutation = { ok: true; data: WorkDirListing } | { ok: false; serverError: string };

function parseMutation(value: unknown): WorkDirMutation | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const data = parseListing(rec.data);
  if (data !== null) return { ok: true, data };
  const serverError = asString(rec.error);
  if (serverError !== '') return { ok: false, serverError };
  return null;
}

function fromMutation(result: ApiResult<WorkDirMutation>): ApiResult<WorkDirListing> {
  if (!result.ok) return result;
  if (!result.value.ok) {
    return { ok: false, failure: apiFailure('server_error', result.value.serverError, 200) };
  }
  return { ok: true, value: result.value.data };
}

/* ------------------------------------------------------------------ paths */

/** The File Browser root (`FileBrowser.base_dir` is `/`). */
export const WORK_DIR_ROOT = '/';

/** Absolute path inside the browser root (entries carry root-relative paths). */
export function toWorkDirPath(path: string): string {
  if (path === '' || path === '/') return WORK_DIR_ROOT;
  return path.startsWith('/') ? path : `/${path}`;
}

/** Breadcrumb segments of an absolute browser path (`/a0/informes` → `['a0', 'informes']`). */
export function workDirSegments(path: string): string[] {
  return toWorkDirPath(path).split('/').filter((segment) => segment !== '');
}

/* --------------------------------------------------------- root confinement */

/**
 * The agent's real projects folder inside the File-Browser root —
 * `helpers/projects.py` `PROJECTS_PARENT_DIR = "usr/projects"` resolved under
 * the agent's base dir, which `helpers/files.normalize_a0_path` renders as
 * `/a0/…` (the same convention `src/api/chat-media.ts` uses for
 * `/a0/usr/uploads`). `projects.get_project_folder(name)` = this folder + name.
 */
export const WORK_DIR_PROJECTS_DIR = '/a0/usr/projects';

/**
 * Lexical absolute normalization of a File-Browser path: collapses duplicate
 * slashes and resolves `.`/`..` **without touching the filesystem**. Returns
 * `null` when `..` climbs above the File-Browser root — such a path can never
 * be requested.
 */
export function normalizeWorkDirPath(path: string): string | null {
  const out: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (out.length === 0) return null;
      out.pop();
      continue;
    }
    out.push(segment);
  }
  return `/${out.join('/')}`;
}

/**
 * The hard lock: true only when `path` is the chosen root itself or below it.
 * Both sides are lexically normalized first, so `..` tricks and missing
 * leading slashes cannot smuggle a path above the root.
 */
export function isUnderRoot(path: string, root: string): boolean {
  const target = normalizeWorkDirPath(path);
  const base = normalizeWorkDirPath(root);
  if (target === null || base === null) return false;
  if (base === WORK_DIR_ROOT) return true;
  return target === base || target.startsWith(`${base}/`);
}

/** Normalize + hard-lock in one step: the safe path, or `null` when it escapes `root`. */
export function resolveUnderRoot(path: string, root: string): string | null {
  const target = normalizeWorkDirPath(path);
  if (target === null || !isUnderRoot(target, root)) return null;
  return target;
}

/**
 * The real `workdir_path` settings value → the File-Browser path of that
 * folder. Absolute values map 1:1 (the server stores the dockerized
 * `/a0/usr/workdir` default); a relative value resolves under the agent's
 * base dir exactly like `helpers/files.get_abs_path` + `normalize_a0_path`.
 * `null` when the value is empty or escapes the File-Browser root.
 */
export function workDirRootFromSetting(workdirPath: string): string | null {
  const trimmed = workdirPath.trim();
  if (trimmed === '') return null;
  return normalizeWorkDirPath(trimmed.startsWith('/') ? trimmed : `/a0/${trimmed}`);
}

/**
 * The real project directory name → that project's folder as the File-Browser
 * root (`projects.get_project_folder`). `null` for a name that is not a plain
 * folder name (path separators, `.`/`..`, empty) — never guess a folder.
 */
export function projectWorkDirRoot(projectName: string): string | null {
  const name = projectName.trim();
  if (name === '' || name === '.' || name === '..') return null;
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) return null;
  return normalizeWorkDirPath(`${WORK_DIR_PROJECTS_DIR}/${name}`);
}

/**
 * Where a symlink entry actually points, as a File-Browser path — resolves
 * `symlink_target` (relative targets against the link's own folder). `null`
 * when the entry is not a link, the target is empty, or the target escapes the
 * File-Browser root (such a link must never be opened).
 */
export function resolveWorkDirSymlink(
  entry: Pick<WorkDirEntry, 'path' | 'symlink_target'>,
): string | null {
  const target = (entry.symlink_target ?? '').trim();
  if (target === '') return null;
  const link = normalizeWorkDirPath(entry.path);
  if (link === null) return null;
  const cut = link.lastIndexOf('/');
  const parent = cut <= 0 ? WORK_DIR_ROOT : link.slice(0, cut);
  return normalizeWorkDirPath(target.startsWith('/') ? target : `${parent}/${target}`);
}

/** The real `workdir_path` setting and its File-Browser root path. */
export interface WorkDirRootSetting {
  /** The agent's `settings.workdir_path`, verbatim. */
  workdirPath: string;
  /** The File-Browser path of that folder — what every listing must use. */
  rootPath: string;
}

/**
 * Resolve the agent's working-directory root from the real `workdir_path`
 * setting (`POST /api/settings_get` → `settings.workdir_path`). Runtime
 * validated: a missing/empty/unusable value fails with `invalid_response`
 * instead of guessing a root — the UI must show an honest error + retry, never
 * fall back to the `/a0` root.
 */
export async function fetchWorkDirRoot(): Promise<ApiResult<WorkDirRootSetting>> {
  const result = await fetchAgentSettings();
  if (!result.ok) return result;
  const settings = asRecord(result.value.settings);
  const workdirPath = settings === null ? '' : asString(settings.workdir_path).trim();
  const rootPath = workDirRootFromSetting(workdirPath);
  if (rootPath === null) {
    return {
      ok: false,
      failure: apiFailure('invalid_response', 'settings_get did not return a usable settings.workdir_path'),
    };
  }
  return { ok: true, value: { workdirPath, rootPath } };
}

const GET_WORK_DIR_FILES = '/api/get_work_dir_files';
const UPLOAD_WORK_DIR_FILES = '/api/upload_work_dir_files';
const DOWNLOAD_WORK_DIR_FILE = '/api/download_work_dir_file';
const FILE_INFO = '/api/file_info';
const DELETE_WORK_DIR_FILE = '/api/delete_work_dir_file';
const RENAME_WORK_DIR_FILE = '/api/rename_work_dir_file';

/* ------------------------------------------------------------------- calls */

/**
 * `GET /api/get_work_dir_files?path=<p>` — the agent's real folder listing.
 * A concrete folder path is **required**: the handler maps `''`/`$WORK_DIR` to
 * the whole `/a0` agent root, which the Files experience must never land on.
 * `data.error` (the handler's own read error) is surfaced as a typed failure,
 * never rendered raw.
 */
export async function fetchWorkDirListing(
  path: string,
  signal?: AbortSignal,
): Promise<ApiResult<WorkDirListing>> {
  if (path.trim() === '') {
    return {
      ok: false,
      failure: apiFailure('bad_request', 'A concrete folder path is required (the root listing is not browsable)'),
    };
  }
  const normalized = normalizeWorkDirPath(path);
  if (normalized === null) {
    return { ok: false, failure: apiFailure('bad_request', `Path escapes the browser root: ${path}`) };
  }
  const query = `?path=${encodeURIComponent(normalized)}`;
  const result = await signedGet<WorkDirListing>(GET_WORK_DIR_FILES, query, parseListingResponse, false, signal);
  if (!result.ok) return result;
  if (result.value.error !== null) {
    return { ok: false, failure: apiFailure('server_error', result.value.error, 200) };
  }
  return result;
}

/** `POST /api/file_info` — real `os.stat` detail for one path. */
export async function fetchWorkDirFileInfo(path: string): Promise<ApiResult<WorkDirFileInfo>> {
  return apiRequest<WorkDirFileInfo>('POST', FILE_INFO, {
    body: { path: toWorkDirPath(path) },
    parse: parseFileInfo,
  });
}

/**
 * `POST /api/upload_work_dir_files` — multipart `files[]` + `path`, byte-exact
 * PoP signing. Reusable: the chat composer can call this directly to drop
 * attachments into the agent's work dir.
 */
export async function uploadWorkDirFiles(
  path: string,
  files: WorkDirUploadFile[],
): Promise<ApiResult<UploadWorkDirFilesResult>> {
  if (files.length === 0) {
    return { ok: false, failure: apiFailure('bad_request', 'No files selected for upload') };
  }
  const boundary = `----YachaqWorkDir${bytesToHex(await randomBytes(12))}`;
  const body = buildUploadBody(boundary, toWorkDirPath(path), files);
  return multipartRequest<UploadWorkDirFilesResult>(UPLOAD_WORK_DIR_FILES, body, boundary, parseUploadResult, false);
}

/**
 * `POST /api/delete_work_dir_file` — delete one real entry and get the fresh
 * listing back. `currentPath` is the folder whose listing should be refreshed.
 */
export async function deleteWorkDirFile(
  path: string,
  currentPath: string,
): Promise<ApiResult<WorkDirListing>> {
  const result = await apiRequest<WorkDirMutation>('POST', DELETE_WORK_DIR_FILE, {
    body: { path: toWorkDirPath(path), currentPath: toWorkDirPath(currentPath) },
    parse: parseMutation,
  });
  return fromMutation(result);
}

/** `POST /api/rename_work_dir_file` `{ action: 'rename' }` — rename one real entry. */
export async function renameWorkDirFile(
  path: string,
  newName: string,
  currentPath: string,
): Promise<ApiResult<WorkDirListing>> {
  const result = await apiRequest<WorkDirMutation>('POST', RENAME_WORK_DIR_FILE, {
    body: {
      action: 'rename',
      path: toWorkDirPath(path),
      newName,
      currentPath: toWorkDirPath(currentPath),
    },
    parse: parseMutation,
  });
  return fromMutation(result);
}

/**
 * `GET /api/download_work_dir_file?path=<p>` — real download. On web the bytes
 * go to the browser's downloader; on native they are written into the app's
 * cache directory and the real file URI is returned. The agent streams the
 * file, or a ZIP when the path is a directory.
 */
export async function downloadWorkDirFile(path: string): Promise<ApiResult<DownloadedWorkDirFile>> {
  const query = `?path=${encodeURIComponent(toWorkDirPath(path))}`;
  // `requestDownload` already does the single refresh-and-retry on 401.
  const attempt = await requestDownload(query, false);
  if (!attempt.ok) return attempt;

  const response = attempt.response;
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return {
      ok: false,
      failure:
        failureFromPayload(safeJson(text), response.status) ??
        apiFailure(downloadFailureCode(response.status), text.trim() !== '' ? text.trim() : `HTTP ${response.status}`, response.status),
    };
  }

  const fileName = fileNameFromDisposition(response.headers.get('Content-Disposition')) ?? lastSegment(path);
  const bytes = new Uint8Array(await response.arrayBuffer());
  try {
    const localUri = await deliverDownload(fileName, bytes);
    return { ok: true, value: { fileName, sizeBytes: bytes.byteLength, localUri } };
  } catch (error) {
    // The bytes arrived but could not be handed to the user — say so.
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }
}

/** The agent's real transfer limits — `GET /api/get_work_dir_files?limits=1`. */
export async function fetchWorkDirLimits(): Promise<ApiResult<WorkDirLimits>> {
  return signedGet<WorkDirLimits>(GET_WORK_DIR_FILES, '?limits=1', (value) => {
    const rec = asRecord(value);
    return rec === null ? null : parseLimits(rec.limits);
  }, false);
}

/* ------------------------------------------------------- GET byte transport */

type DownloadAttempt =
  | { ok: true; response: Response }
  | { ok: false; failure: ApiFailure };

/**
 * GET with proof-of-possession over the **bare** path: the server verifies the
 * signature against `request.path`, without the query string.
 */
async function requestDownload(query: string, isRetry: boolean): Promise<DownloadAttempt> {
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

async function signedGet<T>(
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

function buildUploadBody(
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

async function deliverDownload(fileName: string, bytes: Uint8Array): Promise<string | null> {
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

function lastSegment(path: string): string {
  const parts = toWorkDirPath(path).split('/').filter((segment) => segment !== '');
  return parts.length === 0 ? 'download.bin' : (parts[parts.length - 1] ?? 'download.bin');
}

function fileNameFromDisposition(disposition: string | null): string | null {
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
function downloadFailureCode(status: number): ApiFailure['code'] {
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

function safeJson(text: string): unknown {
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

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export type { ApiFailure };
