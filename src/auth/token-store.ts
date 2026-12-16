import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';
import { isBiometricLockEnabled } from './security-prefs';
import { deleteSecureItem, getSecureItem, setSecureItem } from './secure-storage';

/**
 * Paired-session persistence (design doc §4.2 response). Lives in
 * `expo-secure-store` (Android Keystore / iOS Keychain) with
 * `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, and with `requireAuthentication` following
 * the security preference (on by default) so opening the session asks for the
 * user's biometric / device credential (threat model, §3). Tokens are read once
 * into memory and kept there, so the prompt happens at hydration and at
 * refresh-token rotation — never per request.
 *
 * The device **public** key is stored alongside the tokens so the Device screen
 * can show it; the private key never leaves the hardware (§3).
 */

export interface PairedSession {
  serverUrl: string;
  deviceId: string;
  scopes: string[];
  accessToken: string;
  refreshToken: string;
  serverCertSha256: string | null;
  publicKey: DevicePublicKeyJwk;
}

const SESSION_KEY = 'yachaq.session.v1';

let cached: PairedSession | null | undefined;
/** In-flight read, so concurrent callers share one biometric prompt. */
let inFlight: Promise<PairedSession | null> | null = null;

export async function loadSession(): Promise<PairedSession | null> {
  if (cached !== undefined) {
    return cached;
  }
  if (inFlight !== null) {
    return inFlight;
  }
  inFlight = (async () => {
    try {
      const raw = await getSecureItem(SESSION_KEY, {
        requireAuthentication: isBiometricLockEnabled(),
      });
      cached = parseSession(raw);
      return cached;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export async function saveSession(session: PairedSession): Promise<void> {
  await setSecureItem(SESSION_KEY, JSON.stringify(session), {
    requireAuthentication: isBiometricLockEnabled(),
  });
  cached = session;
}

export async function clearSession(): Promise<void> {
  await deleteSecureItem(SESSION_KEY);
  cached = null;
}

/** In-memory view of the session (no secure-storage access, no prompt). */
export function peekSession(): PairedSession | null {
  return cached ?? null;
}

export async function getDeviceId(): Promise<string | null> {
  const session = await loadSession();
  return session?.deviceId ?? null;
}

function parseSession(raw: string | null): PairedSession | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isSession(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isSession(value: unknown): value is PairedSession {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.serverUrl === 'string' &&
    typeof candidate.deviceId === 'string' &&
    Array.isArray(candidate.scopes) &&
    candidate.scopes.every((scope) => typeof scope === 'string') &&
    typeof candidate.accessToken === 'string' &&
    typeof candidate.refreshToken === 'string' &&
    (candidate.serverCertSha256 === null || typeof candidate.serverCertSha256 === 'string') &&
    isPublicKey(candidate.publicKey)
  );
}

function isPublicKey(value: unknown): value is DevicePublicKeyJwk {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.kty === 'EC' &&
    candidate.crv === 'P-256' &&
    typeof candidate.x === 'string' &&
    typeof candidate.y === 'string'
  );
}
