import { timingSafeEqualStrings } from './encoding';
import { deleteSecureItem, getSecureItem, setSecureItem } from './secure-storage';

/**
 * TOFU (trust-on-first-use) server-cert pinning (design doc §3, "Man in the
 * middle (self-signed) → TOFU cert pinning; SHA-256 fingerprint displayed and
 * confirmed", and §8, "Cert mismatch → hard block with the fingerprint shown;
 * never a silent continue").
 *
 * The pairing exchange returns `server_cert_sha256`. The app displays the
 * fingerprint and only pins it after the user confirms; every later response
 * that carries a fingerprint is compared against the pin and a mismatch throws
 * `CertMismatchError`, which the UI renders as a hard block.
 */

const CERT_KEY = 'yachaq.server_cert_sha256';

export class CertMismatchError extends Error {
  readonly code = 'ERR_CERT_MISMATCH';
  readonly expected: string;
  readonly actual: string;

  constructor(expected: string, actual: string) {
    super('The server certificate fingerprint does not match the pinned fingerprint.');
    this.name = 'CertMismatchError';
    this.expected = expected;
    this.actual = actual;
  }
}

/** `AB:CD:…` display form of a SHA-256 fingerprint. */
export function formatFingerprint(sha256: string): string {
  const hex = normalizeFingerprint(sha256);
  const pairs: string[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    pairs.push(hex.slice(i, i + 2));
  }
  return pairs.join(':');
}

/**
 * Block form for on-screen comparison (4 × 16 hex chars): enough to read a
 * fingerprint aloud against the one the Yachaq.ai web UI shows.
 */
export function formatFingerprintBlocks(sha256: string, blockSize = 16): string {
  const hex = normalizeFingerprint(sha256);
  const blocks: string[] = [];
  for (let i = 0; i < hex.length; i += blockSize) {
    blocks.push(hex.slice(i, i + blockSize));
  }
  return blocks.join('\n');
}

/** Uppercase hex without separators. `null` → `''` (fail closed: no value). */
export function normalizeFingerprint(sha256: string | null): string {
  if (sha256 === null) return '';
  return sha256.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
}

export function isFingerprintFormat(sha256: string): boolean {
  return /^[0-9A-F]{64}$/.test(normalizeFingerprint(sha256));
}

/**
 * Timing-safe fingerprint comparison. **Fails closed**: a missing or empty
 * fingerprint on either side is never treated as a match (§8) — an absent
 * fingerprint must surface as a mismatch, never be silently accepted.
 */
export function fingerprintsMatch(a: string | null, b: string | null): boolean {
  const left = normalizeFingerprint(a);
  const right = normalizeFingerprint(b);
  if (left === '' || right === '') return false;
  return timingSafeEqualStrings(left, right);
}

/**
 * Pin the fingerprint after the user has confirmed it (trust on first use).
 * When the server publishes no fingerprint (`null`), clear any previous pin so
 * the device holds no stale cert claim (the transport is still CA-validated).
 */
export async function pinServerCert(sha256: string | null): Promise<void> {
  if (sha256 === null) {
    await deleteSecureItem(CERT_KEY);
    return;
  }
  await setSecureItem(CERT_KEY, normalizeFingerprint(sha256));
}

export async function getTrustedServerCert(): Promise<string | null> {
  const stored = await getSecureItem(CERT_KEY);
  return stored === null ? null : normalizeFingerprint(stored);
}

/**
 * Hard-block comparison against the pinned fingerprint. Throws
 * `CertMismatchError` — callers must never continue past it (§8).
 */
export async function assertTrustedServerCert(sha256: string): Promise<void> {
  const pinned = await getTrustedServerCert();
  if (pinned === null) {
    throw new CertConfirmationRequiredError(sha256);
  }
  if (!fingerprintsMatch(pinned, sha256)) {
    throw new CertMismatchError(pinned, normalizeFingerprint(sha256));
  }
}

export async function clearTrustedServerCert(): Promise<void> {
  await deleteSecureItem(CERT_KEY);
}

export class CertConfirmationRequiredError extends Error {
  readonly code = 'ERR_CERT_CONFIRMATION_REQUIRED';
  readonly fingerprint: string;

  constructor(sha256: string) {
    super('The server certificate fingerprint has not been confirmed yet.');
    this.name = 'CertConfirmationRequiredError';
    this.fingerprint = normalizeFingerprint(sha256);
  }
}
