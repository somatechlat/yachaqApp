import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';

import { bytesToBase64Url, bytesToHex, utf8ToBytes } from '@/auth/encoding';
import { randomBytes } from '@/auth/hash';
import { signWithDeviceKey } from '@/auth/device-keys';
import { NotPairedError } from '@/auth/pop';
import { getDeviceId, loadSession, peekSession } from '@/auth/token-store';
import { refreshSession, type ApiResult } from '@/api/client';
import { apiFailure, failureFromPayload, type ApiFailure } from '@/api/errors';

import { type PendingAttachment, type SendWithAttachmentsResult } from './types';

/**
 * Real `POST /api/message_async` with real file attachments.
 *
 * The agent's `api/message.py` accepts **multipart/form-data** with the fields
 * `text`, `context`, `message_id` and one `attachments` file part per file
 * (saved by the server into `usr/uploads` and passed to the agent as real
 * attachments). `src/api/client.ts` speaks JSON only, so this module builds the
 * multipart body byte-by-byte itself — which is exactly what the device's
 * proof-of-possession signature needs: the signature covers
 * `sha256(raw body bytes)` (`helpers/mobile_auth.build_proof_message`), so the
 * bytes hashed here are the bytes sent on the wire. No FormData round-trip:
 * React Native would rewrite the body and the signature would no longer match.
 *
 * Auth mirrors `src/api/client.ts`: PoP headers + `Authorization: Bearer`, and
 * exactly one refresh-and-retry on 401 (`refreshSession()` rotates the token).
 * CSRF is not sent: the server exempts proof-of-possession callers
 * (`helpers.api.csrf_protect`).
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Runtime validator for the `message_async` success payload. */
export function parseSendWithAttachments(value: unknown): SendWithAttachmentsResult | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.context !== 'string') return null;
  return {
    message: typeof rec.message === 'string' ? rec.message : '',
    context: rec.context,
    modelNotConfigured: rec.model_not_configured === true,
  };
}

/* ------------------------------------------------------------- multipart body */

