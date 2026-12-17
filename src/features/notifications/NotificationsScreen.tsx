import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';

import { fetchBanners, type ServerBanner, type ServerBannerKind } from '@/api/banners';
import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import {
  clearNotifications,
  fetchNotifications,
  markNotificationsRead,
  type AgentNotification,
  type NotificationKind,
  type NotificationsSnapshot,
} from '@/api/notifications';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useTheme, type YachaqTheme } from '@/theme';
import {
  YachaqMark,
  AppBar,
  Button,
  Card,
  EmptyState,
  Icon,
  IconBtn,
  IconTile,
  Pill,
  Screen,
  YachaqText,
  type IconName,
} from '@/ui';

import { isSystemStatusBanner } from './banner-placement';
import { useDismissedBannersStore } from './store';

/**
 * Notifications screen — the agent's real inbox. Two real sources, never
 * invented content:
 *
 *  - the agent's own notification history (`POST /api/notifications_history`,
 *    `notifications_mark_read` / `notifications_clear` for actions), grouped
 *    by real day and rendered 1:1 like the approved mock (screen 8.1);
 *  - the real server banners (`POST /api/banners` — the agent's own extension
 *    checks) as dismissible inbox items with their real titles and bodies.
 *
 * Each row shows the human label of its real `type`, the real timestamp, and
 * expands on tap to its full real content. When there is nothing at all the
 * screen honestly says so ("Todo en orden").
 */

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; snapshot: NotificationsSnapshot };

type BannerLoad =
  | { kind: 'ready'; banners: ServerBanner[] }
  | { kind: 'error'; failure: ApiFailure };

/* ------------------------------------------------------------- type tiles */

/** Mock palette literals (`--ok` / `--warn`, 14% tints) — see design HTML. */
const OK = '#22B46E';
const WARN = '#D9534F';

interface TileStyle {
  icon: IconName;
  fg: string;
  bg: string;
}

/** Map the agent's real `type` to the mock's tinted row tile. */
function tileStyle(type: NotificationKind, theme: YachaqTheme): TileStyle {
  switch (type) {
    case 'success':
      return { icon: 'check', fg: OK, bg: 'rgba(34,180,110,0.14)' };
    case 'error':
      return { icon: 'close', fg: WARN, bg: 'rgba(217,83,79,0.14)' };
    case 'warning':
      // The semantic icon set has no warning triangle; the tint carries it.
      return { icon: 'info', fg: WARN, bg: 'rgba(217,83,79,0.14)' };
    case 'progress':
      return { icon: 'sync', fg: theme.colors.brand, bg: theme.colors.brandSoft };
    case 'info':
    default:
      return { icon: 'info', fg: theme.colors.brand, bg: theme.colors.brandSoft };
  }
}

/** Map the server banner's real `kind` to the same tinted tile language. */
function bannerTileStyle(kind: ServerBannerKind, theme: YachaqTheme): TileStyle {
  switch (kind) {
    case 'warning':
      return { icon: 'info', fg: WARN, bg: 'rgba(217,83,79,0.14)' };
    case 'error':
      return { icon: 'close', fg: WARN, bg: 'rgba(217,83,79,0.14)' };
    case 'info':
    default:
      return { icon: 'info', fg: theme.colors.brand, bg: theme.colors.brandSoft };
  }
}

/** Localized lookup for the plain (non-hook) label helpers — `models-store` precedent. */
function tr(key: Parameters<typeof translate>[1]): string {
  return translate(useLocaleStore.getState().locale, key);
}

/** Human label for the agent's real notification `type`. */
function typeLabel(type: NotificationKind): string {
  switch (type) {
    case 'success':
      return tr('notifications.type.success');
    case 'warning':
      return tr('notifications.type.warning');
    case 'error':
      return tr('notifications.type.error');
    case 'progress':
      return tr('notifications.type.progress');
    case 'info':
    default:
      return tr('notifications.type.info');
  }
}

/** Human label for a real server banner `kind`. */
function bannerKindLabel(kind: ServerBannerKind): string {
  switch (kind) {
    case 'warning':
      return tr('notifications.type.warning');
    case 'error':
      return tr('notifications.type.error');
    case 'info':
    default:
      return tr('notifications.type.info');
  }
}

/* ------------------------------------------------------------------ dates */

