import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, View } from 'react-native';

import { apiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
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
  resolveWorkDirSymlink,
  toWorkDirPath,
  uploadWorkDirFiles,
  workDirSegments,
  type WorkDirEntry,
  type WorkDirFileInfo,
  type WorkDirListing,
  type WorkDirUploadFile,
} from '@/api/files';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useFilesRootStore } from '@/state/files-store';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  YachaqMark,
  Button,
  Card,
  EmptyState,
  Icon,
  IconBtn,
  ListRow,
  Pill,
  Screen,
  SearchBar,
  YachaqText,
} from '@/ui';

import { FileDetail } from './FileDetail';
import { entrySubtitle, formatBytes, iconForEntry, type DayLabels } from './format';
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
 */

type ListingState =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; listing: WorkDirListing };

/** The single visible root the whole screen is locked under. */
interface FilesRoot {
  /** Which real root was chosen (see the product decision above). */
  source: 'project' | 'workdir';
  /** File-Browser path of the root folder — every on-screen path is under it. */
  rootPath: string;
  /** Human breadcrumb-home label (the project's name or "Directorio de trabajo"). */
  label: string;
  /** The real server path (the project folder or the `workdir_path` value). */
  detail: string;
}

type RootState =
  | { kind: 'resolving' }
  | { kind: 'error'; message: string; failure: ApiFailure | null }
  | { kind: 'ready'; root: FilesRoot };

interface DetailState {
  entry: WorkDirEntry;
  /** Real `file_info` payload, or `null` while loading / on failure. */
  info: WorkDirFileInfo | null;
  loading: boolean;
  failure: ApiFailure | null;
}

type Busy = 'upload' | 'download' | 'delete' | 'rename' | null;

interface Notice {
  tone: 'ok' | 'error';
  text: string;
}

interface CrumbSpec {
  label: string;
  /** Absolute File-Browser path of the crumb (already under the root). */
  target: string;
  active: boolean;
}

/** Stable empty lists so memo dependencies never see a fresh `[]`. */
const EMPTY_ENTRIES: WorkDirEntry[] = [];
const EMPTY_SEGMENTS: string[] = [];
const EMPTY_CRUMBS: CrumbSpec[] = [];

/** Honest guard-refusal texts (never a silent clamp on user actions). */
function outsideRootNotice(): string {
  return translate(useLocaleStore.getState().locale, 'files.notice.outsideRoot');
}
function linkOutsideRootNotice(): string {
  return translate(useLocaleStore.getState().locale, 'files.notice.linkOutsideRoot');
}