interface MultipartFilePart {
  name: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

function headerSafe(value: string): string {
  return value.replace(/[\r\n"\\]/g, '_');
}

/** RFC 5987 `filename*` value: exact UTF-8 filename, percent-encoded. */
function filenameStar(filename: string): string {
  return encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function partBytes(text: string): Uint8Array {
  return utf8ToBytes(text);
}

/**
 * Build a `multipart/form-data` body exactly as a browser would, as raw bytes.
 * Text fields are UTF-8; file parts carry the real file bytes untouched.
 */
export function buildMultipartBody(
  fields: readonly { name: string; value: string }[],
  files: readonly MultipartFilePart[],
  boundary: string,
): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = [];
  const pushText = (text: string) => chunks.push(partBytes(text));

  for (const field of fields) {
    pushText(`--${boundary}\r\n`);
    pushText(`Content-Disposition: form-data; name="${headerSafe(field.name)}"\r\n\r\n`);
    pushText(field.value);
    pushText('\r\n');
  }
  for (const file of files) {
    pushText(`--${boundary}\r\n`);
    pushText(
      `Content-Disposition: form-data; name="${headerSafe(file.name)}"; ` +
        `filename="${headerSafe(file.filename)}"; filename*=UTF-8''${filenameStar(file.filename)}\r\n`,
    );
    pushText(`Content-Type: ${headerSafe(file.mimeType)}\r\n\r\n`);
    chunks.push(file.bytes);
    pushText('\r\n');
  }
  pushText(`--${boundary}--\r\n`);

  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return body;
}

/* ------------------------------------------------------------------- PoP sign */

interface ProofOfPossessionHeaders {
  'X-Device-Id': string;
  'X-Timestamp': string;
  'X-Nonce': string;
  'X-Signature': string;
}

/**
 * Same proof-of-possession scheme as `src/auth/pop.ts`, but hashing raw body
 * **bytes** instead of a string body: `METHOD \n path \n ts \n nonce \n
 * sha256Hex(bytes)`, ECDSA-P256-SHA256, base64url DER. The server verifies with
 * `helpers.mobile_auth.build_proof_message` over `request.get_data()`.
 */
async function signRequestBytes(
  method: string,
  path: string,
  body: Uint8Array<ArrayBuffer>,
): Promise<ProofOfPossessionHeaders> {
  const deviceId = await getDeviceId();
  if (deviceId === null) {
    throw new NotPairedError();
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonceBytes = await randomBytes(16);
  const nonce = bytesToBase64Url(nonceBytes);
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, body);
  const bodyHash = bytesToHex(new Uint8Array(digest));

  const canonical = [method.toUpperCase(), path, timestamp, nonce, bodyHash].join('\n');
  const signature = await signWithDeviceKey(canonical);

  return {
    'X-Device-Id': deviceId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Signature': signature,
  };
}

/* -------------------------------------------------------------- send endpoint */

export interface SendWithAttachmentsParams {
  text: string;
  /** Real agent context id (the chat's `ctxid`). */
  context: string;
  /** Stable message id for the server (dedupe / queueing). */
  messageId: string;
  /** Real local files to upload with the message. */
  attachments: PendingAttachment[];
  signal?: AbortSignal;
}

async function readAttachmentPart(attachment: PendingAttachment): Promise<MultipartFilePart> {
  let bytes: Uint8Array;
  try {
    bytes = await new File(attachment.uri).bytes();
  } catch (error) {
    throw new AttachmentReadError(attachment, error);
  }
  return {
    name: 'attachments',
    filename: attachment.name,
    mimeType: attachment.mimeType,
    bytes,
  };
}

class AttachmentReadError extends Error {
  constructor(
    readonly attachment: PendingAttachment,
    readonly cause_: unknown,
  ) {
    super(`No se pudo leer el archivo adjunto ${attachment.name}: ${String(cause_)}`);
    this.name = 'AttachmentReadError';
  }
}

function attachmentFailure(error: unknown): ApiFailure {
  if (error instanceof AttachmentReadError) {
    return apiFailure('bad_request', error.message);
  }
  return apiFailure('network_error', error instanceof Error ? error.message : String(error));
}

/**
 * Send a real user message with real file attachments —
 * `POST /api/message_async` (multipart). The agent replies asynchronously; the
 * conversation then advances through `/api/poll` / `state_push` exactly as for a
 * plain message. `modelNotConfigured` is a real server state and must be
 * surfaced by the caller.
 */
export async function sendMessageWithAttachments(
  params: SendWithAttachmentsParams,
): Promise<ApiResult<SendWithAttachmentsResult>> {
  const session = peekSession() ?? (await loadSession());
  if (session === null) {
    return { ok: false, failure: apiFailure('unauthorized', 'Sin sesión vinculada') };
  }

  let files: MultipartFilePart[];
  try {
    files = await Promise.all(params.attachments.map(readAttachmentPart));
  } catch (error) {
    return { ok: false, failure: attachmentFailure(error) };
  }

  const boundary = `yachaq-${bytesToHex(await randomBytes(12))}`;
  const body = buildMultipartBody(
    [
      { name: 'text', value: params.text },
      { name: 'context', value: params.context },
      { name: 'message_id', value: params.messageId },
    ],
    files,
    boundary,
  );

  const path = '/api/message_async';
  const send = async (): Promise<{ response: Response; payload: unknown }> => {
    // A fresh nonce per attempt: the server burns nonces on first sight.
    const pop = await signRequestBytes('POST', path, body);
    const response = await fetch(`${session.serverUrl.replace(/\/+$/, '')}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'X-Device-Id': pop['X-Device-Id'],
        'X-Timestamp': pop['X-Timestamp'],
        'X-Nonce': pop['X-Nonce'],
        'X-Signature': pop['X-Signature'],
        Authorization: `Bearer ${session.accessToken}`,
      },
      body,
      signal: params.signal ?? null,
    });
    const text = await response.text().catch(() => '');
    let payload: unknown = null;
    if (text !== '') {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        payload = null;
      }
    }
    return { response, payload };
  };

  let result: { response: Response; payload: unknown };
  try {
    result = await send();
  } catch (error) {
    return { ok: false, failure: apiFailure('network_error', error instanceof Error ? error.message : String(error)) };
  }

  // One refresh attempt on 401, exactly like `src/api/client.ts`.
  if (result.response.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed.ok) return { ok: false, failure: refreshed.failure };
    try {
      result = await send();
    } catch (error) {
      return { ok: false, failure: apiFailure('network_error', error instanceof Error ? error.message : String(error)) };
    }
  }

  if (!result.response.ok) {
    return {
      ok: false,
      failure:
        failureFromPayload(result.payload, result.response.status) ??
        apiFailure('server_error', `HTTP ${result.response.status}`, result.response.status),
    };
  }

  const value = parseSendWithAttachments(result.payload);
  if (value === null) {
    return {
      ok: false,
      failure: apiFailure('invalid_response', 'La respuesta no tiene el formato esperado', result.response.status),
    };
  }
  return { ok: true, value };
}
