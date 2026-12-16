import { router, useFocusEffect } from 'expo-router';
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

import type { AgentLogItem, LogItemType } from '@/api/chat';
import { connectAgentSocket, requestState } from '@/api/socket';
import { describeApiFailure, localizeApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { useSessionStore } from '@/state/session-store';
import { useUiPreferencesStore, type DetailLevel } from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import { rem } from '@/theme/tokens';
import { Button, Icon, IconBtn, Markdown, Screen, YachaqText } from '@/ui';
import type { IconName } from '@/ui';

/**
 * Chat tab — the live conversation with the connected agent. Every message is a
 * real `AgentLogItem` from the agent's own log (`/api/poll` / `state_push`);
 * nothing here is mocked or optimistic. Rendering follows the agent's web-UI
 * semantics: the human turn and the agent's prose are bubbles; the thinking +
 * tool work is grouped into a collapsible "work" card whose visibility is
 * governed by the shared `ui_preferences.detail` level (Ninguno → Completo).
 * Replies render as real Markdown; the title is the context's human-readable
 * name. Chat lifecycle (new / switch / reset / delete) hits the real endpoints.
 */

const POLL_INTERVAL_MS = 2500;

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

function stepIcon(type: LogItemType): IconName {
  switch (type) {
    case 'code_exe':
    case 'browser':
      return 'terminal';
    case 'tool':
      return 'edit';
    case 'mcp':
      return 'models';
    case 'subagent':
      return 'agent';
    default:
      return 'info';
  }
}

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

/** Round-square initial avatar (flat, per the design system). */
function Avatar({ label, brand }: { label: string; brand: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: brand ? theme.colors.background : theme.colors.chip,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqText role="pill" size={rem * 0.62} color={theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

function UserBubble({ item }: { item: AgentLogItem }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: rem * 0.6, marginTop: rem * 0.9 }}>
      <View
        style={{
          maxWidth: '82%',
          backgroundColor: theme.colors.brand,
          borderColor: theme.colors.brand,
          borderWidth: 1,
          borderRadius: 18,
          borderBottomRightRadius: 6,
          paddingHorizontal: rem * 0.95,
          paddingVertical: rem * 0.7,
        }}
      >
        <Markdown content={item.content} color={theme.colors.onUser} size={rem * 0.92} />
      </View>
      <Avatar label="TÚ" brand={false} />
    </View>
  );
}

function AgentBubble({ item }: { item: AgentLogItem }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: rem * 0.6, marginTop: rem * 0.9 }}>
      <Avatar label="YZ" brand />
      <View
        style={{
          maxWidth: '84%',
          backgroundColor: theme.colors.messageBg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 18,
          borderBottomLeftRadius: 6,
          paddingHorizontal: rem * 0.95,
          paddingVertical: rem * 0.7,
        }}
      >
        {item.content !== '' ? <Markdown content={item.content} size={rem * 0.92} /> : null}
      </View>
    </View>
  );
}

function StepDetail({ item, showArgs }: { item: AgentLogItem; showArgs: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const args =
    showArgs && item.kvps !== null
      ? Object.entries(item.kvps)
          .filter(([key]) => key === 'tool_name' || key === 'tool_args' || key === 'args')
          .map(([key, value]) => `${key}: ${String(value)}`)
          .join('\n')
      : '';
  const body = [args, item.content].filter((text) => text !== '').join('\n');

  return (
    <Pressable onPress={() => setOpen((value) => !value)} style={{ marginTop: rem * 0.4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: rem * 0.5 }}>
        <Icon name={stepIcon(item.type)} size={13} color={theme.colors.muted} />
        <YachaqText role="code" muted size={rem * 0.68} numberOfLines={1} style={{ flex: 1 }}>
          {item.heading || item.type}
        </YachaqText>
        <Icon name="chevron" size={14} color={theme.colors.muted} />
      </View>
      {open && body !== '' ? (
        <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.35 }}>
          {body}
        </YachaqText>
      ) : null}
    </Pressable>
  );
}

