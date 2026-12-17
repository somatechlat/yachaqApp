import { MaterialIcons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useId, useState } from 'react';
import { ActivityIndicator, Pressable, View, type LayoutChangeEvent } from 'react-native';

import { formatDurationMs } from '@/features/voice/audio';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from '@/ui';

import type { MessageAttachment } from './media-model';
import { useCachedAttachment } from './useCachedAttachment';

/**
 * In-bubble voice-note player — a WhatsApp-grade pill: 44px circular play/pause,
 * a thin progress bar whose position comes from the real `expo-audio`
 * `useAudioPlayer` state (seconds actually played), and the real duration
 * (`mm:ss`) — from the recorder's measured PCM for pending notes, from real
 * playback metadata once the real WAV is loaded. Only one note plays at a time:
 * starting one pauses the others. No waveform is drawn — there is no measured
 * amplitude data behind a server-side WAV, so none is faked.
 */

/* ------------------------------------------- single-playback coordination */

type PauseFn = () => void;

let activePlayback: { id: string; pause: PauseFn } | null = null;

function claimPlayback(id: string, pause: PauseFn): void {
  if (activePlayback !== null && activePlayback.id !== id) {
    try {
      activePlayback.pause();
    } catch {
      // The other player is already released — nothing to pause.
    }
  }
  activePlayback = { id, pause };
}

function releasePlayback(id: string): void {
  if (activePlayback !== null && activePlayback.id === id) activePlayback = null;
}

/* ---------------------------------------------------------------- player */

export interface VoiceNotePlayerProps {
  attachment: MessageAttachment;
  /** Bubble tone: the brand pill inverts on the brand-filled user bubble. */
  tone: 'user' | 'agent';
}

export function VoiceNotePlayer({ attachment, tone }: VoiceNotePlayerProps) {
  const theme = useTheme();
  const t = useT();
  const cached = useCachedAttachment(attachment);

  const source = cached.uri !== null ? { uri: cached.uri } : null;
  const player = useAudioPlayer(source, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);

  const instanceId = useId();
  const [trackWidth, setTrackWidth] = useState(0);

  const playing = status.playing;

  // Real duration: the recorder's measured PCM length for pending notes, else
  // the length the playback engine reports from the real WAV.
  const durationSec =
    attachment.durationMs !== null && attachment.durationMs !== undefined
      ? attachment.durationMs / 1000
      : status.duration > 0
        ? status.duration
        : 0;
  const positionSec = Math.min(status.currentTime, durationSec > 0 ? durationSec : status.currentTime);
  const ratio = durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0;

  const toggle = useCallback(() => {
    if (cached.uri === null) return;
    if (playing) {
      player.pause();
      releasePlayback(instanceId);
      return;
    }
    claimPlayback(instanceId, () => player.pause());
    player.play();
  }, [cached.uri, instanceId, player, playing]);

  // A finished note rewinds to the real start so replay works, and frees the
  // single-playback slot.
  useEffect(() => {
    if (!status.didJustFinish) return;
    releasePlayback(instanceId);
    void player.seekTo(0);
  }, [instanceId, player, status.didJustFinish]);

  useEffect(() => {
    return () => releasePlayback(instanceId);
  }, [instanceId]);

  const onTrackLayout = useCallback((event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  }, []);

  const onSeek = useCallback(
    (locationX: number) => {
      if (durationSec <= 0 || trackWidth <= 0) return;
      const target = Math.max(0, Math.min(1, locationX / trackWidth)) * durationSec;
      void player.seekTo(target);
    },
    [durationSec, player, trackWidth],
  );

  const onUser = tone === 'user';
  const accent = theme.colors.brand;
  const circleFill = onUser ? theme.colors.onUser : theme.colors.brand;
  const circleIcon = onUser ? theme.colors.brand : theme.colors.onBrand;
  const trackColor = onUser ? 'rgba(255,255,255,0.35)' : theme.colors.brandLine;
  const labelColor = onUser ? theme.colors.onUser : theme.colors.muted;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.62,
        minWidth: theme.rem * 14,
        maxWidth: theme.rem * 17,
      }}
    >
      {cached.status === 'error' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.45, paddingVertical: theme.rem * 0.35 }}>
          <MaterialIcons name="error-outline" size={18} color={onUser ? theme.colors.onUser : accent} />
          <YachaqText role="body" size={theme.rem * 0.78} color={onUser ? theme.colors.onUser : accent}>
            {t('chat.media.audio_error')}
          </YachaqText>
          <Pressable
            onPress={cached.retry}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            hitSlop={10}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.rem * 0.3 }}
          >
            <YachaqText role="body" weight={600} size={theme.rem * 0.78} color={onUser ? theme.colors.onUser : accent}>
              {t('common.retry')}
            </YachaqText>
          </Pressable>
        </View>
      ) : (
        <>
          {/* 44px play/pause — the one tap target that matters. */}
          <Pressable
            onPress={toggle}
            disabled={cached.status !== 'ready'}
            accessibilityRole="button"
            accessibilityLabel={playing ? t('chat.media.voice_pause') : t('chat.media.voice_play')}
            hitSlop={6}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: circleFill,
              opacity: cached.status !== 'ready' ? 0.55 : 1,
            }}
          >
            {cached.status !== 'ready' ? (
              <ActivityIndicator size="small" color={circleIcon} />
            ) : (
              <MaterialIcons name={playing ? 'pause' : 'play-arrow'} size={24} color={circleIcon} />
            )}
          </Pressable>

          <View style={{ flex: 1, gap: theme.rem * 0.32 }}>
            {/* Thin real progress: position from real playback seconds. */}
            <Pressable
              onPress={(event) => onSeek(event.nativeEvent.locationX)}
              onLayout={onTrackLayout}
              disabled={durationSec <= 0}
              accessibilityRole="adjustable"
              accessibilityLabel={t('chat.media.voice_position')}
              hitSlop={8}
              style={{ paddingVertical: theme.rem * 0.42, minHeight: 24, justifyContent: 'center' }}
            >
              <View
                style={{
                  height: 3,
                  borderRadius: 2,
                  backgroundColor: trackColor,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${ratio * 100}%`,
                    height: 3,
                    borderRadius: 2,
                    backgroundColor: onUser ? theme.colors.onUser : theme.colors.brand,
                  }}
                />
              </View>
            </Pressable>

            {/* Real duration (fixed slot so the pill never reflows). */}
            <View style={{ minHeight: 14 }}>
              <YachaqText role="code" size={theme.rem * 0.68} color={labelColor} numberOfLines={1}>
                {durationSec > 0 ? formatDurationMs(durationSec * 1000) : ''}
              </YachaqText>
            </View>
          </View>
        </>
      )}
    </View>
  );
}
