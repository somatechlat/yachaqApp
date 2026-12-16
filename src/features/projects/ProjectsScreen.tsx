import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { fetchProjects, type AgentProject } from '@/api/agent';
import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import { useTheme } from '@/theme';
import { AppBar, Eyebrow, Screen, YachaqText } from '@/ui';

/**
 * Projects tab — real data from the connected agent (`POST /api/projects
 * { action: 'list' }`). Every project shown is an actual project directory the
 * agent reports; there is no sample data. States are real: loading, the agent's
 * own error, a genuinely-empty list, or the projects themselves.
 */

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; projects: AgentProject[] };

/** Real project colour when it's a hex, else the brand accent. */
function accentFor(project: AgentProject, brand: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(project.color) ? project.color : brand;
}

function ProjectCard({ project, accent }: { project: AgentProject; accent: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        backgroundColor: theme.colors.card,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        borderTopWidth: 3,
        borderTopColor: accent,
        borderRadius: theme.radius.card,
        padding: theme.rem * 1.15,
        gap: theme.rem * 0.4,
      }}
    >
      <YachaqText role="card" size={theme.rem * 1.02} numberOfLines={1}>
        {project.title || project.name}
      </YachaqText>
      {project.description ? (
        <YachaqText role="body" muted size={theme.rem * 0.82} numberOfLines={2}>
          {project.description}
        </YachaqText>
      ) : (
        <YachaqText role="code" muted size={theme.rem * 0.72} numberOfLines={1}>
          {project.name}
        </YachaqText>
      )}
    </View>
  );
}

export function ProjectsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load_ = useCallback(async () => {
    const result = await fetchProjects();
    if (result.ok) {
      setLoad({ kind: 'ready', projects: result.value });
    } else {
      setLoad({ kind: 'error', failure: result.failure });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load_();
    }, [load_]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load_();
    setRefreshing(false);
  }, [load_]);

  return (
    <Screen scroll={false}>
      <AppBar title={t('tabs.projects')} right={<View style={{ width: 38 }} />} />

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.3, paddingBottom: theme.rem * 2 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.colors.brand} />}
      >
        <Eyebrow label={t('tabs.projects')} />

        {load.kind === 'loading' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('projects.loading')}
            </YachaqText>
          </View>
        )}

        {load.kind === 'error' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <YachaqText role="card" accent style={{ textAlign: 'center' }}>
              {localizeApiFailure(load.failure, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7} style={{ textAlign: 'center' }}>
              {describeApiFailure(load.failure)}
            </YachaqText>
          </View>
        )}

        {load.kind === 'ready' && load.projects.length === 0 && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <YachaqText role="card" style={{ textAlign: 'center' }}>
              {t('projects.empty.title')}
            </YachaqText>
            <YachaqText role="body" muted style={{ textAlign: 'center', maxWidth: theme.rem * 18 }}>
              {t('projects.empty.body')}
            </YachaqText>
          </View>
        )}

        {load.kind === 'ready' && load.projects.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.9 }}>
            {load.projects.map((project) => (
              <View key={project.name} style={{ width: '48%', minWidth: 0 }}>
                <ProjectCard project={project} accent={accentFor(project, theme.colors.brand)} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
