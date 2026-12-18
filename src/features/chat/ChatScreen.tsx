import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { localizeApiFailure } from '@/api/errors';
import { connectAgentSocket, requestState } from '@/api/socket';
import { useT, useLocaleStore } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { humanConversationName } from '@/state/conversations-store';
import { useSessionStore } from '@/state/session-store';
import { useUiPreferencesStore } from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import { rem } from '@/theme/tokens';
import {
  Button,
  Card,
  Icon,
  IconBtn,
  Screen,
  YachaqMark,
  YachaqText,
} from '@/ui';
import {
  AttachmentsMenu,
  AttachmentTray,
  type PendingAttachment,
} from './attachments';
import {
  AgentBubble,
  NoteRow,
  PendingBubble,
  ProcessCard,
  UserBubble,
} from './chat-bubbles';
import { deriveBlocks } from './chat-blocks';
import { ChatsSheet, PreferencesSheet } from './chat-sheets';
import { ImageViewer, type MessageAttachment } from './media';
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
 *
 * Rendering lives in `chat-bubbles.tsx`, log grouping in `chat-blocks.ts`
 * and the sheets in `chat-sheets.tsx`.
 */

const POLL_INTERVAL_MS = 2500;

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
    <Screen scroll={false}>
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
