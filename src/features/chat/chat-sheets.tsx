/**
 * Chat sheets — the conversation switcher and the chat preferences sheet.
 *
 * `ChatsSheet` lists the real contexts (new / switch / reset / delete) with
 * real last-message previews (`useHistoryPreviews`); `PreferencesSheet` is
 * the chat settings subset — every row wired to the real
 * `useUiPreferencesStore.update` (the `ui_preferences` merge delta), nothing
 * decorative. Split out of `ChatScreen.tsx` (`docs/code/features-chat.md`
 * §2).
 */
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { humanConversationName } from '@/state/conversations-store';
import { useUiPreferencesStore, type DetailLevel } from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import { rem } from '@/theme/tokens';
import {
  Button,
  Icon,
  IconBtn,
  SettingsChoice,
  SettingsGroup,
  SettingsToggleRow,
  YachaqText,
} from '@/ui';
import { useHistoryPreviews } from './historyPreviews';

/** Chat-lifecycle + preferences sheet (real actions on real contexts). */
export function ChatsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const contexts = useChatStore((state) => state.contexts);
  const contextId = useChatStore((state) => state.contextId);
  const switchChat = useChatStore((state) => state.switchChat);
  const deleteChat = useChatStore((state) => state.deleteChat);
  const resetChat = useChatStore((state) => state.resetChat);
  const startNewChat = useChatStore((state) => state.startNewChat);
  // Real last-message previews (human text + media indicators) per conversation.
  const previews = useHistoryPreviews(contexts.map((ctx) => ctx.id));

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose}>
        <View style={{ marginTop: 'auto', backgroundColor: theme.colors.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: rem * 1, paddingBottom: Math.max(insets.bottom, rem * 1), maxHeight: '80%' }}>
          <View style={{ alignItems: 'center', marginBottom: rem * 0.8 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.border }} />
          </View>
          <YachaqText role="card">{t('chat.chats.title')}</YachaqText>
          <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.3 }}>
            {t('chat.chats.subtitle')}
          </YachaqText>
          <Button
            label={t('chat.new')}
            onPress={() => {
              void startNewChat();
              onClose();
            }}
          />
          <ScrollView style={{ marginTop: rem * 0.8, flexShrink: 1 }}>
            {contexts.map((ctx) => (
              <View
                key={ctx.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: rem * 0.6,
                  paddingVertical: rem * 0.6,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.border,
                }}
              >
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => {
                    void switchChat(ctx.id);
                    onClose();
                  }}
                >
                  <YachaqText role="body" numberOfLines={1} color={ctx.id === contextId ? theme.colors.brand : theme.colors.text}>
                    {humanConversationName(ctx.name, ctx.id)}
                  </YachaqText>
                  {(previews[ctx.id]?.preview ?? null) !== null ? (
                    <YachaqText role="body" muted size={rem * 0.76} numberOfLines={1} style={{ marginTop: 2 }}>
                      {previews[ctx.id]?.preview ?? ''}
                    </YachaqText>
                  ) : null}
                </Pressable>
                <IconBtn name="sync" onPress={() => void resetChat(ctx.id)} accessibilityLabel={t('chat.chats.reset')} />
                <IconBtn name="close" onPress={() => void deleteChat(ctx.id)} accessibilityLabel={t('conversations.delete')} />
              </View>
            ))}
            {contexts.length === 0 ? <YachaqText muted>{t('chat.empty.body')}</YachaqText> : null}
          </ScrollView>
          <Button label={t('chat.close')} onPress={onClose} />
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * Chat settings — the mobile-useful subset of the web chat settings, in plain
 * language: the simple/detailed view ("Mostrar trabajo del agente"), reading
 * replies aloud, and an "Avanzado" drawer for the technical dials. Every row
 * keeps its real `useUiPreferencesStore.update` wiring (the `ui_preferences`
 * merge delta) — nothing is decorative.
 */
export function PreferencesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const preferences = useUiPreferencesStore((state) => state.preferences);
  const update = useUiPreferencesStore((state) => state.update);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Simple mode ⇔ `detail === 'no'`: the work card is opt-in.
  const showAgentWork = preferences.detail !== 'no';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose}>
        <View style={{ marginTop: 'auto', backgroundColor: theme.colors.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: rem * 1, paddingBottom: Math.max(insets.bottom, rem * 1) }}>
          <View style={{ alignItems: 'center', marginBottom: rem * 0.8 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.border }} />
          </View>
          <YachaqText role="card">{t('chat.prefs.title')}</YachaqText>
          <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.3 }}>
            {t('chat.prefs.subtitle')}
          </YachaqText>

          <ScrollView style={{ marginTop: rem * 0.8, flexShrink: 1 }} showsVerticalScrollIndicator={false}>
            <SettingsGroup label={t('chat.prefs.group.conversation')}>
              <SettingsToggleRow
                title={t('chat.prefs.show_work.title')}
                subtitle={t('chat.prefs.show_work.sub')}
                value={showAgentWork}
                onValueChange={(value) => void update({ detail: value ? 'step' : 'no' })}
              />
              <SettingsToggleRow
                last
                title={t('chat.prefs.speech.title')}
                subtitle={t('chat.prefs.speech.sub')}
                value={preferences.speech}
                onValueChange={(value) => void update({ speech: value })}
              />
            </SettingsGroup>

            <Pressable
              onPress={() => setAdvancedOpen((value) => !value)}
              accessibilityRole="button"
              accessibilityLabel={t('chat.prefs.advanced')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: rem * 0.5, marginTop: rem * 0.9, paddingVertical: rem * 0.55 }}
            >
              <YachaqText role="pill" color={theme.colors.muted} style={{ flex: 1 }}>
                {t('chat.prefs.advanced')}
              </YachaqText>
              <View style={{ transform: [{ rotate: advancedOpen ? '90deg' : '0deg' }] }}>
                <Icon name="chevron" size={15} color={theme.colors.subtle} />
              </View>
            </Pressable>

            {advancedOpen ? (
              <SettingsGroup label={t('chat.prefs.advanced')} style={{ marginTop: rem * 0.4 }}>
                {showAgentWork ? (
                  <View
                    style={{
                      paddingHorizontal: theme.space.gutter * 0.9,
                      paddingVertical: theme.space.gutter * 0.8,
                      gap: rem * 0.5,
                      borderBottomWidth: theme.space.hairline,
                      borderBottomColor: theme.colors.border,
                    }}
                  >
                    <YachaqText role="body" size={rem * 0.96} weight={600}>
                      {t('settings.interface.detail')}
                    </YachaqText>
                    <SettingsChoice<DetailLevel>
                      options={[
                        { value: 'list', label: t('chat.prefs.detail.summary') },
                        { value: 'step', label: t('chat.prefs.detail.step') },
                        { value: 'all', label: t('chat.prefs.detail.all') },
                      ]}
                      selected={preferences.detail}
                      onSelect={(value) => void update({ detail: value })}
                    />
                  </View>
                ) : null}
                <SettingsToggleRow
                  title={t('settings.interface.utility')}
                  value={preferences.utilityMessages}
                  onValueChange={(value) => void update({ utilityMessages: value })}
                />
                <SettingsToggleRow
                  last
                  title={t('settings.interface.toolargs')}
                  value={preferences.toolArguments}
                  onValueChange={(value) => void update({ toolArguments: value })}
                />
              </SettingsGroup>
            ) : null}
          </ScrollView>

          <Button label={t('chat.close')} onPress={onClose} style={{ marginTop: rem * 0.8 }} />
        </View>
      </Pressable>
    </Modal>
  );
}
