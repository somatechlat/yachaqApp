import * as SecureStore from 'expo-secure-store';

export interface SecureItemOptions {
  /**
   * Require user authentication (biometrics / device credential) for every
   * access to this item. Used for session secrets on native platforms.
   */
  requireAuthentication?: boolean;
  authenticationPrompt?: string;
}

const DEFAULT_PROMPT = 'Yachaq — desbloquea para acceder a tu sesión';

/**
 * Auth-gated accesses are serialized on a single chain. Only one biometric /
 * device-credential prompt may be in flight at a time; overlapping prompts make
 * the Keystore reject the second with "Authentication is already in progress".
 * Non-auth accesses are not gated and run immediately.
 */
let authChain: Promise<unknown> = Promise.resolve();

function runAuthGated<T>(op: () => Promise<T>): Promise<T> {
  const run = authChain.then(op, op);
  authChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Native secure storage: expo-secure-store over the Android Keystore /
 * iOS Keychain (design doc §2, "Secrets").
 */
export async function getSecureItem(
  key: string,
  options: SecureItemOptions = {},
): Promise<string | null> {
  const read = () => SecureStore.getItemAsync(key, toOptions(options));
  return options.requireAuthentication ? runAuthGated(read) : read();
}

export async function setSecureItem(
  key: string,
  value: string,
  options: SecureItemOptions = {},
): Promise<void> {
  const write = () => SecureStore.setItemAsync(key, value, toOptions(options));
  if (options.requireAuthentication) {
    await runAuthGated(write);
  } else {
    await write();
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}

function toOptions(options: SecureItemOptions): SecureStore.SecureStoreOptions {
  return {
    requireAuthentication: options.requireAuthentication ?? false,
    authenticationPrompt: options.authenticationPrompt ?? DEFAULT_PROMPT,
    // The session key must never leave this device (threat model, §3).
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  };
}
