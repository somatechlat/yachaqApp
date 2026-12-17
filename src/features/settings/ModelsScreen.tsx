import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import {
  modelsErrorText,
  useModelsStore,
} from '@/state/models-store';
import { useTheme } from '@/theme';
import type { ModelPreset } from '@/api/model-config';
import { slotTemperature } from '@/api/model-config';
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
 * Models & API keys — real data from the paired agent's `_model_config` plugin.
 *
 * Nothing here is hardcoded: the active model, presets, and per-provider key
 * status come from `model_config_get` / `model_presets` / `api_keys`. When the
 * agent reports no model, the screen says so honestly instead of inventing one.
 * API keys are write-only: the app shows only whether a key is set.
 */
export function ModelsScreen() {
  const theme = useTheme();
  const t = useT();
  const { snapshot, status, failure, busy, reload, selectPreset, setKey } = useModelsStore();

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <Screen>
      <NavHeader title={t('settings.models.eyebrow')} />

      {status === 'loading' && snapshot === null ? (
        <View style={{ paddingVertical: theme.space.gutter * 3, alignItems: 'center' }}>
          <ActivityIndicator color={theme.colors.brand} />
          <YachaqText role="body" muted style={{ marginTop: theme.space.gutter }}>
            {t('common.loading')}
          </YachaqText>
        </View>
      ) : null}

      {status === 'error' ? (
        <Card style={{ marginTop: theme.space.gutter * 1.4, gap: theme.space.gutter }}>
          <YachaqText role="card" weight={700}>
            {t('settings.models.loadError')}
          </YachaqText>
          <YachaqText role="body" muted>
            {modelsErrorText(failure, t('settings.models.loadError'))}
          </YachaqText>
          <Button label={t('common.retry')} variant="primary" onPress={() => void reload()} />
        </Card>
      ) : null}

      {snapshot ? <ActiveConfig busy={busy} /> : null}
      {snapshot ? <Presets busy={busy} onSelect={selectPreset} /> : null}
      {snapshot ? <Providers busy={busy} onSetKey={setKey} /> : null}

      <Card inset style={{ marginTop: theme.space.gutter * 1.2 }}>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {t('settings.models.secure')}
        </YachaqText>
      </Card>
    </Screen>
  );
}

/* --------------------------------------------------------------- active */

function ActiveConfig({ busy }: { busy: boolean }) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  if (!snapshot) return null;

  const configured = snapshot.modelConfigured;
  const chat = snapshot.chat;
  const temp = slotTemperature(chat);

  return (
    <>
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.4 }}>
        {t('settings.models.active')}
      </YachaqText>
      <Card style={{ marginTop: theme.space.gutter * 0.7, gap: theme.space.gutter }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <YachaqText role="card" weight={700}>
              {configured ? snapshot.modelConfiguredLabel : t('settings.models.notConfigured')}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {snapshot.selectedPreset ? `${snapshot.selectedPreset} · chat` : 'chat'}
            </YachaqText>
          </View>
          <Pill
            variant={configured ? 'brand' : 'outline'}
            label={configured ? t('settings.models.set') : t('settings.models.notset')}
          />
        </View>

        {!configured ? (
          <YachaqText role="body" muted size={theme.rem * 0.82}>
            {t('settings.models.notConfiguredBody')}
          </YachaqText>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            paddingTop: theme.space.gutter,
            borderTopWidth: theme.space.hairline,
            borderTopColor: theme.colors.border,
            gap: theme.space.gutter,
          }}
        >
          <Stat label={t('settings.models.context')} value={formatTokens(chat.ctxLength)} />
          <Stat label={t('settings.models.temp')} value={temp === null ? '—' : String(temp)} />
          <Stat
            label={t('settings.models.vision')}
            value={chat.vision ? t('device.yes') : t('device.no')}
          />
        </View>
      </Card>
      {busy ? (
        <YachaqText role="code" muted size={theme.rem * 0.72} style={{ marginTop: theme.space.gutter * 0.5 }}>
          {t('common.loading')}
        </YachaqText>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------- presets */

function Presets({ busy, onSelect }: { busy: boolean; onSelect: (name: string) => Promise<void> }) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  const [pending, setPending] = useState<string | null>(null);
  if (!snapshot) return null;

  const presets = snapshot.presets;

  return (
    <>
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.5 }}>
        {t('settings.models.presets')}
      </YachaqText>
      {presets.length === 0 ? (
        <Card style={{ marginTop: theme.space.gutter * 0.7 }}>
          <YachaqText role="body" muted>
            {t('settings.models.empty')}
          </YachaqText>
        </Card>
      ) : (
        <View style={{ marginTop: theme.space.gutter * 0.7, gap: theme.space.gutter * 0.5 }}>
          {presets.map((preset) => (
            <PresetRow
              key={preset.name}
              preset={preset}
              active={preset.name === snapshot.selectedPreset}
              busy={busy && pending === preset.name}
              onSelect={async () => {
                setPending(preset.name);
                await onSelect(preset.name);
                setPending(null);
              }}
            />
          ))}
        </View>
      )}
    </>
  );
}

