import * as Device from 'expo-device';
import { Share } from 'react-native';

import { currentAppVersion } from '@/api/device-info';
import { useLocaleStore } from '@/i18n';
import { translate, type MessageKey } from '@/i18n/messages';

import type { ShareOutcome } from './device-parts';

/**
 * Plain (non-hook) helpers for the "Dispositivos" screen. Localized text goes
 * through `translate(useLocaleStore.getState().locale, …)` — the
 * `modelsErrorText` / `schedule-text` precedent.
 */

function tr(key: MessageKey): string {
  return translate(useLocaleStore.getState().locale, key);
}

function replaceParam(key: MessageKey, param: string, value: string): string {
  return tr(key).replace(param, value);
}

/**
 * The support bundle — safe, non-secret fields only (mock annotation: "copia
 * solo lo visible (id, modelo, versión) — nunca claves ni huellas completas").
 * It deliberately excludes the public key and the server fingerprint.
 */
export function deviceSupportText(deviceId: string | null): string {
  const model = Device.modelName;
  const system = [Device.osName, Device.osVersion].filter((part) => part !== null && part !== '').join(' ');
  return [
    tr('device.support.header'),
    `${tr('device.tech.id')}: ${deviceId ?? tr('device.none')}`,
    `${tr('device.support.model')}: ${model ?? '—'}`,
    `${tr('device.support.system')}: ${system === '' ? '—' : system}`,
    `${tr('device.support.app_version')}: ${currentAppVersion()}`,
  ].join('\n');
}

/**
 * Relative time since the last successful connection check: «Verificado · hace
 * unos segundos» → «hace {n} min» → «hace {n} h». Always derived from the real
 * timestamp — never a fixed decorative string.
 */
export function verifyStateLabel(verifiedAt: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - verifiedAt) / 60000);
  if (minutes < 1) return tr('device.verify.ok');
  if (minutes < 60) return replaceParam('device.verify.ok_min', '{n}', String(minutes));
  return replaceParam('device.verify.ok_hour', '{n}', String(Math.floor(minutes / 60)));
}

/**
 * Honest share fallback: the app has no clipboard library, so sharing opens the
 * system share sheet. `'dismissed'` means the user closed it — the caller shows
 * no fake success state for it.
 */
export async function shareText(message: string): Promise<ShareOutcome> {
  try {
    const result = await Share.share({ message });
    return result.action === Share.sharedAction ? 'shared' : 'dismissed';
  } catch {
    return 'error';
  }
}
