/**
 * Files screen views: header (top bar, search, notice, breadcrumb) and the
 * body state machine (unpaired / resolving / error / loading / empty / list),
 * plus the leaf parts (UploadButton, Breadcrumb, Crumb, scopeLabel).
 *
 * Presentational: every value arrives via props with the same names the
 * screen used, so the JSX is byte-identical to the pre-split screen
 * (`docs/code/features-files.md` §2). Split out of `FilesScreen.tsx`.
 */
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';

import { localizeApiFailure } from '@/api/errors';
import type { WorkDirEntry } from '@/api/files';
import { useLocaleStore, useT } from '@/i18n';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  Icon,
  IconBtn,
  ListRow,
  Pill,
  SearchBar,
  YachaqMark,
  YachaqText,
} from '@/ui';
import {
  type Busy,
  type CrumbSpec,
  type FilesRoot,
  type ListingState,
  type Notice,
  type RootState,
} from './files-model';
import { entrySubtitle, iconForEntry, type DayLabels } from './format';

export interface FilesHeaderProps {
  scopeLine: string | null;
  rootNow: FilesRoot | null;
  busy: Busy;
  handleUpload: () => Promise<void>;
  paired: boolean;
  query: string;
  setQuery: (value: string) => void;
  notice: Notice | null;
  setNotice: (value: Notice | null) => void;
  openWorkDir: () => void;
  crumbs: CrumbSpec[];
  activePath: string | null;
  activeSegments: string[];
  countLabel: string;
  navigateTo: (path: string) => void;
}

export interface FilesBodyProps {
  paired: boolean;
  rootState: RootState;
  listingState: ListingState;
  visible: WorkDirEntry[];
  query: string;
  atRoot: boolean;
  rootNow: FilesRoot | null;
  handleUpload: () => Promise<void>;
  load: (isRefresh: boolean) => Promise<void>;
  refreshing: boolean;
  openEntry: (entry: WorkDirEntry) => void;
  dayLabels: DayLabels;
}

export function FilesHeader({
  scopeLine,
  rootNow,
  busy,
  handleUpload,
  paired,
  query,
  setQuery,
  notice,
  setNotice,
  openWorkDir,
  crumbs,
  activePath,
  activeSegments,
  countLabel,
  navigateTo,
}: FilesHeaderProps) {
  const theme = useTheme();
  const t = useT();
  return (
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
}

export function FilesBody({
  paired,
  rootState,
  listingState,
  visible,
  query,
  atRoot,
  rootNow,
  handleUpload,
  load,
  refreshing,
  openEntry,
  dayLabels,
}: FilesBodyProps) {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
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
  return <>{body}</>;
}

export function scopeLabel(scope: string, t: ReturnType<typeof useT>): string {
  if (scope === 'files:read') return t('files.scope.read');
  if (scope === 'files:write') return t('files.scope.write');
  return scope;
}

/** Labeled upload action (the mock's topbar upload control). */
export function UploadButton({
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
export function Breadcrumb({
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
