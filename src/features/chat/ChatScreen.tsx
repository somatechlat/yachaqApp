import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AgentLogItem, LogItemType } from '@/api/chat';
import { connectAgentSocket, requestState } from '@/api/socket';
import { localizeApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useChatStore, type PendingMessage } from '@/state/chat-store';
import { humanConversationName } from '@/state/conversations-store';
import { useSessionStore } from '@/state/session-store';
import { useUiPreferencesStore, type DetailLevel } from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import { rem } from '@/theme/tokens';
import {
  YachaqMark,
  Button,
  Card,
  Icon,
  IconBtn,
  Screen,
  SettingsChoice,
  SettingsGroup,
  SettingsToggleRow,
  YachaqText,
} from '@/ui';
import {
  AttachmentsMenu,
  AttachmentTray,
  type PendingAttachment,
} from './attachments';
import { useHistoryPreviews } from './historyPreviews';
import {
  attachmentFromPending,
  attachmentsFromItem,
  ImageViewer,
  MessageMedia,
  type MessageAttachment,
} from './media';
import { useVoiceDictation, VoiceDictationBar, VoiceRecordBar } from './VoiceDictation';

/**
 * Chat tab — the live conversation with the connected agent. Every message is a
 * real `AgentLogItem` from the agent's own log (`/api/poll` / `state_push`);
 * nothing here is mocked or optimistic. Rendering follows mainstream AI-chat
 * semantics by default (SIMPLE MODE): just the human turn and the agent's real
 * prose as bubbles. The thinking + tool work — the collapsible "work" card with
 * steps and real tool args — is hidden until the user opts in via
 * "Mostrar trabajo del agente" (`ui_preferences.detail` ≠ 'no') and is then
 * governed by the shared detail level (Resumen → Completo). Replies render as
 * real Markdown; the title is the context's human-readable name. The composer's
 * mic does real turn-based dictation (WAV → the agent's Whisper plugin → the
 * draft input). Chat lifecycle (new / switch / reset / delete) hits the real
 * endpoints.
 */

const POLL_INTERVAL_MS = 2500;

/** i18n keys for the raw log-type tokens (`item.type`). */
const LOG_TYPE_KEYS: Record<LogItemType, MessageKey> = {
  agent: 'chat.log.agent',
  browser: 'chat.log.browser',
  code_exe: 'chat.log.code_exe',
  subagent: 'chat.log.subagent',
  error: 'chat.log.error',
  hint: 'chat.log.hint',
  info: 'chat.log.info',
  progress: 'chat.log.progress',
  response: 'chat.log.response',
  tool: 'chat.log.tool',
  mcp: 'chat.log.mcp',
  input: 'chat.log.input',
  user: 'chat.log.user',
  util: 'chat.log.util',
  warning: 'chat.log.warning',
};

/** i18n keys for the real tool-argument keys (`item.kvps`). */
const KVPS_KEYS: Record<string, MessageKey> = {
  tool_name: 'chat.kvps.tool_name',
  tool_args: 'chat.kvps.tool_args',
  args: 'chat.kvps.tool_args',
};

/** Log types that form the agent's "work" (thinking + tool) group. */
const PROCESS_TYPES: ReadonlySet<LogItemType> = new Set<LogItemType>([
  'agent',
  'tool',
  'mcp',
  'subagent',
  'info',
  'code_exe',
  'browser',
  'util',
  'warning',
  'progress',
  'input',
  'response',
]);

type Block =
  | { kind: 'user'; item: AgentLogItem }
  | { kind: 'agent'; item: AgentLogItem }
  | { kind: 'process'; items: AgentLogItem[] }
  | { kind: 'note'; item: AgentLogItem };

/**
 * Group the real log stream into renderable blocks. Subordinate `response`
 * (`agentno > 0`) and tool/thinking records roll up into one process group
 * between the human turn and the agent's final prose — the same grouping the
 * web UI does with its process-group.
 */
