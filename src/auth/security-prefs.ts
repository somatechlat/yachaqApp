import { deleteSecureItem, getSecureItem, setSecureItem } from './secure-storage';

/**
 * Security preferences. The one knob here is the **authentication lock**: when
 * on (the default), reading the stored session asks for the user's biometric /
 * device credential (threat model, §3, "Stolen phone → hardware-backed keystore
 * with user authentication"); when off, the session opens without a prompt.
 *
 * The flag lives in the same secure storage but is read without a prompt (it is
 * not a secret), and is cached in memory so `token-store` can decide the
 * `requireAuthentication` mode synchronously.
 */

const STORAGE_KEY = 'yachaq.biometric_lock';

/** Safe default while the store has not hydrated: lock on. */
let cached: boolean | undefined;

export async function hydrateSecurityPrefs(): Promise<void> {
  if (cached !== undefined) {
    return;
  }
  const stored = await getSecureItem(STORAGE_KEY);
  cached = stored === 'off' ? false : true;
}

export function isBiometricLockEnabled(): boolean {
  return cached ?? true;
}

/**
 * Switches the lock. The caller must rewrite the stored session afterwards
 * (see `settings` screen): `expo-secure-store` items written with
 * `requireAuthentication` can only be read back with the same mode, so the
 * session blob is re-saved under the new one.
 */
export async function setBiometricLock(enabled: boolean): Promise<void> {
  cached = enabled;
  await setSecureItem(STORAGE_KEY, enabled ? 'on' : 'off');
  if ((await getSecureItem(STORAGE_KEY)) !== (enabled ? 'on' : 'off')) {
    await deleteSecureItem(STORAGE_KEY);
  }
}
