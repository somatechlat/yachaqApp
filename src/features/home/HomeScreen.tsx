import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { fetchHistory, lastMessagePreview } from '@/api/history';
import { useLocaleStore, useT } from '@/i18n';
import {
  formatRelativeTime,
  sortByRecency,
  useConversationsStore,
  type ConversationEntry,
} from '@/state/conversations-store';
import { useTheme } from '@/theme';
import {
  Amauta,
  Button,
  Card,
  EmptyState,
  HeroBlock,
  Icon,
  IconBtn,
  IconTile,
  Screen,
  YachaqText,
} from '@/ui';
import type { IconName } from '@/ui';

/**
 * Home tab — the "Inicio y navegación" mock (design gallery 2.1): brand glyph,
 * greeting, the brand hero, quick access and recent conversations.
 *
 * Every number and name rendered comes from the connected agent: recent
 * conversations from the real snapshot `contexts[]` (`/api/poll`), their real
 * transcript previews and token counts (`/api/history_get`). Values the server
 * does not provide are simply not shown — nothing here is mocked, sampled or
 * invented. Server banners do not live on Home: alerts and notices belong to
 * the notifications centre (`/notifications`) and system status to
 * Ajustes → Sistema.
 */

/* ---------------------------------------------------------------- mock atoms */

/** Mono section label (mock `.sect-lbl`). */
function SectLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.15} color={theme.colors.subtle}>
      {children}
    </YachaqText>
  );
}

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

/** Top bar (mock `.topbar`): brand glyph + greeting + serif title + action. */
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
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="eyebrow" size={9} tracking={0.12} color={theme.colors.subtle}>
          {t('home.greeting')}
        </YachaqText>
        <YachaqText role="display" size={theme.rem * 1.2} numberOfLines={1}>
          ¿Qué creamos hoy?
        </YachaqText>
      </View>
      {right}
    </View>
  );
}

/* -------------------------------------------------------------- quick access */

interface QuickTileProps {
  icon: IconName;
  title: string;
  body: string;
  /** `undefined` for destinations that have no real route yet (shown, not faked). */
  onPress?: () => void;
}

/** Quick-access card (mock `.hero` grid tiles): icon tile + title + hint. */
function QuickTile({ icon, title, body, onPress }: QuickTileProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={onPress === undefined}
      accessibilityRole={onPress === undefined ? undefined : 'button'}
      accessibilityLabel={title}
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Card style={{ gap: theme.rem * 0.5, padding: theme.rem * 1.1 }}>
        <IconTile name={icon} size={35} />
        <YachaqText role="card" size={theme.rem * 0.92} numberOfLines={1}>
          {title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.78} numberOfLines={2}>
          {body}
        </YachaqText>
      </Card>
    </Pressable>
  );
}

/* ------------------------------------------------------------ recent chats */

interface RecentRowProps {
  entry: ConversationEntry;
  /** Real last-message preview from the chat's transcript (absent → no line). */
  preview: string | null;
  /** Real relative time of the chat's real last activity. */
  time: string;
  /** Real history token count (absent while loading / on failure). */
  tokens: number | null;
  onPress: () => void;
}

function RecentRow({ entry, preview, time, tokens, onPress }: RecentRowProps) {
  const theme = useTheme();
  const meta = [time, tokens === null ? '' : `${tokens} tokens`]
    .filter((part) => part !== '')
    .join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={entry.name}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1,
        paddingHorizontal: theme.rem * 1.15,
        backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
      })}
    >
      <IconTile name="chat" size={35} />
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
          <YachaqText role="code" muted size={theme.rem * 0.7} numberOfLines={1} style={{ marginTop: 2 }}>
            {meta}
          </YachaqText>
        ) : null}
      </View>
      <Icon name="chevron" size={22} color={theme.colors.subtle} />
    </Pressable>
  );
}

/* ------------------------------------------------------------ hero actions */

/**
 * Secondary hero pill (mock `.btn` on `rgba(255,255,255,0.16)`): the translucent
 * companion to the primary hero CTA, used for "Usar voz" → the real `/voice`
 * screen.
 */
function HeroGhostButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ alignSelf: 'flex-start' }}
    >
      <View
        style={{
          borderRadius: theme.radius.pill,
          height: 52,
          paddingHorizontal: 1.5 * theme.rem,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? theme.colors.heroBorder : theme.colors.heroPillFill,
        }}
      >
        <YachaqText role="body" weight={700} size={theme.rem * 1.08} color={theme.colors.heroText}>
          {label}
        </YachaqText>
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------- screen */

interface HistoryInfo {
  preview: string | null;
  tokens: number | null;
}

const RECENT_LIMIT = 4;

