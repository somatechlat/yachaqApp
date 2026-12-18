import { useCallback, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { formatDurationMs } from '@/features/voice/audio';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Card, Icon, YachaqText } from '@/ui';

import type { PendingAttachment } from './types';
import { newAttachmentId } from './types';
import { LEVEL_HISTORY_SIZE, useVoiceRecorder } from './useVoiceRecorder';

/**
 * Inline voice-note recorder ("Nota de voz" in the composer's "+" menu).
 *
 * Records a real WAV through `useVoiceRecorder`, shows the **real** mic level
 * (RMS of captured PCM) and the **real** captured duration, and hands the
 * finished recording straight back — the caller sends it immediately (one
 * journey: stop = the note sends itself). No simulated waveform: the meter
 * bars are driven by measured audio buffers only.
 */
/**
 * Real level meter — bar heights are the measured PCM RMS of the captured mic
 * buffers (newest sample at the right edge). Shared by the voice-note card and
 * the Voz screen so both show the same measured audio.
 */
export function VoiceLevelMeter({ history }: { history: readonly number[] }) {
  const theme = useTheme();
  const t = useT();
  const offset = history.length - LEVEL_HISTORY_SIZE;
  const bars = Array.from({ length: LEVEL_HISTORY_SIZE }, (_, index) => history[offset + index] ?? 0);

  return (
    <View
      accessibilityLabel={t('voice.level_meter')}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: theme.rem * 0.12,
        height: theme.rem * 2,
      }}
    >
      {bars.map((value, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: Math.max(theme.rem * 0.18, value * theme.rem * 2),
            borderRadius: theme.radius.pill,
            backgroundColor: index === bars.length - 1 ? theme.colors.brand : theme.colors.brandLine,
          }}
        />
      ))}
    </View>
  );
}

export interface VoiceNoteRecorderProps {
  onRecorded: (attachment: PendingAttachment) => void;
  /** Rendered next to the record button (e.g. a "Cerrar" control). */
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function VoiceNoteRecorder({ onRecorded, trailing, style }: VoiceNoteRecorderProps) {
  const theme = useTheme();
  const t = useT();
  const recorder = useVoiceRecorder();
  const [busy, setBusy] = useState(false);

  const recording = recorder.status === 'recording' || recorder.status === 'starting';

  const handleRecord = useCallback(async () => {
    setBusy(true);
    try {
      await recorder.start();
    } finally {
      setBusy(false);
    }
  }, [recorder]);

  const handleStop = useCallback(async () => {
    setBusy(true);
    try {
      const clip = await recorder.stop();
      if (clip !== null) {
        onRecorded({
          id: newAttachmentId(),
          kind: 'voice',
          name: `nota-${Date.now()}.wav`,
          uri: clip.uri,
          mimeType: 'audio/wav',
          size: clip.sizeBytes,
          // Real measured duration (from the captured PCM buffers).
          durationMs: clip.durationMs,
        });
      }
    } finally {
      setBusy(false);
    }
  }, [onRecorded, recorder]);

  const history = recorder.levelHistory;

  return (
    <Card inset style={[{ gap: theme.rem * 0.75 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}>
        <Icon name="speech" size={theme.rem * 1.15} color={theme.colors.strong} />
        <YachaqText role="body" weight={600} style={{ flex: 1 }}>
          {t('attach.voice')}
        </YachaqText>
        <YachaqText role="code" muted>
          {formatDurationMs(recorder.durationMs)}
        </YachaqText>
      </View>

      <VoiceLevelMeter history={history} />

      {recorder.error !== null ? (
        <View>
          <YachaqText role="body" accent size={theme.rem * 0.82}>
            {recorder.error}
          </YachaqText>
          {recorder.permissionBlocked ? (
            <Button
              label={t('common.open_settings')}
              variant="ghost"
              onPress={() => void recorder.openSettings()}
              style={{ marginTop: theme.rem * 0.4, minHeight: 44, alignSelf: 'flex-start' }}
            />
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}>
        <Button
          label={recording ? t('chat.composer.stop_and_send') : t('voice.record')}
          variant={recording ? 'ghost' : 'primary'}
          busy={busy || recorder.status === 'stopping'}
          onPress={() => void (recording ? handleStop() : handleRecord())}
          style={{ flex: 1 }}
        />
        {trailing}
      </View>

      {recording ? (
        <YachaqText role="code" muted size={theme.rem * 0.66}>
          {t('chat.composer.note_mode')}
        </YachaqText>
      ) : null}
    </Card>
  );
}
