import { useMemo, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { MASTER_PROMPT_FILE, type AgentPromptEntry } from '@/api/agent-config';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, Pill, YachaqText } from '@/ui';
import { MetaLine, SaveStatusLine, SectionBody, SectionTitle } from './parts';
import {
  changedSegments,
  countWords,
  formatCount,
  parsePromptSegments,
  replaceSegmentBody,
} from './prompt-sections';
import { PromptSectionCard } from './PromptSectionCard';

/**
 * Real server `entry.state` strings (`helpers/editor.py:build_prompt_catalog`)
 * mapped to human labels — the raw values are English server text and must not
 * leak into the UI. Unknown future values fall back to the raw state, which is
 * still honest (real data) rather than a wrong translation.
 */
const PROMPT_STATE_KEYS: Record<string, MessageKey> = {
  'Overridden here': 'settings.agent.state.overridden',
  'Overridden here (empty)': 'settings.agent.state.overriddenEmpty',
  Inherited: 'settings.agent.state.inherited',
  'Plugin-provided': 'settings.agent.state.plugin',
  Conflict: 'settings.agent.state.conflict',
  Unavailable: 'settings.agent.state.unavailable',
};

/** The master prompt entry as the agent currently reports it. */
function currentEntry(): AgentPromptEntry | null {
  const editor = useAgentConfigStore.getState().editor;
  return editor?.prompts.find((prompt) => prompt.filename === MASTER_PROMPT_FILE) ?? null;
}

/**
 * "Prompt del sistema" — a real editor for the agent's master instructions
 * prompt (`agent.system.main.specifics.md`, the `SPECIFICS_FILE` of
 * `helpers/editor.py`). The text shown is the real effective prompt from the
 * agent's `prompt_catalog`, and Save writes `patch.prompts.set` through the
 * `agent_editor` handler — the same write the web editor performs.
 *
 * The prompt's real markdown headings become section cards (approved mock,
 * `design/yachaq-settings-ux.html` frame 1): one scoped editor open at a time,
 * a real local "Sin cambios / Editado" status computed against the loaded
 * text, and the full-document editor kept available as "Vista documento
 * completo" for power users. Nothing here is invented — sections, titles,
 * previews and counts all come from the agent's own text.
 */
