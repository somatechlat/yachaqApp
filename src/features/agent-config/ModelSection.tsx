import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { ModelPreset } from '@/api/model-config';
import { useT } from '@/i18n';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, Pill, YachaqText } from '@/ui';
import { FailureText, MetaLine, SaveStatusLine, SectionBody, SectionTitle } from './parts';

/**
 * "Modelo" — the real model preset picker of the paired agent
 * (`_model_config`). Presets, the current selection and the resolved chat model
 * all come from `model_config_get`; selecting one writes the profile's scoped
 * `model_preset` reference through the real `model_config_set` handler (with
 * the preset's own definition as config, so nothing but the selection changes).
 */
export function ModelSection() {
  const theme = useTheme();
  const t = useT();
  const model = useAgentConfigStore((state) => state.model);
  const modelFailure = useAgentConfigStore((state) => state.modelFailure);
  const modelSave = useAgentConfigStore((state) => state.modelSave);
  const editor = useAgentConfigStore((state) => state.editor);
  const selectModelPreset = useAgentConfigStore((state) => state.selectModelPreset);
  const retryModel = useAgentConfigStore((state) => state.retryModel);

  const [pending, setPending] = useState<string | null>(null);
  const saving = modelSave.phase === 'saving';

  // Nothing loaded yet (initial fetch still running) — the screen shows the
  // global loading state; never an empty heading.
  if (model === null && modelFailure === null) return null;

  return (
    <>
      <SectionTitle>{t('settings.models.model')}</SectionTitle>
      <SectionBody>
        {modelFailure !== null && model === null ? (
          <Card style={{ gap: theme.space.gutter * 0.6 }}>
            <YachaqText role="card" weight={700}>
              {t('settings.models.loadError')}
            </YachaqText>
            <FailureText failure={modelFailure} />
            <Button label={t('common.retry')} variant="primary" onPress={() => void retryModel()} />
          </Card>
        ) : null}

        {model === null ? null : (
          <>
            <Card style={{ gap: theme.space.gutter * 0.6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.space.gutter * 0.5,
                }}
              >
                <YachaqText role="card" weight={700} style={{ flex: 1 }}>
                  {model.modelConfigured
                    ? model.modelConfiguredLabel || model.configuredPreset
                    : t('settings.models.notConfigured')}
                </YachaqText>
                <Pill
                  variant={model.modelConfigured ? 'brand' : 'outline'}
                  label={model.modelConfigured ? t('settings.models.set') : t('settings.models.notset')}
                />
              </View>

              <View style={{ gap: theme.space.gutter * 0.2 }}>
                <MetaLine label={t('settings.models.preset')} value={model.configuredPreset || '—'} mono />
                {editor !== null ? (
                  <MetaLine
                    label={t('settings.models.selection')}
                    value={
                      editor.modelSelection.hasOverride
                        ? t('settings.models.selection.own')
                        : t('settings.models.selection.inherited')
                    }
                  />
                ) : null}
              </View>

              {!model.modelConfigured ? (
                <YachaqText role="body" muted size={theme.rem * 0.82}>
                  {t('settings.models.notConfiguredBody')}
                </YachaqText>
              ) : null}
            </Card>

            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('settings.models.presets')}
            </YachaqText>

            {model.presets.length === 0 ? (
              <Card>
                <YachaqText role="body" muted>
                  {t('settings.models.empty')}
                </YachaqText>
              </Card>
            ) : (
              <View style={{ gap: theme.space.gutter * 0.5 }}>
                {model.presets.map((preset) => (
                  <PresetChoiceRow
                    key={preset.name}
                    preset={preset}
                    active={preset.name === model.configuredPreset}
                    busy={saving && pending === preset.name}
                    disabled={saving}
                    onSelect={async () => {
                      setPending(preset.name);
                      const ok = await selectModelPreset(preset.name);
                      if (!ok) setPending(null);
                    }}
                  />
                ))}
              </View>
            )}

            <SaveStatusLine save={modelSave} savedLabel={t('settings.agent.prompt.saved')} />
          </>
        )}
      </SectionBody>
    </>
  );
}

function PresetChoiceRow({
  preset,
  active,
  busy,
  disabled,
  onSelect,
}: {
  preset: ModelPreset;
  active: boolean;
  busy: boolean;
  disabled: boolean;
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
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Card style={{ paddingVertical: theme.space.gutter * 0.8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.7 }}>
          <View style={{ flex: 1, gap: 2 }}>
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
