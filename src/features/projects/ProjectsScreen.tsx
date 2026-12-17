import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { fetchProjects, type AgentProject } from '@/api/agent';
import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import { useFilesRootStore } from '@/state/files-store';
import { useTheme } from '@/theme';
import { AppBar, Eyebrow, Icon, Screen, YachaqText } from '@/ui';

/**
 * Projects tab — real data from the connected agent (`POST /api/projects
 * { action: 'list' }`). Every project shown is an actual project directory the
 * agent reports; there is no sample data. States are real: loading, the agent's
 * own error, a genuinely-empty list, or the projects themselves.
 *
 * Tapping a project opens the Files tab rooted at that project's real folder
 * (`/a0/usr/projects/<name>`) — the only other visible Files root besides the
 * agent's working directory. The Files tab stays locked there until the user
 * taps "Todos mis archivos" there.
 */

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; projects: AgentProject[] };

/** Real project colour when it's a hex, else the brand accent. */
function accentFor(project: AgentProject, brand: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(project.color) ? project.color : brand;
}

function ProjectCard({
  project,
  accent,
  onOpenFiles,
}: {
  project: AgentProject;
  accent: string;
  /** Opens the Files tab rooted at this project's real folder. */
  onOpenFiles: () => void;
}) {
  const theme = useTheme();
  const name = project.title || project.name;
  return (
    <Pressable
      onPress={onOpenFiles}
      accessibilityRole="button"
      accessibilityLabel={`Abrir archivos de ${name}`}
      style={({ pressed }) => ({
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
        opacity: pressed ? 0.85 : 1,
      })}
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
      {/* Real affordance: this row opens the project's real folder in Files. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.35,
          marginTop: theme.rem * 0.3,
        }}
      >
        <Icon name="folder" size={15} color={accent} />
        <YachaqText role="body" weight={700} size={theme.rem * 0.8} color={accent} numberOfLines={1} style={{ flex: 1 }}>
          Ver archivos
        </YachaqText>
        <Icon name="chevron" size={15} color={accent} />
      </View>
    </Pressable>
  );
}

export function ProjectsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const openProject = useFilesRootStore((state) => state.openProject);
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

  /** Root the Files tab at the project's real folder and navigate there. */
  const openFiles = useCallback(
    (project: AgentProject) => {
      openProject({ name: project.name, title: project.title || project.name });
      router.push('/files');
    },
    [openProject],
  );

  return (
    <Screen scroll={false}>
      <AppBar title={t('tabs.projects')} right={<View style={{ width: 38 }} />} />

      <ScrollView
        style={{ flex: 1 }}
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
                <ProjectCard
                  project={project}
                  accent={accentFor(project, theme.colors.brand)}
                  onOpenFiles={() => openFiles(project)}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
