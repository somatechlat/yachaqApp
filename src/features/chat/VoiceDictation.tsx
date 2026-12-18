import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, View } from 'react-native';

import { transcribeWavUri } from '@/api/chat-media';
import { describeApiFailure, localizeApiFailure } from '@/api/errors';
import { formatDurationMs } from '@/features/voice/audio';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useChatStore } from '@/state/chat-store';
import { useTheme } from '@/theme';
import { Icon, YachaqText } from '@/ui';

import { newAttachmentId, useVoiceRecorder, VoiceLevelMeter } from './attachments';

/**
 * Composer voice — the one audio journey (WhatsApp/Telegram benchmark).
 *
 * **Tap the mic = voice note**: `useVoiceRecorder` captures a real WAV through
 * `expo-audio` (level + duration shown are measured from the captured PCM) →
 * stop → the note **sends itself** (`chat-store.send`, transcribed in-flight by
 * the agent's real `_whisper_stt` plugin so the agent answers its content).
 * There is no chip, no second "send", and the audio never touches the text
 * input. **Long-press the mic = text dictation**: stop transcribes locally and
 * hands the transcript to the composer's draft for review. Failures are real:
 * permission denial, the web platform gap, and API/plugin errors surface as
 * honest text (`localizeApiFailure` / `describeApiFailure`), never a silent or
 * dead button.
 */

export type VoiceDictationStatus = 'idle' | 'recording' | 'transcribing';

/** What the current recording will do when stopped. */
export type VoiceDictationMode = 'note' | 'dictation';

export interface VoiceDictation {
  status: VoiceDictationStatus;
  /** What the current recording will do on stop (`null` when idle). */
  mode: VoiceDictationMode | null;
  /** Real measured mic level history (from captured PCM buffers). */
  levelHistory: readonly number[];
  /** Real elapsed recording time measured from captured audio. */
  durationMs: number;
  /** Honest failure text (permission, platform gap, transcription error). */
  error: string | null;
  /** Technical detail for the failure (real server/tool payload), when any. */
  errorDetail: string | null;
  /** True when the mic denial is permanent — only OS settings can fix it. */
  permissionBlocked: boolean;
  /** Open the OS app settings (the honest path out of a permanent denial). */
  openSettings: () => Promise<void>;
  /** Start recording; stop sends/transcribes per the toggle's mode. */
  toggle: (options?: VoiceDictationToggleOptions) => Promise<void>;
  /** Stop and discard the current recording. */
  cancel: () => Promise<void>;
  clearError: () => void;
}

export interface VoiceDictationToggleOptions {
  /**
   * What the recording will do on stop (default `'note'`, the one journey):
   * `'note'` sends the real WAV directly to the chat as a voice note
   * (`chat-store.send` transcribes it in-flight so the agent answers its
   * content); `'dictation'` transcribes locally and hands the transcript to
   * the composer's draft. When already recording, the mode is ignored and the
   * current recording stops per the mode it started with.
   */
  mode?: VoiceDictationMode;
}

