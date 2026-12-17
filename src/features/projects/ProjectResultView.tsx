import { Pressable, View } from 'react-native';
import { router } from 'expo-router';

import { localizeApiFailure } from '@/api/errors';
import type { ProjectData } from '@/api/projects';
import { useLocaleStore } from '@/i18n';
import { useFilesRootStore } from '@/state/files-store';
import { useTheme } from '@/theme';
import { Button, IconTile, YachaqText } from '@/ui';

import {
  ActionRow,
  ErrorLine,
  GrayPill,
  ListGroup,
  useProjectChatBinding,
} from './project-atoms';

/**
 * "Proyecto creado" (mock screen 3.1) — the real summary the agent returns after
 * `create` / `update` / `clone` (`EditProjectData`). Every line is a real field:
 * the real folder path, the real instruction state, the real
 * `file_structure` limits. The chat action is the real `activate` / `deactivate`
 * binding; with no chat open it shows an honest hint instead of a dead button.
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`): 'Proyecto
 * creado', 'Proyecto clonado', 'Cambios guardados', 'Todo listo para trabajar
 * con tu agente.', 'El repositorio está listo para trabajar.', 'Los cambios
 * quedaron guardados.', 'Instrucciones', 'Definidas', 'Sin instrucciones',
 * 'AGENTS.md incluido', 'sin AGENTS.md', 'Estructura de archivos', 'Desactivada',
 * 'Profundidad', 'archivos', 'Usar en este chat', 'Quitar de este chat',
 * 'Abre un chat para usar este proyecto allí.', 'Ver archivos del proyecto',
 * 'Listo'.
 */

export type ProjectResultMode = 'created' | 'updated' | 'cloned';

const HEADINGS: Record<ProjectResultMode, { title: string; body: string; pill: string }> = {
  created: {
    title: 'Proyecto creado',
    body: 'Todo listo para trabajar con tu agente.',
    pill: 'nuevo',
  },
  cloned: {
    title: 'Proyecto clonado',
    body: 'El repositorio está listo para trabajar.',
    pill: 'clonado',
  },
  updated: {
    title: 'Cambios guardados',
    body: 'Los cambios quedaron guardados.',
    pill: 'guardado',
  },
};

export interface ProjectResultViewProps {
  project: ProjectData;
  mode: ProjectResultMode;
}

export function ProjectResultView({ project, mode }: ProjectResultViewProps) {
  const theme = useTheme();
  const locale = useLocaleStore((state) => state.locale);
  const openProject = useFilesRootStore((state) => state.openProject);
  const { contextId, bound, busy, failure, toggle } = useProjectChatBinding(project.name);

  const heading = HEADINGS[mode];
  const fs = project.fileStructure;

  const openFiles = () => {
    openProject({ name: project.name, title: project.title || project.name });
    router.push('/files');
  };

  return (
    <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.1, paddingBottom: theme.rem * 2 }}>
      <View style={{ alignItems: 'center', gap: theme.rem * 0.5, paddingTop: theme.rem * 1.6 }}>
        <IconTile name="check" size={56} solid />
        <YachaqText role="display" size={theme.rem * 1.7} style={{ marginTop: theme.rem * 0.4 }}>
          {heading.title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.85}>
          {heading.body}
        </YachaqText>
      </View>

      <ListGroup>
        <ActionRow
          letter={(project.title || project.name).charAt(0).toUpperCase()}
          accent={/^#[0-9a-fA-F]{3,8}$/.test(project.color) ? project.color : theme.colors.brand}
          title={project.title || project.name}
          subtitle={`/usr/projects/${project.name}`}
          mono
          right={<GrayPill label={heading.pill} />}
          chevron={false}
          divider={false}
        />
        <ActionRow
          icon="edit"
          title="Instrucciones"
          subtitle={
            project.instructions.trim().length > 0
              ? `Definidas · ${project.includeAgentsMd ? 'AGENTS.md incluido' : 'sin AGENTS.md'}`
              : 'Sin instrucciones'
          }
          chevron={false}
        />
        <ActionRow
          icon="files"
          title="Estructura de archivos"
          subtitle={
            fs.enabled
              ? `Profundidad ${fs.maxDepth} · ${fs.maxFiles} archivos`
              : 'Desactivada'
          }
          chevron={false}
          divider={false}
        />
      </ListGroup>

      {contextId === null ? (
        /* Honest state: there is no chat context to bind the project to. */
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          Abre un chat para usar este proyecto allí.
        </YachaqText>
      ) : (
        <Button
          label={bound ? 'Quitar de este chat' : 'Usar en este chat'}
          onPress={() => void toggle()}
          busy={busy}
          style={{ alignSelf: 'stretch' }}
        />
      )}
      <ErrorLine failure={failure} />

      <Button label="Ver archivos del proyecto" variant="ghost" onPress={openFiles} style={{ alignSelf: 'stretch' }} />

      <Pressable
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/projects');
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Listo"
        hitSlop={8}
        style={({ pressed }) => ({
          alignSelf: 'center',
          paddingVertical: theme.rem * 0.8,
          paddingHorizontal: theme.rem * 1.5,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <YachaqText role="body" muted weight={600} size={theme.rem * 0.88}>
          Listo
        </YachaqText>
      </Pressable>

      {failure !== null ? (
        <YachaqText role="body" muted size={theme.rem * 0.78} style={{ textAlign: 'center' }}>
          {localizeApiFailure(failure, locale)}
        </YachaqText>
      ) : null}
    </View>
  );
}
