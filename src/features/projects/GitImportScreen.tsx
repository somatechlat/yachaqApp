import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import { cloneProject, type ProjectData } from '@/api/projects';
import { useT, useLocaleStore } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, IconBtn, Screen, YachaqText } from '@/ui';

import { ErrorLine, FieldInput, HeroCard, SectLabel } from './project-atoms';
import { ProjectResultView } from './ProjectResultView';

/**
 * Import from Git (mock 3.3) — the real `action: 'clone'`: the agent runs a real
 * `git clone` of the repository into `usr/projects/<name>` and returns the real
 * `EditProjectData`. The access token is the handler's transient `git_token`:
 * used for the clone only, never persisted (it is stripped before save on the
 * server). The folder name field is required because the real handler needs
 * `project.name` (the mock omits it; the agent cannot clone without it).
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`): 'Importar
 * desde Git', 'Clonar repositorio', 'Trae tu trabajo existente', 'El agente
 * clona el repositorio y lo convierte en un proyecto con archivos,
 * instrucciones y estructura propias.', 'Repositorio', 'Nombre (carpeta)',
 * 'URL del repositorio', 'Token de acceso (opcional)', 'Clonar y crear
 * proyecto', 'Cancelar', validation messages.
 */

export function GitImportScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);

  const [name, setName] = useState('');
  const [gitUrl, setGitUrl] = useState('');
  const [gitToken, setGitToken] = useState('');
  const [cloning, setCloning] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [result, setResult] = useState<ProjectData | null>(null);

  const trimmedName = name.trim();
  const nameValid = trimmedName !== '' && trimmedName !== '.' && trimmedName !== '..' && !/[\\/]/.test(trimmedName);
  const urlValid = gitUrl.trim().length > 0;

  const submit = useCallback(async () => {
    if (!nameValid || !urlValid || cloning) return;
    setCloning(true);
    setFailure(null);
    const cloned = await cloneProject({
      name: trimmedName,
      // Not typed here (the mock has no such fields): the cloned repository's
      // own `.a0proj` header supplies title/colour when it has one, otherwise
      // the agent keeps them empty rather than inventing values.
      title: '',
      color: '',
      gitUrl: gitUrl.trim(),
      gitToken,
      includeAgentsMd: true,
    });
    setCloning(false);
    if (cloned.ok) {
      setResult(cloned.value);
    } else {
      setFailure(cloned.failure);
    }
  }, [cloning, gitToken, gitUrl, nameValid, trimmedName, urlValid]);

  if (result !== null) {
    return (
      <Screen>
        <ProjectResultView project={result} mode="cloned" />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={{ paddingBottom: theme.rem * 2 }}>
      {/* Top bar (mock `.topbar`): back + screen title. */}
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
        <YachaqText role="body" weight={700} size={theme.rem * 1.25} style={{ flex: 1 }}>
          {t('projects.import.title')}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 0.9, paddingBottom: theme.rem * 2 }}>
        <HeroCard
          kick={t('projects.import.heroKick')}
          title={t('projects.import.heroTitle')}
          body={t('projects.import.heroBody')}
        />

        <SectLabel>{t('projects.import.sectionRepo')}</SectLabel>
        <FieldInput
          label={t('projects.field.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('projects.import.namePlaceholder')}
          mono
          accessibilityLabel={t('projects.import.nameA11y')}
        />
        {trimmedName !== '' && !nameValid ? (
          <YachaqText role="body" size={theme.rem * 0.78} color="#D9534F">
            {t('projects.name.invalid')}
          </YachaqText>
        ) : null}
        <FieldInput
          label={t('projects.import.urlLabel')}
          value={gitUrl}
          onChangeText={setGitUrl}
          placeholder="https://github.com/equipo/ventas.git"
          mono
          keyboardType="url"
          autoCapitalize="none"
          accessibilityLabel={t('projects.import.urlLabel')}
        />
        <FieldInput
          label={t('projects.import.tokenLabel')}
          value={gitToken}
          onChangeText={setGitToken}
          secureTextEntry
          autoCapitalize="none"
          accessibilityLabel={t('projects.import.tokenA11y')}
        />

        <Button
          label={t('projects.import.submit')}
          onPress={() => void submit()}
          busy={cloning}
          disabled={!nameValid || !urlValid}
          style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.5 }}
        />
        <Button
          label={t('common.cancel')}
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/projects'))}
          style={{ alignSelf: 'stretch' }}
        />
        <ErrorLine failure={failure} />
        {failure !== null ? (
          <YachaqText role="body" muted size={theme.rem * 0.78} style={{ textAlign: 'center' }}>
            {localizeApiFailure(failure, locale)}
          </YachaqText>
        ) : null}
      </View>
    </Screen>
  );
}