export function useVoiceDictation({
  ctxid,
  onTranscript,
}: {
  /** Live agent context (`useChatStore.contextId`) — the transcription runs in it. */
  ctxid: string | null;
  /** Receives the real Whisper transcript for the composer's draft. */
  onTranscript: (text: string) => void;
}): VoiceDictation {
  const locale = useLocaleStore((state) => state.locale);
  const recorder = useVoiceRecorder();

  const [transcribing, setTranscribing] = useState(false);
  const [mode, setMode] = useState<VoiceDictationMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const busyRef = useRef(false);

  const recording = recorder.status === 'recording' || recorder.status === 'starting';

  const toggle = useCallback(
    async (options?: VoiceDictationToggleOptions) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setError(null);
      setErrorDetail(null);
      try {
        if (recording) {
          const clip = await recorder.stop();
          if (clip === null) return; // recorder holds the honest error (if any)

          if (mode === 'note') {
            // The one journey (WhatsApp standard): the recording itself goes
            // to the chat as a real voice note and sends — no chip, no second
            // "send". `chat-store.send` runs the real transcribe-then-send
            // flow (transcript = the message the agent reads) and holds the
            // note honestly if no transcript is produced.
            setMode(null);
            await useChatStore.getState().send('', [
              {
                id: newAttachmentId(),
                kind: 'voice',
                name: `nota-${Date.now()}.wav`,
                uri: clip.uri,
                mimeType: 'audio/wav',
                size: clip.sizeBytes,
                durationMs: clip.durationMs,
              },
            ]);
            return;
          }

          setMode(null);
          setTranscribing(true);
          try {
            // The recorder wrote a real WAV → the agent's real Whisper plugin
            // through the hardened path (model warm-up + one 5xx retry).
            const result = await transcribeWavUri(clip.uri, ctxid ?? undefined);
            if (!result.ok) {
              setError(localizeApiFailure(result.failure, locale));
              // Log-only: raw server detail must never surface in the UI.
              console.warn(describeApiFailure(result.failure));
              return;
            }
            const text = result.value.text.trim();
            if (!result.value.success || text === '') {
              setError(translate(locale, 'voice.transcribe_error'));
              if (result.value.error !== null) console.warn(`[voice] ${result.value.error}`);
              return;
            }
            onTranscript(text);
          } catch (caught) {
            setError(translate(locale, 'voice.transcribe_error'));
            console.warn(caught);
          } finally {
            setTranscribing(false);
          }
          return;
        }

        const nextMode: VoiceDictationMode = options?.mode ?? 'note';
        setMode(nextMode);
        const started = await recorder.start(); // `false` leaves a real recorder.error to show
        if (!started) setMode(null);
      } finally {
        busyRef.current = false;
      }
    },
    [ctxid, locale, mode, onTranscript, recorder, recording],
  );

  const cancel = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await recorder.cancel();
      setMode(null);
      setError(null);
      setErrorDetail(null);
    } finally {
      busyRef.current = false;
    }
  }, [recorder]);

  const clearError = useCallback(() => {
    setError(null);
    setErrorDetail(null);
  }, []);

  return useMemo(
    () => ({
      status: transcribing ? 'transcribing' : recording ? 'recording' : 'idle',
      mode: recording ? mode : null,
      levelHistory: recorder.levelHistory,
      durationMs: recorder.durationMs,
      error: error ?? recorder.error,
      errorDetail: errorDetail ?? recorder.errorDetail,
      permissionBlocked: recorder.permissionBlocked,
      openSettings: recorder.openSettings,
      toggle,
      cancel,
      clearError,
    }),
    [
      cancel,
      clearError,
      error,
      errorDetail,
      mode,
      recorder.durationMs,
      recorder.error,
      recorder.errorDetail,
      recorder.levelHistory,
      recorder.openSettings,
      recorder.permissionBlocked,
      recording,
      toggle,
      transcribing,
    ],
  );
}

/**
 * Strip above the composer: a real busy state while Whisper transcribes
 * (dictation drafts) and honest error text when anything fails. While
 * recording, the composer row itself becomes `VoiceRecordBar` instead.
 */
