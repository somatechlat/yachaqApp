import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { MASTER_PROMPT_FILE, type AgentPromptEntry } from '@/api/agent-config';
import { useT } from '@/i18n';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, Pill, YachaqText } from '@/ui';
import { MetaLine, SaveStatusLine, SectionBody, SectionTitle } from './parts';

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
              El agente no reportó el prompt principal.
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
                <Pill label={entry.state} variant={entry.hasOverride ? 'brand' : 'outline'} />
              </View>

              <View style={{ gap: theme.space.gutter * 0.2 }}>
                <MetaLine label="Archivo" value={entry.filename} mono />
                <MetaLine label="Origen" value={entry.source || '—'} />
              </View>

              {unreadable ? (
                <YachaqText role="body" muted>
                  {`El agente no pudo leer este prompt: ${entry.error}`}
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
                  placeholder="Escribe las instrucciones del agente…"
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
                  Este prompt incluye un procesador dinámico en el agente.
                </YachaqText>
              ) : null}

              {!canSave && dirty && draft.trim() === '' ? (
                <YachaqText role="body" muted size={theme.rem * 0.82}>
                  El prompt no puede estar vacío.
                </YachaqText>
              ) : null}

              <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
                <Button
                  label="Guardar"
                  variant="primary"
                  busy={saving}
                  disabled={!canSave}
                  accessibilityHint="Guarda el prompt en el agente"
                  onPress={() => {
                    void savePrompt(draft).then((ok) => {
                      if (ok) acceptSaved();
                    });
                  }}
                />
                {entry.hasOverride ? (
                  <Button
                    label="Restaurar original"
                    variant="ghost"
                    disabled={saving}
                    accessibilityHint="Elimina la personalización de este prompt"
                    onPress={() => {
                      void resetPrompt().then((ok) => {
                        if (ok) acceptSaved();
                      });
                    }}
                  />
                ) : null}
              </View>

              <SaveStatusLine save={promptSave} savedLabel="Guardado en el agente" />
            </>
          )}
        </Card>
      </SectionBody>
    </>
  );
}
