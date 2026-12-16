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
 * Native secure storage: expo-secure-store over the Android Keystore /
 * iOS Keychain (design doc §2, "Secrets").
 */
export async function getSecureItem(
  key: string,
  options: SecureItemOptions = {},
): Promise<string | null> {
  return SecureStore.getItemAsync(key, toOptions(options));
}

export async function setSecureItem(
  key: string,
  value: string,
  options: SecureItemOptions = {},
): Promise<void> {
  await SecureStore.setItemAsync(key, value, toOptions(options));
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
