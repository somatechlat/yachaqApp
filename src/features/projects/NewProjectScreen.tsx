import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import {
  createProject,
  fetchProjectList,
  loadProject,
  updateProject,
  type ProjectData,
  type ProjectFileStructure,
} from '@/api/projects';
import { useT, useLocaleStore } from '@/i18n';
import { translate, type MessageKey } from '@/i18n/messages';
import { useTheme } from '@/theme';
import { Button, IconBtn, Screen, Toggle, YachaqText } from '@/ui';

import {
  ColorSwatches,
  DEFAULT_FILE_STRUCTURE,
  ErrorLine,
  FieldInput,
  PROJECT_COLORS,
  SectLabel,
} from './project-atoms';
import { ProjectResultView, type ProjectResultMode } from './ProjectResultView';

/**
 * New / edit project wizard (mock screens 2.1–2.3): three steps over the real
 * `BasicProjectData` fields `create` / `update` accept — identity, agent
 * instructions and file-structure injection. The submit is the real
 * `POST /api/projects { action: 'create' | 'update' }`; the result screen
 * (mock 3.1) renders the real `EditProjectData` the agent returns.
 *
 * Routes: `/projects/new` (create), `/projects/new?edit=<name>` (edit),
 * `/projects/new?duplicate=<name>` (duplicate — a real `create` with the loaded
 * project's data under a new folder name typed by the user).
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`): 'Nuevo
 * proyecto', 'Editar proyecto', 'Duplicar proyecto', 'PASO', 'Identidad',
 * 'Instrucciones', 'Archivos', 'Nombre', 'Nombre (carpeta)', 'Título',
 * 'Descripción', 'Color', 'Continuar', 'Instrucciones para el agente',
 * 'Comportamiento', 'Incluir AGENTS.md', 'El agente lee las instrucciones del
 * repositorio', 'Campo real · include_agents_md', 'Estructura para el agente',
 * 'Mostrar estructura al agente', 'El árbol de archivos se inyecta en cada
 * conversación', 'Límites', 'Profundidad', 'Máx. archivos', 'Carpetas',
 * 'Líneas', 'Exclusiones (gitignore)', 'Crear proyecto', 'Guardar cambios',
 * 'La carpeta no se puede renombrar.', validation messages.
 */

type Mode = 'create' | 'edit' | 'duplicate';
type Step = 'identity' | 'instructions' | 'files';

const STEP_ORDER: Step[] = ['identity', 'instructions', 'files'];
const STEP_KEYS: Record<Step, MessageKey> = {
  identity: 'projects.new.stepIdentity',
  instructions: 'projects.new.stepInstructions',
  files: 'projects.new.stepFiles',
};

interface FormState {
  name: string;
  title: string;
  description: string;
  color: string;
  instructions: string;
  includeAgentsMd: boolean;
  structureEnabled: boolean;
  depth: string;
  maxFiles: string;
  maxFolders: string;
  maxLines: string;
  gitignore: string;
}

/** Create-mode defaults = the server's own defaults (`helpers/projects.py`). */
function blankForm(): FormState {
  return {
    name: '',
    title: '',
    description: '',
    color: PROJECT_COLORS[0],
    instructions: '',
    includeAgentsMd: true,
    structureEnabled: DEFAULT_FILE_STRUCTURE.enabled,
    depth: String(DEFAULT_FILE_STRUCTURE.maxDepth),
    maxFiles: String(DEFAULT_FILE_STRUCTURE.maxFiles),
    maxFolders: String(DEFAULT_FILE_STRUCTURE.maxFolders),
    maxLines: String(DEFAULT_FILE_STRUCTURE.maxLines),
    gitignore: DEFAULT_FILE_STRUCTURE.gitignore,
  };
}

/** Edit / duplicate prefill — the real `EditProjectData` the agent returns. */
function formFrom(project: ProjectData, mode: Mode): FormState {
  return {
    name: mode === 'duplicate' ? '' : project.name,
    title: project.title,
    description: project.description,
    color: /^#[0-9a-fA-F]{3,8}$/.test(project.color) ? project.color : PROJECT_COLORS[0],
    instructions: project.instructions,
    includeAgentsMd: project.includeAgentsMd,
    structureEnabled: project.fileStructure.enabled,
    depth: String(project.fileStructure.maxDepth),
    maxFiles: String(project.fileStructure.maxFiles),
    maxFolders: String(project.fileStructure.maxFolders),
    maxLines: String(project.fileStructure.maxLines),
    gitignore: project.fileStructure.gitignore,
  };
}

