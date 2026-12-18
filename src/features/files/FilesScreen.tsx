import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import { apiFailure, localizeApiFailure } from '@/api/errors';
import {
  deleteWorkDirFile,
  downloadWorkDirFile,
  fetchWorkDirFileInfo,
  fetchWorkDirListing,
  fetchWorkDirRoot,
  isUnderRoot,
  projectWorkDirRoot,
  renameWorkDirFile,
  resolveUnderRoot,
  toWorkDirPath,
  uploadWorkDirFiles,
  workDirSegments,
  type WorkDirEntry,
  type WorkDirListing,
  type WorkDirUploadFile,
} from '@/api/files';
import { useLocaleStore, useT } from '@/i18n';
import { useFilesRootStore } from '@/state/files-store';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { Screen } from '@/ui';

import { FileDetail } from './FileDetail';
import {
  type Busy,
  type CrumbSpec,
  type DetailState,
  EMPTY_CRUMBS,
  EMPTY_ENTRIES,
  EMPTY_SEGMENTS,
  type FilesRoot,
  linkOutsideRootNotice,
  type ListingState,
  type Notice,
  outsideRootNotice,
  type RootState,
  symlinkInsideRoot,
} from './files-model';
import { FilesBody, FilesHeader, scopeLabel } from './files-parts';
import { formatBytes, type DayLabels } from './format';
import { pickWorkDirUploadFiles } from './pickUploadFiles';
import { RenameDialog } from './RenameDialog';

/**
 * Files tab — the agent's real work-dir browser (`GET /api/get_work_dir_files`),
 * **locked to one visible root** (product decision): the agent's working
 * directory (the real `workdir_path` setting) or one real project folder
 * (`/a0/usr/projects/<name>`) when the user arrived from Proyectos. The
 * agent's internal `/a0` machinery is never shown and can never be reached:
 * every navigation, download, detail, rename, delete, upload and search path
 * is checked against the root with `resolveUnderRoot` / `isUnderRoot`, and
 * symlinked entries whose targets leave the root cannot be opened. There is
 * no crumb, parent or search above the root — anything more complex belongs to
 * the agent's web UI on the server.
 *
 * Every folder and file shown is a real entry the connected agent reports,
 * exactly as `helpers/file_browser.py` builds it; the count pill is the real
 * number of visible entries. Loading, error, empty and partial-upload states
 * are honest — there is no sample data anywhere.
 *
 * The header/body views and leaf parts live in `files-parts.tsx`; the view
 * states and guard helpers in `files-model.ts`.
 */

