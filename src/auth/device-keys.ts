import { Platform } from 'react-native';

import {
  getYachaqDeviceKeysNativeModule,
  type DevicePublicKeyJwk,
  type NativeDeviceKeyInfo,
} from '../../modules/yachaq-device-keys';
import * as webKeys from './web-device-keys';

/**
 * Device key service — one API over the real hardware paths:
 *
 * - iOS: ECDSA P-256 in the **Secure Enclave** (non-extractable, optional
 *   per-signature user presence).
 * - Android: ECDSA P-256 in the **Android Keystore** (non-extractable; TEE,
 *   StrongBox when available; optional per-signature user authentication via
 *   BiometricPrompt + CryptoObject).
 * - Web / Tauri shell: WebCrypto `ECDSA P-256` with `extractable: false`.
 *
 * There is **no software-key fallback** and no stub: when the platform cannot
 * produce a non-extractable key the failure is loud (`DeviceKeyError`) and the
 * pairing UI shows it.
 */

export type DeviceKeyBackend = 'secure-enclave' | 'android-keystore' | 'webcrypto';

export interface DeviceKeyInfo {
  keyTag: string;
  backend: DeviceKeyBackend;
  hardwareBacked: boolean;
  strongBox: boolean;
  userAuthRequired: boolean;
}

export type DeviceKeyErrorCode =
  | 'hardware_unavailable'
  | 'module_unavailable'
  | 'user_auth_required'
  | 'user_cancelled'
  | 'key_not_found'
  | 'signing_failed';

export class DeviceKeyError extends Error {
  readonly code: DeviceKeyErrorCode;

  constructor(code: DeviceKeyErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DeviceKeyError';
    this.code = code;
  }
}

/** The one device key used for pairing / proof-of-possession. */
export const DEVICE_KEY_TAG = 'yachaq-device';

export interface GenerateDeviceKeyOptions {
  /** Bind every signature to user presence / biometrics. Default `true`. */
  requireUserAuth?: boolean;
}

export async function generateDeviceKey(
  options: GenerateDeviceKeyOptions = {},
): Promise<{ publicKey: DevicePublicKeyJwk; info: DeviceKeyInfo }> {
  const requireUserAuth = options.requireUserAuth ?? true;
  if (Platform.OS === 'web') {
    // WebCrypto keys cannot require per-op user auth; documented behaviour,
    // not a silent downgrade of the native paths.
    const result = await webKeys.webGenerateDeviceKey(DEVICE_KEY_TAG);
    return { publicKey: result.publicKey, info: { keyTag: DEVICE_KEY_TAG, ...result.info } };
  }
  try {
    const module = getYachaqDeviceKeysNativeModule();
    const result = await module.generateKeyPair(DEVICE_KEY_TAG, requireUserAuth);
    return { publicKey: result.publicKey, info: { keyTag: DEVICE_KEY_TAG, ...normalize(result.info) } };
  } catch (error) {
    throw toDeviceKeyError(error);
  }
}

export async function signWithDeviceKey(
  message: string,
  options: { promptTitle?: string } = {},
): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      return await webKeys.webSignWithDeviceKey(DEVICE_KEY_TAG, message);
    } catch (error) {
      throw toDeviceKeyError(error);
    }
  }
  try {
    const module = getYachaqDeviceKeysNativeModule();
    return await module.sign(DEVICE_KEY_TAG, message, options.promptTitle ?? 'Yachaq');
  } catch (error) {
    throw toDeviceKeyError(error);
  }
}

export async function hasDeviceKey(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return webKeys.webHasDeviceKey(DEVICE_KEY_TAG);
  }
  try {
    const module = getYachaqDeviceKeysNativeModule();
    return await module.hasKeyPair(DEVICE_KEY_TAG);
  } catch (error) {
    throw toDeviceKeyError(error);
  }
}

export async function deleteDeviceKey(): Promise<void> {
  if (Platform.OS === 'web') {
    await webKeys.webDeleteDeviceKey(DEVICE_KEY_TAG);
    return;
  }
  try {
    const module = getYachaqDeviceKeysNativeModule();
    await module.deleteKeyPair(DEVICE_KEY_TAG);
  } catch (error) {
    throw toDeviceKeyError(error);
  }
}

export async function getDeviceKeyInfo(): Promise<DeviceKeyInfo | null> {
  if (Platform.OS === 'web') {
    const info = await webKeys.webGetDeviceKeyInfo(DEVICE_KEY_TAG);
    return info === null ? null : { keyTag: DEVICE_KEY_TAG, ...info };
  }
  try {
    const module = getYachaqDeviceKeysNativeModule();
    const info = await module.getKeyInfo(DEVICE_KEY_TAG);
    return info === null ? null : { keyTag: DEVICE_KEY_TAG, ...normalize(info) };
  } catch (error) {
    throw toDeviceKeyError(error);
  }
}

function normalize(info: NativeDeviceKeyInfo): Omit<DeviceKeyInfo, 'keyTag'> {
  return {
    backend: info.backend,
    hardwareBacked: info.hardwareBacked,
    strongBox: info.strongBox,
    userAuthRequired: info.userAuthRequired,
  };
}

const CODE_MAP: Record<string, DeviceKeyErrorCode> = {
  ERR_HARDWARE_KEY_UNAVAILABLE: 'hardware_unavailable',
  ERR_DEVICE_KEYS_MODULE_UNAVAILABLE: 'module_unavailable',
  ERR_USER_AUTH_REQUIRED: 'user_auth_required',
  ERR_USER_AUTH_CANCELLED: 'user_cancelled',
  ERR_KEY_NOT_FOUND: 'key_not_found',
  ERR_SIGNING_FAILED: 'signing_failed',
};

function toDeviceKeyError(error: unknown): DeviceKeyError {
  if (error instanceof DeviceKeyError) {
    return error;
  }
  const code = readErrorCode(error);
  const mapped = code !== undefined ? CODE_MAP[code] : undefined;
  const message = error instanceof Error ? error.message : String(error);
  return new DeviceKeyError(mapped ?? 'signing_failed', message, { cause: error });
}

function readErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}