function deriveBlocks(messages: AgentLogItem[], showUtility: boolean): Block[] {
  const blocks: Block[] = [];
  let process: AgentLogItem[] = [];

  const flush = () => {
    if (process.length > 0) {
      blocks.push({ kind: 'process', items: process });
      process = [];
    }
  };

  for (const item of messages) {
    if (item.type === 'util' && !showUtility) continue;

    if (item.type === 'user') {
      flush();
      blocks.push({ kind: 'user', item });
    } else if (item.type === 'response' && item.agentno === 0) {
      flush();
      blocks.push({ kind: 'agent', item });
    } else if (item.type === 'error' || item.type === 'hint') {
      flush();
      blocks.push({ kind: 'note', item });
    } else if (PROCESS_TYPES.has(item.type)) {
      process.push(item);
    } else {
      flush();
      blocks.push({ kind: 'note', item });
    }
  }
  flush();
  return blocks;
}

/** AI avatar — the brand mark on a tile (mock `.av.ai`). */
function AiAvatar() {
  const theme = useTheme();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: theme.colors.card,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqMark size={20} />
    </View>
  );
}

/** Human avatar — brand fill with the "TÚ" mark (mock `.av.me`). */
function UserAvatar() {
  const theme = useTheme();
  const t = useT();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.brand,
      }}
    >
      <YachaqText role="pill" size={rem * 0.62} color={theme.colors.onUser}>
        {t('chat.avatar.you')}
      </YachaqText>
    </View>
  );
}

