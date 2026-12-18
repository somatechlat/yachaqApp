import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';

import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import {
  kokoroStatus,
  synthesizeSpeech,
  transcribeAudio,
  whisperLanguageHint,
  whisperStatus,
  type KokoroStatus,
  type WhisperStatus,
} from '@/api/voice';
import { VoiceLevelMeter } from '@/features/chat/attachments/VoiceNoteRecorder';
import { useVoiceRecorder } from '@/features/chat/attachments/useVoiceRecorder';
import { useLocaleStore, useT } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  Eyebrow,
  HeroText,
  IconTile,
  IndentBlock,
  Pill,
  Screen,
  YachaqText,
} from '@/ui';

import { formatDurationMs, readFileBase64, writeBase64ToCacheFile } from './audio';

/**
 * Voz — real speech in, real speech out.
 *
 * The screen is a real pipeline end to end: `expo-audio` captures the microphone
 * into a WAV, the paired agent's `_whisper_stt` plugin transcribes it (the
 * transcript below is exactly what Whisper returned), `Escuchar` plays the
 * `_kokoro_tts` plugin's real synthesized WAV through the native player, and
 * `Enviar` hands the transcript to the live conversation (`useChatStore`). The
 * engine rows show the plugins' real status — never a hardcoded "activo".
 */
