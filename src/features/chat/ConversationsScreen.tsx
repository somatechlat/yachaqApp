import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import {
  formatMessageCount,
  formatRelativeTime,
  sortWithPinsFirst,
  useConversationsStore,
  type ConversationEntry,
} from '@/state/conversations-store';
import { useTheme } from '@/theme';
import { Amauta, Button, Card, EmptyState, Icon, IconTile, Screen, SearchBar, YachaqText } from '@/ui';

import { useHistoryPreviews } from './historyPreviews';

/**
 * Conversations tab — the "Conversaciones" mock (design gallery 2.2): search,
 * filter pills and the real chat list.
 *
 * Every row is a conversation the connected agent reports in its own state
 * snapshot (`/api/poll` `contexts[]`); the times and message counts are the
 * real `last_message` / `log_length` fields, and pins are the agent's real
 * server-side pins (`_pin_to_top`). Nothing is mocked. The agent has no
 * "archived" concept at all, so the Archivadas filter honestly shows that
 * nothing is archived — it is never filled with invented rows.
 */

/* ---------------------------------------------------------------- mock atoms */

/** The brand glyph tile (mock `.topbar .glyph.brand`). */
function BrandGlyph({ size = 34 }: { size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.brand,
        flexShrink: 0,
      }}
    >
      <Amauta size={Math.round(size * 0.62)} onBrandGround />
    </View>
  );
}

/** Top bar (mock `.topbar`): glyph + title + brand action. */
function TopBar({ right }: { right?: React.ReactNode }) {
  const theme = useTheme();
  const t = useT();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.8,
        paddingHorizontal: theme.rem * 0.95,
        paddingTop: theme.rem * 0.8,
        paddingBottom: theme.rem * 0.8,
      }}
    >
      <BrandGlyph />
      <YachaqText role="display" size={theme.rem * 1.25} style={{ flex: 1 }} numberOfLines={1}>
        {t('conversations.eyebrow')}
      </YachaqText>
      {right}
    </View>
  );
}

/** Brand-filled round action (mock `.iconbtn.brand`). */
function BrandIconBtn({ onPress, label }: { onPress: () => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.brand,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name="add" size={20} color={theme.colors.onBrand} />
    </Pressable>
  );
}

/** Filter chip (mock `.pill`, active = `.pill.brand` with its dot). */
function FilterPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.45,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: active ? 'transparent' : theme.colors.border,
        backgroundColor: active ? theme.colors.chip : theme.colors.card,
        paddingVertical: 0.35 * theme.rem,
        paddingHorizontal: 0.8 * theme.rem,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {active ? (
        <View
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: theme.colors.brand,
          }}
        />
      ) : null}
      <YachaqText
        role="eyebrow"
        size={8.5}
        tracking={0.11}
        color={active ? theme.colors.brand : theme.colors.muted}
      >
        {label}
      </YachaqText>
    </Pressable>
  );
}

/* -------------------------------------------------------------- conversation */

interface RowProps {
  entry: ConversationEntry;
  /** Real last-message preview (human text + media indicator), when any. */
  preview: string | null;
  /** Real relative time + real message count (mock `.row .d`). */
  meta: string;
  pinned: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

function ConversationRow({ entry, preview, meta, pinned, onPress, onLongPress }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={entry.name}
      accessibilityHint="Mantén pulsado para más acciones"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1,
        paddingHorizontal: theme.rem * 1.15,
        backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
      })}
    >
      <IconTile name="chat" size={35} solid={pinned} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 1.02} numberOfLines={1}>
          {entry.name}
        </YachaqText>
        {preview !== null ? (
          <YachaqText role="body" muted size={theme.rem * 0.82} numberOfLines={1} style={{ marginTop: 2 }}>
            {preview}
          </YachaqText>
        ) : null}
        {meta !== '' ? (
          <YachaqText role="body" muted size={theme.rem * 0.82} numberOfLines={1} style={{ marginTop: 2 }}>
            {meta}
          </YachaqText>
        ) : null}
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------- actions menu */

/** One action row in the long-press menu. */
function MenuItem({
  label,
  onPress,
  busy,
  danger,
}: {
  label: string;
  onPress: () => void;
  busy: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        paddingVertical: theme.rem * 0.95,
        paddingHorizontal: theme.rem * 1.2,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <YachaqText role="body" weight={600} size={theme.rem * 0.95} accent={danger === true}>
        {label}
      </YachaqText>
    </Pressable>
  );
}

interface MenuProps {
  entry: ConversationEntry | null;
  pinned: boolean;
  busy: boolean;
  /** True while the destructive confirm step is showing. */
  confirming: boolean;
  onOpen: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
  onConfirmDelete: () => void;
  onClose: () => void;
}

