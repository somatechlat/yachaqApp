/**
 * Wire format for `X-Signature`: `base64url(DER)` where DER is the ASN.1
 * `ECDSA-Sig-Value` (SEQUENCE { r INTEGER, s INTEGER }) produced by
 * ECDSA-P-256-SHA256. Both native platforms emit DER directly
 * (SecKeyCreateSignature / SHA256withECDSA); WebCrypto emits the raw IEEE
 * P1363 `r||s` form, so the web path converts here. Chosen over raw `r||s` on
 * the wire because DER is what OpenSSL, Python `cryptography` and Java verify
 * natively — the server side is Python.
 */

const MAX_DER_INT_BYTES = 33;

function derInteger(raw32: Uint8Array): Uint8Array {
  let start = 0;
  while (start < raw32.length - 1 && raw32[start] === 0) {
    start += 1;
  }
  const trimmed = raw32.slice(start);
  const needsPad = (trimmed[0] & 0x80) !== 0;
  const length = trimmed.length + (needsPad ? 1 : 0);
  const out = new Uint8Array(2 + length);
  out[0] = 0x02; // INTEGER
  out[1] = length;
  if (needsPad) {
    out.set(trimmed, 3);
    out[2] = 0x00;
  } else {
    out.set(trimmed, 2);
  }
  return out;
}

/** Convert a raw P-256 `r||s` signature (64 bytes) to DER `ECDSA-Sig-Value`. */
export function rawP256SignatureToDer(raw: Uint8Array): Uint8Array {
  if (raw.length !== 64) {
    throw new Error(`Expected a 64-byte P-256 signature, got ${raw.length} bytes`);
  }
  const r = derInteger(raw.slice(0, 32));
  const s = derInteger(raw.slice(32, 64));
  const bodyLength = r.length + s.length;
  if (bodyLength > 0x7f) {
    throw new Error('Unexpected DER length');
  }
  const out = new Uint8Array(2 + bodyLength);
  out[0] = 0x30; // SEQUENCE
  out[1] = bodyLength;
  out.set(r, 2);
  out.set(s, 2 + r.length);
  return out;
}

/** Parse DER `ECDSA-Sig-Value` back to the raw `r||s` form (used by tests). */
export function derToRawP256Signature(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) {
    throw new Error('Not a DER ECDSA signature');
  }
  let offset = 2;
  const readInt = (): Uint8Array => {
    if (der[offset] !== 0x02) {
      throw new Error('Expected INTEGER');
    }
    const length = der[offset + 1];
    if (length === 0 || length > MAX_DER_INT_BYTES) {
      throw new Error('Unexpected INTEGER length');
    }
    let start = offset + 2;
    let end = start + length;
    while (end - start > 32 && der[start] === 0) {
      start += 1;
    }
    const raw = new Uint8Array(32);
    raw.set(der.slice(start, end), 32 - (end - start));
    offset = end;
    return raw;
  };
  const r = readInt();
  const s = readInt();
  const out = new Uint8Array(64);
  out.set(r, 0);
  out.set(s, 32);
  return out;
}