/** Client-side mirror of `helpers/projects.py::validate_project_name`. */
function nameErrorFor(name: string, taken: ReadonlySet<string>, mode: Mode): string | null {
  const locale = useLocaleStore.getState().locale;
  const candidate = name.trim();
  if (candidate === '') return translate(locale, 'projects.name.required');
  if (candidate === '.' || candidate === '..' || /[\\/]/.test(candidate)) {
    return translate(locale, 'projects.name.invalid');
  }
  if (mode !== 'edit' && taken.has(candidate)) return translate(locale, 'projects.name.taken');
  return null;
}

/** Non-negative integer field, exactly like the server's settings expect. */
function parseCount(text: string): number | null {
  const candidate = text.trim();
  return /^\d+$/.test(candidate) ? Number(candidate) : null;
}

export function NewProjectScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const params = useLocalSearchParams<{ edit?: string; duplicate?: string }>();

  const editParam = typeof params.edit === 'string' && params.edit !== '' ? params.edit : null;
  const duplicateParam =
    typeof params.duplicate === 'string' && params.duplicate !== '' ? params.duplicate : null;
  const mode: Mode = editParam !== null ? 'edit' : duplicateParam !== null ? 'duplicate' : 'create';
  const sourceName = editParam ?? duplicateParam;

  const [step, setStep] = useState<Step>('identity');
  const [form, setForm] = useState<FormState>(blankForm);
  const [source, setSource] = useState<ProjectData | null>(null);
  const [preload, setPreload] = useState<{ kind: 'loading' | 'ready' | 'error'; failure: ApiFailure | null }>(
    { kind: mode === 'create' ? 'ready' : 'loading', failure: null },
  );
  const [taken, setTaken] = useState<ReadonlySet<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [result, setResult] = useState<{ project: ProjectData; mode: ProjectResultMode } | null>(null);

  const preloadSource = useCallback(async () => {
    if (sourceName === null) return;
    const loaded = await loadProject(sourceName);
    if (!loaded.ok) {
      setPreload({ kind: 'error', failure: loaded.failure });
      return;
    }
    setSource(loaded.value);
    setForm(formFrom(loaded.value, mode));
    setPreload({ kind: 'ready', failure: null });
  }, [mode, sourceName]);

  const preloadTaken = useCallback(async () => {
    if (mode === 'edit') return;
    // Real names already on the agent — for honest duplicate-name validation.
    const list = await fetchProjectList();
    if (list.ok) setTaken(new Set(list.value.map((entry) => entry.name)));
  }, [mode]);

  // One-shot preload for edit / duplicate modes and the taken-name check.
  const preloadedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (preloadedRef.current) return;
      preloadedRef.current = true;
      if (mode !== 'create') void preloadSource();
      void preloadTaken();
    }, [mode, preloadSource, preloadTaken]),
  );

  const patch = useCallback((fields: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...fields }));
  }, []);

  const nameError = nameErrorFor(form.name, taken, mode);
  const counts = useMemo(
    () => ({
      depth: parseCount(form.depth),
      maxFiles: parseCount(form.maxFiles),
      maxFolders: parseCount(form.maxFolders),
      maxLines: parseCount(form.maxLines),
    }),
    [form.depth, form.maxFiles, form.maxFolders, form.maxLines],
  );
  const countsValid =
    counts.depth !== null &&
    counts.maxFiles !== null &&
    counts.maxFolders !== null &&
    counts.maxLines !== null;

  const stepIndex = STEP_ORDER.indexOf(step);
  const heading =
    mode === 'edit'
      ? t('projects.new.titleEdit')
      : mode === 'duplicate'
        ? t('projects.new.titleDuplicate')
        : t('projects.new.titleCreate');

  const goNext = useCallback(() => {
    if (step === 'identity' && nameError !== null) return;
    const index = STEP_ORDER.indexOf(step);
    if (index < STEP_ORDER.length - 1) setStep(STEP_ORDER[index + 1]);
  }, [nameError, step]);

  const submit = useCallback(async () => {
    if (nameError !== null || !countsValid || submitting) return;
    const fileStructure: ProjectFileStructure = {
      enabled: form.structureEnabled,
      maxDepth: counts.depth ?? 0,
      maxFiles: counts.maxFiles ?? 0,
      maxFolders: counts.maxFolders ?? 0,
      maxLines: counts.maxLines ?? 0,
      gitignore: form.gitignore,
    };
    setSubmitting(true);
    setFailure(null);
    const result_ =
      mode === 'edit' && source !== null
        ? await updateProject(source, {
            title: form.title,
            description: form.description,
            instructions: form.instructions,
            includeAgentsMd: form.includeAgentsMd,
            color: form.color,
            gitUrl: source.gitUrl,
            fileStructure,
          })
        : await createProject({
            name: form.name.trim(),
            title: form.title,
            description: form.description,
            instructions: form.instructions,
            includeAgentsMd: form.includeAgentsMd,
            color: form.color,
            // A wizard-created folder is not a git clone: no remote unless the
            // source project being duplicated really has one.
            gitUrl: source?.gitUrl ?? '',
            fileStructure,
          });
    setSubmitting(false);
    if (result_.ok) {
      setResult({ project: result_.value, mode: mode === 'edit' ? 'updated' : 'created' });
    } else {
      setFailure(result_.failure);
    }
  }, [counts, countsValid, form, mode, source, submitting, nameError]);

  if (result !== null) {
    return (
      <Screen>
        <ProjectResultView project={result.project} mode={result.mode} />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={{ paddingBottom: theme.rem * 2 }}>
      {/* Top bar (mock `.topbar`): back, title, real step counter. */}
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
          {heading}
        </YachaqText>
        <YachaqText role="code" size={9} tracking={0.12} color={theme.colors.subtle}>
          {t('projects.new.stepCounter').replace('{current}', String(stepIndex + 1))}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 0.9 }}>
        {preload.kind === 'loading' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('common.loading')}
            </YachaqText>
          </View>
        )}

        {preload.kind === 'error' && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <YachaqText role="card" accent style={{ textAlign: 'center' }}>
              {preload.failure !== null ? localizeApiFailure(preload.failure, locale) : ''}
            </YachaqText>
            <Button
              label={t('common.retry')}
              variant="ghost"
              onPress={() => {
                setPreload({ kind: 'loading', failure: null });
                void preloadSource();
              }}
            />
          </View>
        )}

        {preload.kind === 'ready' && (
          <>
            {/* Step segment (mock `.seg`) over the three real field groups. */}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t('projects.new.stepsA11y')}
              style={{
                flexDirection: 'row',
                backgroundColor: theme.colors.card,
                borderWidth: theme.space.hairline,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.pill,
                padding: 4,
                gap: 4,
              }}
            >
              {STEP_ORDER.map((option) => {
                const on = option === step;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setStep(option)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t(STEP_KEYS[option])}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 40,
                      borderRadius: theme.radius.pill,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on
                        ? theme.colors.brand
                        : pressed
                          ? theme.colors.brandSoft
                          : 'transparent',
                    })}
                  >
                    <YachaqText
                      role="body"
                      weight={600}
                      size={theme.rem * 0.82}
                      color={on ? theme.colors.onBrand : theme.colors.muted}
                    >
                      {t(STEP_KEYS[option])}
                    </YachaqText>
                  </Pressable>
                );
              })}
            </View>

            {step === 'identity' && (
              <>
                <SectLabel>{t('projects.new.nameSection')}</SectLabel>
                <FieldInput
                  label={t('projects.field.name')}
                  value={form.name}
                  onChangeText={(name) => patch({ name })}
                  placeholder={t('projects.new.namePlaceholder')}
                  mono
                  editable={mode !== 'edit'}
                  accessibilityLabel={t('projects.new.nameA11y')}
                />
                {mode === 'edit' ? (
                  <YachaqText role="code" muted size={theme.rem * 0.68}>
                    {t('projects.new.folderFixed')}
                  </YachaqText>
                ) : null}
                {nameError !== null && form.name.length > 0 ? (
                  <YachaqText role="body" size={theme.rem * 0.78} color="#D9534F">
                    {nameError}
                  </YachaqText>
                ) : null}
                <FieldInput
                  label={t('projects.new.titleField')}
                  value={form.title}
                  onChangeText={(title) => patch({ title })}
                  accessibilityLabel={t('projects.new.titleA11y')}
                />
                <FieldInput
                  label={t('projects.new.descriptionField')}
                  value={form.description}
                  onChangeText={(description) => patch({ description })}
                  multiline
                  minHeight={86}
                  accessibilityLabel={t('projects.new.descriptionA11y')}
                />
                <SectLabel style={{ marginTop: theme.rem * 0.5 }}>{t('projects.new.colorSection')}</SectLabel>
                <ColorSwatches value={form.color} onChange={(color) => patch({ color })} />
                <Button label={t('projects.new.continue')} onPress={goNext} disabled={nameError !== null} style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.6 }} />
              </>
            )}

            {step === 'instructions' && (
              <>
                <SectLabel>{t('projects.new.instructionsSection')}</SectLabel>
                <FieldInput
                  value={form.instructions}
                  onChangeText={(instructions) => patch({ instructions })}
                  placeholder={t('projects.new.instructionsPlaceholder')}
                  multiline
                  minHeight={150}
                  accessibilityLabel={t('projects.new.instructionsSection')}
                />
                <SectLabel style={{ marginTop: theme.rem * 0.5 }}>{t('projects.new.behaviorSection')}</SectLabel>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.rem * 0.8,
                    borderWidth: theme.space.hairline,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radius.card,
                    backgroundColor: theme.colors.card,
                    paddingHorizontal: theme.rem * 0.95,
                    paddingVertical: theme.rem * 0.9,
                    minHeight: 52,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <YachaqText role="body" weight={600} size={theme.rem * 0.94}>
                      {t('projects.new.includeAgentsMd')}
                    </YachaqText>
                    <YachaqText role="body" muted size={theme.rem * 0.78}>
                      {t('projects.new.includeAgentsMdHint')}
                    </YachaqText>
                  </View>
                  <Toggle
                    value={form.includeAgentsMd}
                    onChange={(includeAgentsMd) => patch({ includeAgentsMd })}
                    accessibilityLabel={t('projects.new.includeAgentsMd')}
                  />
                </View>
                <YachaqText role="code" muted size={8} tracking={0.1}>
                  {t('projects.new.realField').replace('{field}', 'include_agents_md')}
                </YachaqText>
                <Button label={t('projects.new.continue')} onPress={goNext} style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.6 }} />
              </>
            )}

            {step === 'files' && (
              <>
                <SectLabel>{t('projects.new.structureSection')}</SectLabel>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.rem * 0.8,
                    borderWidth: theme.space.hairline,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radius.card,
                    backgroundColor: theme.colors.card,
                    paddingHorizontal: theme.rem * 0.95,
                    paddingVertical: theme.rem * 0.9,
                    minHeight: 52,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <YachaqText role="body" weight={600} size={theme.rem * 0.94}>
                      {t('projects.new.showStructure')}
                    </YachaqText>
                    <YachaqText role="body" muted size={theme.rem * 0.78}>
                      {t('projects.new.showStructureHint')}
                    </YachaqText>
                  </View>
                  <Toggle
                    value={form.structureEnabled}
                    onChange={(structureEnabled) => patch({ structureEnabled })}
                    accessibilityLabel={t('projects.new.showStructure')}
                  />
                </View>
                <SectLabel style={{ marginTop: theme.rem * 0.5 }}>{t('projects.new.limitsSection')}</SectLabel>
                <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      label={t('projects.new.depthField')}
                      value={form.depth}
                      onChangeText={(depth) => patch({ depth })}
                      keyboardType="numeric"
                      mono
                      accessibilityLabel={t('projects.new.depthA11y')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      label={t('projects.new.maxFilesField')}
                      value={form.maxFiles}
                      onChangeText={(maxFiles) => patch({ maxFiles })}
                      keyboardType="numeric"
                      mono
                      accessibilityLabel={t('projects.new.maxFilesA11y')}
                    />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      label={t('projects.new.maxFoldersField')}
                      value={form.maxFolders}
                      onChangeText={(maxFolders) => patch({ maxFolders })}
                      keyboardType="numeric"
                      mono
                      accessibilityLabel={t('projects.new.maxFoldersA11y')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FieldInput
                      label={t('projects.new.maxLinesField')}
                      value={form.maxLines}
                      onChangeText={(maxLines) => patch({ maxLines })}
                      keyboardType="numeric"
                      mono
                      accessibilityLabel={t('projects.new.maxLinesA11y')}
                    />
                  </View>
                </View>
                {!countsValid ? (
                  <YachaqText role="body" size={theme.rem * 0.78} color="#D9534F">
                    {t('projects.new.countsInvalid')}
                  </YachaqText>
                ) : null}
                <SectLabel style={{ marginTop: theme.rem * 0.5 }}>{t('projects.new.gitignoreSection')}</SectLabel>
                <FieldInput
                  value={form.gitignore}
                  onChangeText={(gitignore) => patch({ gitignore })}
                  multiline
                  minHeight={86}
                  mono
                  accessibilityLabel={t('projects.new.gitignoreA11y')}
                />
                <Button
                  label={mode === 'edit' ? t('projects.new.saveChanges') : t('projects.create')}
                  onPress={() => void submit()}
                  busy={submitting}
                  disabled={nameError !== null || !countsValid}
                  style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.6 }}
                />
                <ErrorLine failure={failure} />
              </>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
