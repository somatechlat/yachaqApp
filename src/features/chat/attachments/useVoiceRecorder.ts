import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
  type AudioStreamBuffer,
} from 'expo-audio';
import { File } from 'expo-file-system';

import { useLocaleStore } from '@/i18n';
import { translate } from '@/i18n/messages';

import type { RecordedClip } from './types';

/**
 * Real microphone recording for voice input and voice notes.
 *
 * Uses `expo-audio`'s native PCM stream: `AudioStream.start()` captures the
 * microphone and `startFileRecordingAsync({ format: 'wav' })` writes a real
 * 16-bit PCM WAV file (the exact shape the Yachaq agent's `_whisper_stt` plugin
 * takes). The same stream delivers real PCM buffers, so the level meter and the
 * duration shown in the UI are measured from the actual audio — never faked.
 *
 * Platform note: `startFileRecordingAsync` is Android/iOS only in `expo-audio`.
 * On web the hook reports a real, honest error instead of pretending to record.
 */

const SAMPLE_RATE = 16000;
const CHANNELS = 1;
/** How often the UI state (level/duration) may update, in ms. */
const UI_UPDATE_INTERVAL_MS = 120;
/** Rolling level history length kept for the meter. */
export const LEVEL_HISTORY_SIZE = 28;

export type VoiceRecorderStatus = 'idle' | 'starting' | 'recording' | 'stopping';

export interface VoiceRecorderState {
  status: VoiceRecorderStatus;
  /** Real RMS level of the captured audio (0..1). */
  level: number;
  /** Rolling real level history for the meter (newest last). */
  levelHistory: readonly number[];
  /** Real elapsed time measured from captured audio buffers. */
  durationMs: number;
  /** Honest failure text (permission denied, platform gap, native error). */
  error: string | null;
  /** Raw underlying error behind `error`, kept as a small secondary detail. */
  errorDetail: string | null;
  /** True when the microphone permission was denied. */
  permissionDenied: boolean;
  /** True when the denial is permanent (OS-level) — only Settings can fix it. */
  permissionBlocked: boolean;
}

export interface UseVoiceRecorder extends VoiceRecorderState {
  start: () => Promise<boolean>;
  /** Stop and return the real recorded WAV, or `null` when nothing was captured. */
  stop: () => Promise<RecordedClip | null>;
  /** Stop and discard the recording. */
  cancel: () => Promise<void>;
  /** Open the OS app settings — the only path when the mic denial is permanent. */
  openSettings: () => Promise<void>;
}

const IDLE_STATE: VoiceRecorderState = {
  status: 'idle',
  level: 0,
  levelHistory: [],
  durationMs: 0,
  error: null,
  errorDetail: null,
  permissionDenied: false,
  permissionBlocked: false,
};

function rmsLevel(buffer: AudioStreamBuffer): number {
  const data = buffer.data;
  let sum = 0;
  let count = 0;
  if (buffer.channels >= 1) {
    // The stream is configured with `encoding: 'int16'` — 16-bit LE PCM. A
    // native buffer can end mid-sample; guard the length so the callback never
    // throws inside the native stream.
    const usableBytes = data.byteLength - (data.byteLength % 2);
    const samples = new Int16Array(data, 0, usableBytes / 2);
    for (let i = 0; i < samples.length; i += 1) {
      const normalized = samples[i] / 32768;
      sum += normalized * normalized;
      count += 1;
    }
  }
  if (count === 0) return 0;
  // Perceptual-ish curve so quiet speech is still visible on the meter.
  return Math.min(1, Math.sqrt(sum / count) * 3);
}

