import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { apiFailure, localizeApiFailure } from '@/api/errors';
import {
  SEARCH_RESULT_LIMIT,
  type KnowledgeMemory,
  type MemorySearchSnapshot,
} from '@/api/knowledge';
import { useLocaleStore, useT } from '@/i18n';
import type { Translate } from '@/i18n/messages';
import { useKnowledgeStore } from '@/state/knowledge-store';
import { useTheme } from '@/theme';
import {
  AppBar,
  YachaqMark,
  Button,
  Card,
  EmptyState,
  Field,
  IconBtn,
  IconTile,
  ListRow,
  Screen,
  SearchBar,
  Segment,
  YachaqText,
} from '@/ui';
import { pickImportFiles } from './pick-import-files';

/**
 * Conocimiento (design gallery screen "7.1 Conocimiento"), backed entirely by
 * the paired agent's live `_memory` plugin.
 *
 * Nothing here is invented: the collections listed are the real knowledge
 * source files the agent indexed (grouped from `memory_dashboard` rows), the
 * counts are the agent's own `total_count` / `total_db_count`, and the path,
 * import and re-index results come verbatim from `knowledge_path_get`,
 * `import_knowledge` and `knowledge_reindex`. Where the agent exposes no data
 * — a knowledge "backup" history, a sync timestamp — the screen says so
 * instead of fabricating gallery placeholder copy.
 */

