import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import {
  cachedTranscript,
  ensureCachedAttachment,
  rememberTranscript,
  transcribeWavUri,
  uploadPath,
} from '@/api/chat-media';
import { describeApiFailure } from '@/api/errors';
import { fetchWorkDirFileInfo } from '@/api/files';
import { formatBytes, iconForType } from '@/features/files/format';
import { useT } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { useTheme } from '@/theme';
import { Icon, Markdown, YachaqText, type IconName } from '@/ui';

import { AttachmentImage } from './AttachmentImage';
import { isVoiceMessage, type MessageAttachment } from './media-model';
import { VoiceNotePlayer } from './VoiceNotePlayer';

/**
 * Shared message-media rendering for user and agent bubbles: image previews
 * (tap → full-screen viewer), voice-note players with the transcript below,
 * and file chips with the real name and real size. Every value on screen is
 * real — bytes come from the agent's own upload store (or the pending local
 * file), sizes from `file_info`, transcripts from the agent's Whisper plugin —
 * and every absent value is an honest loading / empty / error state instead of
 * a placeholder.
 */

const IMAGE_MAX_W = 228;
const IMAGE_MAX_H = 286;

/* -------------------------------------------------------------- file chips */

const CODE_EXT = /\.(py|js|ts|tsx|jsx|json|sh|sql|go|rs|java|c|cpp|h|html|css|md|yaml|yml|toml)$/i;

/** Real `file_info`-backed icon family (documents vs. code), semantic names. */
function chipIcon(name: string): IconName {
  return iconForType(CODE_EXT.test(name) ? 'code' : 'document');
}

function FileChip({ attachment, tone }: { attachment: MessageAttachment; tone: 'user' | 'agent' }) {
  const theme = useTheme();
  const onUser = tone === 'user';
  const [size, setSize] = useState<number | null>(attachment.sizeBytes ?? null);

  // Real size: the pending pick already knows it; server copies get theirs from
  // the agent's real `file_info` (`os.stat`). Absent → the size is simply not
  // shown, never guessed.
  useEffect(() => {
    if (size !== null || attachment.localUri != null) return;
    let cancelled = false;
    void fetchWorkDirFileInfo(uploadPath(attachment.name)).then((result) => {
      if (cancelled || !result.ok) return;
      if (result.value.exists && result.value.is_file && result.value.size > 0) {
        setSize(result.value.size);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attachment.localUri, attachment.name, size]);

  const iconBg = onUser ? 'rgba(255,255,255,0.18)' : theme.colors.brandSoft;
  const iconColor = onUser ? theme.colors.onUser : theme.colors.strong;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.55,
        minHeight: 44,
        paddingVertical: theme.rem * 0.4,
        paddingHorizontal: theme.rem * 0.5,
        borderRadius: 13,
        backgroundColor: onUser ? 'rgba(255,255,255,0.12)' : theme.colors.surfaceAlt,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: iconBg,
        }}
      >
        <Icon name={chipIcon(attachment.name)} size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText
          role="body"
          weight={600}
          size={theme.rem * 0.8}
          numberOfLines={1}
          color={onUser ? theme.colors.onUser : theme.colors.text}
        >
          {attachment.name}
        </YachaqText>
        {size !== null ? (
          <YachaqText role="code" size={theme.rem * 0.66} numberOfLines={1} color={onUser ? theme.colors.onUser : theme.colors.muted}>
            {formatBytes(size)}
          </YachaqText>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------- transcript */

function TranscriptArea({
  attachment,
  text,
  transcribePhase,
  tone,
}: {
  attachment: MessageAttachment;
  text: string;
  transcribePhase: 'preparing' | 'transcribing' | null;
  tone: 'user' | 'agent';
}) {
  const theme = useTheme();
  const t = useT();
  const ctxid = useChatStore((state) => state.contextId);
  const onUser = tone === 'user';
  const mutedColor = onUser ? theme.colors.onUser : theme.colors.muted;

  // Real transcript sources, in order: the message text the agent logged (the
  // text sent with the note *is* the Whisper transcript), then a transcript
  // produced on this device (retry / pre-send). Never invented. Derived during
  // render — no effect syncing needed.
  const [retried, setRetried] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // An *unsent* note (still a pending bubble) must complete the real job when
  // retried: re-transcribe AND deliver — the transcript is the only way the
  // agent can hear the audio. Logged notes only refresh the bubble's
  // transcript (their turn is over).
  const pendingKey = useChatStore((state) =>
    attachment.localUri == null
      ? null
      : (state.pendingMessages.find((item) =>
          item.attachments.some((file) => file.uri === attachment.localUri),
        )?.key ?? null),
  );
  const retrySend = useChatStore((state) => state.retrySend);

  const loggedText = text.trim();
  const transcript = loggedText !== '' ? loggedText : (retried ?? cachedTranscript(attachment.name));

  const onRetry = useCallback(async () => {
    setBusy(true);
    setFailure(null);
    try {
      if (pendingKey !== null) {
        await retrySend(pendingKey);
        return;
      }
      const result =
        attachment.localUri != null
          ? await transcribeWavUri(attachment.localUri, ctxid ?? undefined)
          : await ensureCachedAttachment(attachment.name).then(async (cached) => {
              if (!cached.ok) return cached;
              return transcribeWavUri(cached.value.uri, ctxid ?? undefined);
            });
      if (!result.ok) {
        // Log-only: the raw server detail must never surface in the UI.
        console.warn(describeApiFailure(result.failure));
        setFailure(t('voice.transcribe_error'));
        return;
      }
      const produced = result.value.success ? result.value.text.trim() : '';
      if (produced === '') {
        if (result.value.error !== null) console.warn(`[voice] ${result.value.error}`);
        setFailure(t('voice.transcribe_error'));
        return;
      }
      rememberTranscript(attachment.name, produced);
      setRetried(produced);
    } catch (error) {
      console.warn(error);
      setFailure(t('voice.transcribe_error'));
    } finally {
      setBusy(false);
    }
  }, [attachment.localUri, attachment.name, ctxid, pendingKey, retrySend, t]);

  return (
    <View style={{ gap: theme.rem * 0.3 }}>
      {transcribePhase !== null || busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.4 }}>
          <ActivityIndicator size="small" color={onUser ? theme.colors.onUser : theme.colors.brand} />
          <YachaqText role="body" size={theme.rem * 0.8} color={mutedColor}>
            {transcribePhase === 'preparing' ? t('voice.preparing') : t('voice.transcribing')}
          </YachaqText>
        </View>
      ) : transcript !== null && transcript !== '' ? (
        <YachaqText role="body" size={theme.rem * 0.82} color={mutedColor} style={{ lineHeight: theme.rem * 1.3 }}>
          {transcript}
        </YachaqText>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.rem * 0.4 }}>
          <YachaqText role="body" size={theme.rem * 0.8} color={mutedColor}>
            {t('voice.no_transcript')}
          </YachaqText>
          <Pressable
            onPress={() => void onRetry()}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            hitSlop={8}
            style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: theme.rem * 0.2 }}
          >
            <YachaqText role="body" weight={600} size={theme.rem * 0.8} color={onUser ? theme.colors.onUser : theme.colors.brand}>
              {t('common.retry')}
            </YachaqText>
          </Pressable>
          {failure !== null ? (
            <YachaqText role="code" size={theme.rem * 0.66} color={mutedColor} style={{ width: '100%' }}>
              {failure}
            </YachaqText>
          ) : null}
        </View>
      )}
    </View>
  );
}

