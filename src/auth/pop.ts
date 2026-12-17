import { signWithDeviceKey } from './device-keys';
import { bytesToBase64Url } from './encoding';
import { randomBytes, sha256Hex } from './hash';
import { getDeviceId } from './token-store';

/**
 * Proof-of-possession request signing (design doc §4.3):
 *
 *   X-Device-Id: d_71aa…
 *   X-Timestamp: 1797264000
 *   X-Nonce: <16 random bytes, base64url>
 *   X-Signature: base64url(ECDSA-P256-SHA256(method "\n" path "\n" ts "\n" nonce "\n" sha256(body)))
 *
 * Canonical string (LF-separated): `METHOD \n path \n timestamp \n nonce \n
 * sha256(body)`. The body hash is the lowercase hex SHA-256 of the exact UTF-8
 * request body (`''` when there is no body) — the client must send the same
 * bytes that were hashed. The signature is `base64url` of the DER
 * `ECDSA-Sig-Value` (see `der.ts`).
 */

export interface ProofOfPossessionHeaders {
  'X-Device-Id': string;
  'X-Timestamp': string;
  'X-Nonce': string;
  'X-Signature': string;
}

export class NotPairedError extends Error {
  readonly code = 'ERR_NOT_PAIRED';

  constructor() {
    super('Sin id de dispositivo vinculado — vincula la app antes de firmar peticiones.');
    this.name = 'NotPairedError';
  }
}

export async function signRequest(
  method: string,
  path: string,
  body: string = '',
): Promise<ProofOfPossessionHeaders> {
  const deviceId = await getDeviceId();
  if (deviceId === null) {
    throw new NotPairedError();
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonceBytes = await randomBytes(16);
  const nonce = bytesToBase64Url(nonceBytes);
  const bodyHash = await sha256Hex(body);

  const canonical = [
    method.toUpperCase(),
    path,
    timestamp,
    nonce,
    bodyHash,
  ].join('\n');

  const signature = await signWithDeviceKey(canonical);

  return {
    'X-Device-Id': deviceId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Signature': signature,
  };
}

/**
 * Handshake signing for the Socket.IO connection (design doc §5): the native
 * client sends `X-Device-Id` + `X-Signature` instead of a browser `Origin`.
 */
export const SOCKET_HANDSHAKE_PATH = '/socket.io/';

export function signSocketHandshake(): Promise<ProofOfPossessionHeaders> {
  return signRequest('GET', SOCKET_HANDSHAKE_PATH, '');
}
