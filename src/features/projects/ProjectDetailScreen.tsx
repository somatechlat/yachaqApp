import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';

import { localizeApiFailure, apiFailure, type ApiFailure } from '@/api/errors';
import { deleteProject, loadProject, type ProjectData } from '@/api/projects';
import { useT, useLocaleStore } from '@/i18n';
import { useFilesRootStore } from '@/state/files-store';
import { useTheme } from '@/theme';
import { Button, IconBtn, Screen, YachaqText } from '@/ui';

import {
  ActionRow,
  DANGER,
  ErrorLine,
  GrayPill,
  HeroCard,
  ListGroup,
  SectLabel,
  useProjectChatBinding,
} from './project-atoms';

/**
 * Project detail (mock 3.2) — the real `EditProjectData` of `action: 'load'`:
 * the real instruction / knowledge file counts, the real git state
 * (`GitStatusData`), and the real chat binding (`activate` / `deactivate`).
 * Actions are the real handlers: Files (project folder root), Editar (the
 * wizard with the loaded fields), Duplicar (a real `create` with the project's
 * data under a name the user types) and Eliminar with confirmation.
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`): 'Proyecto',
 * 'elementos', 'git:', 'limpio', 'sucio', 'Trabajo', 'Archivos del proyecto',
 * 'Abre en Archivos, limitado a este proyecto', 'Usar en este chat', 'Quitar de
 * este chat', 'El agente trabaja dentro del proyecto', 'Abre un chat para usar
 * este proyecto allí.', 'Gestión', 'Editar', 'Nombre, instrucciones y
 * estructura', 'Duplicar', 'Copia el proyecto y sus ajustes', 'Eliminar
 * proyecto', 'Requiere confirmación', '¿Eliminar', 'Esta acción borra sus
 * archivos.', 'Eliminar'.
 */

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; project: ProjectData };

export function ProjectDetailScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const openProject = useFilesRootStore((state) => state.openProject);
  const params = useLocalSearchParams<{ name: string }>();
  const name = typeof params.name === 'string' ? params.name : '';

  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const chat = useProjectChatBinding(name);

  const load_ = useCallback(async () => {
    if (name === '') {
      setLoad({ kind: 'error', failure: apiFailure('invalid_response', 'missing project name') });
      return;
    }
    setLoad({ kind: 'loading' });
    const result = await loadProject(name);
    if (result.ok) {
      setLoad({ kind: 'ready', project: result.value });
    } else {
      setLoad({ kind: 'error', failure: result.failure });
    }
  }, [name]);

  useFocusEffect(
    useCallback(() => {
      void load_();
    }, [load_]),
  );

  const openFiles = useCallback(
    (project: ProjectData) => {
      openProject({ name: project.name, title: project.title || project.name });
      router.push('/files');
    },
    [openProject],
  );

  const doDelete = useCallback(
    (project: ProjectData) => {
      Alert.alert(
        t('projects.detail.deleteTitle'),
        t('projects.detail.deleteMessage').replace('{name}', project.title || project.name),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('conversations.delete'),
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setDeleting(true);
                setFailure(null);
                const result = await deleteProject(project.name);
                setDeleting(false);
                if (result.ok) {
                  if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace('/projects');
                  }
                } else {
                  setFailure(result.failure);
                }
              })();
            },
          },
        ],
      );
    },
    [t],
  );

  const project = load.kind === 'ready' ? load.project : null;
  const title = project !== null ? project.title || project.name : name;
  const chatFailure = chat.failure;

  return (
    <Screen contentStyle={{ paddingBottom: theme.rem * 2 }}>
      {/* Top bar (mock `.topbar`): back, real title, real "en uso" pill. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          paddingHorizontal: theme.rem * 0.95,
          paddingVertical: theme.rem * 0.8,
        }}
      >
        <IconBtn
          name="back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/projects'))}
          accessibilityLabel={t('common.back')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
        <YachaqText role="body" weight={700} size={theme.rem * 1.25} numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </YachaqText>
        {chat.bound ? <GrayPill label={t('projects.list.inUse')} /> : null}
      </View>

      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.05, paddingBottom: theme.rem * 2 }}>
        {load.kind === 'loading' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('common.loading')}
            </YachaqText>
          </View>
        )}

        {load.kind === 'error' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <YachaqText role="card" accent style={{ textAlign: 'center' }}>
              {localizeApiFailure(load.failure, locale)}
            </YachaqText>
            <Button label={t('common.retry')} variant="ghost" onPress={() => void load_()} />
          </View>
        )}

        {project !== null && (
          <>
            <HeroCard
              kick={t('projects.detail.kick')}
              title={project.title || project.name}
              body={project.description || project.name}
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5, marginTop: theme.rem * 0.5 }}>
                <GrayPill
                  label={t('projects.detail.elements').replace(
                    '{count}',
                    String(project.instructionFilesCount + project.knowledgeFilesCount),
                  )}
                />
                {project.gitStatus.isGitRepo && project.gitStatus.currentBranch !== '' ? (
                  <GrayPill label={`git: ${project.gitStatus.currentBranch}`} />
                ) : null}
                {project.gitStatus.isGitRepo ? (
                  <GrayPill label={project.gitStatus.isDirty ? t('projects.detail.gitDirty') : t('projects.detail.gitClean')} />
                ) : null}
              </View>
              {project.gitStatus.error !== null ? (
                <YachaqText role="code" muted size={theme.rem * 0.68} style={{ marginTop: theme.rem * 0.4 }}>
                  {project.gitStatus.error}
                </YachaqText>
              ) : null}
            </HeroCard>

            <SectLabel>{t('projects.detail.workSection')}</SectLabel>
            <ListGroup>
              <ActionRow
                icon="folder"
                title={t('projects.detail.openFiles')}
                subtitle={t('projects.detail.openFilesHint')}
                onPress={() => openFiles(project)}
                divider={false}
              />
              <ActionRow
                icon="chat"
                title={chat.bound ? t('projects.chat.unbind') : t('projects.chat.bind')}
                subtitle={
                  chat.contextId === null
                    ? t('projects.chat.noChatHint')
                    : t('projects.detail.bindHint')
                }
                onPress={chat.contextId === null ? undefined : () => void chat.toggle()}
                divider={false}
              />
            </ListGroup>
            <ErrorLine failure={chatFailure} />

            <SectLabel>{t('projects.detail.manageSection')}</SectLabel>
            <ListGroup>
              <ActionRow
                icon="edit"
                title={t('projects.detail.edit')}
                subtitle={t('projects.detail.editHint')}
                onPress={() =>
                  router.push({ pathname: '/projects/new', params: { edit: project.name } } as Href)
                }
                divider={false}
              />
              <ActionRow
                icon="export"
                title={t('projects.detail.duplicate')}
                subtitle={t('projects.detail.duplicateHint')}
                onPress={() =>
                  router.push({ pathname: '/projects/new', params: { duplicate: project.name } } as Href)
                }
                divider={false}
              />
              <ActionRow
                icon="close"
                title={t('projects.detail.deleteTitle')}
                titleColor={DANGER}
                subtitle={deleting ? t('projects.detail.deleting') : t('projects.detail.deleteHint')}
                onPress={deleting ? undefined : () => doDelete(project)}
                divider={false}
              />
            </ListGroup>
            <ErrorLine failure={failure} />
          </>
        )}
      </View>
    </Screen>
  );
}