export function FilesScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const sessionStatus = useSessionStore((state) => state.status);
  const scopes = useSessionStore((state) => state.scopes);
  const paired = sessionStatus === 'paired';
  const project = useFilesRootStore((state) => state.project);
  const openWorkDir = useFilesRootStore((state) => state.openWorkDir);

  /** Root resolution + the folder on screen. `navPath` is `null` before resolution. */
  const [rootState, setRootState] = useState<RootState>({ kind: 'resolving' });
  const [navPath, setNavPath] = useState<string | null>(null);
  /** Mirrors of the state above so guarded callbacks never see stale values. */
  const rootRef = useRef<FilesRoot | null>(null);
  const navPathRef = useRef<string | null>(null);

  const [listingState, setListingState] = useState<ListingState>({ kind: 'loading' });
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [rename, setRename] = useState<{ entry: WorkDirEntry; error: string | null } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const setNav = useCallback((path: string | null) => {
    navPathRef.current = path;
    setNavPath(path);
  }, []);

  /**
   * Fetch one real listing for a folder under the root and swap it in. The
   * path is clamped to the root here too — a listing outside the visible root
   * is never requested (and `fetchWorkDirListing` itself refuses the empty
   * `/a0` default).
   */
  const fetchInto = useCallback(async (root: FilesRoot, path: string) => {
    const safe = resolveUnderRoot(path, root.rootPath) ?? root.rootPath;
    const result = await fetchWorkDirListing(safe);
    setListingState(
      result.ok
        ? { kind: 'ready', listing: result.value }
        : { kind: 'error', failure: result.failure },
    );
  }, []);

  /**
   * Swap in a fresh tree returned by a mutation (`get_files` re-read). A tree
   * carrying the handler's own `error` is shown as a failure — an unreadable
   * folder must never render as "empty".
   */
  const applyListing = useCallback((fresh: WorkDirListing) => {
    if (fresh.error !== null) {
      setListingState({ kind: 'error', failure: apiFailure('server_error', fresh.error, 200) });
    } else {
      setListingState({ kind: 'ready', listing: fresh });
    }
  }, []);

  /**
   * Resolve the visible root from real data: the project's real folder when
   * one is in use, else the real `workdir_path` setting. On failure the root
   * becomes an honest error state — there is NO fallback to the `/a0` root.
   */
  const resolveRoot = useCallback(async (): Promise<FilesRoot | null> => {
    if (project !== null) {
      const rootPath = projectWorkDirRoot(project.name);
      if (rootPath === null) {
        rootRef.current = null;
        setRootState({
          kind: 'error',
          message: t('files.root.invalidProject'),
          failure: apiFailure('invalid_response', `Project folder name rejected: ${project.name}`),
        });
        return null;
      }
      return {
        source: 'project',
        rootPath,
        label: project.title.trim() !== '' ? project.title : project.name,
        detail: rootPath,
      };
    }

    const result = await fetchWorkDirRoot();
    if (!result.ok) {
      rootRef.current = null;
      setRootState({
        kind: 'error',
        message: t('files.root.workdirError'),
        failure: result.failure,
      });
      return null;
    }
    return {
      source: 'workdir',
      rootPath: result.value.rootPath,
      label: t('files.root.workdirLabel'),
      detail: result.value.workdirPath,
    };
  }, [project, t]);

  /**
   * Full reload: resolve the root (real `workdir_path` or the project folder),
   * verify it lists, and land on it — keeping the folder on screen only while
   * the root itself is unchanged. Runs on mount, on focus, on pull-to-refresh
   * and on retry.
   */
  const load = useCallback(
    async (isRefresh: boolean) => {
      if (isRefresh) setRefreshing(true);
      const previous = rootRef.current;
      const root = await resolveRoot();
      if (root === null) {
        setRefreshing(false);
        return;
      }
      rootRef.current = root;
      setRootState({ kind: 'ready', root });
      if (previous === null || previous.rootPath !== root.rootPath) {
        // The root changed (e.g. project ↔ work dir): nothing on screen may survive.
        setListingState({ kind: 'loading' });
      }
      // Keep the current folder only while it is still under the chosen root.
      const kept = previous !== null && previous.rootPath === root.rootPath ? navPathRef.current : null;
      const target = (kept !== null ? resolveUnderRoot(kept, root.rootPath) : null) ?? root.rootPath;
      setNav(target);
      await fetchInto(root, target);
      setRefreshing(false);
    },
    [fetchInto, resolveRoot, setNav],
  );

  useFocusEffect(
    useCallback(() => {
      if (!paired) return;
      void load(false);
    }, [paired, load]),
  );

  const rootNow = rootState.kind === 'ready' ? rootState.root : null;
  const listing = listingState.kind === 'ready' ? listingState.listing : null;

  /**
   * The folder actually on screen — the agent's own echoed `current_path`,
   * clamped under the root (a stale path can never surface above it).
   */
  const activePath = useMemo(() => {
    if (rootNow === null) return null;
    const candidate = listing !== null ? toWorkDirPath(listing.current_path) : navPath;
    if (candidate === null) return rootNow.rootPath;
    return resolveUnderRoot(candidate, rootNow.rootPath) ?? rootNow.rootPath;
  }, [listing, navPath, rootNow]);

  /** Real entries, defence-in-depth filtered to the visible root. */
  const entries = useMemo(() => {
    if (listing === null || rootNow === null) return EMPTY_ENTRIES;
    return listing.entries.filter((entry) => isUnderRoot(entry.path, rootNow.rootPath));
  }, [listing, rootNow]);

  const dayLabels: DayLabels = {
    today: t('conversations.today'),
    yesterday: t('conversations.yesterday'),
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows =
      needle === '' ? entries : entries.filter((entry) => entry.name.toLowerCase().includes(needle));
    // Folders first, then by name — presentation only, never invented data.
    return [...rows].sort((a, b) => {
      if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
      const left = a.name.toLowerCase();
      const right = b.name.toLowerCase();
      return left < right ? -1 : left > right ? 1 : 0;
    });
  }, [entries, query]);

  /* ------------------------------------------------------------- actions */

  const openDetail = useCallback((entry: WorkDirEntry) => {
    const root = rootRef.current;
    if (root === null) return;
    const safe = resolveUnderRoot(entry.path, root.rootPath);
    if (safe === null) {
      setNotice({ tone: 'error', text: outsideRootNotice() });
      return;
    }
    setNotice(null);
    setDetail({ entry, info: null, loading: true, failure: null });
    void (async () => {
      const result = await fetchWorkDirFileInfo(safe);
      setDetail((current) => {
        if (current === null || current.entry.path !== entry.path) return current;
        return result.ok
          ? { entry, info: result.value, loading: false, failure: null }
          : { entry, info: null, loading: false, failure: result.failure };
      });
    })();
  }, []);

  const openEntry = useCallback(
    (entry: WorkDirEntry) => {
      const root = rootRef.current;
      if (root === null) return;
      const safe = resolveUnderRoot(entry.path, root.rootPath);
      if (safe === null) {
        setNotice({ tone: 'error', text: outsideRootNotice() });
        return;
      }
      if (entry.is_dir) {
        if (!symlinkInsideRoot(entry, root.rootPath)) {
          setNotice({ tone: 'error', text: linkOutsideRootNotice() });
          return;
        }
        setQuery('');
        setNotice(null);
        setListingState({ kind: 'loading' });
        setNav(safe);
        void fetchInto(root, safe);
        return;
      }
      openDetail(entry);
    },
    [fetchInto, openDetail, setNav],
  );

  const navigateTo = useCallback(
    (path: string) => {
      const root = rootRef.current;
      if (root === null) return;
      const safe = resolveUnderRoot(path, root.rootPath);
      if (safe === null) {
        setNotice({ tone: 'error', text: outsideRootNotice() });
        return;
      }
      setQuery('');
      setNotice(null);
      setListingState({ kind: 'loading' });
      setNav(safe);
      void fetchInto(root, safe);
    },
    [fetchInto, setNav],
  );

  const handleDownload = useCallback(
    async (entry: WorkDirEntry) => {
      const root = rootRef.current;
      if (root === null) return;
      const safe = resolveUnderRoot(entry.path, root.rootPath);
      if (safe === null) {
        setNotice({ tone: 'error', text: outsideRootNotice() });
        return;
      }
      if (!symlinkInsideRoot(entry, root.rootPath)) {
        setNotice({ tone: 'error', text: linkOutsideRootNotice() });
        return;
      }
      setBusy('download');
      const result = await downloadWorkDirFile(safe);
      setBusy(null);
      if (!result.ok) {
        setNotice({ tone: 'error', text: localizeApiFailure(result.failure, locale) });
        return;
      }
      setNotice({
        tone: 'ok',
        text: t('files.notice.downloaded')
          .replace('{name}', result.value.fileName)
          .replace('{size}', formatBytes(result.value.sizeBytes)),
      });
    },
    [locale, t],
  );

  const handleDelete = useCallback(
    (entry: WorkDirEntry) => {
      const root = rootRef.current;
      if (root === null || activePath === null) return;
      const safe = resolveUnderRoot(entry.path, root.rootPath);
      const current = resolveUnderRoot(activePath, root.rootPath);
      if (safe === null || current === null) {
        setNotice({ tone: 'error', text: outsideRootNotice() });
        return;
      }
      Alert.alert(t('conversations.delete'), t('files.delete.message').replace('{name}', entry.name), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('conversations.delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy('delete');
              const result = await deleteWorkDirFile(safe, current);
              setBusy(null);
              if (!result.ok) {
                setNotice({ tone: 'error', text: localizeApiFailure(result.failure, locale) });
                return;
              }
              setDetail(null);
              setNotice(null);
              applyListing(result.value);
            })();
          },
        },
      ]);
    },
    [activePath, applyListing, locale, t],
  );

  const handleRename = useCallback((entry: WorkDirEntry) => {
    setNotice(null);
    setRename({ entry, error: null });
  }, []);

  const handleRenameConfirm = useCallback(
    async (newName: string) => {
      const root = rootRef.current;
      const target = rename?.entry;
      if (target === undefined || root === null || activePath === null) return;
      const safe = resolveUnderRoot(target.path, root.rootPath);
      const current = resolveUnderRoot(activePath, root.rootPath);
      if (safe === null || current === null) {
        setRename(null);
        setNotice({ tone: 'error', text: outsideRootNotice() });
        return;
      }
      setBusy('rename');
      const result = await renameWorkDirFile(safe, newName, current);
      setBusy(null);
      if (!result.ok) {
        setRename((open) =>
          open === null ? open : { ...open, error: localizeApiFailure(result.failure, locale) },
        );
        return;
      }
      // The entry's path changed — close the stale detail over the fresh tree.
      setRename(null);
      setDetail(null);
      setNotice(null);
      applyListing(result.value);
    },
    [rename, activePath, applyListing, locale],
  );

  const handleUpload = useCallback(async () => {
    const root = rootRef.current;
    if (root === null || activePath === null) return;
    // Uploads land in the folder currently on screen — always under the root.
    const destination = resolveUnderRoot(activePath, root.rootPath);
    if (destination === null) {
      setNotice({ tone: 'error', text: outsideRootNotice() });
      return;
    }
    let picked: WorkDirUploadFile[] | null = null;
    try {
      picked = await pickWorkDirUploadFiles();
    } catch {
      setNotice({ tone: 'error', text: t('files.upload.readError') });
      return;
    }
    if (picked === null || picked.length === 0) return;

    setBusy('upload');
    const result = await uploadWorkDirFiles(destination, picked);
    setBusy(null);
    if (!result.ok) {
      if (result.failure.status === 413) {
        setNotice({ tone: 'error', text: t('files.upload.tooLarge') });
      } else {
        setNotice({ tone: 'error', text: localizeApiFailure(result.failure, locale) });
      }
      return;
    }

    // The agent re-reads the destination folder — show its fresh tree.
    const value = result.value;
    applyListing(value.data);

    const total = value.successful.length + value.failed.length;
    const names = value.failed.join(', ');
    if (value.error !== null || (value.successful.length === 0 && total > 0)) {
      setNotice({
        tone: 'error',
        text:
          t('files.upload.allFailed') +
          (names === '' ? '' : t('files.upload.notUploaded').replace('{names}', names)),
      });
    } else if (value.failed.length > 0) {
      setNotice({
        tone: 'error',
        text: t('files.upload.partial')
          .replace('{uploaded}', String(value.successful.length))
          .replace('{total}', String(total))
          .replace('{names}', names),
      });
    } else if (value.successful.length === 1) {
      setNotice({
        tone: 'ok',
        text: t('files.upload.one').replace('{names}', value.successful.join(', ')),
      });
    } else {
      setNotice({
        tone: 'ok',
        text: t('files.upload.many')
          .replace('{count}', String(value.successful.length))
          .replace('{names}', value.successful.join(', ')),
      });
    }
  }, [activePath, applyListing, locale, t]);

  /* --------------------------------------------------------------- render */

  const fileScopes = scopes.filter((scope) => scope.startsWith('files:'));
  const scopeLine =
    fileScopes.length === 0
      ? null
      : `${t('device.scopes')}: ${fileScopes.map((scope) => scopeLabel(scope, t)).join(' · ')}`;

  const countLabel = (entries.length === 1 ? t('files.list.countOne') : t('files.list.countMany')).replace(
    '{count}',
    String(entries.length),
  );
  const atRoot = rootNow !== null && activePath !== null && activePath === rootNow.rootPath;

  /** Breadcrumb is root-relative only: there is no crumb above the root. */
  const rootSegments = rootNow !== null ? workDirSegments(rootNow.rootPath) : EMPTY_SEGMENTS;
  const activeSegments =
    activePath !== null ? workDirSegments(activePath).slice(rootSegments.length) : EMPTY_SEGMENTS;
  const crumbs: CrumbSpec[] =
    rootNow === null
      ? EMPTY_CRUMBS
      : activeSegments.map((segment, index) => ({
          label: segment.toUpperCase(),
          target: `/${[...rootSegments, ...activeSegments.slice(0, index + 1)].join('/')}`,
          active: index === activeSegments.length - 1,
        }));

  const header = (
    <FilesHeader
      scopeLine={scopeLine}
      rootNow={rootNow}
      busy={busy}
      handleUpload={handleUpload}
      paired={paired}
      query={query}
      setQuery={setQuery}
      notice={notice}
      setNotice={setNotice}
      openWorkDir={openWorkDir}
      crumbs={crumbs}
      activePath={activePath}
      activeSegments={activeSegments}
      countLabel={countLabel}
      navigateTo={navigateTo}
    />
  );

  const body = (
    <FilesBody
      paired={paired}
      rootState={rootState}
      listingState={listingState}
      visible={visible}
      query={query}
      atRoot={atRoot}
      rootNow={rootNow}
      handleUpload={handleUpload}
      load={load}
      refreshing={refreshing}
      openEntry={openEntry}
      dayLabels={dayLabels}
    />
  );

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1 }}>
        <View
          style={{
            flex: 1,
            paddingHorizontal: theme.rem * 1.05,
            paddingBottom: theme.space.gutter,
            gap: theme.rem * 0.85,
          }}
        >
          {detail !== null ? (
            <FileDetail
              entry={detail.entry}
              info={detail.info}
              loading={detail.loading}
              failure={detail.failure}
              busy={busy === 'download' || busy === 'delete' || busy === 'rename' ? busy : null}
              onBack={() => setDetail(null)}
              onRetry={() => openDetail(detail.entry)}
              onDownload={() => void handleDownload(detail.entry)}
              onRename={() => handleRename(detail.entry)}
              onDelete={() => handleDelete(detail.entry)}
            />
          ) : (
            <>
              {header}
              {body}
            </>
          )}
        </View>
        {rename !== null ? (
          <RenameDialog
            currentName={rename.entry.name}
            busy={busy === 'rename'}
            error={rename.error}
            onCancel={() => setRename(null)}
            onConfirm={(newName) => void handleRenameConfirm(newName)}
          />
        ) : null}
      </View>
    </Screen>
  );
}
