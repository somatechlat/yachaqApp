import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';

import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { fetchProjectList, type ProjectListEntry } from '@/api/projects';
import { useT, useLocaleStore } from '@/i18n';
import { useFilesRootStore } from '@/state/files-store';
import { useTheme } from '@/theme';
import { AppBar, Button, Icon, IconBtn, Screen, YachaqText } from '@/ui';

import {
  ActionRow,
  DotPill,
  HeroCard,
  ListGroup,
  SectLabel,
  useActiveChatProject,
} from './project-atoms';

/**
 * Projects tab (mock 1.1 list / 1.2 empty) — real data from the connected agent
 * (`POST /api/projects { action: 'list' }`). Every project shown is an actual
 * project directory the agent reports; there is no sample data. States are
 * real: loading, the agent's own error, a genuinely-empty list, or the projects
 * themselves. The "en uso" chip only appears when the agent reports that the
 * project is bound to the active chat context (real `activate` state).
 *
 * Two real affordances per project: the row opens the project detail
 * (`/projects/[name]`), and "Ver archivos" roots the Files tab at the project's
 * real folder (`/a0/usr/projects/<name>`) via `useFilesRootStore.openProject`.
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`): 'Espacios de
 * trabajo', 'Un lugar para cada tema', 'Cada proyecto tiene sus archivos, sus
 * instrucciones y su propio contexto para el agente.', 'Crear proyecto', 'Tus
 * proyectos', 'Acciones', 'Importar desde Git', 'Clonar un repositorio
 * existente', 'Ver archivos', 'en uso'.
 */

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; projects: ProjectListEntry[] };

/** Real project colour when it's a hex, else the brand accent. */
function accentFor(project: ProjectListEntry, brand: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(project.color) ? project.color : brand;
}

function ProjectRow({
  project,
  accent,
  inUse,
  divider,
  onOpen,
  onOpenFiles,
}: {
  project: ProjectListEntry;
  accent: string;
  /** Real: this project is bound to the active chat context. */
  inUse: boolean;
  divider: boolean;
  onOpen: () => void;
  /** Roots the Files tab at this project's real folder. */
  onOpenFiles: () => void;
}) {
  const theme = useTheme();
  const name = project.title || project.name;
  return (
    <View style={{ borderTopWidth: divider ? theme.space.hairline : 0, borderTopColor: theme.colors.border }}>
      <ActionRow
        letter={name.charAt(0).toUpperCase()}
        accent={accent}
        title={name}
        subtitle={project.description || project.name}
        mono={!project.description}
        right={inUse ? <DotPill label="en uso" /> : undefined}
        chevron={!inUse}
        onPress={onOpen}
        divider={false}
      />
      {/* Real affordance: the project's real folder in the Files tab. */}
      <Pressable
        onPress={onOpenFiles}
        accessibilityRole="button"
        accessibilityLabel={`Ver archivos de ${name}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.55,
          minHeight: 44,
          paddingHorizontal: theme.rem * 0.95,
          paddingBottom: theme.rem * 0.7,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="folder" size={15} color={accent} />
        <YachaqText role="body" weight={600} size={theme.rem * 0.78} color={accent} style={{ flex: 1 }}>
          Ver archivos
        </YachaqText>
        <Icon name="chevron" size={14} color={accent} />
      </Pressable>
    </View>
  );
}

export function ProjectsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const openProject = useFilesRootStore((state) => state.openProject);
  const { projectRef } = useActiveChatProject();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);

  const load_ = useCallback(async () => {
    const result = await fetchProjectList();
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
    (project: ProjectListEntry) => {
      openProject({ name: project.name, title: project.title || project.name });
      router.push('/files');
    },
    [openProject],
  );

  const createProject = useCallback(() => {
    router.push('/projects/new' as Href);
  }, []);

  const projects = load.kind === 'ready' ? load.projects : [];

  return (
    <Screen scroll={false}>
      <AppBar
        title={t('tabs.projects')}
        right={
          projects.length > 0 ? (
            <IconBtn
              name="add"
              onPress={createProject}
              accessibilityLabel="Crear proyecto"
              color={theme.colors.onBrand}
              style={{ backgroundColor: theme.colors.brand, borderColor: theme.colors.brand }}
            />
          ) : (
            <View style={{ width: 38 }} />
          )
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.1, paddingBottom: theme.rem * 2 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.colors.brand} />}
      >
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
            <Button label={t('common.retry')} variant="ghost" onPress={() => void load_()} />
          </View>
        )}

        {load.kind === 'ready' && load.projects.length === 0 && (
          <>
            {/* Empty state (mock 1.2) — the list really is empty. */}
            <View style={{ paddingVertical: theme.rem * 3, alignItems: 'center', gap: theme.rem * 0.6 }}>
              <Icon name="projects" size={30} color={theme.colors.brand} />
              <YachaqText role="card" style={{ textAlign: 'center' }}>
                {t('projects.empty.title')}
              </YachaqText>
              <YachaqText role="body" muted size={theme.rem * 0.85} style={{ textAlign: 'center', maxWidth: theme.rem * 18 }}>
                {t('projects.empty.body')}
              </YachaqText>
              <Button label="Crear proyecto" onPress={createProject} style={{ marginTop: theme.rem * 0.6, alignSelf: 'stretch' }} />
              <Button
                label="Importar desde Git"
                variant="ghost"
                onPress={() => router.push('/projects/import' as Href)}
                style={{ alignSelf: 'stretch' }}
              />
            </View>
          </>
        )}

        {load.kind === 'ready' && load.projects.length > 0 && (
          <>
            <HeroCard
              kick="Espacios de trabajo"
              title="Un lugar para cada tema"
              body="Cada proyecto tiene sus archivos, sus instrucciones y su propio contexto para el agente."
            >
              <Button label="Crear proyecto" onPress={createProject} style={{ marginTop: theme.rem * 0.6, alignSelf: 'stretch' }} />
            </HeroCard>

            <SectLabel>Tus proyectos</SectLabel>
            <ListGroup>
              {load.projects.map((project, index) => (
                <ProjectRow
                  key={project.name}
                  project={project}
                  accent={accentFor(project, theme.colors.brand)}
                  inUse={projectRef?.name === project.name}
                  divider={index > 0}
                  onOpen={() =>
                    router.push({ pathname: '/projects/[name]', params: { name: project.name } } as Href)
                  }
                  onOpenFiles={() => openFiles(project)}
                />
              ))}
            </ListGroup>

            <SectLabel>Acciones</SectLabel>
            <ListGroup>
              <ActionRow
                icon="link"
                title="Importar desde Git"
                subtitle="Clonar un repositorio existente"
                onPress={() => router.push('/projects/import' as Href)}
                divider={false}
              />
            </ListGroup>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
