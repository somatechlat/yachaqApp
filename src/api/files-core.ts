/**
 * The agent's File Browser data core: the wire shapes (`WorkDirEntry`,
 * `WorkDirListing`, `WorkDirFileInfo`, …), the runtime parsing that turns
 * the agent's own JSON into them, and the pure path model the Files screen
 * locks itself under (one visible root — never the internal `/a0` tree):
 * `normalizeWorkDirPath` / `isUnderRoot` / `resolveUnderRoot` /
 * `resolveWorkDirSymlink` refuse every escape honestly.
 *
 * Pure data shaping and path math — no I/O here. The signed transport lives
 * in `files-transport.ts`, the public calls in `files.ts`. Split out of
 * `api/files.ts` (`docs/code/api.md`) under the 650-line rule.
 */
import type { ApiResult } from './client';
import { apiFailure } from './errors';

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

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const row of value) {
    if (typeof row === 'string') out.push(row);
  }
  return out;
}

const ENTRY_TYPES: readonly WorkDirEntryType[] = ['folder', 'image', 'code', 'document', 'unknown'];

export function parseEntry(value: unknown): WorkDirEntry | null {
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

export function parseListing(value: unknown): WorkDirListing | null {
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

export function parseLimits(value: unknown): WorkDirLimits | null {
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

export function parseListingResponse(value: unknown): WorkDirListing | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  return parseListing(rec.data);
}

export function parseFileInfo(value: unknown): WorkDirFileInfo | null {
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

export function parseUploadResult(value: unknown): UploadWorkDirFilesResult | null {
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
export type WorkDirMutation = { ok: true; data: WorkDirListing } | { ok: false; serverError: string };

export function parseMutation(value: unknown): WorkDirMutation | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const data = parseListing(rec.data);
  if (data !== null) return { ok: true, data };
  const serverError = asString(rec.error);
  if (serverError !== '') return { ok: false, serverError };
  return null;
}

export function fromMutation(result: ApiResult<WorkDirMutation>): ApiResult<WorkDirListing> {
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

