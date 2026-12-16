import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { useModelsStore, type ProviderId } from '@/state/models-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  NavHeader,
  Pill,
  Screen,
  SettingsGroup,
  SettingsValueRow,
  YachaqText,
} from '@/ui';

/**
 * Models & API keys (mockup: Yachaq-App-Design/settings-models.html).
 *
 * Secrets are write-only: a key pasted here goes straight into secure hardware
 * storage and only a masked hint + a `keyPresent` flag are shown. The active
 * model configuration is ordinary non-secret config.
 */
export function ModelsScreen() {
  const theme = useTheme();
  const t = useT();
  const { config, providers, hydrate, setKey, removeKey } = useModelsStore();
  const [editing, setEditing] = useState<ProviderId | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const presets: { id: string; label: string; provider: ProviderId; model: string; temp: number }[] = [
    { id: 'fast', label: t('settings.models.preset.fast'), provider: 'openai', model: 'gpt-5-mini', temp: 0.3 },
    { id: 'balanced', label: t('settings.models.preset.balanced'), provider: 'openai', model: 'gpt-5', temp: 0.2 },
    { id: 'deep', label: t('settings.models.preset.deep'), provider: 'anthropic', model: 'claude-4.5', temp: 0.1 },
  ];

  return (
    <Screen>
      <NavHeader title={t('settings.models.eyebrow')} />

      {/* Active configuration */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.4 }}>
        {t('settings.models.active')}
      </YachaqText>
      <Card style={{ marginTop: theme.space.gutter * 0.7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <YachaqText role="card" weight={700}>
              {config.model}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {`${config.provider} · chat`}
            </YachaqText>
          </View>
          <Pill variant="brand" label={t('settings.devices.on')} />
        </View>
        <View
          style={{
            flexDirection: 'row',
            marginTop: theme.space.gutter,
            paddingTop: theme.space.gutter,
            borderTopWidth: theme.space.hairline,
            borderTopColor: theme.colors.border,
            gap: theme.space.gutter,
          }}
        >
          <Stat label={t('settings.models.temp')} value={String(config.temperature)} />
          <Stat label={t('settings.models.context')} value={config.contextWindow} />
          <Stat label={t('settings.models.tools')} value={String(config.tools)} />
        </View>
      </Card>

      {/* Presets */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.5 }}>
        {t('settings.models.presets')}
      </YachaqText>
      <View style={{ marginTop: theme.space.gutter * 0.7, gap: theme.space.gutter * 0.5 }}>
        {presets.map((preset) => {
          const on = config.model === preset.model;
          return (
            <Pressable
              key={preset.id}
              onPress={() =>
                void useModelsStore.getState().setConfig({
                  provider: preset.provider,
                  model: preset.model,
                  temperature: preset.temp,
                })
              }
              accessibilityRole="button"
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <Card style={{ paddingVertical: theme.space.gutter * 0.8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.7 }}>
                  <View style={{ flex: 1 }}>
                    <YachaqText role="card" weight={600}>
                      {preset.label}
                    </YachaqText>
                    <YachaqText role="code" muted size={theme.rem * 0.72}>
                      {`${preset.model} · ${preset.provider}`}
                    </YachaqText>
                  </View>
                  {on ? <Pill variant="brand" label={t('settings.devices.on')} /> : null}
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>

      {/* Providers & keys */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.5 }}>
        {t('settings.models.providers')}
      </YachaqText>
      <View style={{ marginTop: theme.space.gutter * 0.7 }}>
        <SettingsGroup label={t('settings.models.providers')}>
          {providers.map((provider, index) => (
            <View key={provider.id}>
              <SettingsValueRow
                title={provider.label}
                value={provider.keyPresent ? (provider.hint ?? t('settings.models.set')) : t('settings.models.notset')}
                mono
                last
              />
              <View
                style={{
                  flexDirection: 'row',
                  gap: theme.space.gutter * 0.5,
                  paddingHorizontal: theme.space.gutter * 0.9,
                  paddingBottom: theme.space.gutter * 0.8,
                  marginTop: -theme.space.gutter * 0.2,
                  borderBottomWidth: index === providers.length - 1 ? 0 : theme.space.hairline,
                  borderBottomColor: theme.colors.border,
                }}
              >
                {provider.keyPresent ? (
                  <Button
                    label={t('settings.devices.revoke')}
                    variant="ghost"
                    onPress={() => void removeKey(provider.id)}
                  />
                ) : null}
                <Button
                  label={provider.keyPresent ? t('settings.interface.toolargs') : t('settings.models.add')}
                  variant="ghost"
                  onPress={() => {
                    setEditing(provider.id);
                    setDraft('');
                  }}
                />
              </View>
              {editing === provider.id ? (
                <View
                  style={{
                    paddingHorizontal: theme.space.gutter * 0.9,
                    paddingBottom: theme.space.gutter * 0.9,
                    gap: theme.space.gutter * 0.5,
                    borderBottomWidth: index === providers.length - 1 ? 0 : theme.space.hairline,
                    borderBottomColor: theme.colors.border,
                  }}
                >
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="sk-..."
                    placeholderTextColor={theme.colors.muted}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{
                      borderWidth: theme.space.hairline,
                      borderColor: theme.colors.border,
                      borderRadius: theme.radius.card,
                      paddingHorizontal: theme.space.gutter * 0.8,
                      height: theme.rem * 3,
                      color: theme.colors.text,
                      fontFamily: theme.fonts.mono,
                      fontSize: theme.rem * 0.85,
                    }}
                  />
                  <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
                    <Button
                      label={t('common.cancel')}
                      variant="ghost"
                      onPress={() => setEditing(null)}
                    />
                    <Button
                      label={t('common.close')}
                      variant="primary"
                      disabled={draft.length < 8}
                      onPress={async () => {
                        await setKey(provider.id, draft);
                        setEditing(null);
                        setDraft('');
                      }}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ))}
        </SettingsGroup>
      </View>

      <Card inset style={{ marginTop: theme.space.gutter * 1.2 }}>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {t('settings.models.secure')}
        </YachaqText>
      </Card>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <YachaqText role="display" style={{ fontSize: theme.rem * 1.5 }}>
        {value}
      </YachaqText>
      <YachaqText role="pill" muted>
        {label}
      </YachaqText>
    </View>
  );
}
