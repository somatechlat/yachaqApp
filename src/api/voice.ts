import { apiRequest, type ApiResult } from './client';

/**
 * Real speech APIs — the paired Yachaq agent's `_whisper_stt` (STT) and
 * `_kokoro_tts` (TTS) plugins. Nothing here is mocked: every call is the same
 * handler the web UI uses, over the device's proof-of-possession session, and
 * every response is validated at runtime (`parse*`) so a contract change fails
 * loudly instead of rendering invented text or audio.
 *
 * Endpoint map (agent server source of truth):
 *  - `plugins/_whisper_stt/api/transcribe.py`:
 *      `POST /api/plugins/_whisper_stt/transcribe { audio: <base64 wav>, ctxid? }`
 *      → `{ success: true, text, language }`
 *      → `{ success: false, error, text: '' }` (plugin-level failure, HTTP 200)
 *  - `plugins/_whisper_stt/api/status.py`:
 *      `POST /api/plugins/_whisper_stt/status`
 *      → `{ plugin, enabled, config, model: { ready, loading, loaded_model }, package }`
 *  - `plugins/_kokoro_tts/api/synthesize.py`:
 *      `POST /api/plugins/_kokoro_tts/synthesize { text }`
 *      → `{ success: true, audio: <base64 wav>, mime_type: 'audio/wav' }`
 *      → `{ success: false, error }` (plugin-level failure, HTTP 200)
 *  - `plugins/_kokoro_tts/api/status.py`:
 *      `POST /api/plugins/_kokoro_tts/status`
 *      → `{ plugin, enabled, config, engine, model, package, fallback }`
 *
 * A disabled plugin is a real server state: the handlers answer HTTP 409 and the
 * typed failure is surfaced as-is (never hidden behind fake success).
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asPositiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/* ------------------------------------------------------------------ Whisper STT */

export interface TranscribeResult {
  /** `false` is a real plugin response (e.g. model failure) — never hidden. */
  success: boolean;
  /** The real transcript produced by Whisper. Empty when `success` is false. */
  text: string;
  /** Language Whisper detected (e.g. `es`), empty when unknown. */
  language: string;
  /** Plugin-reported error detail (log-only), when `success` is false. */
  error: string | null;
}

/** Runtime validator for `/api/plugins/_whisper_stt/transcribe`. */
export function parseTranscribeResult(value: unknown): TranscribeResult | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.success !== 'boolean') return null;
  return {
    success: rec.success,
    text: asString(rec.text),
    language: asString(rec.language),
    error: typeof rec.error === 'string' && rec.error !== '' ? rec.error : null,
  };
}

export interface TranscribeOptions {
  /** Real agent context the transcription runs in (plugin `use_context`). */
  ctxid?: string;
  /**
   * Override the agent's configured transcription language for this call
   * (`auto`, `es`, `en`, …). Server-side config stays the default.
   */
  language?: string;
  signal?: AbortSignal;
}

/**
 * Decode-language hint derived from the app's UI locale (`es` → `es`).
 *
 * Whisper's auto-detection on short clips is unreliable (a real Spanish clip
 * can be misdetected as `en`, which garbles the decode), so when the app knows
 * the user's language we pass it explicitly. The agent validates the hint
 * against Whisper's real language table and falls back to auto-detection for
 * anything it does not support — so an unusual locale is safe, never broken.
 */
export function whisperLanguageHint(locale: string): string {
  const base = locale.split('-')[0]?.trim().toLowerCase() ?? '';
  return base === '' ? 'auto' : base;
}

/**
 * Transcribe real recorded audio with the agent's Whisper plugin.
 *
 * `audioBase64` is the base64 of the WAV bytes (the plugin decodes it with
 * `base64.b64decode` and transcribes the audio — no data-URL prefix).
 */
export async function transcribeAudio(
  audioBase64: string,
  options: TranscribeOptions = {},
): Promise<ApiResult<TranscribeResult>> {
  const body: Record<string, unknown> = { audio: audioBase64 };
  if (options.ctxid !== undefined && options.ctxid !== '') body.ctxid = options.ctxid;
  if (options.language !== undefined && options.language !== '') body.language = options.language;
  return apiRequest<TranscribeResult>('POST', '/api/plugins/_whisper_stt/transcribe', {
    body,
    parse: parseTranscribeResult,
    signal: options.signal,
  });
}