function PresetRow({
  preset,
  active,
  busy,
  onSelect,
}: {
  preset: ModelPreset;
  active: boolean;
  busy: boolean;
  onSelect: () => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const model = preset.chat;
  const subtitle =
    model.provider && model.name
      ? `${model.provider} / ${model.name}`
      : model.name || model.provider || '—';
  return (
    <Pressable
      onPress={() => void onSelect()}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled: busy }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Card style={{ paddingVertical: theme.space.gutter * 0.8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.7 }}>
          <View style={{ flex: 1 }}>
            <YachaqText role="card" weight={600}>
              {preset.name}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {subtitle}
            </YachaqText>
          </View>
          {active ? <Pill variant="brand" label={t('settings.models.selected')} /> : null}
          {busy ? <ActivityIndicator color={theme.colors.brand} /> : null}
        </View>
      </Card>
    </Pressable>
  );
}

/* --------------------------------------------------------------- providers */

function Providers({
  busy,
  onSetKey,
}: {
  busy: boolean;
  onSetKey: (provider: string, secret: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  if (!snapshot) return null;

  // Union of chat + embedding providers, de-duplicated by id, so every provider
  // the agent can use appears exactly once with its real key status.
  const rows = new Map<string, string>();
  for (const p of [...snapshot.chatProviders, ...snapshot.embeddingProviders]) {
    if (!rows.has(p.value)) rows.set(p.value, p.label);
  }
  const providers = [...rows.entries()].map(([id, label]) => ({
    id,
    label,
    keyPresent: snapshot.apiKeyStatus[id] === true,
  }));

  return (
    <>
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.5 }}>
        {t('settings.models.providers')}
      </YachaqText>
      <View style={{ marginTop: theme.space.gutter * 0.7 }}>
        <SettingsGroup label={t('settings.models.providers')}>
          {providers.map((provider, index) => (
            <View key={provider.id}>
              <SettingsValueRow
                title={provider.label}
                value={provider.keyPresent ? t('settings.models.set') : t('settings.models.notset')}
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
                <Button
                  label={provider.keyPresent ? t('settings.models.replace') : t('settings.models.add')}
                  variant="ghost"
                  disabled={busy}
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
                    placeholder={t('settings.models.keyPlaceholder')}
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
                      label={t('settings.models.saveKey')}
                      variant="primary"
                      disabled={draft.length < 8 || busy}
                      onPress={async () => {
                        await onSetKey(provider.id, draft);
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
    </>
  );
}

/* --------------------------------------------------------------- helpers */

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

/** Format a token count like `128000` → `128k`; `null` → `—`. */
function formatTokens(n: number | null): string {
  if (n === null || !Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1000) {
    const k = n / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(n);
}