/** The grouped agent "work" card — collapsible, governed by the detail level. */
function ProcessCard({ items, detail, showArgs }: { items: AgentLogItem[]; detail: DetailLevel; showArgs: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(detail === 'all');

  const visible = items;
  const summary = `Trabajo del agente · ${items.length} ${items.length === 1 ? 'paso' : 'pasos'}`;

  return (
    <View
      style={{
        marginTop: rem * 0.9,
        marginLeft: 30 + rem * 0.6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 14,
        backgroundColor: theme.colors.panel,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((value) => !value)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: rem * 0.5, paddingHorizontal: rem * 0.7, paddingVertical: rem * 0.55 }}
      >
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.strong }} />
        <YachaqText role="code" muted size={rem * 0.66} style={{ flex: 1 }}>
          {summary}
        </YachaqText>
        <Icon name="chevron" size={14} color={theme.colors.muted} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: rem * 0.7, paddingBottom: rem * 0.6, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
          {visible.map((item) => (
            <StepDetail key={item.no} item={item} showArgs={showArgs} />
          ))}
        </View>
      ) : null}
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
  const contexts = useChatStore((state) => state.contexts);
  const contextId = useChatStore((state) => state.contextId);
  const switchChat = useChatStore((state) => state.switchChat);
  const deleteChat = useChatStore((state) => state.deleteChat);
  const resetChat = useChatStore((state) => state.resetChat);
  const startNewChat = useChatStore((state) => state.startNewChat);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose}>
        <View style={{ marginTop: 'auto', backgroundColor: theme.colors.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: rem * 1, maxHeight: '80%' }}>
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
          <ScrollView style={{ marginTop: rem * 0.8 }}>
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
                    {ctx.name}
                  </YachaqText>
                </Pressable>
                <IconBtn name="sync" onPress={() => void resetChat(ctx.id)} accessibilityLabel="Reiniciar" />
                <IconBtn name="close" onPress={() => void deleteChat(ctx.id)} accessibilityLabel="Eliminar" />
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

function PreferencesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const t = useT();
  const preferences = useUiPreferencesStore((state) => state.preferences);
  const update = useUiPreferencesStore((state) => state.update);

  const levels: { value: DetailLevel; label: string }[] = [
    { value: 'no', label: 'Ninguno' },
    { value: 'list', label: 'Resumen' },
    { value: 'step', label: 'Detalle' },
    { value: 'all', label: 'Completo' },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose}>
        <View style={{ marginTop: 'auto', backgroundColor: theme.colors.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: rem * 1 }}>
          <View style={{ alignItems: 'center', marginBottom: rem * 0.8 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.border }} />
          </View>
          <YachaqText role="card">{t('chat.prefs.title')}</YachaqText>
          <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.3 }}>
            {t('chat.prefs.subtitle')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: rem * 0.5, marginTop: rem * 0.8 }}>
            {levels.map((level) => {
              const active = preferences.detail === level.value;
              return (
                <Pressable
                  key={level.value}
                  onPress={() => void update({ detail: level.value })}
                  style={{
                    paddingHorizontal: rem * 0.8,
                    paddingVertical: rem * 0.5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? theme.colors.brand : theme.colors.border,
                    backgroundColor: active ? theme.colors.chip : 'transparent',
                  }}
                >
                  <YachaqText role="pill" size={rem * 0.66} color={active ? theme.colors.brand : theme.colors.muted}>
                    {level.label}
                  </YachaqText>
                </Pressable>
              );
            })}
          </View>

          <Toggle label="Mensajes de utilidad" value={preferences.utilityMessages} onChange={(v) => void update({ utilityMessages: v })} />
          <Toggle label="Argumentos de herramientas" value={preferences.toolArguments} onChange={(v) => void update({ toolArguments: v })} />
          <Toggle label="Leer respuestas en voz alta" value={preferences.speech} onChange={(v) => void update({ speech: v })} />

          <Button label={t('chat.close')} onPress={onClose} />
        </View>
      </Pressable>
    </Modal>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: rem * 0.7 }}
    >
      <YachaqText role="body" style={{ flex: 1 }}>{label}</YachaqText>
      <View
        style={{
          width: 46,
          height: 28,
          borderRadius: 14,
          padding: 3,
          backgroundColor: value ? theme.colors.brand : theme.colors.border,
          justifyContent: 'center',
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: theme.colors.onUser }} />
      </View>
    </Pressable>
  );
}