/* ------------------------------------------------------------- message media */

export interface MessageMediaProps {
  /** Real attachments (agent-logged basenames or pending local files). */
  attachments: MessageAttachment[];
  /** Real message text (agent log `content` / the text sent with the message). */
  text: string;
  /** Bubble tone: the user bubble is brand-filled, the agent bubble is not. */
  tone: 'user' | 'agent';
  /** Real transcription phase of a pending voice note (`null` when idle). */
  transcribePhase?: 'preparing' | 'transcribing' | null;
  onOpenImage: (attachment: MessageAttachment) => void;
}

export function MessageMedia({
  attachments,
  text,
  tone,
  transcribePhase = null,
  onOpenImage,
}: MessageMediaProps) {
  const theme = useTheme();
  const onUser = tone === 'user';

  const images = attachments.filter((item) => item.kind === 'image');
  const audios = attachments.filter((item) => item.kind === 'audio');
  const files = attachments.filter((item) => item.kind === 'file');
  const voiceOnly = isVoiceMessage(attachments);
  const grid = images.length > 1;
  const cellW = grid ? Math.round((IMAGE_MAX_W - 6) / 2) : IMAGE_MAX_W;
  const cellH = grid ? 138 : IMAGE_MAX_H;

  return (
    <View style={{ gap: theme.rem * 0.5 }}>
      {images.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignSelf: onUser ? 'flex-end' : 'flex-start' }}>
          {images.map((image) => (
            <AttachmentImage
              key={image.name}
              attachment={image}
              width={cellW}
              height={cellH}
              onOpen={onOpenImage}
            />
          ))}
        </View>
      ) : null}

      {audios.map((audio) => (
        <View key={audio.name} style={{ gap: theme.rem * 0.45 }}>
          <VoiceNotePlayer attachment={audio} tone={tone} />
          {voiceOnly ? (
            <TranscriptArea
              attachment={audio}
              text={text}
              transcribePhase={transcribePhase}
              tone={tone}
            />
          ) : null}
        </View>
      ))}

      {files.map((file) => (
        <FileChip key={file.name} attachment={file} tone={tone} />
      ))}

      {/* A voice-only message renders its text as the transcript above; every
          other message keeps its real text as an ordinary caption/reply. */}
      {!voiceOnly && text !== '' ? (
        <Markdown content={text} color={onUser ? theme.colors.onUser : theme.colors.text} size={theme.rem * 0.92} />
      ) : null}
    </View>
  );
}
