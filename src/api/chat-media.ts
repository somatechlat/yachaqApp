import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { NotPairedError, signRequest } from '@/auth/pop';
import { loadSession, peekSession } from '@/auth/token-store';
import { useLocaleStore } from '@/i18n';

import { refreshSession, type ApiResult } from './client';
import { apiFailure, type ApiFailure } from './errors';
import { downloadWorkDirFile } from './files';
import { transcribeAudio, whisperLanguageHint, whisperStatus, type TranscribeResult } from './voice';

/**
 * Real chat-attachment media — bytes, cache and transcription for the message
 * media UI (image previews, voice-note playback and transcripts).
 *
 * Nothing here is mocked: every byte comes from the paired agent's own file
 * store. Attachments sent with a message are saved by the server at
 * `/a0/usr/uploads/<basename>` (agent server `api/message.py`), and the real
 * basenames are what the agent logs in `kvps.attachments` for the user turn
 * (`helpers/message_queue.py::log_user_message`). The bytes are fetched through
 * the very same File-Browser download handler the Files screen uses —
 * `downloadWorkDirFile` (`GET /api/download_work_dir_file`, PoP-authed) — and
 * written to the app cache (`expo-file-system` `Paths.cache`) so scrolling back
 * through the conversation is instant instead of re-downloading.
 *
 * Transport split (both paths return the agent's real bytes):
 *  - **Native**: `downloadWorkDirFile('/a0/usr/uploads/<basename>')` writes the
 *    stream into `Paths.cache` and returns the real `file://` URI. A cache hit
 *    (same basename) is returned without touching the network.
 *  - **Web**: `downloadWorkDirFile` hands the bytes to the browser's downloader
 *    (`Content-Disposition: attachment`) which would spam downloads behind a
 *    thumbnail, so the same endpoint is fetched over the same proof-of-
 *    possession session directly and kept as an in-memory blob URL.
 *
 * Transcription is the agent's real `_whisper_stt` plugin (`transcribeAudio`):
 * the recorded WAV's base64 goes out, the plugin's real transcript comes back.
 * Transcripts are remembered per attachment basename so a retried transcription
 * ("Reintentar") can update a bubble in place without inventing anything.
 */

/* ------------------------------------------------------------------ paths */

/** Where the agent's `message_async` handler stores real chat attachments. */
export const UPLOADS_DIR = '/a0/usr/uploads';

/** Absolute File-Browser path of one real uploaded attachment. */
export function uploadPath(basename: string): string {
  return `${UPLOADS_DIR}/${basename.replace(/^\/+/, '')}`;
}

/**
 * Cache file name for an attachment basename — mirrors the sanitisation `src/
 * api/files.ts` applies when it delivers a download, so the pre-download cache
 * check lands on exactly the file `downloadWorkDirFile` would write.
 */
function cacheSafeName(name: string): string {
  const segments = name.split('/').filter((segment) => segment !== '');
  const base = segments.length === 0 ? '' : (segments[segments.length - 1] ?? '');
  const safe = base.replace(/[^\w.\- ]/g, '_').trim();
  return safe === '' ? 'attachment.bin' : safe;
}

/* ------------------------------------------------------------------ cache */

/** One real attachment resolved to a renderable/playable local source. */
export interface CachedAttachment {
  name: string;
  /** `file://` (native cache file) or `blob:` (web) with the agent's real bytes. */
  uri: string;
  /** Real size in bytes, when the transport reported one. */
  sizeBytes: number | null;
}

const uriByName = new Map<string, string>();

/** Synchronous cache peek (already-resolved attachments only). */
export function peekCachedAttachment(name: string): string | null {
  const memo = uriByName.get(name);
  if (memo === undefined) return null;
  if (Platform.OS !== 'web') {
    // The OS may reclaim cache files; a stale entry must not be rendered.
    try {
      if (!new File(memo).exists) {
        uriByName.delete(name);
        return null;
      }
    } catch {
      uriByName.delete(name);
      return null;
    }
  }
  return memo;
}