/** A symlink entry may only be opened when its real target stays under the root. */
function symlinkInsideRoot(entry: WorkDirEntry, rootPath: string): boolean {
  if (entry.is_symlink !== true) return true;
  const target = resolveWorkDirSymlink(entry);
  return target !== null && isUnderRoot(target, rootPath);
}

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
    <View style={{ gap: theme.rem * 0.8 }}>
      {/* Top bar (mock `.topbar`): brand glyph + title + the real upload action. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          paddingTop: theme.rem * 0.55,
        }}
      >
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.card,
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
          }}
        >
          <YachaqMark size={22} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
            {t('files.hero')}
          </YachaqText>
          {scopeLine !== null ? (
            <YachaqText role="code" muted size={theme.rem * 0.62} numberOfLines={1}>
              {scopeLine}
            </YachaqText>
          ) : null}
        </View>
        {rootNow !== null ? (
          <UploadButton label={t('files.upload.button')} busy={busy === 'upload'} onPress={() => void handleUpload()} />
        ) : null}
      </View>

      {paired ? (
        <SearchBar value={query} onChangeText={setQuery} placeholder={t('files.search.placeholder')} />
      ) : null}

      {notice !== null ? (
        <Card
          inset
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.rem * 0.5,
            paddingVertical: theme.rem * 0.75,
          }}
        >
          <YachaqText
            role="body"
            size={theme.rem * 0.88}
            accent={notice.tone === 'error'}
            style={{ flex: 1 }}
          >
            {notice.text}
          </YachaqText>
          <IconBtn name="close" accessibilityLabel={t('common.close')} onPress={() => setNotice(null)} />
        </Card>
      ) : null}

      {paired && rootNow !== null && activePath !== null ? (
        <>
          {rootNow.source === 'project' ? (
            <Pressable
              onPress={openWorkDir}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t('files.allFiles')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.35, alignSelf: 'flex-start' }}
            >
              <Icon name="back" size={15} color={theme.colors.brand} />
              <YachaqText role="body" weight={700} size={theme.rem * 0.88} color={theme.colors.brand}>
                {t('files.allFiles')}
              </YachaqText>
            </Pressable>
          ) : null}
          <Breadcrumb
            homeLabel={rootNow.label}
            homeActive={activeSegments.length === 0}
            crumbs={crumbs}
            countLabel={countLabel}
            onNavigate={navigateTo}
            onHome={() => navigateTo(rootNow.rootPath)}
          />
          {/* The root's real server path — grounding the lock in real data. */}
          <YachaqText role="code" muted size={theme.rem * 0.62} numberOfLines={1}>
            {rootNow.detail}
          </YachaqText>
        </>
      ) : null}
    </View>
  );

  let body: ReactNode;
  if (!paired) {
    body = (
      <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
        <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
        <YachaqText muted>{t('chat.not_paired.lead')}</YachaqText>
        <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
      </Card>
    );
  } else if (rootState.kind === 'resolving') {
    body = (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.rem * 0.6,
          paddingVertical: theme.space.gutter * 1.5,
        }}
      >
        <ActivityIndicator color={theme.colors.brand} />
        <YachaqText muted>{t('common.loading')}</YachaqText>
      </View>
    );
  } else if (rootState.kind === 'error') {
    body = (
      <EmptyState
        icon="files"
        title={rootState.message}
        {...(rootState.failure !== null ? { body: localizeApiFailure(rootState.failure, locale) } : null)}
        action={{ label: t('common.retry'), onPress: () => void load(false) }}
      />
    );
  } else if (listingState.kind === 'loading') {
    body = (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.rem * 0.6,
          paddingVertical: theme.space.gutter * 1.5,
        }}
      >
        <ActivityIndicator color={theme.colors.brand} />
        <YachaqText muted>{t('common.loading')}</YachaqText>
      </View>
    );
  } else if (listingState.kind === 'error') {
    body = (
      <EmptyState
        icon="files"
        title={localizeApiFailure(listingState.failure, locale)}
        action={{ label: t('common.retry'), onPress: () => void load(false) }}
      />
    );
  } else if (visible.length === 0) {
    body =
      query.trim() !== '' ? (
        <EmptyState
          icon="search"
          title={t('files.empty.noMatches')}
          body={t('files.empty.noMatchesBody').replace('{query}', query.trim())}
        />
      ) : (
        <EmptyState
          icon="files"
          title={
            atRoot
              ? rootNow?.source === 'project'
                ? t('files.empty.projectRoot')
                : t('files.empty.workdirRoot')
              : t('files.empty.folder')
          }
          body={
            atRoot
              ? t('files.empty.rootBody')
              : t('files.empty.folderBody')
          }
          action={{ label: t('files.upload.action'), onPress: () => void handleUpload() }}
        />
      );
  } else {
    body = (
      <View
        style={{
          flex: 1,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.card,
          overflow: 'hidden',
        }}
      >
        <FlatList
          data={visible}
          keyExtractor={(item) => item.path}
          renderItem={({ item, index }) => (
            <ListRow
              icon={iconForEntry(item)}
              title={item.name}
              subtitle={entrySubtitle(item, dayLabels)}
              chevron={item.is_dir}
              divider={index !== visible.length - 1}
              onPress={() => openEntry(item)}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void load(true)}
              tintColor={theme.colors.brand}
            />
          }
          showsVerticalScrollIndicator={false}
        />
      </View>
    );
  }

  return (
    <Screen scroll={false} bottomInset={false}>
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

function scopeLabel(scope: string, t: ReturnType<typeof useT>): string {
  if (scope === 'files:read') return t('files.scope.read');
  if (scope === 'files:write') return t('files.scope.write');
  return scope;
}

/** Labeled upload action (the mock's topbar upload control). */
function UploadButton({
  label,
  busy,
  onPress,
}: {
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.4,
        height: 38,
        paddingHorizontal: theme.rem * 0.9,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: pressed ? theme.colors.brand : theme.colors.border,
        backgroundColor: pressed ? theme.colors.brandSoft : theme.colors.card,
        opacity: busy ? 0.5 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme.colors.brand} />
      ) : (
        <Icon name="export" size={18} color={theme.colors.brand} />
      )}
      <YachaqText role="body" weight={700} size={theme.rem * 0.92}>
        {label}
      </YachaqText>
    </Pressable>
  );
}

/**
 * Breadcrumb locked under the visible root: the home crumb IS the root (the
 * project's name or "Directorio de trabajo"), segments are root-relative only
 * and every crumb navigates a real path that is already known to be under the
 * root. Plus the real entry-count pill.
 */
function Breadcrumb({
  homeLabel,
  homeActive,
  crumbs,
  countLabel,
  onNavigate,
  onHome,
}: {
  homeLabel: string;
  homeActive: boolean;
  crumbs: CrumbSpec[];
  countLabel: string;
  onNavigate: (path: string) => void;
  onHome: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.rem * 0.3 }}>
      <Crumb label={homeLabel.toUpperCase()} active={homeActive} onPress={onHome} />
      {crumbs.map((crumb) => (
        <View key={crumb.target} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.3 }}>
          <YachaqText role="code" muted size={theme.rem * 0.66}>
            {'/'}
          </YachaqText>
          <Crumb label={crumb.label} active={crumb.active} onPress={() => onNavigate(crumb.target)} />
        </View>
      ))}
      <View style={{ flex: 1 }} />
      <Pill label={countLabel} variant="outline" />
    </View>
  );
}

function Crumb({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <YachaqText
        role="code"
        size={theme.rem * 0.66}
        letterSpacing={0.8}
        weight={active ? 700 : 400}
        color={active ? theme.colors.brand : theme.colors.subtle}
        numberOfLines={1}
        style={{ maxWidth: theme.rem * 12 }}
      >
        {label}
      </YachaqText>
    </Pressable>
  );
}
