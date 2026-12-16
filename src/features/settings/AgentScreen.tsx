import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { useAgentProfileStore, type AgentProfile } from '@/state/agent-profile-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  NavHeader,
  Screen,
  SettingsChoice,
  SettingsGroup,
  SettingsToggleRow,
  SettingsValueRow,
  YachaqText,
} from '@/ui';

/**
 * Agent profile settings (mockup: Yachaq-App-Design/settings-agent.html).
 * Binds to the local `agent_profile` store: identity, the system prompt, and
 * behaviour flags — all real persisted configuration.
 */
export function AgentScreen() {
  const theme = useTheme();
  const t = useT();
  const { profile, hydrate, update } = useAgentProfileStore();
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState(profile.systemPrompt);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <Screen>
      <NavHeader title={t('settings.agent.eyebrow')} />

      {/* Identity */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.4 }}>
        {t('settings.agent.identity')}
      </YachaqText>
      <View style={{ marginTop: theme.space.gutter * 0.7 }}>
        <SettingsGroup label={t('settings.agent.identity')}>
          <SettingsValueRow title={t('settings.agent.name')} value={profile.name} last />
        </SettingsGroup>
      </View>

      {/* System prompt */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.4 }}>
        {t('settings.agent.prompt')}
      </YachaqText>
      <Card style={{ marginTop: theme.space.gutter * 0.7 }}>
        {editingPrompt ? (
          <View style={{ gap: theme.space.gutter * 0.6 }}>
            <TextInput
              value={promptDraft}
              onChangeText={setPromptDraft}
              multiline
              textAlignVertical="top"
              style={{
                minHeight: theme.rem * 9,
                borderWidth: theme.space.hairline,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.card,
                padding: theme.space.gutter * 0.8,
                color: theme.colors.text,
                fontFamily: theme.fonts.mono,
                fontSize: theme.rem * 0.82,
                lineHeight: theme.rem * 1.4,
              }}
            />
            <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
              <Button label={t('common.cancel')} variant="ghost" onPress={() => setEditingPrompt(false)} />
              <Button
                label={t('common.close')}
                variant="primary"
                onPress={async () => {
                  await update({ systemPrompt: promptDraft });
                  setEditingPrompt(false);
                }}
              />
            </View>
          </View>
        ) : (
          <View style={{ gap: theme.space.gutter * 0.7 }}>
            <YachaqText role="code" muted size={theme.rem * 0.78} style={{ lineHeight: theme.rem * 1.5 }}>
              {profile.systemPrompt}
            </YachaqText>
            <Button
              label={t('settings.agent.prompt.edit')}
              variant="ghost"
              onPress={() => {
                setPromptDraft(profile.systemPrompt);
                setEditingPrompt(true);
              }}
            />
          </View>
        )}
      </Card>

      {/* Behaviour */}
      <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginTop: theme.space.gutter * 1.4 }}>
        {t('settings.agent.behaviour')}
      </YachaqText>
      <View style={{ marginTop: theme.space.gutter * 0.7, gap: theme.space.gutter * 0.9 }}>
        <SettingsGroup label={t('settings.agent.behaviour')}>
          <SettingsToggleRow
            title={t('settings.agent.autocontinue')}
            subtitle={t('settings.agent.autocontinue.sub')}
            value={profile.autoContinue}
            onValueChange={(value) => void update({ autoContinue: value })}
            last
          />
        </SettingsGroup>

        <View style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="pill" muted>
            {t('settings.agent.toolpolicy')}
          </YachaqText>
          <SettingsChoice<AgentProfile['toolPolicy']>
            options={[
              { value: 'strict', label: t('settings.agent.tp.strict') },
              { value: 'scoped', label: t('settings.agent.tp.scoped') },
              { value: 'open', label: t('settings.agent.tp.open') },
            ]}
            selected={profile.toolPolicy}
            onSelect={(toolPolicy) => void update({ toolPolicy })}
          />
        </View>

        <View style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="pill" muted>
            {t('settings.agent.maxunusable')}
          </YachaqText>
          <SettingsChoice<`${number}`>
            options={(['1', '2', '3', '4', '5'] as const).map((n) => ({ value: n, label: n }))}
            selected={String(profile.maxUnusable) as `${number}`}
            onSelect={(n) => void update({ maxUnusable: Number(n) })}
          />
          <YachaqText role="body" muted size={theme.rem * 0.78}>
            {t('settings.agent.maxunusable.sub')}
          </YachaqText>
        </View>
      </View>
    </Screen>
  );
}