/**
 * Resolve one real attachment to a local URI, downloading (and caching) it when
 * needed. Fails with a typed failure instead of ever returning placeholder
 * bytes.
 */
export async function ensureCachedAttachment(name: string): Promise<ApiResult<CachedAttachment>> {
  const memo = peekCachedAttachment(name);
  if (memo !== null) {
    return { ok: true, value: { name, uri: memo, sizeBytes: null } };
  }

  if (Platform.OS === 'web') {
    const fetched = await fetchUploadBytes(name, false);
    if (!fetched.ok) return fetched;
    const blob = new Blob([toArrayBuffer(fetched.value.bytes)]);
    const uri = URL.createObjectURL(blob);
    uriByName.set(name, uri);
    return { ok: true, value: { name, uri, sizeBytes: fetched.value.bytes.byteLength } };
  }

  // Native fast path: `downloadWorkDirFile` writes `Paths.cache/<name>`; if a
  // previous fetch left it there, scrolling back must not re-download.
  const cachedFile = new File(Paths.cache, cacheSafeName(name));
  try {
    if (cachedFile.exists) {
      uriByName.set(name, cachedFile.uri);
      return { ok: true, value: { name, uri: cachedFile.uri, sizeBytes: null } };
    }
  } catch {
    // Unreadable cache entry — fall through to a real download.
  }

  const result = await downloadWorkDirFile(uploadPath(name));
  if (!result.ok) return result;
  const uri = result.value.localUri;
  if (uri === null) {
    return { ok: false, failure: apiFailure('network_error', 'El archivo no se pudo guardar en el dispositivo') };
  }
  uriByName.set(name, uri);
  return { ok: true, value: { name, uri, sizeBytes: result.value.sizeBytes } };
}

/* ------------------------------------------------------- web byte transport */

const DOWNLOAD_WORK_DIR_FILE = '/api/download_work_dir_file';

type BytesAttempt =
  | { ok: true; value: { bytes: Uint8Array } }
  | { ok: false; failure: ApiFailure };

/**
 * Signed GET of the real attachment bytes (web only — see the module note).
 * Mirrors `src/api/files.ts`'s download transport: the proof-of-possession
 * covers the **bare** path (no query string), plus one refresh-and-retry on 401.
 */
async function fetchUploadBytes(name: string, isRetry: boolean): Promise<BytesAttempt> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'No paired session') };
  }
  const headers: Record<string, string> = { Accept: '*/*' };
  try {
    const pop = await signRequest('GET', DOWNLOAD_WORK_DIR_FILE, '');
    headers['X-Device-Id'] = pop['X-Device-Id'];
    headers['X-Timestamp'] = pop['X-Timestamp'];
    headers['X-Nonce'] = pop['X-Nonce'];
    headers['X-Signature'] = pop['X-Signature'];
  } catch (error) {
    return { ok: false, failure: signFailure(error) };
  }
  headers['Authorization'] = `Bearer ${session.accessToken}`;

  let response: Response;
  try {
    const query = `?path=${encodeURIComponent(uploadPath(name))}`;
    response = await fetch(`${session.serverUrl.replace(/\/+$/, '')}${DOWNLOAD_WORK_DIR_FILE}${query}`, {
      method: 'GET',
      headers,
    });
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  if (response.status === 401 && !isRetry) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) return { ok: false, failure: refreshed.failure };
    return fetchUploadBytes(name, true);
  }
  if (!response.ok) {
    return {
      ok: false,
      failure: apiFailure(
        response.status === 404 ? 'not_found' : response.status >= 500 ? 'server_error' : 'bad_request',
        `HTTP ${response.status}`,
        response.status,
      ),
    };
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  return { ok: true, value: { bytes } };
}