export function VoiceDictationBar({ dictation }: { dictation: VoiceDictation }) {
  const theme = useTheme();
  const t = useT();
  const transcribing = dictation.status === 'transcribing';

  if (!transcribing && dictation.error === null) return null;

  return (
    <View
      style={{
        alignSelf: 'stretch',
        marginBottom: theme.rem * 0.6,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
        padding: theme.rem * 0.8,
        gap: theme.rem * 0.55,
      }}
    >
      {transcribing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}>
          <ActivityIndicator size="small" color={theme.colors.brand} />
          <YachaqText role="body" weight={600} style={{ flex: 1 }}>
            {t('voice.transcribing')}
          </YachaqText>
        </View>
      ) : null}

      {dictation.error !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.rem * 0.5 }}>
          <Icon name="info" size={14} color={theme.colors.brand} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <YachaqText role="body" accent size={theme.rem * 0.82}>
              {dictation.error}
            </YachaqText>
            {dictation.permissionBlocked ? (
              <Pressable
                onPress={() => void dictation.openSettings()}
                accessibilityRole="button"
                accessibilityLabel={t('common.open_settings')}
                hitSlop={8}
                style={{ marginTop: theme.rem * 0.4, minHeight: 44, justifyContent: 'center' }}
              >
                <YachaqText role="body" accent weight={600} size={theme.rem * 0.82}>
                  {t('common.open_settings')}
                </YachaqText>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={dictation.clearError}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
          >
            <Icon name="close" size={15} color={theme.colors.muted} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Slide-left distance that cancels the recording (WhatsApp standard). */
const SLIDE_CANCEL_DISTANCE = -110;

/**
 * The composer row while recording — the WhatsApp/Telegram journey:
 * real timer + real waveform (measured from the captured PCM), one tap on ■
 * stops **and sends** per the mode the recording started with (voice note →
 * the note sends itself; dictation → transcript to the draft). Sliding the
 * bar left cancels and discards; the cancel chip is the explicit tap
 * fallback for the same honest action.
 */
export function VoiceRecordBar({ dictation }: { dictation: VoiceDictation }) {
  const theme = useTheme();
  const t = useT();
  const [slideDx, setSlideDx] = useState(0);
  const cancel = dictation.cancel;

  const pan = useMemo(
    () =>
      PanResponder.create({
        // Steal the gesture on a horizontal drag (children are tappable).
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => setSlideDx(Math.min(0, gesture.dx)),
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dx <= SLIDE_CANCEL_DISTANCE) void cancel();
          setSlideDx(0);
        },
        onPanResponderTerminate: () => setSlideDx(0),
      }),
    [cancel],
  );

  const armed = slideDx <= SLIDE_CANCEL_DISTANCE;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.55,
        backgroundColor: theme.colors.card,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.brandLine,
        borderRadius: 20,
        paddingHorizontal: theme.rem * 0.55,
        paddingVertical: theme.rem * 0.45,
        minHeight: 42,
      }}
      {...pan.panHandlers}
    >
      {/* Stop = send (per the mode). One gesture, no second action. */}
      <Pressable
        onPress={() => void dictation.toggle()}
        accessibilityRole="button"
        accessibilityLabel={
          dictation.mode === 'dictation' ? t('voice.stop') : t('chat.composer.stop_and_send')
        }
        hitSlop={8}
        style={{
          width: 38,
          height: 38,
          borderRadius: 19,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.brand,
          transform: [{ translateX: slideDx }],
        }}
      >
        <View style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: theme.colors.onBrand }} />
      </Pressable>

      <View style={{ transform: [{ translateX: slideDx }] }}>
        <YachaqText role="code" color={theme.colors.brand}>
          {formatDurationMs(dictation.durationMs)}
        </YachaqText>
        <YachaqText role="code" muted size={theme.rem * 0.58}>
          {dictation.mode === 'dictation' ? t('chat.composer.dictation_mode') : t('chat.composer.note_mode')}
        </YachaqText>
      </View>

      <View style={{ flex: 1, transform: [{ translateX: slideDx }] }}>
        <VoiceLevelMeter history={dictation.levelHistory} />
      </View>

      {/* Slide left to cancel — the chip is the explicit tap fallback. */}
      <Pressable
        onPress={() => void cancel()}
        accessibilityRole="button"
        accessibilityLabel={t('common.cancel')}
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.25 }}
      >
        <Icon name="back" size={13} color={armed ? theme.colors.brand : theme.colors.muted} />
        <YachaqText role="code" size={theme.rem * 0.56} color={armed ? theme.colors.brand : theme.colors.muted}>
          {t('chat.composer.slide_cancel')}
        </YachaqText>
      </Pressable>
    </View>
  );
}
