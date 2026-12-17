import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { transcribeWavUri } from '@/api/chat-media';
import { describeApiFailure, localizeApiFailure } from '@/api/errors';
import { formatDurationMs } from '@/features/voice/audio';
import { useLocaleStore, useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Icon, YachaqText } from '@/ui';

import { useVoiceRecorder, VoiceLevelMeter } from './attachments';

/**
 * Composer voice dictation — real turn-based speech-to-text.
 *
 * Tap the mic → `useVoiceRecorder` captures a real WAV through `expo-audio`
 * (level + duration shown are measured from the captured PCM) → stop → the
 * agent's real `_whisper_stt` plugin transcribes it (`transcribeAudio`, with
 * the live `ctxid`) → the transcript is placed in the draft input for review
 * before sending. Failures are real: permission denial, the web platform gap,
 * and API/plugin errors surface as honest text (`localizeApiFailure` /
 * `describeApiFailure`), never a silent or dead button.
 */

export type VoiceDictationStatus = 'idle' | 'recording' | 'transcribing';

export interface VoiceDictation {
  status: VoiceDictationStatus;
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
  /** Start recording, or stop + transcribe when already recording. */
  toggle: () => Promise<void>;
  /** Stop and discard the current recording. */
  cancel: () => Promise<void>;
  clearError: () => void;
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
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const busyRef = useRef(false);

  const recording = recorder.status === 'recording' || recorder.status === 'starting';

  const toggle = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    setErrorDetail(null);
    try {
      if (recording) {
        const clip = await recorder.stop();
        if (clip === null) return; // recorder holds the honest error (if any)

        setTranscribing(true);
        try {
          // The recorder wrote a real WAV → the agent's real Whisper plugin
          // through the hardened path (model warm-up + one 5xx retry).
          const result = await transcribeWavUri(clip.uri, ctxid ?? undefined);
          if (!result.ok) {
            setError(localizeApiFailure(result.failure, locale));
            setErrorDetail(describeApiFailure(result.failure));
            return;
          }
          const text = result.value.text.trim();
          if (!result.value.success || text === '') {
            // Human headline; the plugin's own raw error is the small detail.
            setError('No se pudo transcribir el audio.');
            setErrorDetail(result.value.error ?? null);
            return;
          }
          onTranscript(text);
        } catch (caught) {
          setError('No se pudo transcribir el audio.');
          setErrorDetail(caught instanceof Error ? caught.message : String(caught));
        } finally {
          setTranscribing(false);
        }
        return;
      }

      await recorder.start(); // `false` leaves a real recorder.error to show
    } finally {
      busyRef.current = false;
    }
  }, [ctxid, locale, onTranscript, recorder, recording]);

  const cancel = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await recorder.cancel();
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
 * Recording strip above the composer: real level meter + real timer while
 * recording, a real busy state while Whisper transcribes, and honest error
 * text when anything fails.
 */
export function VoiceDictationBar({ dictation }: { dictation: VoiceDictation }) {
  const theme = useTheme();
  const t = useT();
  const recording = dictation.status === 'recording';
  const transcribing = dictation.status === 'transcribing';
  const busy = recording || transcribing;

  if (!busy && dictation.error === null) return null;

  return (
    <View
      style={{
        alignSelf: 'stretch',
        marginBottom: theme.rem * 0.6,
        borderWidth: theme.space.hairline,
        borderColor: recording ? theme.colors.brandLine : theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
        padding: theme.rem * 0.8,
        gap: theme.rem * 0.55,
      }}
    >
      {busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}>
          {transcribing ? (
            <ActivityIndicator size="small" color={theme.colors.brand} />
          ) : (
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.brand }} />
          )}
          <YachaqText role="body" weight={600} style={{ flex: 1 }}>
            {transcribing ? t('voice.transcribing') : 'Grabando…'}
          </YachaqText>
          {recording ? (
            <>
              <YachaqText role="code" muted>
                {formatDurationMs(dictation.durationMs)}
              </YachaqText>
              <Pressable
                onPress={() => void dictation.cancel()}
                accessibilityRole="button"
                accessibilityLabel={t('common.cancel')}
                hitSlop={8}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: theme.space.hairline,
                  borderColor: theme.colors.border,
                }}
              >
                <Icon name="close" size={15} color={theme.colors.muted} />
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}

      {recording ? <VoiceLevelMeter history={dictation.levelHistory} /> : null}

      {dictation.error !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.rem * 0.5 }}>
          <Icon name="info" size={14} color={theme.colors.brand} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <YachaqText role="body" accent size={theme.rem * 0.82}>
              {dictation.error}
            </YachaqText>
            {dictation.errorDetail !== null ? (
              <YachaqText role="code" muted size={theme.rem * 0.7} style={{ marginTop: 2 }}>
                {dictation.errorDetail}
              </YachaqText>
            ) : null}
            {dictation.permissionBlocked ? (
              <Pressable
                onPress={() => void dictation.openSettings()}
                accessibilityRole="button"
                accessibilityLabel="Abrir ajustes"
                hitSlop={8}
                style={{ marginTop: theme.rem * 0.4, minHeight: 44, justifyContent: 'center' }}
              >
                <YachaqText role="body" accent weight={600} size={theme.rem * 0.82}>
                  Abrir ajustes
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
