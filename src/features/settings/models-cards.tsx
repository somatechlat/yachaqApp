/**
 * Models screen cards: the hero `SummaryCard` (the real active model +
 * computed key coverage, "actualizado hace …" from the real load time) and
 * `PresetsSection` (the agent's real presets — apply/delete wired to the
 * real store, honest busy/error states). Split out of `models-parts.tsx`
 * (`docs/code/features-settings.md`) under the 650-line rule.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { slotTemperature, type ModelPreset } from '@/api/model-config';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { modelsErrorText, useModelsStore } from '@/state/models-store';
import { useTheme } from '@/theme';
import { Icon, Pill, YachaqText } from '@/ui';
import {
  buildProviders,
  Chip,
  fill,
  formatTokens,
  labelFor,
  msgKey,
} from './models-shared';

/* --------------------------------------------------------------- summary card */

/** "Actualizado hace …" from the real time the last load landed. */
export function updatedLabel(loadedAt: number | null, now: number, t: (key: MessageKey) => string): string {
  if (loadedAt === null) return t(msgKey('settings.models.updatedNow'));
  const minutes = Math.floor((now - loadedAt) / 60000);
  if (minutes < 1) return t(msgKey('settings.models.updatedNow'));
  if (minutes < 60) return fill(t(msgKey('settings.models.updatedAgo')), { m: minutes });
  return fill(t(msgKey('settings.models.updatedHours')), { h: Math.floor(minutes / 60) });
}

/** Hero summary: real active model + computed key coverage (design frame 2). */
export function SummaryCard({ loadedAt, now }: { loadedAt: number | null; now: number }) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  if (!snapshot) return null;

  const chat = snapshot.chat;
  const temp = slotTemperature(chat);
  const configured = snapshot.modelConfigured;
  const providers = buildProviders(snapshot);
  const withKey = providers.filter((p) => p.keyPresent).length;

  return (
    <View style={{ gap: theme.space.gutter * 0.6 }}>
      <YachaqText role="eyebrow" size={8.5} tracking={0.16} accent style={{ marginTop: theme.space.gutter * 1.2 }}>
        {t(msgKey('settings.models.kicker.active'))}
      </YachaqText>
      <View
        style={{
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.planCard,
          backgroundColor: theme.colors.card,
          padding: theme.rem * 1.1,
          gap: theme.rem * 0.65,
        }}
      >
        <YachaqText role="display" size={theme.rem * 1.45}>
          {configured ? snapshot.modelConfiguredLabel : t('settings.models.notConfigured')}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {configured ? t(msgKey('settings.models.heroBody')) : t('settings.models.notConfiguredBody')}
        </YachaqText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5 }}>
          {providers.length > 0 ? (
            <Chip
              tone="ok"
              label={fill(t(msgKey('settings.models.keysCount')), { n: withKey, m: providers.length })}
            />
          ) : null}
          <Chip tone="gray" label={updatedLabel(loadedAt, now, t)} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            paddingTop: theme.rem * 0.8,
            borderTopWidth: theme.space.hairline,
            borderTopColor: theme.colors.border,
            gap: theme.space.gutter,
          }}
        >
          <Stat label={t('settings.models.context')} value={formatTokens(chat.ctxLength)} />
          <Stat label={t('settings.models.temp')} value={temp === null ? '—' : String(temp)} />
          <Stat label={t('settings.models.vision')} value={chat.vision ? t('device.yes') : t('device.no')} />
        </View>
      </View>
    </View>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <YachaqText role="display" style={{ fontSize: theme.rem * 1.35 }}>
        {value}
      </YachaqText>
      <YachaqText role="pill" muted>
        {label}
      </YachaqText>
    </View>
  );
}

/* --------------------------------------------------------------- presets */

export function PresetsSection({
  busy,
  onSelect,
}: {
  busy: boolean;
  onSelect: (name: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  if (!snapshot) return null;

  const presets = snapshot.presets;

  return (
    <View style={{ marginTop: theme.space.gutter * 1.1, gap: theme.space.gutter * 0.55 }}>
      <YachaqText role="eyebrow" size={8.5} tracking={0.15} muted>
        {t('settings.models.presets')}
      </YachaqText>
      {presets.length === 0 ? (
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            padding: theme.rem * 1.1,
          }}
        >
          <YachaqText role="body" muted>
            {t('settings.models.empty')}
          </YachaqText>
        </View>
      ) : (
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            overflow: 'hidden',
          }}
        >
          {presets.map((preset, index) => (
            <PresetRow
              key={preset.name}
              preset={preset}
              active={preset.name === snapshot.selectedPreset}
              busy={busy}
              last={index === presets.length - 1}
              onSelect={onSelect}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function PresetRow({
  preset,
  active,
  busy,
  last,
  onSelect,
}: {
  preset: ModelPreset;
  active: boolean;
  busy: boolean;
  last: boolean;
  onSelect: (name: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshot = useModelsStore((s) => s.snapshot);

  const model = preset.chat;
  const providerName = snapshot ? labelFor(snapshot, model.provider) : null;
  const subtitle = [model.name, providerName].filter((part): part is string => part !== '' && part !== null).join(' · ');

  const select = async () => {
    setPending(true);
    setError(null);
    await onSelect(preset.name);
    const failure = useModelsStore.getState().failure;
    setPending(false);
    setError(failure !== null ? modelsErrorText(failure, t(msgKey('settings.models.selectPresetError'))) : null);
  };

  return (
    <View
      style={{
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.85,
        borderBottomWidth: last ? 0 : theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <Pressable
        onPress={() => void select()}
        disabled={busy || pending}
        accessibilityRole="button"
        accessibilityLabel={preset.name}
        accessibilityState={{ selected: active, disabled: busy || pending, busy: pending }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          minHeight: theme.rem * 2.2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <YachaqText role="body" weight={600} size={theme.rem * 0.95}>
            {preset.name}
          </YachaqText>
          {subtitle !== '' ? (
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {subtitle}
            </YachaqText>
          ) : null}
        </View>
        {pending ? <Icon name="sync" size={20} color={theme.colors.brand} /> : null}
        {active ? <Pill variant="brand" label={t('settings.models.selected')} /> : null}
      </Pressable>
      {error !== null ? (
        <YachaqText role="body" muted size={theme.rem * 0.78} style={{ marginTop: theme.rem * 0.35 }}>
          {error}
        </YachaqText>
      ) : null}
    </View>
  );
}
