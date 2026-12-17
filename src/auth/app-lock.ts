import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { isBiometricLockEnabled } from './security-prefs';

/**
 * App-layer session lock — "unlock once per app open".
 *
 * WHY THIS EXISTS (and why the session is not Keystore `requireAuthentication`):
 * on Android, `expo-secure-store`'s `requireAuthentication` gates **every**
 * operation on the item, so each token-refresh `setItemAsync` re-prompts — a
 * nag. A single auth-required Keystore key cannot "prompt once to read, stay
 * silent to write". So the token blob is stored encrypted but without per-op
 * hardware auth, and access is gated here at the app layer instead — the same
 * philosophy the pairing key uses (`state/pairing-store.ts`): "access control
 * belongs at the app layer (device lock / app lock), not per-request."
 *
 * Behaviour: on the first gated access of an app run, the platform biometric /
 * device-credential prompt shows **once**. Success latches the session open for
 * the rest of the run (reads and writes never re-prompt). Cancelling does not
 * latch — the caller surfaces the "locked" state and a later attempt re-prompts.
 */

/** Session prompt shown once per open (plain language, ES-first app). */
export const UNLOCK_PROMPT = 'Yachaq — desbloquea tu sesión';

let unlocked = false;
/** Set after a prompt was attempted and refused, so callers can show "locked". */
let refused = false;
let inFlight: Promise<boolean> | null = null;

/**
 * Ensure the app is unlocked for this run. Resolves `true` when the caller may
 * read/write the session without a prompt. Shows the platform prompt at most
 * once per run; subsequent calls are free.
 */
export async function ensureAppUnlocked(promptMessage: string = UNLOCK_PROMPT): Promise<boolean> {
  // Web / Tauri shell has no biometric gate; the shell owns its own lock.
  if (Platform.OS === 'web') return true;
  // Lock disabled → no gate.
  if (!isBiometricLockEnabled()) return true;
  // Already unlocked this run.
  if (unlocked) return true;
  // Share a single prompt across concurrent callers.
  if (inFlight !== null) return inFlight;

  inFlight = (async () => {
    try {
      // `disableDeviceFallback: false` allows PIN / pattern when no biometric is
      // enrolled, so the lock still works on those devices.
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        disableDeviceFallback: false,
      });
      unlocked = result.success;
      refused = !result.success;
      return result.success;
    } catch {
      // Hardware unavailable / prompt error → treat as not unlocked; surface
      // "locked" and let the user retry rather than silently opening the vault.
      unlocked = false;
      refused = true;
      return false;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * True when the lock is on, the session is not yet unlocked, and a prompt was
 * already refused — the caller should show the "locked / unlock" state (rather
 * than a misleading "not paired" one).
 */
export function isAppLocked(): boolean {
  return isBiometricLockEnabled() && !unlocked && refused;
}

/** Re-arm the lock so the next access prompts again (e.g. an "Unlock" tap). */
export function resetAppLock(): void {
  unlocked = false;
  refused = false;
}

/** For tests / diagnostics. */
export function isAppUnlocked(): boolean {
  return unlocked;
}
