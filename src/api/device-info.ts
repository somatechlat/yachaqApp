import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import type { DeviceInfo } from './types';

/**
 * Device identity sent in the pairing exchange (design doc §4.2,
 * `device: { name, platform, app_version }`).
 *
 * `name` is the device's own name where the OS exposes one (iOS device name,
 * Android model), `platform` is the React Native platform id, and
 * `app_version` comes from `app.json` (falling back to the native build's
 * version string).
 */
export function currentDeviceInfo(): DeviceInfo {
  const name = Device.deviceName ?? Device.modelName ?? 'Yachaq';
  const appVersion =
    Constants.expoConfig?.version ?? Constants.nativeApplicationVersion ?? '1.0.0';
  return {
    name,
    platform: Platform.OS,
    app_version: appVersion,
  };
}

/** App version shown in Settings / About. */
export function currentAppVersion(): string {
  return (
    Constants.expoConfig?.version ?? Constants.nativeApplicationVersion ?? '1.0.0'
  );
}