/** Optimistic bubble for a real payload in flight (see `chat-store` docs). */
function PendingBubble({
  pending,
  onOpenImage,
  onRetry,
}: {
  pending: PendingMessage;
  onOpenImage: (attachment: MessageAttachment) => void;
  onRetry: (key: string) => void;
}) {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const attachments = pending.attachments.map(attachmentFromPending);

  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <View
        style={{
          maxWidth: '82%',
          backgroundColor: theme.colors.brand,
          borderColor: theme.colors.brand,
          borderWidth: 1,
          borderRadius: 15,
          borderBottomRightRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
          gap: rem * 0.45,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={pending.text}
          tone="user"
          transcribePhase={pending.voice?.status === 'running' ? pending.voice.phase : null}
          onOpenImage={onOpenImage}
        />

        {/* Honest send lifecycle: real progress text, real failure + retry. */}
        {pending.sendState === 'sending' ? (
          <YachaqText role="code" size={rem * 0.66} color={theme.colors.onUser}>
            {t('chat.sending')}
          </YachaqText>
        ) : null}
        {pending.sendState === 'failed' && pending.error !== null ? (
          <View style={{ gap: rem * 0.25 }}>
            <YachaqText role="body" size={rem * 0.78} color={theme.colors.onUser}>
              {localizeApiFailure(pending.error, locale)}
            </YachaqText>
            <Pressable
              onPress={() => onRetry(pending.key)}
              accessibilityRole="button"
              accessibilityLabel={t('common.retry')}
              hitSlop={8}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <YachaqText role="body" weight={700} size={rem * 0.82} color={theme.colors.onUser}>
                {t('common.retry')}
              </YachaqText>
            </Pressable>
          </View>
        ) : null}
      </View>
      <UserAvatar />
    </View>
  );
}

function UserBubble({
  item,
  onOpenImage,
}: {
  item: AgentLogItem;
  onOpenImage: (attachment: MessageAttachment) => void;
}) {
  const theme = useTheme();
  const attachments = attachmentsFromItem(item);
  if (attachments.length === 0 && item.content === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <View
        style={{
          maxWidth: '82%',
          backgroundColor: theme.colors.brand,
          borderColor: theme.colors.brand,
          borderWidth: 1,
          borderRadius: 15,
          borderBottomRightRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={item.content}
          tone="user"
          onOpenImage={onOpenImage}
        />
      </View>
      <UserAvatar />
    </View>
  );
}

function AgentBubble({
  item,
  onOpenImage,
}: {
  item: AgentLogItem;
  onOpenImage: (attachment: MessageAttachment) => void;
}) {
  const theme = useTheme();
  const attachments = attachmentsFromItem(item);
  return (
    <View style={{ flexDirection: 'row', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <AiAvatar />
      <View
        style={{
          maxWidth: '84%',
          backgroundColor: theme.colors.messageBg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 15,
          borderBottomLeftRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={item.content}
          tone="agent"
          onOpenImage={onOpenImage}
        />
      </View>
    </View>
  );
}

function StepDetail({ item, showArgs }: { item: AgentLogItem; showArgs: boolean }) {
  const theme = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const args =
    showArgs && item.kvps !== null
      ? Object.entries(item.kvps)
          .filter(([key]) => key === 'tool_name' || key === 'tool_args' || key === 'args')
          .map(([key, value]) => {
            const labelKey = KVPS_KEYS[key];
            return `${labelKey !== undefined ? t(labelKey) : key}: ${String(value)}`;
          })
          .join('\n')
      : '';
  const body = [args, item.content].filter((text) => text !== '').join('\n');

  return (
    <Pressable
      onPress={() => setOpen((value) => !value)}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: rem * 0.55,
        paddingHorizontal: rem * 0.85,
        paddingVertical: rem * 0.58,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: theme.colors.brand,
          marginTop: rem * 0.38,
          flexShrink: 0,
        }}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} muted size={rem * 0.78} numberOfLines={open ? undefined : 1}>
          {item.heading || t(LOG_TYPE_KEYS[item.type]) || item.type}
        </YachaqText>
        {open && body !== '' ? (
          <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.3 }}>
            {body}
          </YachaqText>
        ) : null}
      </View>
      <Icon name="chevron" size={13} color={theme.colors.subtle} />
    </Pressable>
  );
}

/** The grouped agent "work" card (mock `.tool`) — collapsible, detail-governed. */
function ProcessCard({ items, detail, showArgs }: { items: AgentLogItem[]; detail: DetailLevel; showArgs: boolean }) {
  const theme = useTheme();
  const t = useT();
  const [open, setOpen] = useState(detail === 'all');

  const visible = items;

  return (
    <View
      style={{
        marginTop: rem * 0.85,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((value) => !value)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: rem * 0.5, paddingHorizontal: rem * 0.85, paddingVertical: rem * 0.7 }}
      >
        <Icon name="settings" size={15} color={theme.colors.brand} />
        <YachaqText role="pill" color={theme.colors.brand}>
          {t('chat.work.title')}
        </YachaqText>
        <View
          style={{
            marginLeft: 'auto',
            backgroundColor: theme.colors.chip,
            borderRadius: 999,
            paddingHorizontal: rem * 0.5,
            paddingVertical: rem * 0.12,
          }}
        >
          <YachaqText role="pill" size={rem * 0.58} color={theme.colors.brand}>
            {(items.length === 1 ? t('chat.work.steps_one') : t('chat.work.steps_many')).replace(
              '{count}',
              String(items.length),
            )}
          </YachaqText>
        </View>
        <Icon name="chevron" size={14} color={theme.colors.subtle} />
      </Pressable>
      {open
        ? visible.map((item) => <StepDetail key={item.no} item={item} showArgs={showArgs} />)
        : null}
    </View>
  );
}

function NoteRow({ item }: { item: AgentLogItem }) {
  const theme = useTheme();
  const accent = item.type === 'error' || item.type === 'warning';
  return (
    <View style={{ flexDirection: 'row', gap: rem * 0.6, marginTop: rem * 0.6, marginLeft: 30 + rem * 0.6 }}>
      <Icon name="info" size={13} color={accent ? theme.colors.brand : theme.colors.muted} />
      <YachaqText role="code" muted={!accent} accent={accent} size={rem * 0.7} style={{ flex: 1 }}>
        {item.heading || item.content}
      </YachaqText>
    </View>
  );
}

/** Chat-lifecycle + preferences sheet (real actions on real contexts). */
function ChatsSheet({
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
function PreferencesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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

export function ChatScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const sessionStatus = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);

  const messages = useChatStore((state) => state.messages);
  const pendingMessages = useChatStore((state) => state.pendingMessages);
  const contexts = useChatStore((state) => state.contexts);
  const contextId = useChatStore((state) => state.contextId);
  const paused = useChatStore((state) => state.paused);
  const sending = useChatStore((state) => state.sending);
  const status = useChatStore((state) => state.status);
  const error = useChatStore((state) => state.error);
  const modelNotConfigured = useChatStore((state) => state.modelNotConfigured);
  const sync = useChatStore((state) => state.sync);
  const send = useChatStore((state) => state.send);
  const retrySend = useChatStore((state) => state.retrySend);

  const preferences = useUiPreferencesStore((state) => state.preferences);

  const [draft, setDraft] = useState('');
  const [chatsOpen, setChatsOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  // Full-screen image viewer (in-screen Modal) — real attachment or closed.
  const [viewerAttachment, setViewerAttachment] = useState<MessageAttachment | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Bottom safe area (Android nav bar / iOS home indicator) — the composer and
  // the sheets must clear it; the screen scaffold deliberately doesn't.
  const insets = useSafeAreaInsets();

  // Real turn-based voice dictation: WAV → agent's Whisper → draft.
  const dictation = useVoiceDictation({
    ctxid: contextId,
    onTranscript: (text) => setDraft((prev) => (prev.trim() === '' ? text : `${prev.trim()} ${text}`)),
  });

  // `?voice=1` (Home banner "Usar voz" → "Grabar ahora"): start recording
  // once, and on stop the recording is sent directly to the chat as a real
  // voice note (transcribed in-flight so the agent answers its content) —
  // exactly the approved banner flow, and the composer mic's own journey.
  // Mic denial surfaces through the record bar's existing honest error +
  // "Abrir ajustes".
  const { voice } = useLocalSearchParams<{ voice?: string }>();
  const voiceAutostarted = useRef(false);
  useEffect(() => {
    if (voice !== '1' || voiceAutostarted.current || sessionStatus !== 'paired') return;
    voiceAutostarted.current = true;
    router.setParams({ voice: undefined });
    void dictation.toggle();
  }, [voice, sessionStatus, dictation]);

  const title = useMemo(() => {
    const ctx = contexts.find((entry) => entry.id === contextId);
    return ctx === undefined ? t('chat.empty.title') : humanConversationName(ctx.name, ctx.id);
  }, [contexts, contextId, t]);

  const blocks = useMemo(
    () => deriveBlocks(messages, preferences.utilityMessages),
    [messages, preferences.utilityMessages],
  );

  // SIMPLE MODE: the work card / steps / tool args render only when the user
  // opted in ("Mostrar trabajo del agente" → `detail` ≠ 'no').
  const showAgentWork = preferences.detail !== 'no';

  useFocusEffect(
    useCallback(() => {
      if (sessionStatus !== 'paired') return;
      void sync();
      if (serverUrl !== null) {
        void connectAgentSocket(serverUrl).catch(() => undefined);
      }
      const timer = setInterval(() => void sync(), POLL_INTERVAL_MS);
      return () => clearInterval(timer);
    }, [sessionStatus, serverUrl, sync]),
  );

  useEffect(() => {
    requestState({ context: contextId });
  }, [contextId]);

  useEffect(() => {
    const frame = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(frame);
  }, [messages.length]);

  const onSend = useCallback(() => {
    const text = draft.trim();
    const files = pending;
    if ((text === '' && files.length === 0) || sending) return;
    setDraft('');
    setPending([]);
    void send(text, files);
  }, [draft, pending, sending, send]);

  const canSend = !sending && (draft.trim() !== '' || pending.length > 0);

  if (sessionStatus !== 'paired') {
    return (
      <Screen>
        <View style={{ padding: theme.space.gutter, gap: rem * 1.0 }}>
          <Card plan style={{ gap: rem * 0.35, padding: rem * 1.25 }}>
            <YachaqText role="eyebrow" size={8.5} tracking={0.16} accent>
              {t('chat.eyebrow')}
            </YachaqText>
            <YachaqText role="display" size={rem * 1.55}>
              {t('chat.not_paired.title')}
            </YachaqText>
            <YachaqText role="body" muted size={rem * 0.85} style={{ lineHeight: rem * 1.35 }}>
              {t('chat.not_paired.lead')}
            </YachaqText>
          </Card>
          <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false} bottomInset={false}>
      {/* Header (mock `.topbar`): glyph + real chat title + live state + actions. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: rem * 0.8,
          paddingHorizontal: rem * 0.95,
          paddingTop: rem * 0.8,
          paddingBottom: rem * 0.8,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.card,
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
          }}
        >
          <YachaqMark size={22} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <YachaqText role="body" weight={700} size={rem * 0.96} numberOfLines={1}>
            {title}
          </YachaqText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: paused ? theme.colors.subtle : theme.colors.brand,
              }}
            />
            <YachaqText
              role="eyebrow"
              size={8.5}
              tracking={0.12}
              color={paused ? theme.colors.subtle : theme.colors.brand}
            >
              {paused ? t('chat.paused') : t('chat.live')}
            </YachaqText>
          </View>
        </View>
        <IconBtn
          name="menu"
          onPress={() => setChatsOpen(true)}
          accessibilityLabel={t('chat.chats.title')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
        <IconBtn
          name="settings"
          onPress={() => setPrefsOpen(true)}
          accessibilityLabel={t('chat.prefs.title')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: rem * 0.9, paddingTop: rem * 0.9, paddingBottom: Math.max(insets.bottom, rem * 1.2) }}
        >
          {status === 'loading' && messages.length === 0 ? (
            <YachaqText role="code" muted style={{ textAlign: 'center', marginTop: rem * 2 }}>
              {t('projects.loading')}
            </YachaqText>
          ) : null}

          {status === 'error' && error !== null ? (
            <View style={{ borderWidth: 1, borderColor: theme.colors.brandLine, backgroundColor: theme.colors.brandSoft, borderRadius: 14, padding: rem * 0.9, gap: rem * 0.4 }}>
              <YachaqText role="card" accent>{localizeApiFailure(error, locale)}</YachaqText>
              <Button label={t('chat.retry')} onPress={() => void sync()} />
            </View>
          ) : null}

          {modelNotConfigured ? (
            <View style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: rem * 0.9, gap: rem * 0.4 }}>
              <YachaqText role="card">{t('chat.model_missing.title')}</YachaqText>
              <YachaqText muted>{t('chat.model_missing.body')}</YachaqText>
            </View>
          ) : null}

          {blocks.length === 0 && pendingMessages.length === 0 && status === 'ready' ? (
            <View style={{ alignItems: 'center', gap: rem * 0.6, marginTop: rem * 3 }}>
              <YachaqText role="card" style={{ textAlign: 'center' }}>{title}</YachaqText>
              <YachaqText muted style={{ textAlign: 'center', maxWidth: rem * 18 }}>{t('chat.empty.body')}</YachaqText>
            </View>
          ) : (
            blocks.map((block, index) => {
              const key = `blk-${index}-${block.kind}`;
              switch (block.kind) {
                case 'user':
                  return <UserBubble key={key} item={block.item} onOpenImage={setViewerAttachment} />;
                case 'agent':
                  return <AgentBubble key={key} item={block.item} onOpenImage={setViewerAttachment} />;
                case 'process':
                  return showAgentWork ? (
                    <ProcessCard key={`${key}-${preferences.detail}`} items={block.items} detail={preferences.detail} showArgs={preferences.toolArguments} />
                  ) : null;
                default:
                  return <NoteRow key={key} item={block.item} />;
              }
            })
          )}

          {/* Real payloads in flight: the exact bytes/text being sent. */}
          {pendingMessages.map((item) => (
            <PendingBubble
              key={item.key}
              pending={item}
              onOpenImage={setViewerAttachment}
              onRetry={(key) => void retrySend(key)}
            />
          ))}

          {sending ? (
            <YachaqText role="code" muted style={{ textAlign: 'center', marginTop: rem * 0.5 }}>
              {t('chat.sending')}
            </YachaqText>
          ) : null}
        </ScrollView>

        {/* Staged attachments (real files/photos/screenshots/voice notes). */}
        {pending.length > 0 ? (
          <AttachmentTray
            attachments={pending}
            onRemove={(attachment) =>
              setPending((prev) => prev.filter((item) => item.id !== attachment.id))
            }
            style={{ paddingHorizontal: rem * 0.8, paddingTop: rem * 0.6 }}
          />
        ) : null}
        {attachError !== null ? (
          <View style={{ paddingHorizontal: rem * 0.8, paddingTop: rem * 0.4, gap: 2 }}>
            {/* Human headline; the real underlying error is kept as the small
                secondary detail instead of being shown raw as the headline. */}
            <YachaqText role="body" accent>
              {t('attach.error')}
            </YachaqText>
            <YachaqText role="code" muted size={rem * 0.7}>
              {attachError}
            </YachaqText>
          </View>
        ) : null}

        {/* Composer (mock `.composer`): round add, pill input, round mic, round brand send.
            paddingBottom clears the Android nav bar / iOS home indicator. */}
        <View
          style={{
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: rem * 0.55,
            paddingHorizontal: rem * 0.8,
            paddingTop: rem * 0.8,
            paddingBottom: Math.max(insets.bottom, rem * 0.95),
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <VoiceDictationBar dictation={dictation} />
          {/* One journey (WhatsApp benchmark): while recording, the composer
              becomes the record bar — stop sends the note itself. */}
          {dictation.status === 'recording' ? (
            <VoiceRecordBar dictation={dictation} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: rem * 0.55 }}>
              <IconBtn name="add" onPress={() => setAttachOpen(true)} accessibilityLabel={t('attach.add')} />
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: theme.colors.input,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 20,
                  paddingHorizontal: rem * 1.03,
                  minHeight: 42,
                }}
              >
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={t('chat.composer.placeholder')}
                  placeholderTextColor={theme.colors.muted}
                  multiline
                  style={{ flex: 1, color: theme.colors.text, fontSize: rem * 0.88, paddingVertical: rem * 0.55, maxHeight: 120 }}
                />
              </View>
              {/* One journey: tap = voice note (sends itself on stop);
                  long-press = text dictation to the draft. */}
              <Pressable
                onPress={() => void dictation.toggle()}
                onLongPress={() => void dictation.toggle({ mode: 'dictation' })}
                disabled={dictation.status === 'transcribing'}
                accessibilityRole="button"
                accessibilityLabel={t('chat.composer.record_note')}
                accessibilityHint={t('chat.composer.dictate_hint')}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme.colors.card,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  opacity: dictation.status === 'transcribing' ? 0.6 : 1,
                }}
              >
                <Icon name="speech" size={18} color={theme.colors.text} />
              </Pressable>
              <Pressable
                onPress={onSend}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel={t('chat.sending')}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: !canSend ? theme.colors.input : theme.colors.brand,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                }}
              >
                <Icon name="send" size={18} color={!canSend ? theme.colors.muted : theme.colors.onBrand} />
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      <ChatsSheet visible={chatsOpen} onClose={() => setChatsOpen(false)} />
      <PreferencesSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <ImageViewer attachment={viewerAttachment} onClose={() => setViewerAttachment(null)} />
      <AttachmentsMenu
        visible={attachOpen}
        onClose={() => setAttachOpen(false)}
        onAttach={(attachment) => {
          setAttachError(null);
          if (attachment.kind === 'voice') {
            // One journey: a finished voice note sends itself (no chip, no
            // second "send") — `send` runs the real transcribe-then-send flow.
            void send('', [attachment]);
            return;
          }
          setPending((prev) => [...prev, attachment]);
        }}
        onError={(error) => setAttachError(error.message)}
      />
    </Screen>
  );
}
