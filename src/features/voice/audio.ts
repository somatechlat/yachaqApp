import { File, Paths } from 'expo-file-system';

/**
 * Real audio byte helpers for the voice + attachments features.
 *
 * Everything here moves actual bytes: recordings are read from the file the
 * native recorder wrote, base64 is only used where the Yachaq agent plugin
 * contract requires it (`_whisper_stt` takes base64 WAV, `_kokoro_tts` returns
 * base64 WAV), and synthesized audio is written back to a real file so the
 * native player can play it. Nothing is simulated.
 */

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64 (with padding) over raw bytes — dependency-free. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
    out += BASE64_ALPHABET[b0 >> 2];
    out += BASE64_ALPHABET[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : BASE64_ALPHABET[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : BASE64_ALPHABET[b2 & 0x3f];
  }
  return out;
}

/** Strict standard base64 decode — throws on malformed input. */
export function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/\s+/g, '');
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid base64 length');
  }
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((clean.length / 4) * 3 - padding);
  let outIndex = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(clean[i]);
    const c1 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const c2 = BASE64_ALPHABET.indexOf(clean[i + 2]);
    const c3 = BASE64_ALPHABET.indexOf(clean[i + 3]);
    if (c0 === -1 || c1 === -1 || c2 === -1 || c3 === -1) {
      throw new Error('Invalid base64 character');
    }
    out[outIndex++] = (c0 << 2) | (c1 >> 4);
    if (outIndex < out.length) out[outIndex++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    if (outIndex < out.length) out[outIndex++] = ((c2 & 0x03) << 6) | c3;
  }
  return out;
}

/** Read a local file (recorder output, picked document) as raw bytes. */
export async function readFileBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

/** Read a local file as base64 (the `_whisper_stt` wire format). */
export async function readFileBase64(uri: string): Promise<string> {
  return bytesToBase64(await readFileBytes(uri));
}

/**
 * Write base64 audio (e.g. the `_kokoro_tts` WAV response) to a real cache file
 * so the native player can play it. Returns the file URI.
 */
export async function writeBase64ToCacheFile(base64: string, name: string): Promise<string> {
  const file = new File(Paths.cache, name);
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  await file.write(base64ToBytes(base64));
  return file.uri;
}

/** `mm:ss` display for a duration in milliseconds. */
export function formatDurationMs(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