export function ChatScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const sessionStatus = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);

  const messages = useChatStore((state) => state.messages);
  const contexts = useChatStore((state) => state.contexts);
  const contextId = useChatStore((state) => state.contextId);
  const paused = useChatStore((state) => state.paused);
  const sending = useChatStore((state) => state.sending);
  const status = useChatStore((state) => state.status);
  const error = useChatStore((state) => state.error);
  const modelNotConfigured = useChatStore((state) => state.modelNotConfigured);
  const sync = useChatStore((state) => state.sync);
  const send = useChatStore((state) => state.send);

  const preferences = useUiPreferencesStore((state) => state.preferences);

  const [draft, setDraft] = useState('');
  const [chatsOpen, setChatsOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const title = useMemo(
    () => contexts.find((ctx) => ctx.id === contextId)?.name ?? t('chat.empty.title'),
    [contexts, contextId, t],
  );

  const blocks = useMemo(
    () => deriveBlocks(messages, preferences.utilityMessages),
    [messages, preferences.utilityMessages],
  );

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
    if (text === '' || sending) return;
    setDraft('');
    void send(text);
  }, [draft, sending, send]);

  if (sessionStatus !== 'paired') {
    return (
      <Screen>
        <View style={{ padding: theme.space.gutter, gap: rem * 1.2 }}>
          <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
          <YachaqText muted>{t('chat.not_paired.lead')}</YachaqText>
          <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      {/* Header: real chat title + live state + lifecycle & preferences actions. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: rem * 0.6,
          paddingHorizontal: theme.space.gutter,
          paddingTop: rem * 0.6,
          paddingBottom: rem * 0.7,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <IconBtn name="menu" onPress={() => setChatsOpen(true)} accessibilityLabel="Conversaciones" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <YachaqText role="card" size={rem * 1.0} numberOfLines={1}>
            {title}
          </YachaqText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                height: 20,
                paddingHorizontal: 8,
                borderRadius: 999,
                backgroundColor: theme.colors.chip,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.brand }} />
              <YachaqText role="pill" size={rem * 0.6} color={theme.colors.brand}>
                {paused ? t('chat.paused') : t('chat.live')}
              </YachaqText>
            </View>
          </View>
        </View>
        <IconBtn name="settings" onPress={() => setPrefsOpen(true)} accessibilityLabel={t('chat.prefs.title')} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingHorizontal: theme.space.gutter, paddingTop: rem * 0.6, paddingBottom: rem * 1.2 }}
        >
          {status === 'loading' && messages.length === 0 ? (
            <YachaqText role="code" muted style={{ textAlign: 'center', marginTop: rem * 2 }}>
              {t('projects.loading')}
            </YachaqText>
          ) : null}

          {status === 'error' && error !== null ? (
            <View style={{ borderWidth: 1, borderColor: theme.colors.brandLine, backgroundColor: theme.colors.brandSoft, borderRadius: 14, padding: rem * 0.9, gap: rem * 0.4 }}>
              <YachaqText role="card" accent>{localizeApiFailure(error, locale)}</YachaqText>
              <YachaqText role="code" muted size={rem * 0.7}>{describeApiFailure(error)}</YachaqText>
              <Button label={t('chat.retry')} onPress={() => void sync()} />
            </View>
          ) : null}

          {modelNotConfigured ? (
            <View style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: rem * 0.9, gap: rem * 0.4 }}>
              <YachaqText role="card">{t('chat.model_missing.title')}</YachaqText>
              <YachaqText muted>{t('chat.model_missing.body')}</YachaqText>
            </View>
          ) : null}

          {blocks.length === 0 && status === 'ready' ? (
            <View style={{ alignItems: 'center', gap: rem * 0.6, marginTop: rem * 3 }}>
              <YachaqText role="card" style={{ textAlign: 'center' }}>{title}</YachaqText>
              <YachaqText muted style={{ textAlign: 'center', maxWidth: rem * 18 }}>{t('chat.empty.body')}</YachaqText>
            </View>
          ) : (
            blocks.map((block, index) => {
              const key = `blk-${index}-${block.kind}`;
              switch (block.kind) {
                case 'user':
                  return <UserBubble key={key} item={block.item} />;
                case 'agent':
                  return <AgentBubble key={key} item={block.item} />;
                case 'process':
                  return preferences.detail === 'no' ? null : (
                    <ProcessCard key={`${key}-${preferences.detail}`} items={block.items} detail={preferences.detail} showArgs={preferences.toolArguments} />
                  );
                default:
                  return <NoteRow key={key} item={block.item} />;
              }
            })
          )}

          {sending ? (
            <YachaqText role="code" muted style={{ textAlign: 'center', marginTop: rem * 0.5 }}>
              {t('chat.sending')}
            </YachaqText>
          ) : null}
        </ScrollView>

        {/* Composer */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: rem * 0.55,
            paddingHorizontal: theme.space.gutter,
            paddingTop: rem * 0.6,
            paddingBottom: rem * 0.8,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <IconBtn name="add" onPress={() => setChatsOpen(true)} accessibilityLabel={t('chat.new')} />
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.colors.input,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 999,
              paddingHorizontal: rem * 0.9,
              minHeight: 44,
            }}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('chat.composer.placeholder')}
              placeholderTextColor={theme.colors.muted}
              multiline
              style={{ flex: 1, color: theme.colors.text, fontSize: rem * 0.92, paddingVertical: rem * 0.55, maxHeight: 120 }}
            />
          </View>
          <Pressable
            onPress={onSend}
            disabled={draft.trim() === '' || sending}
            accessibilityRole="button"
            accessibilityLabel={t('chat.sending')}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: draft.trim() === '' || sending ? theme.colors.input : theme.colors.brand,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Icon name="send" size={20} color={draft.trim() === '' || sending ? theme.colors.muted : theme.colors.onBrand} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <ChatsSheet visible={chatsOpen} onClose={() => setChatsOpen(false)} />
      <PreferencesSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />
    </Screen>
  );
}
