import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';
import { sha256Hex } from './hash';

/**
 * Normalize a JWK coordinate to unpadded base64url (RFC 4648 §5) so the value
 * matches the server's `_b64url()` re-encoding regardless of incoming padding
 * or base64 alphabet.
 */
function toBase64UrlUnpadded(value: string): string {
  return value.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/**
 * Canonical JWK form the server hashes (helpers/mobile_auth.canonicalize_public_key_jwk):
 * `{"crv","kty","x","y"}` with sorted keys, compact separators, and unpadded
 * base64url coordinates. The literal `crv`/`kty` mirror the server's fixed
 * P-256 values so the digest is byte-identical.
 */
function canonicalPublicKeyJwk(publicKey: DevicePublicKeyJwk): string {
  const x = toBase64UrlUnpadded(publicKey.x);
  const y = toBase64UrlUnpadded(publicKey.y);
  return `{"crv":"P-256","kty":"EC","x":"${x}","y":"${y}"}`;
}

/**
 * Pairing key binding (design doc §4.2 check 5): lowercase hex
 * `sha256(pair_id ‖ token ‖ canonical(public_key_jwk))`. Binds the exchange
 * request to this device key so a replayed or tampered request cannot register
 * a different key. The server recomputes it in `compute_key_binding` and
 * rejects any mismatch (`KEY_BINDING_MISMATCH`).
 */
export async function computeKeyBinding(
  pairId: string,
  token: string,
  publicKey: DevicePublicKeyJwk,
): Promise<string> {
  return sha256Hex(`${pairId}${token}${canonicalPublicKeyJwk(publicKey)}`);
}
