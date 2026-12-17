import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ModelSection } from '@/features/agent-config/ModelSection';
import { PromptSection } from '@/features/agent-config/PromptSection';
import { ToolPolicySection } from '@/features/agent-config/ToolPolicySection';
import { FailureText, MetaLine } from '@/features/agent-config/parts';
import { useT } from '@/i18n';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, NavHeader, Pill, Screen, YachaqText } from '@/ui';

/**
 * "Configuración del agente" — a curated mobile editor for the connected
 * agent's system prompt, tool policy and model.
 *
 * Every value on this screen is real: it is loaded from the agent's own
 * `_agent_editor` / `_model_config` plugin APIs (the same backend the web
 * "Agente" editor uses) and every save writes straight back to the agent's
 * profile. There is no device-local copy and no mock data — while loading or
 * after a failure the screen says so honestly instead of inventing config.
 */
export function AgentConfigScreen() {
  const theme = useTheme();
  const t = useT();
  const status = useAgentConfigStore((state) => state.status);
  const failure = useAgentConfigStore((state) => state.failure);
  const editor = useAgentConfigStore((state) => state.editor);
  const profileId = useAgentConfigStore((state) => state.profileId);
  const load = useAgentConfigStore((state) => state.load);
  const reload = useAgentConfigStore((state) => state.reload);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen>
      <NavHeader title={t('settings.agent.title')} badge={profileId ?? undefined} />

      {status !== 'error' && editor === null ? (
        <View style={{ paddingVertical: theme.space.gutter * 3, alignItems: 'center' }}>
          <ActivityIndicator color={theme.colors.brand} />
          <YachaqText role="body" muted style={{ marginTop: theme.space.gutter }}>
            {t('common.loading')}
          </YachaqText>
        </View>
      ) : null}

      {status === 'error' ? (
        <Card style={{ marginTop: theme.space.gutter * 1.4, gap: theme.space.gutter * 0.6 }}>
          <YachaqText role="card" weight={700}>
            No se pudo cargar la configuración del agente.
          </YachaqText>
          {failure !== null ? <FailureText failure={failure} /> : null}
          <Button label={t('common.retry')} variant="primary" onPress={() => void reload()} />
        </Card>
      ) : null}

      {editor !== null ? <ProfileHeader /> : null}
      {editor !== null ? <PromptSection /> : null}
      {editor !== null ? <ToolPolicySection /> : null}
      <ModelSection />
    </Screen>
  );
}

/** The real identity of the profile being edited (from `build_profile_state`). */
function ProfileHeader() {
  const theme = useTheme();
  const t = useT();
  const editor = useAgentConfigStore((state) => state.editor);
  if (editor === null) return null;
  const { profile } = editor;

  return (
    <Card plan style={{ marginTop: theme.space.gutter * 1.2, gap: theme.space.gutter * 0.5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.6 }}>
        <YachaqText role="display" size={theme.rem * 1.3} style={{ flex: 1 }} numberOfLines={2}>
          {profile.title.effective !== ''
            ? profile.title.effective
            : profile.title.inherited !== ''
              ? profile.title.inherited
              : t('settings.agent.profile.fallback')}
        </YachaqText>
        <Pill label={profile.origin} variant="outline" />
      </View>
      {profile.description.effective !== '' ? (
        <YachaqText role="body" muted size={theme.rem * 0.85}>
          {profile.description.effective}
        </YachaqText>
      ) : null}
      <View style={{ gap: theme.space.gutter * 0.2, marginTop: theme.space.gutter * 0.3 }}>
        <MetaLine label={t('settings.agent.profile')} value={profile.id} mono />
        {profile.title.hasOverride ? (
          <MetaLine
            label={t('settings.agent.name')}
            value={
              profile.title.inherited !== ''
                ? t('settings.agent.name.customInherited').replace(
                    '{inherited}',
                    profile.title.inherited,
                  )
                : t('settings.agent.name.custom')
            }
          />
        ) : null}
      </View>
    </Card>
  );
}