/** Long-press action menu — a local modal over real conversation actions. */
function ActionsMenu({
  entry,
  pinned,
  busy,
  confirming,
  onOpen,
  onTogglePin,
  onDelete,
  onConfirmDelete,
  onClose,
}: MenuProps) {
  const theme = useTheme();
  const t = useT();

  return (
    <Modal visible={entry !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Cerrar"
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.45)',
          justifyContent: 'center',
          paddingHorizontal: theme.rem * 1.6,
        }}
      >
        <Pressable onPress={() => undefined}>
          <Card style={{ padding: 0 }}>
            <View style={{ padding: theme.rem * 1.2, gap: theme.rem * 0.25 }}>
              <YachaqText role="card" numberOfLines={2}>
                {entry?.name ?? ''}
              </YachaqText>
            </View>
            <View style={{ height: theme.space.hairline, backgroundColor: theme.colors.border }} />
            {confirming ? (
              <View style={{ padding: theme.rem * 1.2, gap: theme.rem * 0.9 }}>
                <YachaqText role="body" muted size={theme.rem * 0.92}>
                  ¿Eliminar esta conversación?
                </YachaqText>
                <Button
                  label="Sí, eliminar"
                  busy={busy}
                  onPress={onConfirmDelete}
                  accessibilityHint="Elimina la conversación en el agente"
                />
                <MenuItem label="Cancelar" onPress={onDelete} busy={busy} />
              </View>
            ) : (
              <View>
                <MenuItem label={t('conversations.open')} onPress={onOpen} busy={busy} />
                <View style={{ height: theme.space.hairline, backgroundColor: theme.colors.border }} />
                <MenuItem
                  label={pinned ? 'Desfijar' : t('conversations.pin')}
                  onPress={onTogglePin}
                  busy={busy}
                />
                <View style={{ height: theme.space.hairline, backgroundColor: theme.colors.border }} />
                <MenuItem label={t('conversations.delete')} onPress={onDelete} busy={busy} danger />
                <View style={{ height: theme.space.hairline, backgroundColor: theme.colors.border }} />
                <MenuItem label="Cancelar" onPress={onClose} busy={busy} />
              </View>
            )}
          </Card>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------- screen */

type Filter = 'all' | 'active' | 'pinned' | 'archived';