function signFailure(error: unknown): ApiFailure {
  if (error instanceof NotPairedError) {
    return apiFailure('unauthorized', error.message);
  }
  return apiFailure('network_error', describeError(error));
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Plain `ArrayBuffer` copy of the bytes (typed arrays may share a larger buffer). */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

/* ------------------------------------------------------------ transcripts */

const transcriptByName = new Map<string, string>();

/** Real transcript already produced for an attachment basename (if any). */
export function cachedTranscript(name: string): string | null {
  return transcriptByName.get(name) ?? null;
}

/** Remember a real Whisper transcript so a bubble can show it after reload. */
export function rememberTranscript(name: string, text: string): void {
  if (text.trim() !== '') transcriptByName.set(name, text.trim());
}

/** Standard base64 (with padding) — the `_whisper_stt` wire format. */
function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += alphabet[b0 >> 2];
    out += alphabet[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : alphabet[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : alphabet[b2 & 0x3f];
  }
  return out;
}

/** Real transcription phases, for honest UI states ("Preparando el modelo…"). */
export type TranscribePhase = 'preparing' | 'transcribing';

export interface TranscribeWavOptions {
  /** Called as the real work progresses so the UI can say what is happening. */
  onPhase?: (phase: TranscribePhase) => void;
}

const MODEL_POLL_INTERVAL_MS = 2000;
const MODEL_POLL_MAX_MS = 120000;
const TRANSCRIBE_RETRY_DELAY_MS = 4000;

/**
 * Wait for the agent's real Whisper model to be ready before transcribing.
 *
 * The model downloads/loads lazily on the server; transcribing inside that
 * window is what produced gateway 502s. `whisperStatus()` is the real plugin
 * status and also kicks the server's background preload. Announces
 * `onPhase('preparing')` once, only when the model really is loading. Returns
 * without a guarantee when the model never becomes ready (the caller then
 * transcribes anyway — the server may still succeed, and its real error is
 * honest).
 */
async function ensureModelReady(onPhase?: (phase: TranscribePhase) => void): Promise<void> {
  const deadline = Date.now() + MODEL_POLL_MAX_MS;
  let announced = false;
  for (;;) {
    const status = await whisperStatus();
    if (!status.ok) return;
    if (!status.value.enabled) return;
    if (status.value.modelReady) return;
    if (!announced) {
      announced = true;
      onPhase?.('preparing');
    }
    if (Date.now() >= deadline) return;
    await new Promise((resolve) => setTimeout(resolve, MODEL_POLL_INTERVAL_MS));
  }
}

/**
 * Transcribe a real local WAV (recorder output or cached agent attachment) with
 * the agent's Whisper plugin. The bytes on the wire are exactly the file's.
 *
 * Hardened for the real failure modes: the model is warmed/awaited first
 * (`onPhase('preparing')`), and a server-side 5xx (model still loading behind
 * the gateway) is retried once before the honest failure is returned.
 */
export async function transcribeWavUri(
  uri: string,
  ctxid?: string,
  options: TranscribeWavOptions = {},
): Promise<ApiResult<TranscribeResult>> {
  let audioBase64: string;
  try {
    audioBase64 = bytesToBase64(await new File(uri).bytes());
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', describeError(error)) };
  }

  await ensureModelReady(options.onPhase);
  options.onPhase?.('transcribing');

  // The app's locale is the best available hint for the spoken language —
  // forcing it beats auto-detect on short voice notes (see whisperLanguageHint).
  const language = whisperLanguageHint(useLocaleStore.getState().locale);
  const attempt = () => transcribeAudio(audioBase64, { ctxid, language });
  const first = await attempt();
  if (first.ok) return first;

  // A 5xx here is the real server failing mid-load/mid-decode — one honest
  // retry after a short wait, then the failure is returned as-is.
  const status = first.failure.status;
  if (status !== null && status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, TRANSCRIBE_RETRY_DELAY_MS));
    return attempt();
  }
  return first;
}

/**
 * Transcribe a real chat attachment by basename (fetch/caches its real WAV
 * first). On success the transcript is remembered so the bubble can keep it.
 */
export async function transcribeCachedAttachment(
  name: string,
  ctxid?: string,
): Promise<ApiResult<TranscribeResult>> {
  const cached = await ensureCachedAttachment(name);
  if (!cached.ok) return cached;
  const result = await transcribeWavUri(cached.value.uri, ctxid);
  if (result.ok && result.value.success) {
    rememberTranscript(name, result.value.text);
  }
  return result;
}
