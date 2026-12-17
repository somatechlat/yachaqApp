import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';
import { ensureAppUnlocked } from './app-lock';
import { deleteSecureItem, getSecureItem, setSecureItem } from './secure-storage';

/**
 * Paired-session persistence (design doc §4.2 response). The token blob lives
 * in `expo-secure-store` (Android Keystore / iOS Keychain) with
 * `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Access is gated **once per app open** by the
 * app-layer lock (`app-lock.ts`), not by per-operation Keystore auth: on Android
 * `requireAuthentication` would re-prompt on every token-refresh write (a nag),
 * so the session is stored without it and `ensureAppUnlocked()` supplies the one
 * prompt at first read. Tokens are then held in memory, so nothing prompts again
 * for the rest of the run.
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
/** In-flight read, so concurrent callers share one load. */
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
      // One biometric gate per open. If refused, leave `cached` undefined so a
      // later attempt re-prompts; callers surface "locked", not "unpaired".
      const unlocked = await ensureAppUnlocked();
      if (!unlocked) return null;
      const raw = await getSecureItem(SESSION_KEY);
      cached = parseSession(raw);
      return cached;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export async function saveSession(session: PairedSession): Promise<void> {
  // No `requireAuthentication`: writes must never prompt (the nag). The blob is
  // still Keystore/Keychain-encrypted at rest; access is gated by the app lock.
  await setSecureItem(SESSION_KEY, JSON.stringify(session));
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