export function VoiceScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const sessionStatus = useSessionStore((state) => state.status);

  const contextId = useChatStore((state) => state.contextId);
  const chatSending = useChatStore((state) => state.sending);
  const sendToAgent = useChatStore((state) => state.send);

  const recorder = useVoiceRecorder();

  const [transcript, setTranscript] = useState<string | null>(null);
  const [language, setLanguage] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localErrorDetail, setLocalErrorDetail] = useState<string | null>(null);
  const [whisper, setWhisper] = useState<WhisperStatus | null>(null);
  const [kokoro, setKokoro] = useState<KokoroStatus | null>(null);

  /* Real Kokoro playback of the plugin's synthesized WAV. */
  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);
  const ttsAudioUriRef = useRef<string | null>(null);
  const [ttsBusy, setTtsBusy] = useState(false);

  /* Real engine status from the plugins' own status handlers. */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [whisperResult, kokoroResult] = await Promise.all([whisperStatus(), kokoroStatus()]);
      if (cancelled) return;
      if (whisperResult.ok) setWhisper(whisperResult.value);
      if (kokoroResult.ok) setKokoro(kokoroResult.value);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRecordToggle = useCallback(async () => {
    setFailure(null);
    setLocalError(null);
    setLocalErrorDetail(null);
    setSent(false);

    if (recorder.status === 'recording' || recorder.status === 'starting') {
      const clip = await recorder.stop();
      if (clip === null) return;

      setTranscribing(true);
      setTranscript(null);
      try {
        // The recorder wrote a real WAV; the plugin takes its base64. The app's
        // locale hints the spoken language (better than auto on short clips).
        const audioBase64 = await readFileBase64(clip.uri);
        const result = await transcribeAudio(audioBase64, {
          ctxid: contextId ?? undefined,
          language: whisperLanguageHint(useLocaleStore.getState().locale),
        });
        if (!result.ok) {
          setFailure(result.failure);
          setLocalError(null);
          setLocalErrorDetail(null);
          return;
        }
        const text = result.value.text.trim();
        if (!result.value.success || text === '') {
          // Human headline; the plugin's own raw error is the small detail.
          setLocalError(t('voice.transcribe_error'));
          setLocalErrorDetail(result.value.error ?? null);
          return;
        }
        setTranscript(text);
        setLanguage(result.value.language);
      } catch (error) {
        setLocalError(t('voice.transcribe_error'));
        setLocalErrorDetail(error instanceof Error ? error.message : String(error));
      } finally {
        setTranscribing(false);
      }
      return;
    }

    setTranscript(null);
    setLanguage('');
    ttsAudioUriRef.current = null;
    player.replace(null);
    await recorder.start();
  }, [contextId, player, recorder, t]);

  const handleListen = useCallback(async () => {
    if (transcript === null) return;
    setFailure(null);
    setLocalError(null);
    setLocalErrorDetail(null);

    if (playerStatus.playing) {
      player.pause();
      return;
    }
    if (ttsAudioUriRef.current !== null) {
      player.play();
      return;
    }

    setTtsBusy(true);
    try {
      const result = await synthesizeSpeech(transcript);
      if (!result.ok) {
        setFailure(result.failure);
        return;
      }
      if (!result.value.success || result.value.audioBase64 === '') {
        // Human headline; the plugin's own raw error is the small detail.
        setLocalError(t('voice.synth_error'));
        setLocalErrorDetail(result.value.error ?? null);
        return;
      }
      // Real WAV bytes → real file → real playback.
      const uri = await writeBase64ToCacheFile(result.value.audioBase64, `tts-${Date.now()}.wav`);
      ttsAudioUriRef.current = uri;
      player.replace({ uri });
      player.play();
    } catch (error) {
      setLocalError(t('voice.synth_error'));
      setLocalErrorDetail(error instanceof Error ? error.message : String(error));
    } finally {
      setTtsBusy(false);
    }
  }, [player, playerStatus.playing, t, transcript]);

  const handleSend = useCallback(async () => {
    if (transcript === null) return;
    setFailure(null);
    setLocalError(null);
    setLocalErrorDetail(null);
    setSent(false);
    await sendToAgent(transcript);
    const chatError = useChatStore.getState().error;
    if (chatError !== null) {
      setFailure(chatError);
      return;
    }
    setSent(true);
  }, [sendToAgent, transcript]);

  const paired = sessionStatus === 'paired';
  const recording = recorder.status === 'recording' || recorder.status === 'starting';

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <Eyebrow label={t('voice.eyebrow')} />
        <HeroText>{t('voice.hero')}</HeroText>
        <IndentBlock>
          <YachaqText role="lead">{t('voice.lead')}</YachaqText>
        </IndentBlock>
      </View>

      <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
        {!paired ? (
          <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
            <YachaqText muted>{t('chat.not_paired.lead')}</YachaqText>
            <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
          </Card>
        ) : (
          <>
            {/* Recording surface */}
            <Card style={{ gap: theme.rem * 0.9 }}>
              {transcript === null && !recording && !transcribing ? (
                <EmptyState
                  icon="speech"
                  title={t('voice.empty.title')}
                  body={t('voice.empty.body')}
                  action={{ label: t('voice.record'), onPress: () => void handleRecordToggle() }}
                />
              ) : (
                <>
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}
                  >
                    <YachaqText role="eyebrow" tracking={0.2} muted style={{ flex: 1 }}>
                      {recording ? t('voice.record') : t('voice.stop')}
                    </YachaqText>
                    <YachaqText role="code" muted>
                      {formatDurationMs(recorder.durationMs)}
                    </YachaqText>
                  </View>

                  <VoiceLevelMeter history={recorder.levelHistory} />

                  {transcribing ? (
                    <YachaqText role="body" muted>
                      {t('voice.transcribing')}
                    </YachaqText>
                  ) : null}

                  {recording ? (
                    <Button label={t('voice.stop')} onPress={() => void handleRecordToggle()} />
                  ) : null}
                </>
              )}

              {recorder.error !== null ? (
                <View style={{ gap: 2 }}>
                  <YachaqText role="body" accent>
                    {recorder.error}
                  </YachaqText>
                  {/* Raw native detail, kept as the small secondary line. */}
                  {recorder.errorDetail !== null && recorder.errorDetail !== '' ? (
                    <YachaqText role="code" muted size={theme.rem * 0.7}>
                      {recorder.errorDetail}
                    </YachaqText>
                  ) : null}
                  {recorder.permissionBlocked ? (
                    <Button
                      label={t('voice.open_settings')}
                      variant="ghost"
                      onPress={() => void recorder.openSettings()}
                      style={{ marginTop: theme.rem * 0.4, minHeight: 44, alignSelf: 'flex-start' }}
                    />
                  ) : null}
                </View>
              ) : null}
            </Card>

            {/* Real transcript + real actions */}
            {transcript !== null ? (
              <Card style={{ gap: theme.rem * 0.85 }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}
                >
                  <YachaqText role="eyebrow" tracking={0.2} muted style={{ flex: 1 }}>
                    {t('voice.transcription')}
                  </YachaqText>
                  {language !== '' ? (
                    <Pill label={`Whisper · ${language}`} variant="outline" />
                  ) : null}
                </View>

                <YachaqText role="body">{transcript}</YachaqText>

                <View style={{ flexDirection: 'row', gap: theme.rem * 0.55 }}>
                  <Button
                    label={playerStatus.playing ? t('voice.stop') : t('voice.listen')}
                    variant="ghost"
                    busy={ttsBusy}
                    onPress={() => void handleListen()}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label={t('voice.send')}
                    busy={chatSending}
                    onPress={() => void handleSend()}
                    style={{ flex: 1 }}
                  />
                </View>

                {sent ? (
                  <YachaqText role="body" accent>
                    {t('voice.sent')}
                  </YachaqText>
                ) : null}
              </Card>
            ) : null}

            {/* Failures are real server/tool states — shown, never hidden. */}
            {failure !== null ? (
              <Card inset style={{ gap: theme.rem * 0.35 }}>
                <YachaqText role="card" accent>
                  {localizeApiFailure(failure, locale)}
                </YachaqText>
              </Card>
            ) : null}
            {failure === null && localError !== null ? (
              <Card inset style={{ gap: theme.rem * 0.35 }}>
                <YachaqText role="card" accent>
                  {localError}
                </YachaqText>
                {/* Raw plugin/native detail, kept as the small secondary line. */}
                {localErrorDetail !== null && localErrorDetail !== '' ? (
                  <YachaqText role="code" muted size={theme.rem * 0.7}>
                    {localErrorDetail}
                  </YachaqText>
                ) : null}
              </Card>
            ) : null}

            {/* Engine rows (mock 6.1) — driven by the plugins' real status. */}
            <Card style={{ gap: theme.rem * 0.9 }}>
              <EngineRow
                title={t('voice.engine.tts')}
                subtitle={
                  kokoro === null
                    ? 'Kokoro'
                    : kokoro.engine === 'paradee'
                      ? `Paradee · ${kokoro.voice}`
                      : `Kokoro · ${kokoro.voice}`
                }
                active={kokoro !== null && kokoro.enabled && kokoro.modelReady}
              />
              <EngineRow
                title={t('voice.engine.stt')}
                subtitle={
                  whisper === null
                    ? 'Whisper'
                    : `Whisper · ${whisper.modelSize === '' ? '—' : whisper.modelSize}`
                }
                active={whisper !== null && whisper.enabled && whisper.modelReady}
              />
            </Card>
          </>
        )}
      </View>
    </Screen>
  );
}

/** Mock 6.1's engine row: icon tile + title + muted subtitle + status chip. */
function EngineRow({
  title,
  subtitle,
  active,
}: {
  title: string;
  subtitle: string;
  active: boolean;
}) {
  const theme = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 1.05 }}>
      <IconTile name="speech" size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 1.02}>
          {title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.82} style={{ marginTop: 2 }}>
          {subtitle}
        </YachaqText>
      </View>
      <Pill label={active ? t('voice.engine.active') : t('voice.engine.inactive')} variant="outline" />
    </View>
  );
}