/** Accent-insensitive fold for honest client-side search over real names. */
function fold(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function ConversationsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);

  const status = useConversationsStore((state) => state.status);
  const error = useConversationsStore((state) => state.error);
  const entries = useConversationsStore((state) => state.entries);
  const pinnedIds = useConversationsStore((state) => state.pinnedIds);
  const refresh = useConversationsStore((state) => state.refresh);
  const newChat = useConversationsStore((state) => state.newChat);
  const openChat = useConversationsStore((state) => state.openChat);
  const removeChat = useConversationsStore((state) => state.removeChat);
  const togglePin = useConversationsStore((state) => state.togglePin);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState<ApiFailure | null>(null);
  const [menuEntry, setMenuEntry] = useState<ConversationEntry | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [menuBusy, setMenuBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      active: entries.filter((entry) => !entry.paused).length,
      pinned: entries.filter((entry) => pinnedSet.has(entry.id)).length,
      archived: 0, // real state: the agent has no archived conversations
    }),
    [entries, pinnedSet],
  );

  const visible = useMemo(() => {
    const needle = fold(query.trim());
    return sortWithPinsFirst(entries, pinnedIds).filter((entry) => {
      if (filter === 'active' && entry.paused) return false;
      if (filter === 'pinned' && !pinnedSet.has(entry.id)) return false;
      if (filter === 'archived') return false; // nothing is ever archived (real state)
      return needle === '' || fold(entry.name).includes(needle);
    });
  }, [entries, pinnedIds, pinnedSet, filter, query]);

  // Real last-message previews (human text + media indicators) per visible row.
  const previews = useHistoryPreviews(visible.map((entry) => entry.id));

  const metaFor = useCallback(
    (entry: ConversationEntry): string => {
      const time = formatRelativeTime(
        entry.lastMessageAt ?? entry.createdAt,
        t('conversations.yesterday'),
      );
      const count = formatMessageCount(entry.logLength);
      return [time, count].filter((part) => part !== '').join(' · ');
    },
    [t],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const onStartChat = useCallback(async () => {
    setCreating(true);
    setActionError(null);
    const failure = await newChat();
    setCreating(false);
    if (failure !== null) {
      setActionError(failure);
      return;
    }
    router.push('/chat');
  }, [newChat]);

  const onOpen = useCallback(
    (entry: ConversationEntry) => {
      setMenuEntry(null);
      setConfirming(false);
      openChat(entry.id);
      router.push('/chat');
    },
    [openChat],
  );

  const onTogglePin = useCallback(
    (entry: ConversationEntry) => {
      setMenuBusy(true);
      setActionError(null);
      void togglePin(entry.id).then((failure) => {
        setMenuBusy(false);
        if (failure !== null) setActionError(failure);
        else setMenuEntry(null);
      });
    },
    [togglePin],
  );

  const onRequestDelete = useCallback(() => setConfirming(true), []);

  const onConfirmDelete = useCallback(
    (entry: ConversationEntry) => {
      setMenuBusy(true);
      setActionError(null);
      void removeChat(entry.id).then((failure) => {
        setMenuBusy(false);
        setConfirming(false);
        setMenuEntry(null);
        if (failure !== null) setActionError(failure);
      });
    },
    [removeChat],
  );

  const onCloseMenu = useCallback(() => {
    setMenuEntry(null);
    setConfirming(false);
  }, []);

  /** Empty list is only "no conversations" when the agent truly has none. */
  const trulyEmpty = entries.length === 0;

  return (
    <Screen scroll={false}>
      <TopBar
        right={
          <BrandIconBtn
            label={t('conversations.new')}
            onPress={() => void onStartChat()}
          />
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.rem * 1.05,
          paddingBottom: theme.rem * 2,
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={theme.colors.brand}
          />
        }
      >
        <SearchBar value={query} onChangeText={setQuery} placeholder={t('conversations.search')} />

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.rem * 0.5,
            marginTop: theme.rem * 1,
          }}
        >
          <FilterPill
            label={`${t('conversations.filter.all')}${counts.all > 0 ? ` · ${counts.all}` : ''}`}
            active={filter === 'all'}
            onPress={() => setFilter('all')}
          />
          <FilterPill
            label={`${t('conversations.filter.active')}${counts.active > 0 ? ` · ${counts.active}` : ''}`}
            active={filter === 'active'}
            onPress={() => setFilter('active')}
          />
          <FilterPill
            label={`${t('conversations.filter.pinned')}${counts.pinned > 0 ? ` · ${counts.pinned}` : ''}`}
            active={filter === 'pinned'}
            onPress={() => setFilter('pinned')}
          />
          <FilterPill
            label={`${t('conversations.filter.archived')}${
              counts.archived > 0 ? ` · ${counts.archived}` : ''
            }`}
            active={filter === 'archived'}
            onPress={() => setFilter('archived')}
          />
        </View>

        {actionError !== null ? (
          <View style={{ gap: theme.rem * 0.3, marginTop: theme.rem }}>
            <YachaqText role="body" accent size={theme.rem * 0.9}>
              {localizeApiFailure(actionError, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {describeApiFailure(actionError)}
            </YachaqText>
          </View>
        ) : null}

        {status === 'loading' && entries.length === 0 ? (
          <View style={{ paddingVertical: theme.rem * 2, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.brand} />
          </View>
        ) : null}

        {status === 'error' && error !== null ? (
          <View style={{ gap: theme.rem * 0.5, paddingVertical: theme.rem * 1.5, alignItems: 'flex-start' }}>
            <YachaqText role="body" accent size={theme.rem * 0.95}>
              {localizeApiFailure(error, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {describeApiFailure(error)}
            </YachaqText>
            <Button label="Reintentar" onPress={() => void refresh()} />
          </View>
        ) : null}

        {status === 'ready' && trulyEmpty ? (
          <EmptyState
            icon="chat"
            title={t('conversations.empty.title')}
            body={t('conversations.empty.body')}
            action={{ label: t('conversations.new'), onPress: () => void onStartChat() }}
          />
        ) : null}

        {status === 'ready' && !trulyEmpty && visible.length === 0 ? (
          filter === 'archived' ? (
            <EmptyState
              icon="chat"
              title="Sin conversaciones archivadas"
              body="Tu agente no archiva conversaciones; las verás todas en «Todas»."
            />
          ) : (
            <EmptyState
              icon="search"
              title="Sin resultados"
              body="Ninguna conversación coincide con tu búsqueda."
            />
          )
        ) : null}

        {visible.length > 0 ? (
          <Card style={{ padding: 0, marginTop: theme.rem * 1.1 }}>
            {visible.map((entry, index) => (
              <View
                key={entry.id}
                style={{
                  borderBottomWidth: index === visible.length - 1 ? 0 : theme.space.hairline,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <ConversationRow
                  entry={entry}
                  preview={previews[entry.id]?.preview ?? null}
                  meta={metaFor(entry)}
                  pinned={pinnedSet.has(entry.id)}
                  onPress={() => onOpen(entry)}
                  onLongPress={() => {
                    setConfirming(false);
                    setMenuEntry(entry);
                  }}
                />
              </View>
            ))}
          </Card>
        ) : null}

        {creating ? (
          <View style={{ paddingVertical: theme.rem, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.brand} />
          </View>
        ) : null}
      </ScrollView>

      <ActionsMenu
        entry={menuEntry}
        pinned={menuEntry !== null && pinnedSet.has(menuEntry.id)}
        busy={menuBusy}
        confirming={confirming}
        onOpen={() => menuEntry !== null && onOpen(menuEntry)}
        onTogglePin={() => menuEntry !== null && onTogglePin(menuEntry)}
        onDelete={onRequestDelete}
        onConfirmDelete={() => menuEntry !== null && onConfirmDelete(menuEntry)}
        onClose={onCloseMenu}
      />
    </Screen>
  );
}
