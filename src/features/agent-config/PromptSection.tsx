import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { MASTER_PROMPT_FILE, type AgentPromptEntry } from '@/api/agent-config';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, Pill, YachaqText } from '@/ui';
import { MetaLine, SaveStatusLine, SectionBody, SectionTitle } from './parts';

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
  const [draft, setDraft] = useState(() => effective);
  const [dirty, setDirty] = useState(false);

  const saving = promptSave.phase === 'saving';
  const unreadable = entry !== null && entry.error !== '';
  const canSave = !saving && !unreadable && dirty && draft.trim() !== '';

  const acceptSaved = () => {
    setDirty(false);
    setDraft(currentEntry()?.effective ?? '');
  };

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

              <View style={{ gap: theme.space.gutter * 0.2 }}>
                <MetaLine label={t('settings.agent.prompt.file')} value={entry.filename} mono />
                <MetaLine label={t('settings.agent.prompt.source')} value={entry.source || '—'} />
              </View>

              {unreadable ? (
                <YachaqText role="body" muted>
                  {t('settings.agent.prompt.unreadable')}
                </YachaqText>
              ) : (
                <TextInput
                  value={draft}
                  onChangeText={(text) => {
                    setDraft(text);
                    setDirty(true);
                  }}
                  editable={!saving}
                  multiline
                  textAlignVertical="top"
                  accessibilityLabel={t('settings.agent.prompt')}
                  placeholder={t('settings.agent.prompt.placeholder')}
                  placeholderTextColor={theme.colors.muted}
                  style={{
                    minHeight: theme.rem * 16,
                    borderWidth: theme.space.hairline,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radius.card,
                    backgroundColor: theme.colors.surfaceAlt,
                    paddingHorizontal: theme.space.gutter * 0.7,
                    paddingVertical: theme.space.gutter * 0.6,
                    color: theme.colors.text,
                    fontFamily: theme.fonts.mono,
                    fontSize: theme.rem * 0.82,
                    lineHeight: theme.rem * 1.15,
                  }}
                />
              )}

              {entry.dynamicProcessor ? (
                <YachaqText role="body" muted size={theme.rem * 0.78}>
                  {t('settings.agent.prompt.dynamic')}
                </YachaqText>
              ) : null}

              {!canSave && dirty && draft.trim() === '' ? (
                <YachaqText role="body" muted size={theme.rem * 0.82}>
                  {t('settings.agent.prompt.emptyWarn')}
                </YachaqText>
              ) : null}

              <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
                <Button
                  label={t('common.save')}
                  variant="primary"
                  busy={saving}
                  disabled={!canSave}
                  accessibilityHint={t('settings.agent.prompt.saveHint')}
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
                    onPress={() => {
                      void resetPrompt().then((ok) => {
                        if (ok) acceptSaved();
                      });
                    }}
                  />
                ) : null}
              </View>

              <SaveStatusLine save={promptSave} savedLabel={t('settings.agent.prompt.saved')} />
            </>
          )}
        </Card>
      </SectionBody>
    </>
  );
}
