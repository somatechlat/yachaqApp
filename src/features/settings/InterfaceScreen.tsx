import { Switch, View } from 'react-native';

import { useT } from '@/i18n';
import {
  useUiPreferencesStore,
  type ChatWidth,
  type ControlVisibility,
  type DetailLevel,
  type ThemeSetting,
} from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import {
  NavHeader,
  Pill,
  Screen,
  SettingsChoice,
  SettingsGroup,
  SettingsToggleRow,
  YachaqText,
} from '@/ui';

/**
 * Interface settings — the exact `ui_preferences` surface (mockup:
 * Yachaq-App-Design/settings-interface.html). Every control writes to the
 * `ui_preferences` store, which mirrors the server settings key field-for-field,
 * so these values sync between web and app (design doc §"ui_preferences").
 */
export function InterfaceScreen() {
  const theme = useTheme();
  const t = useT();
  const { preferences, update, setControl } = useUiPreferencesStore();

  const controlRows: { key: keyof ControlVisibility; label: string }[] = [
    { key: 'projectSelector', label: t('settings.interface.v.project') },
    { key: 'time', label: t('settings.interface.v.time') },
    { key: 'connectionStatus', label: t('settings.interface.v.status') },
    { key: 'contextWindow', label: t('settings.interface.v.ctx') },
    { key: 'rightRail', label: t('settings.interface.v.rail') },
  ];

  return (
    <Screen>
      <NavHeader title={t('settings.interface.eyebrow')} />
      <View style={{ marginTop: theme.space.gutter * 0.7 }}>
        <Pill variant="brand" label={t('settings.interface.synced')} />
      </View>

      {/* Theme */}
      <View style={{ marginTop: theme.space.gutter * 1.6, gap: theme.space.gutter * 0.6 }}>
        <YachaqText role="eyebrow" tracking={0.2} muted>
          {t('settings.interface.theme')}
        </YachaqText>
        <SettingsChoice<ThemeSetting>
          options={[
            { value: 'dark', label: t('settings.interface.theme.dark') },
            { value: 'light', label: t('settings.interface.theme.light') },
            { value: 'auto', label: t('settings.interface.theme.auto') },
          ]}
          selected={preferences.theme}
          onSelect={(themeValue) => void update({ theme: themeValue })}
        />
      </View>

      {/* Chat width */}
      <View style={{ marginTop: theme.space.gutter * 1.4, gap: theme.space.gutter * 0.6 }}>
        <YachaqText role="eyebrow" tracking={0.2} muted>
          {t('settings.interface.chatwidth')}
        </YachaqText>
        <SettingsChoice<ChatWidth>
          options={[
            { value: 'min', label: t('settings.interface.w.min') },
            { value: 'wide', label: t('settings.interface.w.wide') },
            { value: '2x', label: t('settings.interface.w.2x') },
            { value: 'full', label: t('settings.interface.w.full') },
          ]}
          selected={preferences.chatWidth}
          onSelect={(width) => void update({ chatWidth: width })}
        />
      </View>

      {/* Detail level */}
      <View style={{ marginTop: theme.space.gutter * 1.4, gap: theme.space.gutter * 0.6 }}>
        <YachaqText role="eyebrow" tracking={0.2} muted>
          {t('settings.interface.detail')}
        </YachaqText>
        <SettingsChoice<DetailLevel>
          options={[
            { value: 'no', label: t('settings.interface.d.no') },
            { value: 'list', label: t('settings.interface.d.list') },
            { value: 'step', label: t('settings.interface.d.step') },
            { value: 'all', label: t('settings.interface.d.all') },
          ]}
          selected={preferences.detail}
          onSelect={(detail) => void update({ detail })}
        />
      </View>

      {/* Behaviour */}
      <View style={{ marginTop: theme.space.gutter * 1.6 }}>
        <SettingsGroup label={t('settings.interface.behaviour')}>
          <SettingsToggleRow
            title={t('settings.interface.speech')}
            subtitle={t('settings.interface.speech.sub')}
            value={preferences.speech}
            onValueChange={(value) => void update({ speech: value })}
          />
          <SettingsToggleRow
            title={t('settings.interface.utility')}
            subtitle={t('settings.interface.utility.sub')}
            value={preferences.utilityMessages}
            onValueChange={(value) => void update({ utilityMessages: value })}
          />
          <SettingsToggleRow
            title={t('settings.interface.toolargs')}
            subtitle={t('settings.interface.toolargs.sub')}
            value={preferences.toolArguments}
            onValueChange={(value) => void update({ toolArguments: value })}
            last
          />
        </SettingsGroup>
      </View>

      {/* Control visibility — mobile / desktop matrix */}
      <View style={{ marginTop: theme.space.gutter * 1.6, gap: theme.space.gutter * 0.6 }}>
        <YachaqText role="eyebrow" tracking={0.2} muted>
          {t('settings.interface.visibility')}
        </YachaqText>
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: theme.space.gutter * 0.9,
              paddingVertical: theme.space.gutter * 0.5,
              borderBottomWidth: theme.space.hairline,
              borderBottomColor: theme.colors.border,
            }}
          >
            <View style={{ flex: 1 }} />
            <YachaqText role="pill" muted style={{ width: theme.rem * 4, textAlign: 'center' }}>
              {t('settings.interface.v.mobile')}
            </YachaqText>
            <YachaqText role="pill" muted style={{ width: theme.rem * 4, textAlign: 'center' }}>
              {t('settings.interface.v.desktop')}
            </YachaqText>
          </View>
          {controlRows.map((row, index) => (
            <View
              key={row.key}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: theme.space.gutter * 0.9,
                paddingVertical: theme.space.gutter * 0.55,
                borderBottomWidth: index === controlRows.length - 1 ? 0 : theme.space.hairline,
                borderBottomColor: theme.colors.border,
              }}
            >
              <YachaqText role="body" size={theme.rem * 0.9} style={{ flex: 1 }}>
                {row.label}
              </YachaqText>
              <View style={{ width: theme.rem * 4, alignItems: 'center' }}>
                <Switch
                  value={preferences.controlVisibility[row.key].mobile}
                  onValueChange={(value) => void setControl(row.key, 'mobile', value)}
                  trackColor={{ false: theme.colors.border, true: theme.colors.brand }}
                  thumbColor={theme.raw.white}
                  ios_backgroundColor={theme.colors.border}
                />
              </View>
              <View style={{ width: theme.rem * 4, alignItems: 'center' }}>
                <Switch
                  value={preferences.controlVisibility[row.key].desktop}
                  onValueChange={(value) => void setControl(row.key, 'desktop', value)}
                  trackColor={{ false: theme.colors.border, true: theme.colors.brand }}
                  thumbColor={theme.raw.white}
                  ios_backgroundColor={theme.colors.border}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