export function PromptSection() {
  const theme = useTheme();
  const t = useT();
  const editor = useAgentConfigStore((state) => state.editor);
  const promptSave = useAgentConfigStore((state) => state.promptSave);
  const savePrompt = useAgentConfigStore((state) => state.savePrompt);
  const resetPrompt = useAgentConfigStore((state) => state.resetPrompt);

  const entry =
    editor?.prompts.find((prompt) => prompt.filename === MASTER_PROMPT_FILE) ?? null;

  const effective = entry?.effective ?? '';
  // The draft starts from the agent's real text and is re-synced explicitly
  // after every successful save/reset — never silently overwritten mid-edit.
  const [baseline, setBaseline] = useState(() => effective);
  const [draft, setDraft] = useState(() => effective);
  // Sections view first; the full-document editor stays one tap away.
  const [view, setView] = useState<'sections' | 'document'>('sections');
  // Exactly one section editor is open at a time (approved mock, frame 1).
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const segments = useMemo(() => parsePromptSegments(draft), [draft]);
  const baselineSegments = useMemo(() => parsePromptSegments(baseline), [baseline]);
  const edited = useMemo(
    () => changedSegments(draft, segments, baseline, baselineSegments),
    [draft, segments, baseline, baselineSegments],
  );

  const saving = promptSave.phase === 'saving';
  const unreadable = entry !== null && entry.error !== '';
  const dirty = draft !== baseline;
  const changedCount = edited.filter(Boolean).length;
  const canSave = !saving && !unreadable && dirty && draft.trim() !== '';

  // Computed counts — never hardcoded (approved mock, "N secciones · M palabras").
  const hasSections = segments.some((segment) => segment.heading !== '');
  const sectionTotal = segments.reduce(
    (total, segment) => total + (segment.heading !== '' ? 1 : 0),
    0,
  );
  const totalWords = segments.reduce(
    (total, segment) =>
      total + countWords(`${segment.title} ${draft.slice(segment.bodyStart, segment.end)}`),
    0,
  );

  const wordsLabel = (count: number): string =>
    (count === 1
      ? t('settings.agent.prompt.words_one')
      : t('settings.agent.prompt.words_many')
    ).replace('{count}', formatCount(count));

  const acceptSaved = () => {
    const fresh = currentEntry()?.effective ?? '';
    setBaseline(fresh);
    setDraft(fresh);
  };

  // `resetPrompt()` drops the profile's prompt override — the real
  // `patch.prompts.reset` restores the whole master prompt, so the
  // confirmation says exactly that (it is not per-section).
  const confirmReset = () => {
    Alert.alert(
      t('settings.agent.prompt.reset'),
      t('settings.agent.prompt.resetConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.agent.prompt.reset'),
          style: 'destructive',
          onPress: () => {
            void resetPrompt().then((ok) => {
              if (ok) acceptSaved();
            });
          },
        },
      ],
    );
  };

  const countsLabel = hasSections
    ? `${
        (sectionTotal === 1
          ? t('settings.agent.prompt.sections_one')
          : t('settings.agent.prompt.sections_many')
        ).replace('{count}', formatCount(sectionTotal))
      } · ${wordsLabel(totalWords)}`
    : wordsLabel(totalWords);

  const listLabel = hasSections
    ? t('settings.agent.prompt.sectionsList').replace('{count}', formatCount(sectionTotal))
    : t('settings.agent.prompt.docLabel');

  // Real card data: title, preview and word count all computed from `draft`.
  // Heading ordinal (1-based among headings) computed without mutation.
  const headingOrdinal = (index: number): number =>
    segments.slice(0, index + 1).filter((segment) => segment.heading !== '').length;
  const cards = segments.map((segment, index) => {
    const body = draft.slice(segment.bodyStart, segment.end);
    const isHeading = segment.heading !== '';
    const title = isHeading
      ? segment.title !== ''
        ? segment.title
        : t('settings.agent.prompt.untitledSection')
      : hasSections
        ? t('settings.agent.prompt.preamble')
        : t('settings.agent.prompt.wholeDoc');
    const previewLine =
      body
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line !== '') ?? '';
    const wordsText = wordsLabel(countWords(`${segment.title} ${body}`));
    return {
      index,
      title,
      body,
      preview: previewLine !== '' ? previewLine : t('settings.agent.prompt.emptySection'),
      wordsText,
      // Replacer fn: real heading titles may contain '$'.
      scopeLabel: t('settings.agent.prompt.editing').replace('{title}', () => title),
      meta: isHeading
        ? t('settings.agent.prompt.sectionMeta')
            .replace('{words}', wordsText)
            .replace('{index}', formatCount(headingOrdinal(index)))
            .replace('{total}', formatCount(sectionTotal))
        : wordsText,
      headingLine: segment.heading.replace(/\r?\n$/, ''),
      edited: edited[index] ?? true,
    };
  });

  return (
    <>
      <SectionTitle>{t('settings.agent.prompt')}</SectionTitle>
      <SectionBody>
        <Card style={{ gap: theme.space.gutter * 0.7 }}>
          {entry === null ? (
            <YachaqText role="body" muted>
              {t('settings.agent.prompt.empty')}
            </YachaqText>
          ) : (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.space.gutter * 0.5,
                }}
              >
                <YachaqText role="card" weight={700} style={{ flex: 1 }}>
                  {entry.groupLabel}
                </YachaqText>
                <Pill
                  label={
                    PROMPT_STATE_KEYS[entry.state] !== undefined
                      ? t(PROMPT_STATE_KEYS[entry.state])
                      : entry.state
                  }
                  variant={entry.hasOverride ? 'brand' : 'outline'}
                />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.gutter * 0.4 }}>
                <Pill label={countsLabel} variant="outline" />
              </View>

              <View style={{ gap: theme.space.gutter * 0.2 }}>
                <MetaLine label={t('settings.agent.prompt.file')} value={entry.filename} mono />
                <MetaLine label={t('settings.agent.prompt.source')} value={entry.source || '—'} />
              </View>

              {dirty ? (
                <YachaqText role="code" accent size={theme.rem * 0.68}>
                  {(changedCount === 1
                    ? t('settings.agent.prompt.unsaved_one')
                    : t('settings.agent.prompt.unsaved_many')
                  ).replace('{count}', formatCount(changedCount))}
                </YachaqText>
              ) : null}

              <SaveStatusLine save={promptSave} savedLabel={t('settings.agent.prompt.saved')} />

              {entry.dynamicProcessor ? (
                <YachaqText role="body" muted size={theme.rem * 0.78}>
                  {t('settings.agent.prompt.dynamic')}
                </YachaqText>
              ) : null}

              {unreadable ? (
                <YachaqText role="body" muted>
                  {t('settings.agent.prompt.unreadable')}
                </YachaqText>
              ) : view === 'sections' ? (
                <>
                  <SectionTitle top={false}>{listLabel}</SectionTitle>
                  {cards.map((card) => (
                    <PromptSectionCard
                      key={card.index}
                      title={card.title}
                      preview={card.preview}
                      meta={card.meta}
                      statusLabel={
                        card.edited
                          ? t('settings.agent.prompt.status.edited')
                          : t('settings.agent.prompt.status.unchanged')
                      }
                      edited={card.edited}
                      headingLine={card.headingLine}
                      body={card.body}
                      onBodyChange={(text) =>
                        setDraft(replaceSegmentBody(draft, segments[card.index], text))
                      }
                      expanded={openIndex === card.index}
                      onToggle={() =>
                        setOpenIndex((current) => (current === card.index ? null : card.index))
                      }
                      toggleHint={t('settings.agent.prompt.expandHint')}
                      scopeLabel={card.scopeLabel}
                      scopeMeta={t('settings.agent.prompt.emetaScope')}
                      wordsLabel={card.wordsText}
                      placeholder={t('settings.agent.prompt.placeholder')}
                      editable={!saving}
                    />
                  ))}
                </>
              ) : (
                /* "Vista documento completo": the whole real prompt in one
                   mono editor, for power users (approved mock, frame 1). */
                <View
                  style={{
                    borderWidth: theme.space.hairline,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radius.card,
                    backgroundColor: theme.colors.surfaceAlt,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      backgroundColor: theme.colors.chip,
                      borderBottomWidth: theme.space.hairline,
                      borderBottomColor: theme.colors.border,
                      paddingHorizontal: theme.space.gutter * 0.55,
                      paddingVertical: theme.space.gutter * 0.4,
                    }}
                  >
                    <YachaqText role="code" accent size={theme.rem * 0.62} letterSpacing={0.6}>
                      {t('settings.agent.prompt.docScope')}
                    </YachaqText>
                  </View>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    editable={!saving}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel={t('settings.agent.prompt.docScope')}
                    placeholder={t('settings.agent.prompt.placeholder')}
                    placeholderTextColor={theme.colors.muted}
                    style={{
                      minHeight: theme.rem * 14,
                      paddingHorizontal: theme.space.gutter * 0.55,
                      paddingVertical: theme.space.gutter * 0.5,
                      color: theme.colors.text,
                      fontFamily: theme.fonts.mono,
                      fontSize: theme.rem * 0.82,
                      lineHeight: theme.rem * 1.15,
                    }}
                  />
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: theme.space.gutter * 0.5,
                      borderTopWidth: theme.space.hairline,
                      borderTopColor: theme.colors.border,
                      paddingHorizontal: theme.space.gutter * 0.55,
                      paddingVertical: theme.space.gutter * 0.4,
                    }}
                  >
                    <YachaqText role="code" muted size={theme.rem * 0.62}>
                      {t('settings.agent.prompt.emetaDoc')}
                    </YachaqText>
                    <YachaqText role="code" accent size={theme.rem * 0.62}>
                      {wordsLabel(totalWords)}
                    </YachaqText>
                  </View>
                </View>
              )}

              <View style={{ gap: theme.space.gutter * 0.5, marginTop: theme.space.gutter * 0.3 }}>
                <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
                  <Button
                    label={t('settings.agent.prompt.saveChanges')}
                    variant="primary"
                    busy={saving}
                    disabled={!canSave}
                    accessibilityHint={t('settings.agent.prompt.saveHint')}
                    style={{ flex: 1 }}
                    onPress={() => {
                      void savePrompt(draft).then((ok) => {
                        if (ok) acceptSaved();
                      });
                    }}
                  />
                  {entry.hasOverride ? (
                    <Button
                      label={t('settings.agent.prompt.reset')}
                      variant="ghost"
                      disabled={saving}
                      accessibilityHint={t('settings.agent.prompt.resetHint')}
                      style={{ flex: 1 }}
                      onPress={confirmReset}
                    />
                  ) : null}
                </View>

                {hasSections ? (
                  <Pressable
                    onPress={() => {
                      setOpenIndex(null);
                      setView((current) => (current === 'document' ? 'sections' : 'document'));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      view === 'document'
                        ? t('settings.agent.prompt.sectionsView')
                        : t('settings.agent.prompt.docView')
                    }
                    style={({ pressed }) => ({
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: theme.space.gutter * 0.3,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <YachaqText role="code" accent size={theme.rem * 0.68} letterSpacing={0.8}>
                      {(view === 'document'
                        ? t('settings.agent.prompt.sectionsView')
                        : t('settings.agent.prompt.docView')
                      ).toUpperCase()}
                    </YachaqText>
                    <YachaqText role="code" accent size={theme.rem * 0.68}>
                      {view === 'document' ? '‹' : '›'}
                    </YachaqText>
                  </Pressable>
                ) : null}

                {!canSave && dirty && draft.trim() === '' ? (
                  <YachaqText role="body" muted size={theme.rem * 0.82}>
                    {t('settings.agent.prompt.emptyWarn')}
                  </YachaqText>
                ) : null}
              </View>
            </>
          )}
        </Card>
      </SectionBody>
    </>
  );
}