export function HomeScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);

  const status = useConversationsStore((state) => state.status);
  const conversationsError = useConversationsStore((state) => state.error);
  const entries = useConversationsStore((state) => state.entries);
  const refresh = useConversationsStore((state) => state.refresh);
  const newChat = useConversationsStore((state) => state.newChat);
  const openChat = useConversationsStore((state) => state.openChat);

  const [refreshing, setRefreshing] = useState(false);
  const [historyById, setHistoryById] = useState<Record<string, HistoryInfo>>({});
  const [actionError, setActionError] = useState<ApiFailure | null>(null);
  const [startingChat, setStartingChat] = useState(false);
  const historyPending = useRef<Set<string>>(new Set());

  const recent = useMemo(() => sortByRecency(entries).slice(0, RECENT_LIMIT), [entries]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // Real transcript previews + token counts for the recent rows (history_get).
  useEffect(() => {
    for (const entry of recent) {
      if (entry.id in historyById || historyPending.current.has(entry.id)) continue;
      historyPending.current.add(entry.id);
      void fetchHistory(entry.id).then((result) => {
        setHistoryById((prev) => ({
          ...prev,
          [entry.id]: result.ok
            ? {
                preview: lastMessagePreview(result.value.history),
                tokens: result.value.tokens,
              }
            : { preview: null, tokens: null },
        }));
      });
    }
  }, [recent, historyById]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const onStartChat = useCallback(async () => {
    setStartingChat(true);
    setActionError(null);
    const failure = await newChat();
    setStartingChat(false);
    if (failure !== null) {
      setActionError(failure);
      return;
    }
    router.push('/chat');
  }, [newChat]);

  return (
    <Screen scroll={false}>
      <TopBar
        right={
          <IconBtn
            name="notifications"
            onPress={() => router.push('/notifications')}
            accessibilityLabel={t('notifications.eyebrow')}
          />
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.rem * 1.05,
          gap: theme.rem * 1.1,
          paddingBottom: theme.rem * 2,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={theme.colors.brand}
          />
        }
      >
        {/* Hero (mock `.hero.brand`): kick + serif headline + lede + CTA. */}
        <HeroBlock style={{ gap: theme.rem * 0.55, padding: theme.rem * 1.5 }}>
          <YachaqText role="eyebrow" size={8.5} tracking={0.16} color={theme.colors.heroMuted}>
            {t('home.lead')}
          </YachaqText>
          <YachaqText role="display" size={theme.rem * 2.2} color={theme.colors.heroText}>
            {t('home.empty.title')}
          </YachaqText>
          <YachaqText
            role="body"
            color={theme.colors.heroMuted}
            size={theme.rem * 0.85}
            style={{ lineHeight: theme.rem * 1.35 }}
          >
            Pregúntale, pídele que investigue, escriba código o gestione tus archivos.
          </YachaqText>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.rem * 0.65,
              marginTop: theme.rem * 0.7,
            }}
          >
            <Button
              label={t('home.new_chat')}
              variant="onHero"
              busy={startingChat}
              onPress={() => void onStartChat()}
              accessibilityHint="Crea una conversación con tu agente"
            />
            <HeroGhostButton label="Usar voz" onPress={() => router.push('/voice')} />
          </View>
        </HeroBlock>

        {actionError !== null ? (
          <View style={{ gap: theme.rem * 0.3 }}>
            <YachaqText role="body" accent size={theme.rem * 0.9}>
              {localizeApiFailure(actionError, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {describeApiFailure(actionError)}
            </YachaqText>
          </View>
        ) : null}

        {/* Quick access (mock "Acceso rápido"): 2×2 tiles. */}
        <SectLabel>{t('home.quick')}</SectLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.65 }}>
          <QuickTile
            icon="files"
            title={t('files.hero')}
            body="Explora tus archivos"
            onPress={() => router.push('/files')}
          />
          <QuickTile
            icon="knowledge"
            title={t('knowledge.eyebrow')}
            body={t('knowledge.hero')}
            onPress={() => router.push('/knowledge')}
          />
          <QuickTile
            icon="scheduler"
            title={t('agenda.eyebrow')}
            body={t('agenda.hero')}
            onPress={() => router.push('/agenda')}
          />
          <QuickTile
            icon="settings"
            title={t('settings.eyebrow')}
            body="Modelo · interfaz"
            onPress={() => router.push('/settings')}
          />
        </View>

        {/* Real recent conversations (snapshot `contexts[]` + history_get). */}
        <SectLabel>{t('home.recent')}</SectLabel>
        {status === 'error' && conversationsError !== null ? (
          <View style={{ gap: theme.rem * 0.3, paddingVertical: theme.rem }}>
            <YachaqText role="body" accent size={theme.rem * 0.9}>
              {localizeApiFailure(conversationsError, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {describeApiFailure(conversationsError)}
            </YachaqText>
          </View>
        ) : null}
        {status === 'loading' && recent.length === 0 ? (
          <View style={{ paddingVertical: theme.rem * 1.5, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.brand} />
          </View>
        ) : null}
        {recent.length === 0 && status === 'ready' ? (
          <EmptyState
            icon="chat"
            title={t('home.empty.title')}
            body={t('home.empty.body')}
            action={{ label: t('home.new_chat'), onPress: () => void onStartChat() }}
          />
        ) : null}
        {recent.length > 0 ? (
          <Card style={{ padding: 0 }}>
            {recent.map((entry, index) => (
              <View
                key={entry.id}
                style={{
                  borderBottomWidth: index === recent.length - 1 ? 0 : theme.space.hairline,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <RecentRow
                  entry={entry}
                  preview={historyById[entry.id]?.preview ?? null}
                  time={formatRelativeTime(entry.lastMessageAt ?? entry.createdAt, t('conversations.yesterday'))}
                  tokens={historyById[entry.id]?.tokens ?? null}
                  onPress={() => {
                    openChat(entry.id);
                    router.push('/chat');
                  }}
                />
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
