import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { describeApiFailure, localizeApiFailure } from '@/api/errors';
import { MEMORY_SEARCH_LIMIT, type MemoryRecord, type MemorySearchSnapshot } from '@/api/memory';
import { useLocaleStore, useT } from '@/i18n';
import { useMemoryStore } from '@/state/memory-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  NavHeader,
  Screen,
  SearchBar,
  Segment,
  YachaqText,
} from '@/ui';
import { MemoryRow } from './MemoryRow';

/**
 * Memoria (memory manager): browse, search, edit, delete and create the paired
 * agent's real memories, backed entirely by the live `_memory` plugin
 * (`memory_dashboard`) — the same handler the web memory panel calls.
 *
 * Nothing here is invented: every row is the agent's real `content_full` with
 * its real `area` / `timestamp` / `tags` / `source_file`, the counts are the
 * agent's own `total_count` / `total_db_count`, and every mutation's visible
 * result is the agent's own answer followed by a re-read of its state. Where
 * the agent reports nothing, the screen says so instead of fabricating rows.
 */

export function MemoryScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const {
    subdirs,
    activeSubdir,
    snapshot,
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
    createMemory,
    saveMemory,
    deleteMemory,
    bulkDelete,
    clearActionFeedback,
  } = useMemoryStore();

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState('');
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

  const rows = useMemo(() => snapshot?.memories ?? [], [snapshot]);

  const scopeOptions = useMemo(() => {
    const values =
      activeSubdir === '' || subdirs.includes(activeSubdir)
        ? [...subdirs]
        : [activeSubdir, ...subdirs];
    return values.map((value) => ({ value, label: value }));
  }, [subdirs, activeSubdir]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
  };

  const toggleSelected = (memoryId: string) => {
    setSelectedIds((current) =>
      current.includes(memoryId)
        ? current.filter((id) => id !== memoryId)
        : [...current, memoryId],
    );
  };

  const submitAdd = () => {
    void (async () => {
      const ok = await createMemory(addDraft);
      if (ok) {
        setAdding(false);
        setAddDraft('');
      }
    })();
  };

  const submitEdit = (memory: MemoryRecord, content: string) => {
    void (async () => {
      const ok = await saveMemory(memory, content);
      if (ok) setEditingId(null);
    })();
  };

  const confirmDelete = (memory: MemoryRecord) => {
    Alert.alert(
      'Eliminar recuerdo',
      '¿Seguro que quieres eliminar este recuerdo? Esta acción no se puede deshacer.',
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const ok = await deleteMemory(memory.id);
              if (ok) {
                if (expandedId === memory.id) setExpandedId(null);
                if (editingId === memory.id) setEditingId(null);
                setSelectedIds((current) => current.filter((id) => id !== memory.id));
              }
            })();
          },
        },
      ],
    );
  };

  const confirmBulkDelete = () => {
    const count = selectedIds.length;
    if (count === 0) return;
    Alert.alert(
      'Eliminar recuerdos',
      `¿Seguro que quieres eliminar ${count === 1 ? 'este recuerdo' : `estos ${count} recuerdos`}? Esta acción no se puede deshacer.`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const ok = await bulkDelete(selectedIds);
              if (ok) {
                exitSelectMode();
                setExpandedId(null);
                setEditingId(null);
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <Screen scroll={false}>
      <NavHeader title="Memoria" />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.space.gutter,
          gap: theme.rem * 1.1,
          paddingBottom: theme.rem * 2.2,
        }}
        keyboardShouldPersistTaps="handled"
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
      >
        {/* Hero — the gallery's hero language, with the agent's real index
            counts in the count line. */}
        <Card style={{ gap: theme.rem * 0.45 }}>
          <YachaqText role="eyebrow" size={8.5} tracking={0.16} accent>
            Memoria
          </YachaqText>
          <YachaqText role="display" size={theme.rem * 1.4}>
            Lo que tu agente recuerda
          </YachaqText>
          <YachaqText role="body" muted size={theme.rem * 0.85}>
            Recuerdos guardados por tu agente en tus conversaciones, y conocimiento importado que
            usa al responder.
          </YachaqText>
          {snapshot !== null ? (
            <YachaqText role="label" accent weight={700} style={{ marginTop: theme.rem * 0.25 }}>
              {countLine(snapshot, query)}
            </YachaqText>
          ) : null}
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
              No se pudo cargar la memoria del agente.
            </YachaqText>
            <YachaqText role="body" muted>
              {localizeApiFailure(failure, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {describeApiFailure(failure)}
            </YachaqText>
            <Button label={t('common.retry')} variant="primary" onPress={() => void reload()} />
          </Card>
        ) : null}

        {status === 'ready' ? (
          <>
            <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
              {!adding ? (
                <Button
                  label="Agregar recuerdo"
                  variant="primary"
                  disabled={busyAction !== null}
                  onPress={() => setAdding(true)}
                  style={{ flex: 1 }}
                />
              ) : null}
              <Button
                label={selectMode ? 'Cancelar selección' : 'Seleccionar'}
                variant="ghost"
                disabled={busyAction !== null}
                onPress={() => {
                  if (selectMode) {
                    exitSelectMode();
                  } else {
                    setSelectMode(true);
                    setExpandedId(null);
                    setEditingId(null);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>

            {scopeOptions.length > 1 ? (
              <Segment
                options={scopeOptions}
                value={activeSubdir}
                onChange={(value) => {
                  setExpandedId(null);
                  setEditingId(null);
                  void selectSubdir(value);
                }}
                accessibilityLabel="Alcance de memoria"
              />
            ) : null}

            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar en la memoria"
            />

            {adding ? (
              <Card style={{ gap: theme.rem * 0.6 }}>
                <YachaqText role="eyebrow" size={8.5} tracking={0.15} muted>
                  Nuevo recuerdo
                </YachaqText>
                <TextInput
                  value={addDraft}
                  onChangeText={setAddDraft}
                  multiline
                  autoFocus
                  accessibilityLabel="Contenido del nuevo recuerdo"
                  placeholder="Escribe el recuerdo que quieres guardar…"
                  placeholderTextColor={theme.colors.muted}
                  style={{
                    minHeight: theme.rem * 6,
                    textAlignVertical: 'top',
                    color: theme.colors.text,
                    fontSize: theme.rem * 0.92,
                    lineHeight: theme.rem * 1.35,
                    backgroundColor: theme.colors.input,
                    borderWidth: theme.space.hairline,
                    borderColor: theme.colors.brandLine,
                    borderRadius: theme.rem * 0.7,
                    padding: theme.rem * 0.8,
                  }}
                />
                <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
                  <Button
                    label="Guardar"
                    variant="primary"
                    busy={busyAction === 'save'}
                    disabled={busyAction !== null || addDraft.trim() === ''}
                    onPress={submitAdd}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="ghost"
                    disabled={busyAction !== null}
                    onPress={() => {
                      setAdding(false);
                      setAddDraft('');
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
                <YachaqText role="code" muted size={theme.rem * 0.72}>
                  {activeSubdir === ''
                    ? 'Se guardará en el alcance de memoria actual.'
                    : `Se guardará en el alcance “${activeSubdir}”.`}
                </YachaqText>
              </Card>
            ) : null}

            {selectMode ? (
              <Card inset style={{ gap: theme.rem * 0.7 }}>
                <YachaqText role="label" weight={700}>
                  {`${selectedIds.length} de ${rows.length} seleccionados`}
                </YachaqText>
                <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
                  <Button
                    label="Seleccionar todo"
                    variant="ghost"
                    disabled={busyAction !== null || rows.length === 0}
                    onPress={() => setSelectedIds(rows.map((row) => row.id))}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Quitar selección"
                    variant="ghost"
                    disabled={busyAction !== null || selectedIds.length === 0}
                    onPress={() => setSelectedIds([])}
                    style={{ flex: 1 }}
                  />
                </View>
                <Button
                  label="Eliminar seleccionados"
                  variant="primary"
                  busy={busyAction === 'bulk_delete'}
                  disabled={busyAction !== null || selectedIds.length === 0}
                  onPress={confirmBulkDelete}
                />
              </Card>
            ) : null}

            {searching && rows.length === 0 ? (
              <View style={{ paddingVertical: theme.space.gutter, alignItems: 'center' }}>
                <ActivityIndicator color={theme.colors.brand} />
              </View>
            ) : null}

            {rows.length > 0 ? (
              <View style={{ gap: theme.rem * 0.85 }}>
                {rows.map((memory, index) => (
                  <MemoryRow
                    key={`${memory.id}-${index}`}
                    memory={memory}
                    expanded={expandedId === memory.id}
                    onToggleExpanded={() =>
                      setExpandedId((current) => (current === memory.id ? null : memory.id))
                    }
                    selectMode={selectMode}
                    selected={selectedIds.includes(memory.id)}
                    onToggleSelected={() => toggleSelected(memory.id)}
                    editing={editingId === memory.id}
                    onStartEdit={() => {
                      setEditingId(memory.id);
                      setExpandedId(null);
                    }}
                    onCancelEdit={() => setEditingId(null)}
                    onSaveEdit={(content) => submitEdit(memory, content)}
                    onDelete={() => confirmDelete(memory)}
                    busy={busyAction !== null}
                  />
                ))}
              </View>
            ) : !searching ? (
              query.trim() !== '' ? (
                <EmptyState
                  icon="search"
                  title="Sin resultados"
                  body="No hay coincidencias para esta búsqueda."
                />
              ) : (
                <EmptyState
                  icon="agent"
                  title="Aún no hay recuerdos"
                  body="Tu agente guardará aquí lo que aprenda en tus conversaciones."
                  action={{ label: 'Agregar recuerdo', onPress: () => setAdding(true) }}
                />
              )
            ) : null}

            {actionMessage !== null ? (
              <Card inset style={{ gap: theme.rem * 0.6 }}>
                <YachaqText role="body">{actionMessage}</YachaqText>
                {/* The agent's own verbatim answer (real counts etc.) is kept
                    as the small secondary line under the human headline. */}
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
                  {actionFailure.label} {localizeApiFailure(actionFailure.failure, locale)}
                </YachaqText>
                <YachaqText role="code" muted size={theme.rem * 0.7}>
                  {describeApiFailure(actionFailure.failure)}
                </YachaqText>
                <Button
                  label={t('common.close')}
                  variant="ghost"
                  onPress={clearActionFeedback}
                />
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/**
 * The hero count line — always derived from the agent's real counters:
 * `total_count` (rows in this view) against `total_db_count` (everything
 * indexed in this scope). When the agent hit the row window the count is a
 * floor ("200+ recuerdos"); with a query it counts real matches.
 */
function countLine(snapshot: MemorySearchSnapshot, query: string): string {
  const capped = snapshot.memories.length >= MEMORY_SEARCH_LIMIT;
  const indexed = snapshot.totalDbCount;
  const indexSuffix =
    indexed !== null && indexed !== snapshot.totalCount ? ` de ${indexed} en el índice` : '';

  if (query.trim() !== '') {
    const matches =
      snapshot.totalCount === 1 ? '1 coincidencia' : `${snapshot.totalCount} coincidencias`;
    return `${matches}${indexSuffix}`;
  }

  const count =
    snapshot.totalCount === 1 && !capped ? '1 recuerdo' : `${snapshot.totalCount}${capped ? '+' : ''} recuerdos`;
  return `${count}${indexSuffix === '' ? ' en el índice' : indexSuffix}`;
}
