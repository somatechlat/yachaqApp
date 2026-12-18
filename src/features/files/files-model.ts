/**
 * Files screen model: view-state vocabulary and the real guard helpers.
 *
 * `FilesRoot` is the single visible root the screen is locked under (the
 * product rule: the agent work dir or one real project folder — never the
 * internal tree); `RootState`/`ListingState`/`DetailState`/`Busy`/`Notice`
 * are the screen's view states; the notice/symlink helpers refuse actions
 * honestly (never a silent clamp). Split out of `FilesScreen.tsx`
 * (`docs/code/features-files.md` §2).
 */
import { type ApiFailure } from '@/api/errors';
import {
  isUnderRoot,
  resolveWorkDirSymlink,
  type WorkDirEntry,
  type WorkDirFileInfo,
  type WorkDirListing,
} from '@/api/files';
import { useLocaleStore } from '@/i18n';
import { translate } from '@/i18n/messages';

export type ListingState =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; listing: WorkDirListing };

/** The single visible root the whole screen is locked under. */
export interface FilesRoot {
  /** Which real root was chosen (see the product decision above). */
  source: 'project' | 'workdir';
  /** File-Browser path of the root folder — every on-screen path is under it. */
  rootPath: string;
  /** Human breadcrumb-home label (the project's name or "Directorio de trabajo"). */
  label: string;
  /** The real server path (the project folder or the `workdir_path` value). */
  detail: string;
}

export type RootState =
  | { kind: 'resolving' }
  | { kind: 'error'; message: string; failure: ApiFailure | null }
  | { kind: 'ready'; root: FilesRoot };

export interface DetailState {
  entry: WorkDirEntry;
  /** Real `file_info` payload, or `null` while loading / on failure. */
  info: WorkDirFileInfo | null;
  loading: boolean;
  failure: ApiFailure | null;
}

export type Busy = 'upload' | 'download' | 'delete' | 'rename' | null;

export interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

export interface CrumbSpec {
  label: string;
  /** Absolute File-Browser path of the crumb (already under the root). */
  target: string;
  active: boolean;
}

/** Stable empty lists so memo dependencies never see a fresh `[]`. */
export const EMPTY_ENTRIES: WorkDirEntry[] = [];
export const EMPTY_SEGMENTS: string[] = [];
export const EMPTY_CRUMBS: CrumbSpec[] = [];

/** Honest guard-refusal texts (never a silent clamp on user actions). */
export function outsideRootNotice(): string {
  return translate(useLocaleStore.getState().locale, 'files.notice.outsideRoot');
}
export function linkOutsideRootNotice(): string {
  return translate(useLocaleStore.getState().locale, 'files.notice.linkOutsideRoot');
}

/** A symlink entry may only be opened when its real target stays under the root. */
export function symlinkInsideRoot(entry: WorkDirEntry, rootPath: string): boolean {
  if (entry.is_symlink !== true) return true;
  const target = resolveWorkDirSymlink(entry);
  return target !== null && isUnderRoot(target, rootPath);
}
