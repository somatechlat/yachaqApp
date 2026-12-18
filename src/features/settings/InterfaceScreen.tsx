import { router } from 'expo-router';
import { View } from 'react-native';

import { useLocaleStore, useT } from '@/i18n';
import type { Locale } from '@/i18n/messages';
import { useThemePreferenceStore, type ThemePreference } from '@/state/theme-store';
import {
  useUiPreferencesStore,
  type ChatWidth,
  type ControlVisibility,
  type DetailLevel,
  type ThemeSetting,
} from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import {
  Eyebrow,
  IconBtn,
  IconTile,
  Screen,
  Segment,
  Toggle,
  YachaqText,
} from '@/ui';
import type { IconName } from '@/ui';

/**
 * Interface settings — the `ui_preferences` surface (mockup:
 * Yachaq-App-Design/settings-interface.html). Every control writes to the
 * `ui_preferences` store (persisted on-device). The appbar's control is a real
 * re-read from storage; the status pill is honest about where the values live
 * (they sync to the server once that layer lands — no false "synced" claim).
 */

/** The brand status pill (dot + mono label). */
function StatusPill({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.4,
        alignSelf: 'flex-start',
        height: 32,
        paddingHorizontal: theme.rem * 0.9,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.brandSoft,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.brandLine,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="pill" color={theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Behaviour row: brand icon tile, title over subtitle, trailing toggle. */
function BehaviourRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
  last,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
  last?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1.1,
        paddingHorizontal: theme.rem * 1.15,
        borderBottomWidth: last ? 0 : theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <IconTile name={icon} size={38} />
      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 0.96}>
          {title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {subtitle}
        </YachaqText>
      </View>
      <Toggle value={value} onChange={onChange} accessibilityLabel={title} />
    </View>
  );
}

/**
 * Map the agent-sync vocabulary (`ThemeSetting`: 'dark' | 'light' | 'auto') to
 * the theme engine's (`ThemePreference`: 'system' follows the OS). The pill and
 * the engine must never drift — the selector drives the real theme.
 */
const toThemePreference = (setting: ThemeSetting): ThemePreference =>
  setting === 'auto' ? 'system' : setting;
const toThemeSetting = (preference: ThemePreference): ThemeSetting =>
  preference === 'system' ? 'auto' : preference;

export function InterfaceScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);
  const { preferences, update, setControl, refresh } = useUiPreferencesStore();
  // The Tema pill is a live control: it reads and writes the theme engine
  // (which ThemeProvider applies), with `update({ theme })` kept as the
  // agent-preferences mirror. Before this bridge the pill was a no-op.
  const themePreference = useThemePreferenceStore((state) => state.preference);
  const setThemePreference = useThemePreferenceStore((state) => state.setPreference);

  const controlRows: { key: keyof ControlVisibility; label: string }[] = [
    { key: 'projectSelector', label: t('settings.interface.v.project') },
    { key: 'time', label: t('settings.interface.v.time') },
    { key: 'connectionStatus', label: t('settings.interface.v.status') },
    { key: 'contextWindow', label: t('settings.interface.v.ctx') },
    { key: 'rightRail', label: t('settings.interface.v.rail') },
  ];

  return (
    <Screen>
      {/* Top bar (mock `.topbar`): back + title + re-read action. */}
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
        <IconBtn
          name="back"
          onPress={() => router.back()}
          accessibilityLabel={t('common.back')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
        <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
          {t('settings.interface.eyebrow')}
        </YachaqText>
        <View style={{ flex: 1 }} />
        <IconBtn
          name="sync"
          onPress={() => void refresh()}
          accessibilityLabel={t('settings.interface.refresh')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
      </View>

      <View style={{ paddingHorizontal: theme.rem * 1.05, gap: theme.rem * 1.45 }}>
        <StatusPill label={t('settings.interface.synced')} />

        {/* Theme */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.theme')} />
          <Segment<ThemeSetting>
            options={[
              { value: 'dark', label: t('settings.interface.theme.dark') },
              { value: 'light', label: t('settings.interface.theme.light') },
              { value: 'auto', label: t('settings.interface.theme.auto') },
            ]}
            value={toThemeSetting(themePreference)}
            onChange={(value) => {
              setThemePreference(toThemePreference(value));
              void update({ theme: value });
            }}
            accessibilityLabel={t('settings.interface.theme')}
          />
        </View>

        {/* Language */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.language')} />
          <Segment<Locale>
            options={[
              { value: 'es', label: t('settings.interface.lang.es') },
              { value: 'en', label: t('settings.interface.lang.en') },
            ]}
            value={locale}
            onChange={(value) => void setLocale(value)}
            accessibilityLabel={t('settings.interface.language')}
          />
        </View>

        {/* Chat width */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.chatwidth')} />
          <Segment<ChatWidth>
            options={[
              { value: 'min', label: t('settings.interface.w.min') },
              { value: 'wide', label: t('settings.interface.w.wide') },
              { value: '2x', label: t('settings.interface.w.2x') },
              { value: 'full', label: t('settings.interface.w.full') },
            ]}
            value={preferences.chatWidth}
            onChange={(value) => void update({ chatWidth: value })}
            accessibilityLabel={t('settings.interface.chatwidth')}
          />
        </View>

        {/* Detail level */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.detail')} />
          <Segment<DetailLevel>
            options={[
              { value: 'no', label: t('settings.interface.d.no') },
              { value: 'list', label: t('settings.interface.d.list') },
              { value: 'step', label: t('settings.interface.d.step') },
              { value: 'all', label: t('settings.interface.d.all') },
            ]}
            value={preferences.detail}
            onChange={(value) => void update({ detail: value })}
            accessibilityLabel={t('settings.interface.detail')}
          />
        </View>

        {/* Behaviour */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.behaviour')} />
          <View
            style={{
              borderWidth: theme.space.hairline,
              borderColor: theme.colors.border,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.card,
              overflow: 'hidden',
            }}
          >
            <BehaviourRow
              icon="speech"
              title={t('settings.interface.speech')}
              subtitle={t('settings.interface.speech.sub')}
              value={preferences.speech}
              onChange={(value) => void update({ speech: value })}
            />
            <BehaviourRow
              icon="align"
              title={t('settings.interface.utility')}
              subtitle={t('settings.interface.utility.sub')}
              value={preferences.utilityMessages}
              onChange={(value) => void update({ utilityMessages: value })}
            />
            <BehaviourRow
              icon="data"
              title={t('settings.interface.toolargs')}
              subtitle={t('settings.interface.toolargs.sub')}
              value={preferences.toolArguments}
              onChange={(value) => void update({ toolArguments: value })}
              last
            />
          </View>
        </View>

        {/* Control visibility — mobile / desktop matrix */}
        <View style={{ gap: theme.rem * 0.55 }}>
          <Eyebrow label={t('settings.interface.visibility')} />
          <View
            style={{
              borderWidth: theme.space.hairline,
              borderColor: theme.colors.border,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.card,
              overflow: 'hidden',
            }}
          >
            {/* header */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: theme.rem * 1.15,
                paddingVertical: theme.rem * 0.7,
                borderBottomWidth: theme.space.hairline,
                borderBottomColor: theme.colors.border,
              }}
            >
              <View style={{ flex: 1 }} />
              <YachaqText role="code" muted size={theme.rem * 0.62} style={{ width: theme.rem * 3.6, textAlign: 'center' }}>
                {t('settings.interface.v.mobile')}
              </YachaqText>
              <YachaqText role="code" muted size={theme.rem * 0.62} style={{ width: theme.rem * 3.6, textAlign: 'center' }}>
                {t('settings.interface.v.desktop')}
              </YachaqText>
            </View>
            {controlRows.map((row, index) => (
              <View
                key={row.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: theme.rem * 1.15,
                  paddingVertical: theme.rem * 0.7,
                  borderBottomWidth: index === controlRows.length - 1 ? 0 : theme.space.hairline,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <YachaqText role="body" size={theme.rem * 0.86} style={{ flex: 1 }}>
                  {row.label}
                </YachaqText>
                <View style={{ width: theme.rem * 3.6, alignItems: 'center', transform: [{ scale: 0.8 }] }}>
                  <Toggle
                    value={preferences.controlVisibility[row.key].mobile}
                    onChange={(value) => void setControl(row.key, 'mobile', value)}
                    accessibilityLabel={`${row.label} (${t('settings.interface.v.mobile')})`}
                  />
                </View>
                <View style={{ width: theme.rem * 3.6, alignItems: 'center', transform: [{ scale: 0.8 }] }}>
                  <Toggle
                    value={preferences.controlVisibility[row.key].desktop}
                    onChange={(value) => void setControl(row.key, 'desktop', value)}
                    accessibilityLabel={`${row.label} (${t('settings.interface.v.desktop')})`}
                  />
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}
