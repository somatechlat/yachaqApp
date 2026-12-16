import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Typed binding for the `YachaqDeviceKeys` native module (see
 * `ios/YachaqDeviceKeysModule.swift` and the Android Kotlin counterpart).
 *
 * The module creates a **non-extractable** ECDSA P-256 keypair:
 *  - iOS: `SecKeyCreateRandomKey` with `kSecAttrTokenIDSecureEnclave`
 *    (Secure Enclave; the private key cannot leave the enclave).
 *  - Android: `KeyPairGenerator` with `KeyGenParameterSpec` inside the Android
 *    Keystore (TEE, StrongBox when available); keys are non-extractable by
 *    construction.
 *
 * There is no software-key fallback anywhere in this stack: when the hardware
 * key cannot be created the module throws and the app surfaces a hard error.
 */

export interface DevicePublicKeyJwk {
  kty: 'EC';
  crv: 'P-256';
  /** base64url, 32 bytes */
  x: string;
  /** base64url, 32 bytes */
  y: string;
}

export interface NativeDeviceKeyInfo {
  backend: 'secure-enclave' | 'android-keystore';
  /** True when the key lives in a real secure element / TEE. */
  hardwareBacked: boolean;
  /** Android: StrongBox was used (API 28+). */
  strongBox: boolean;
  userAuthRequired: boolean;
}

export interface GenerateKeyPairResult {
  publicKey: DevicePublicKeyJwk;
  info: NativeDeviceKeyInfo;
}

export interface YachaqDeviceKeysNativeModule {
  /**
   * Creates the non-extractable keypair. Throws `ERR_HARDWARE_KEY_UNAVAILABLE`
   * when no hardware-backed key can be created (never falls back to software).
   */
  generateKeyPair(keyTag: string, requireUserAuth: boolean): Promise<GenerateKeyPairResult>;
  /**
   * Signs `message` with ECDSA-P-256-SHA256 and returns
   * `base64url(DER ECDSA-Sig-Value)`. When the key requires user auth, the
   * platform prompts (Touch ID / device credential / BiometricPrompt) before
   * the signature is produced.
   */
  sign(keyTag: string, message: string, promptTitle: string): Promise<string>;
  hasKeyPair(keyTag: string): Promise<boolean>;
  deleteKeyPair(keyTag: string): Promise<boolean>;
  getKeyInfo(keyTag: string): Promise<NativeDeviceKeyInfo | null>;
}

const MODULE_NAME = 'YachaqDeviceKeys';

export class DeviceKeysNativeUnavailableError extends Error {
  readonly code = 'ERR_DEVICE_KEYS_MODULE_UNAVAILABLE';

  constructor() {
    super(
      'The YachaqDeviceKeys native module is not linked. Build the app with a development client ' +
        'or a native build (Expo Go cannot host custom native modules).',
    );
    this.name = 'DeviceKeysNativeUnavailableError';
  }
}

export function getYachaqDeviceKeysNativeModule(): YachaqDeviceKeysNativeModule {
  const module = requireOptionalNativeModule<YachaqDeviceKeysNativeModule>(MODULE_NAME);
  if (module === null) {
    throw new DeviceKeysNativeUnavailableError();
  }
  return module;
}
