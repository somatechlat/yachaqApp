import { bytesToHex } from '@/auth/encoding';
import { randomBytes } from '@/auth/hash';

import { fetchAgentSettings } from './agent';
import { apiRequest, type ApiResult } from './client';
import { apiFailure, failureFromPayload, type ApiFailure } from './errors';
import {
  asRecord,
  asString,
  fromMutation,
  normalizeWorkDirPath,
  parseFileInfo,
  parseLimits,
  parseListingResponse,
  parseMutation,
  parseUploadResult,
  toWorkDirPath,
  workDirRootFromSetting,
  type DownloadedWorkDirFile,
  type UploadWorkDirFilesResult,
  type WorkDirFileInfo,
  type WorkDirLimits,
  type WorkDirListing,
  type WorkDirMutation,
  type WorkDirRootSetting,
  type WorkDirUploadFile,
} from './files-core';
import {
  buildUploadBody,
  DELETE_WORK_DIR_FILE,
  deliverDownload,
  describeError,
  downloadFailureCode,
  FILE_INFO,
  fileNameFromDisposition,
  GET_WORK_DIR_FILES,
  lastSegment,
  multipartRequest,
  RENAME_WORK_DIR_FILE,
  requestDownload,
  safeJson,
  signedGet,
  UPLOAD_WORK_DIR_FILES,
} from './files-transport';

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
 *
 * The pure data core lives in `files-core.ts` and the signed transport in
 * `files-transport.ts`; this module keeps the public calls and re-exports
 * the core so every `@/api/files` import stays exactly as it was.
 */

export * from './files-core';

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

export type { ApiFailure };