export function KnowledgeScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const {
    subdirs,
    activeSubdir,
    snapshot,
    knowledgePath,
    pathFailure,
    contextId,
    status,
    failure,
    searching,
    busyAction,
    actionFailure,
    actionMessage,
    actionDetail,
    load,
    reload,
    search,
    selectSubdir,
    reindex,
    importFiles,
    failAction,
    clearActionFeedback,
  } = useKnowledgeStore();

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const skipFirstSearch = useRef(true);

  useEffect(() => {
    void load();
  }, [load]);

  // Debounced real searches as the user types. The first run is skipped: the
  // initial `load()` already searched the empty query.
  useEffect(() => {
    if (skipFirstSearch.current) {
      skipFirstSearch.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void search(query);
    }, 400);
    return () => clearTimeout(timer);
  }, [query, search]);

  const openImport = () => {
    void (async () => {
      try {
        const files = await pickImportFiles();
        if (files === null || files.length === 0) return;
        await importFiles(files);
      } catch (error) {
        failAction(
          apiFailure('unknown', error instanceof Error ? error.message : String(error)),
        );
      }
    })();
  };

  const collections = useMemo(() => groupCollections(snapshot, t), [snapshot, t]);
  const countMode = useMemo(() => {
    if (query.trim() !== '') return 'filtered' as const;
    if (snapshot !== null && snapshot.memories.length >= SEARCH_RESULT_LIMIT) {
      return 'capped' as const;
    }
    return 'total' as const;
  }, [query, snapshot]);

  const scopeOptions = useMemo(() => {
    const values =
      activeSubdir === '' || subdirs.includes(activeSubdir)
        ? [...subdirs]
        : [activeSubdir, ...subdirs];
    return values.map((value) => ({ value, label: value }));
  }, [subdirs, activeSubdir]);

  return (
    <Screen scroll={false}>
      <AppBar
        left={
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              borderWidth: theme.space.hairline,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <YachaqMark size={22} />
          </View>
        }
        title={t('knowledge.eyebrow')}
        right={
          <IconBtn
            name="add"
            accessibilityLabel={t('knowledge.import')}
            color={theme.colors.onBrand}
            onPress={openImport}
            style={{ backgroundColor: theme.colors.brand, borderColor: theme.colors.brand }}
          />
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.space.gutter,
          gap: theme.rem * 1.1,
          paddingBottom: theme.rem * 2.2,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
            tintColor={theme.colors.brand}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero — the kick and headline of the gallery's `.hero`, with the
            agent's real index counts in the lead line. */}
        <Card style={{ gap: theme.rem * 0.45 }}>
          <YachaqText role="eyebrow" size={8.5} tracking={0.16} accent>
            {t('knowledge.hero')}
          </YachaqText>
          <YachaqText role="display" size={theme.rem * 1.4} numberOfLines={1}>
            {snapshot !== null ? collectionsCountLabel(collections.length, t) : t('knowledge.collections')}
          </YachaqText>
          <YachaqText role="body" muted size={theme.rem * 0.85}>
            {snapshot !== null ? countsLabel(snapshot, t) : t('knowledge.lead')}
          </YachaqText>
        </Card>

        {status === 'loading' && snapshot === null ? (
          <View style={{ paddingVertical: theme.space.gutter * 3, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.brand} />
            <YachaqText role="body" muted style={{ marginTop: theme.space.gutter }}>
              {t('common.loading')}
            </YachaqText>
          </View>
        ) : null}

        {status === 'error' && failure !== null ? (
          <Card style={{ gap: theme.space.gutter * 0.7 }}>
            <YachaqText role="card" weight={700}>
              {t('knowledge.load_error')}
            </YachaqText>
            <YachaqText role="body" muted>
              {localizeApiFailure(failure, locale)}
            </YachaqText>
            <Button label={t('common.retry')} variant="primary" onPress={() => void reload()} />
          </Card>
        ) : null}

        {status === 'ready' ? (
          <>
            {scopeOptions.length > 1 ? (
              <Segment
                options={scopeOptions}
                value={activeSubdir}
                onChange={(value) => void selectSubdir(value)}
                accessibilityLabel={t('memory.scope.label')}
              />
            ) : null}

            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder={t('knowledge.search')}
            />

            <YachaqText role="eyebrow" size={8.5} tracking={0.15} muted>
              {t('knowledge.collections')}
            </YachaqText>

            {searching && collections.length === 0 ? (
              <View style={{ paddingVertical: theme.space.gutter, alignItems: 'center' }}>
                <ActivityIndicator color={theme.colors.brand} />
              </View>
            ) : null}

            {collections.length > 0 ? (
              <View
                style={{
                  borderWidth: theme.space.hairline,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.card,
                  backgroundColor: theme.colors.card,
                  overflow: 'hidden',
                }}
              >
                {collections.map((row, index) => (
                  <ListRow
                    key={row.key}
                    icon="knowledge"
                    title={row.title}
                    subtitle={collectionSubtitle(row, countMode, t)}
                    divider={index < collections.length - 1}
                  />
                ))}
              </View>
            ) : !searching ? (
              query.trim() !== '' ? (
                <EmptyState
                  icon="search"
                  title={t('common.no_results')}
                  body={t('common.search.empty.body')}
                />
              ) : (
                <EmptyState
                  icon="knowledge"
                  title={t('knowledge.empty.title')}
                  body={t('knowledge.empty.body')}
                  action={{ label: t('knowledge.import'), onPress: openImport }}
                />
              )
            ) : null}

            {/* Ruta — the agent's real knowledge folder for this context. */}
            <Card style={{ gap: theme.rem * 0.45 }}>
              {knowledgePath !== null ? (
                <Field label={t('knowledge.path')} value={knowledgePath} mono />
              ) : (
                <>
                  <YachaqText role="label" muted>
                    {t('knowledge.path')}
                  </YachaqText>
                  <YachaqText role="body" muted>
                    {pathFailure !== null
                      ? `${t('knowledge.path_error')} ${localizeApiFailure(pathFailure, locale)}`
                      : t('knowledge.no_context')}
                  </YachaqText>
                </>
              )}
            </Card>

            <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
              <Button
                label={t('knowledge.import')}
                variant="primary"
                busy={busyAction === 'import'}
                disabled={busyAction !== null || contextId === null}
                onPress={openImport}
                style={{ flex: 1 }}
              />
              <Button
                label={t('knowledge.reindex')}
                variant="ghost"
                busy={busyAction === 'reindex'}
                disabled={busyAction !== null || contextId === null}
                onPress={() => void reindex()}
                style={{ flex: 1 }}
              />
            </View>

            {contextId === null ? (
              <YachaqText role="code" muted size={theme.rem * 0.72}>
                {t('knowledge.needs_context')}
              </YachaqText>
            ) : null}

            {actionMessage !== null ? (
              <Card inset style={{ gap: theme.rem * 0.6 }}>
                <YachaqText role="body">{actionMessage}</YachaqText>
                {/* The agent's own verbatim answer (real file names etc.) is
                    kept as the small secondary line under the human headline. */}
                {actionDetail !== null && actionDetail !== '' ? (
                  <YachaqText role="code" muted size={theme.rem * 0.7}>
                    {actionDetail}
                  </YachaqText>
                ) : null}
                <Button
                  label={t('common.close')}
                  variant="ghost"
                  onPress={clearActionFeedback}
                />
              </Card>
            ) : null}

            {actionFailure !== null ? (
              <Card inset style={{ gap: theme.rem * 0.6 }}>
                <YachaqText role="body" muted>
                  {`${t('knowledge.action_error')} ${localizeApiFailure(actionFailure, locale)}`}
                </YachaqText>
                <Button
                  label={t('common.close')}
                  variant="ghost"
                  onPress={clearActionFeedback}
                />
              </Card>
            ) : null}

            {/* Backup de conocimiento — the `_memory` plugin exposes no backup
                history, so this is an honest info state, not gallery copy. */}
            <Card style={{ gap: theme.rem * 0.55 }}>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.6 }}
              >
                <IconTile name="data" size={32} />
                <YachaqText
                  role="body"
                  weight={600}
                  size={theme.rem * 0.95}
                  style={{ flexShrink: 1 }}
                >
                  {t('knowledge.backup')}
                </YachaqText>
              </View>
              <YachaqText role="body" muted size={theme.rem * 0.84}>
                {t('knowledge.backup.body')}
              </YachaqText>
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/* ------------------------------------------------------------- real groupings */

/** One real knowledge source file, grouped from the agent's knowledge rows. */
interface CollectionRow {
  /** Group key — the real `source_file` (falling back to path / id). */
  key: string;
  title: string;
  /** Real file extension from the agent (`file_type`), e.g. `pdf`. */
  fileType: string;
  /** How many of the file's index fragments the agent returned. */
  chunkCount: number;
}

/** Group real `knowledge_source` rows by their real source file. */
function groupCollections(snapshot: MemorySearchSnapshot | null, t: Translate): CollectionRow[] {
  const byKey = new Map<string, CollectionRow>();
  for (const item of snapshot?.memories ?? []) {
    if (!item.knowledgeSource) continue;
    const key = sourceKey(item);
    const existing = byKey.get(key);
    if (existing !== undefined) {
      existing.chunkCount += 1;
      if (existing.fileType === '') existing.fileType = item.fileType;
    } else {
      byKey.set(key, {
        key,
        title: sourceTitle(item, t),
        fileType: item.fileType,
        chunkCount: 1,
      });
    }
  }
  return [...byKey.values()].sort(
    (a, b) => b.chunkCount - a.chunkCount || a.title.localeCompare(b.title, 'es'),
  );
}

function sourceKey(item: KnowledgeMemory): string {
  return item.sourceFile !== '' ? item.sourceFile : item.sourcePath !== '' ? item.sourcePath : item.id;
}

/**
 * Honest human title for a real knowledge source row: its real source file,
 * else its real path. When the agent reports neither there is no human label
 * to show, so the title is the generic "Documento sin nombre" — the raw record
 * id is never rendered as a title (it stays the internal grouping key only).
 */
function sourceTitle(item: KnowledgeMemory, t: Translate): string {
  return item.sourceFile !== '' ? item.sourceFile : item.sourcePath !== '' ? item.sourcePath : t('knowledge.unnamed');
}

type CountMode = 'total' | 'filtered' | 'capped';

/**
 * Row count label. The fragment count is exact while the whole scope is
 * loaded; with an active query it counts matches, and when the agent hit the
 * row window the count is a floor ("12+").
 */
function collectionSubtitle(row: CollectionRow, mode: CountMode, t: Translate): string {
  const count =
    mode === 'filtered'
      ? t('knowledge.count.matches').replace('{count}', String(row.chunkCount))
      : mode === 'capped'
        ? t('knowledge.count.chunks_capped').replace('{count}', String(row.chunkCount))
        : t('knowledge.count.chunks').replace('{count}', String(row.chunkCount));
  return row.fileType === '' ? count : `${count} · ${row.fileType.toUpperCase()}`;
}

/** Gallery headline "4 colecciones" with the real number of collection rows. */
function collectionsCountLabel(count: number, t: Translate): string {
  return count === 1
    ? t('knowledge.count.collections_one')
    : t('knowledge.count.collections_many').replace('{count}', String(count));
}

/**
 * The hero lead uses the agent's real counters: `total_count` (rows in this
 * view) against `total_db_count` (everything indexed in this scope).
 */
function countsLabel(snapshot: MemorySearchSnapshot, t: Translate): string {
  const indexed = snapshot.totalDbCount;
  const items = t('knowledge.items');
  if (indexed !== null && indexed !== snapshot.totalCount) {
    return t('knowledge.count.indexed_of')
      .replace('{count}', String(snapshot.totalCount))
      .replace('{items}', items)
      .replace('{indexed}', String(indexed));
  }
  return t('knowledge.count.indexed')
    .replace('{count}', String(snapshot.totalCount))
    .replace('{items}', items);
}
