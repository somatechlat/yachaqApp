import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useT } from '@/i18n';
import { modelsErrorText, useModelsStore } from '@/state/models-store';
import { useTheme } from '@/theme';
import { Button, Card, NavHeader, Screen, YachaqText } from '@/ui';

import { PresetsSection, ProvidersSection, SummaryCard } from './models-parts';

/**
 * "Proveedores y claves" (design/yachaq-settings-ux.html, frame 2) — real data
 * from the paired agent's `_model_config` plugin.
 *
 * Nothing here is hardcoded: the active model, presets and per-provider key
 * status come from `model_config_get` / `model_presets` / `api_keys`. When the
 * agent reports no model the screen says so honestly instead of inventing one.
 * API keys are write-only: the app shows only whether a key is set, the entry
 * field never echoes the typed secret, and there is no delete action because
 * the agent's `api_keys` surface has none — a key can only be replaced.
 */
export function ModelsScreen() {
  const theme = useTheme();
  const t = useT();
  const { snapshot, status, failure, busy, loadedAt, reload, selectPreset, setKey } =
    useModelsStore();

  // Real "Actualizado hace …" re-render tick (loadedAt itself is stamped by the
  // store the moment a successful load lands — no render-time impurity).
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <Screen>
      <NavHeader title={t('settings.models.providers')} />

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

      {snapshot ? <SummaryCard loadedAt={loadedAt} now={now} /> : null}
      {snapshot ? <ProvidersSection busy={busy} onSetKey={setKey} /> : null}
      {snapshot ? <PresetsSection busy={busy} onSelect={selectPreset} /> : null}

      <Card inset style={{ marginTop: theme.space.gutter * 1.2 }}>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {t('settings.models.secure')}
        </YachaqText>
      </Card>
    </Screen>
  );
}
