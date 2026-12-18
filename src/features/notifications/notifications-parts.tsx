/**
 * Notifications parts: the screen's view-state vocabulary (`Load`,
 * `BannerLoad`), the tinted tile/label mapping over the agent's real
 * notification `type` and the server banner `kind`, real date grouping
 * ("Hoy"/"Ayer"/date over the agent's own timestamps, order preserved),
 * and the rows (`NotificationRow`, `BannerRow`, `ActionPill`). Everything
 * drawn is real agent data; every absent value is an honest empty state.
 * Split out of `NotificationsScreen.tsx` (`docs/code/features-misc.md`)
 * under the 650-line rule.
 */
import { Alert, Linking, Pressable, View } from 'react-native';

import type { ServerBanner, ServerBannerKind } from '@/api/banners';
import type { ApiFailure } from '@/api/errors';
import type { AgentNotification, NotificationKind, NotificationsSnapshot } from '@/api/notifications';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useTheme, type YachaqTheme } from '@/theme';
import { Button, Icon, IconBtn, Pill, YachaqText, type IconName } from '@/ui';

export type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; snapshot: NotificationsSnapshot };

export type BannerLoad =
  | { kind: 'ready'; banners: ServerBanner[] }
  | { kind: 'error'; failure: ApiFailure };

/* ------------------------------------------------------------- type tiles */

/** Mock palette literals (`--ok` / `--warn`, 14% tints) — see design HTML. */
const OK = '#22B46E';
const WARN = '#D9534F';

export interface TileStyle {
  icon: IconName;
  fg: string;
  bg: string;
}

/** Map the agent's real `type` to the mock's tinted row tile. */
export function tileStyle(type: NotificationKind, theme: YachaqTheme): TileStyle {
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
export function bannerTileStyle(kind: ServerBannerKind, theme: YachaqTheme): TileStyle {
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
export function tr(key: Parameters<typeof translate>[1]): string {
  return translate(useLocaleStore.getState().locale, key);
}

/** Human label for the agent's real notification `type`. */
export function typeLabel(type: NotificationKind): string {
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
export function bannerKindLabel(kind: ServerBannerKind): string {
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

export function parseTimestamp(value: string): Date | null {
  if (value === '') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function hhmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Real day buckets over the real timestamps: "Hoy", "Ayer", or the date. */
export function dayLabel(date: Date, now: Date): string {
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return tr('conversations.today');
  if (diffDays === 1) return tr('conversations.yesterday');
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export interface Group {
  key: string;
  label: string;
  items: AgentNotification[];
}

/** Group the agent's list by calendar day, preserving the agent's own order. */
export function groupByDay(list: AgentNotification[], now: Date): Group[] {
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
export function panelStyle(theme: YachaqTheme) {
  return {
    marginLeft: 38 + theme.rem * 1.05,
    paddingHorizontal: theme.rem * 1.15,
    paddingBottom: theme.rem * 1.1,
    gap: theme.rem * 0.45,
  };
}

export function NotificationRow({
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

export function BannerRow({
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
export function ActionPill({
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