function parseTimestamp(value: string): Date | null {
  if (value === '') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function hhmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Real day buckets over the real timestamps: "Hoy", "Ayer", or the date. */
function dayLabel(date: Date, now: Date): string {
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return tr('conversations.today');
  if (diffDays === 1) return tr('conversations.yesterday');
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

interface Group {
  key: string;
  label: string;
  items: AgentNotification[];
}

/** Group the agent's list by calendar day, preserving the agent's own order. */
function groupByDay(list: AgentNotification[], now: Date): Group[] {
  const groups: Group[] = [];
  const index = new Map<string, Group>();
  for (const notification of list) {
    const date = parseTimestamp(notification.timestamp);
    const key = date === null ? `raw:${notification.timestamp}` : `day:${startOfDay(date)}`;
    let group = index.get(key);
    if (group === undefined) {
      group = {
        key,
        // Unparseable timestamps are shown verbatim — never reworded.
        label: date === null ? notification.timestamp : dayLabel(date, now),
        items: [],
      };
      index.set(key, group);
      groups.push(group);
    }
    group.items.push(notification);
  }
  return groups;
}

/* ------------------------------------------------------------------- rows */

/** Left indent of the expanded panel, aligned under the row's text column. */
function panelStyle(theme: YachaqTheme) {
  return {
    marginLeft: 38 + theme.rem * 1.05,
    paddingHorizontal: theme.rem * 1.15,
    paddingBottom: theme.rem * 1.1,
    gap: theme.rem * 0.45,
  };
}

function NotificationRow({
  notification,
  divider,
  expanded,
  onToggle,
}: {
  notification: AgentNotification;
  divider: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const tile = tileStyle(notification.type, theme);
  const date = parseTimestamp(notification.timestamp);

  const title = notification.title || notification.message;
  const subtitleParts = [typeLabel(notification.type)];
  if (date !== null) subtitleParts.push(hhmm(date));
  const subtitle = subtitleParts.join(' · ');

  return (
    <View
      style={{
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${title} (${subtitle})`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 1.05,
          paddingVertical: theme.rem * 1.1,
          paddingHorizontal: theme.rem * 1.15,
          backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tile.bg,
            flexShrink: 0,
          }}
        >
          <Icon name={tile.icon} size={20} color={tile.fg} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <YachaqText role="body" weight={600} size={theme.rem * 1.02} numberOfLines={1}>
            {title}
          </YachaqText>
          <YachaqText role="body" muted size={theme.rem * 0.82} style={{ marginTop: 2 }} numberOfLines={1}>
            {subtitle}
          </YachaqText>
        </View>
        {!notification.read ? (
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: theme.colors.brand,
              flexShrink: 0,
            }}
          />
        ) : null}
      </Pressable>
      {expanded ? (
        <View style={panelStyle(theme)}>
          {notification.message !== '' ? (
            <YachaqText role="body" size={theme.rem * 0.9}>
              {notification.message}
            </YachaqText>
          ) : null}
          {notification.detail !== '' ? (
            <YachaqText role="code" muted size={theme.rem * 0.78} style={{ lineHeight: theme.rem * 1.5 }}>
              {notification.detail}
            </YachaqText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function BannerRow({
  banner,
  divider,
  expanded,
  onToggle,
  onDismiss,
}: {
  banner: ServerBanner;
  divider: boolean;
  expanded: boolean;
  onToggle: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const tile = bannerTileStyle(banner.kind, theme);
  const subtitle = bannerKindLabel(banner.kind);
  const cta = banner.cta;

  return (
    <View
      style={{
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={`${banner.title} (${subtitle})`}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.rem * 1.05,
            paddingVertical: theme.rem * 1.1,
            paddingLeft: theme.rem * 1.15,
            paddingRight: theme.rem * 0.5,
            backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
          })}
        >
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tile.bg,
              flexShrink: 0,
            }}
          >
            <Icon name={tile.icon} size={20} color={tile.fg} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 1.02} numberOfLines={1}>
              {banner.title}
            </YachaqText>
            <YachaqText role="body" muted size={theme.rem * 0.82} style={{ marginTop: 2 }} numberOfLines={1}>
              {subtitle}
            </YachaqText>
          </View>
        </Pressable>
        {banner.dismissible ? (
          <IconBtn
            name="close"
            onPress={onDismiss}
            accessibilityLabel={t('notifications.dismiss')}
            color={theme.colors.muted}
            style={{ marginRight: theme.rem * 0.7 }}
          />
        ) : null}
      </View>
      {expanded ? (
        <View style={panelStyle(theme)}>
          {banner.body !== '' ? (
            <YachaqText role="body" size={theme.rem * 0.9}>
              {banner.body}
            </YachaqText>
          ) : null}
          {cta !== null ? (
            <Button
              label={cta.label}
              variant="ghost"
              onPress={() => {
                void Linking.openURL(cta.url).catch(() => {
                  Alert.alert(t('notifications.open_link_error'));
                });
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Hairline pill action for the app bar (the mock's `.pill` button). */
function ActionPill({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => ({ opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}
    >
      <Pill variant="outline" label={label} />
    </Pressable>
  );
}

/* ----------------------------------------------------------------- screen */

export function NotificationsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [bannerLoad, setBannerLoad] = useState<BannerLoad | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionFailure, setActionFailure] = useState<ApiFailure | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const dismissedIds = useDismissedBannersStore((state) => state.dismissedIds);
  const hydrateDismissed = useDismissedBannersStore((state) => state.hydrate);
  const dismissBanner = useDismissedBannersStore((state) => state.dismiss);

  const reload = useCallback(async () => {
    const [notifications, banners] = await Promise.all([fetchNotifications(), fetchBanners()]);
    if (notifications.ok) {
      setLoad({ kind: 'ready', snapshot: notifications.value });
    } else {
      setLoad({ kind: 'error', failure: notifications.failure });
    }
    if (banners.ok) {
      setBannerLoad({ kind: 'ready', banners: banners.value });
    } else {
      setBannerLoad({ kind: 'error', failure: banners.failure });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void hydrateDismissed();
      void reload();
    }, [hydrateDismissed, reload]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const markRead = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setActionFailure(null);
    const result = await markNotificationsRead({ all: true });
    if (!result.ok) setActionFailure(result.failure);
    await reload();
    setBusy(false);
  }, [busy, reload]);

  const clearAll = useCallback(() => {
    if (busy) return;
    Alert.alert(
      // Literal Spanish — not present in `src/i18n/messages.ts` (see summary).
      t('notifications.clear.confirm'),
      undefined,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('notifications.clear.confirm_action'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusy(true);
              setActionFailure(null);
              const result = await clearNotifications();
              if (!result.ok) setActionFailure(result.failure);
              await reload();
              setBusy(false);
            })();
          },
        },
      ],
    );
  }, [busy, reload, t]);

  const snapshot = load.kind === 'ready' ? load.snapshot : null;
  const unread =
    snapshot === null
      ? 0
      : snapshot.notifications.reduce((total, n) => total + (n.read ? 0 : 1), 0);
  const groups = snapshot === null ? [] : groupByDay(snapshot.notifications, new Date());

  // Alerts and notices only: the real system-status banners ("System
  // Resources" style) belong to Ajustes → Sistema (see `banner-placement.ts`).
  const banners =
    bannerLoad !== null && bannerLoad.kind === 'ready'
      ? bannerLoad.banners.filter(
          (banner) => !dismissedIds.includes(banner.id) && !isSystemStatusBanner(banner),
        )
      : [];
  const nothingAtAll = snapshot !== null && snapshot.notifications.length === 0 && banners.length === 0;

  return (
    <Screen scroll={false}>
      <AppBar
        left={
          <IconTile name="notifications" solid size={34}>
            <YachaqMark size={20} onBrandGround />
          </IconTile>
        }
        title={t('notifications.hero')}
        right={
          <ActionPill
            label={t('notifications.mark_read')}
            onPress={() => void markRead()}
            disabled={busy || snapshot === null || unread === 0}
          />
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.space.gutter,
          gap: theme.rem * 1.2,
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
        {load.kind === 'loading' ? (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('common.loading')}
            </YachaqText>
          </View>
        ) : null}

        {load.kind === 'error' ? (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <YachaqText role="card" accent style={{ textAlign: 'center' }}>
              {localizeApiFailure(load.failure, locale)}
            </YachaqText>
          </View>
        ) : null}

        {bannerLoad !== null && bannerLoad.kind === 'error' ? (
          <Card inset style={{ gap: theme.rem * 0.35 }}>
            <YachaqText role="card" accent>
              {localizeApiFailure(bannerLoad.failure, locale)}
            </YachaqText>
          </Card>
        ) : null}

        {banners.length > 0 ? (
          <View style={{ gap: theme.rem * 0.6 }}>
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('notifications.server_banners')}
            </YachaqText>
            <Card style={{ padding: 0 }}>
              {banners.map((banner, index) => (
                <BannerRow
                  key={banner.id}
                  banner={banner}
                  divider={index < banners.length - 1}
                  expanded={expanded[`b:${banner.id}`] === true}
                  onToggle={() =>
                    setExpanded((prev) => ({ ...prev, [`b:${banner.id}`]: prev[`b:${banner.id}`] !== true }))
                  }
                  onDismiss={() => void dismissBanner(banner.id)}
                />
              ))}
            </Card>
          </View>
        ) : null}

        {snapshot !== null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.6 }}>
            <Pill label={`${unread} ${t('notifications.unread')}`} />
            <View style={{ flex: 1 }} />
            <ActionPill
              label={t('notifications.clear')}
              onPress={clearAll}
              disabled={busy || snapshot.notifications.length === 0}
            />
          </View>
        ) : null}

        {actionFailure !== null ? (
          <Card inset style={{ gap: theme.rem * 0.35 }}>
            <YachaqText role="card" accent>
              {localizeApiFailure(actionFailure, locale)}
            </YachaqText>
          </Card>
        ) : null}

        {nothingAtAll ? (
          <EmptyState
            icon="notifications"
            title={t('notifications.all_clear')}
            body={t('notifications.empty.body')}
          />
        ) : null}

        {groups.map((group) => (
          <View key={group.key} style={{ gap: theme.rem * 0.6 }}>
            {group.label !== '' ? (
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {group.label}
              </YachaqText>
            ) : null}
            <Card style={{ padding: 0 }}>
              {group.items.map((notification, index) => {
                const key = notification.id || String(notification.no);
                return (
                  <NotificationRow
                    key={key}
                    notification={notification}
                    divider={index < group.items.length - 1}
                    expanded={expanded[`n:${key}`] === true}
                    onToggle={() =>
                      setExpanded((prev) => ({ ...prev, [`n:${key}`]: prev[`n:${key}`] !== true }))
                    }
                  />
                );
              })}
            </Card>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