export interface WhisperStatus {
  enabled: boolean;
  /** Whether a Whisper model is downloaded and loaded on the agent. */
  modelReady: boolean;
  modelLoading: boolean;
  loadedModel: string | null;
  /** Configured model size (e.g. `base`, `small`). */
  modelSize: string;
  /** Configured transcription language (`auto` when automatic). */
  language: string;
  /** Installed `openai-whisper` package version (empty when missing). */
  packageVersion: string;
}

function parseWhisperStatus(value: unknown): WhisperStatus | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.enabled !== 'boolean') return null;
  const model = asRecord(rec.model) ?? {};
  const config = asRecord(rec.config) ?? {};
  const pkg = asRecord(rec.package) ?? {};
  const loaded = asString(model.loaded_model);
  return {
    enabled: rec.enabled,
    modelReady: asBool(model.ready),
    modelLoading: asBool(model.loading),
    loadedModel: loaded === '' ? null : loaded,
    modelSize: asString(config.model_size),
    language: asString(config.language),
    packageVersion: asString(pkg.version),
  };
}

/** Real plugin status — `POST /api/plugins/_whisper_stt/status`. */
export function whisperStatus(signal?: AbortSignal): Promise<ApiResult<WhisperStatus>> {
  return apiRequest<WhisperStatus>('POST', '/api/plugins/_whisper_stt/status', {
    body: {},
    parse: parseWhisperStatus,
    signal,
  });
}

/* ------------------------------------------------------------------ Kokoro TTS */

export interface SynthesizeResult {
  /** `false` is a real plugin response (e.g. synthesis failure). */
  success: boolean;
  /** Base64 WAV audio produced by the local TTS engine. Empty when failed. */
  audioBase64: string;
  /** MIME type reported by the plugin (`audio/wav`). */
  mimeType: string;
  /** Plugin-reported error detail (log-only), when `success` is false. */
  error: string | null;
}

/** Runtime validator for `/api/plugins/_kokoro_tts/synthesize`. */
export function parseSynthesizeResult(value: unknown): SynthesizeResult | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.success !== 'boolean') return null;
  return {
    success: rec.success,
    audioBase64: asString(rec.audio),
    mimeType: asString(rec.mime_type),
    error: typeof rec.error === 'string' && rec.error !== '' ? rec.error : null,
  };
}

export interface SynthesizeOptions {
  signal?: AbortSignal;
}

/**
 * Synthesize speech with the agent's local Kokoro/Paradee plugin.
 * The returned `audioBase64` is real WAV audio to be played back verbatim.
 */
export async function synthesizeSpeech(
  text: string,
  options: SynthesizeOptions = {},
): Promise<ApiResult<SynthesizeResult>> {
  return apiRequest<SynthesizeResult>('POST', '/api/plugins/_kokoro_tts/synthesize', {
    body: { text },
    parse: parseSynthesizeResult,
    signal: options.signal,
  });
}

export interface KokoroStatus {
  enabled: boolean;
  /** Real engine in use: `kokoro` or `paradee`. */
  engine: string;
  /** Configured voice (e.g. `af_heart`, `paradee`). */
  voice: string;
  speed: number | null;
  modelReady: boolean;
  modelLoading: boolean;
  packageVersion: string;
}

function parseKokoroStatus(value: unknown): KokoroStatus | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.enabled !== 'boolean') return null;
  const model = asRecord(rec.model) ?? {};
  const config = asRecord(rec.config) ?? {};
  const pkg = asRecord(rec.package) ?? {};
  return {
    enabled: rec.enabled,
    engine: asString(rec.engine),
    voice: asString(config.voice),
    speed: asPositiveNumber(config.speed),
    modelReady: asBool(model.ready),
    modelLoading: asBool(model.loading),
    packageVersion: asString(pkg.version),
  };
}

/** Real plugin status — `POST /api/plugins/_kokoro_tts/status`. */
export function kokoroStatus(signal?: AbortSignal): Promise<ApiResult<KokoroStatus>> {
  return apiRequest<KokoroStatus>('POST', '/api/plugins/_kokoro_tts/status', {
    body: {},
    parse: parseKokoroStatus,
    signal,
  });
}