export function useVoiceRecorder(): UseVoiceRecorder {
  const [state, setState] = useState<VoiceRecorderState>(IDLE_STATE);
  const onBufferRef = useRef<((buffer: AudioStreamBuffer) => void) | null>(null);

  const { stream } = useAudioStream({
    sampleRate: SAMPLE_RATE,
    channels: CHANNELS,
    encoding: 'int16',
    onBuffer: (buffer) => onBufferRef.current?.(buffer),
  });

  const streamRef = useRef(stream);

  useEffect(() => {
    streamRef.current = stream;
  }, [stream]);

  const levelHistoryRef = useRef<number[]>([]);
  const lastUiUpdateRef = useRef(0);
  const recordingUriRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      // Unmount safety: finalize/release whatever is in flight.
      const active = streamRef.current;
      if (active !== null && active.isStreaming) {
        try {
          active.stop();
        } catch {
          // The native stream is already gone — nothing to release.
        }
      }
    };
  }, []);

  const handleBuffer = useCallback((buffer: AudioStreamBuffer) => {
    const now = Date.now();
    if (now - lastUiUpdateRef.current < UI_UPDATE_INTERVAL_MS) return;
    lastUiUpdateRef.current = now;

    const level = rmsLevel(buffer);
    const history = levelHistoryRef.current;
    history.push(level);
    while (history.length > LEVEL_HISTORY_SIZE) history.shift();

    setState((prev) => ({
      ...prev,
      level,
      levelHistory: [...history],
      durationMs: Math.max(prev.durationMs, buffer.timestamp * 1000),
    }));
  }, []);

  useEffect(() => {
    onBufferRef.current = handleBuffer;
  }, [handleBuffer]);

  const start = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      // `expo-audio`'s WAV file recording is Android/iOS only. Say so — no fake recording.
      setState({
        ...IDLE_STATE,
        error: translate(useLocaleStore.getState().locale, 'voice.error.web'),
      });
      return false;
    }

    setState({ ...IDLE_STATE, status: 'starting' });
    levelHistoryRef.current = [];
    lastUiUpdateRef.current = 0;

    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setState({
          ...IDLE_STATE,
          permissionDenied: true,
          // `canAskAgain: false` means the OS will never show the dialog again —
          // the only honest path is the app settings screen.
          permissionBlocked: permission.canAskAgain === false,
          error: translate(useLocaleStore.getState().locale, 'voice.error.permission_denied'),
        });
        return false;
      }

      const active = streamRef.current;
      if (active === null) {
        setState({
          ...IDLE_STATE,
          error: translate(useLocaleStore.getState().locale, 'voice.error.mic_unavailable'),
        });
        return false;
      }

      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await active.start();
      const { uri } = await active.startFileRecordingAsync({ format: 'wav', directory: 'cache' });
      recordingUriRef.current = uri;
      setState({ ...IDLE_STATE, status: 'recording' });
      return true;
    } catch (error) {
      try {
        streamRef.current?.stop();
      } catch {
        // Nothing recorded, nothing to release.
      }
      recordingUriRef.current = null;
      setState({
        ...IDLE_STATE,
        error: translate(useLocaleStore.getState().locale, 'voice.error.start_failed'),
        errorDetail: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }, []);

  const finish = useCallback(async (keep: boolean): Promise<RecordedClip | null> => {
    const active = streamRef.current;
    setState((prev) => ({ ...prev, status: 'stopping' }));

    let clip: RecordedClip | null = null;
    try {
      if (active !== null && recordingUriRef.current !== null) {
        const result = await active.stopFileRecordingAsync();
        clip = {
          uri: result.uri,
          durationMs: result.duration * 1000,
          sizeBytes: result.size,
          mimeType: 'audio/wav',
        };
      }
    } catch (error) {
      setState({
        ...IDLE_STATE,
        error: translate(useLocaleStore.getState().locale, 'voice.error.save_failed'),
        errorDetail: error instanceof Error ? error.message : String(error),
      });
    } finally {
      try {
        active?.stop();
      } catch {
        // The native stream is already stopped.
      }
      recordingUriRef.current = null;
    }

    if (!keep && clip !== null) {
      try {
        const file = new File(clip.uri);
        if (file.exists) file.delete();
      } catch {
        // A leftover cache file is harmless; the OS reclaims the cache.
      }
      clip = null;
    }

    if (keep) {
      setState((prev) => ({
        ...IDLE_STATE,
        error: prev.error,
        errorDetail: prev.errorDetail,
        permissionDenied: prev.permissionDenied,
        permissionBlocked: prev.permissionBlocked,
      }));
    } else {
      setState(IDLE_STATE);
    }
    return clip;
  }, []);

  const stop = useCallback(() => finish(true), [finish]);
  const cancel = useCallback(async () => {
    await finish(false);
  }, [finish]);
  const openSettings = useCallback(async () => {
    // The OS settings screen is the only path back from a permanent denial.
    await Linking.openSettings();
  }, []);

  return useMemo(
    () => ({ ...state, start, stop, cancel, openSettings }),
    [state, start, stop, cancel, openSettings],
  );
}
