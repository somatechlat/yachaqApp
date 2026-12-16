import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { getDeviceKeyInfo, type DeviceKeyInfo } from '@/auth/device-keys';
import { formatFingerprintBlocks } from '@/auth/trust';
import type { DevicePublicKeyJwk } from '../../../modules/yachaq-device-keys';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  Eyebrow,
  Field,
  HeroText,
  Pill,
  Screen,
  YachaqText,
} from '@/ui';

const BACKEND_KEYS: Record<DeviceKeyInfo['backend'], MessageKey> = {
  'secure-enclave': 'device.backend.secure-enclave',
  'android-keystore': 'device.backend.android-keystore',
  webcrypto: 'device.backend.webcrypto',
};

/**
 * Device modal — what this pairing actually is (design doc §3, §4.2): the
 * device id, the hardware behind the key, its public half, the pinned server
 * fingerprint and the scopes the server issued. Everything shown here is read
 * back from the key module / the stored session — nothing is decorative.
 */
export function DeviceScreen() {
  const theme = useTheme();
  const t = useT();
  const deviceId = useSessionStore((state) => state.deviceId);
  const scopes = useSessionStore((state) => state.scopes);
  const serverCertSha256 = useSessionStore((state) => state.serverCertSha256);
  const publicKey = useSessionStore((state) => state.publicKey);

  const [keyInfo, setKeyInfo] = useState<DeviceKeyInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getDeviceKeyInfo()
      .then((info) => {
        if (!cancelled) setKeyInfo(info);
      })
      .catch(() => {
        if (!cancelled) setKeyInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Button label={t('common.close')} variant="ghost" onPress={() => router.back()} />
          <Eyebrow label={t('device.eyebrow')} tracking={0.2} />
        </View>

        <HeroText>{t('device.hero')}</HeroText>
      </View>

      <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
        <Card style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('device.id')}
          </YachaqText>
          <YachaqText role="code">{deviceId ?? t('device.none')}</YachaqText>
        </Card>

        <Card style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('device.key')}
          </YachaqText>
          <Field
            label={t('device.key.backend')}
            value={keyInfo !== null ? t(BACKEND_KEYS[keyInfo.backend]) : t('device.none')}
          />
          <Field
            label={t('device.key.hardware')}
            value={keyInfo?.hardwareBacked === true ? t('device.yes') : t('device.no')}
          />
          <Field
            label={t('device.key.strongbox')}
            value={keyInfo?.strongBox === true ? t('device.yes') : t('device.no')}
          />
          <Field
            label={t('device.key.user_auth')}
            value={keyInfo?.userAuthRequired === true ? t('device.yes') : t('device.no')}
          />
          {publicKey !== null && (
            <Field label={t('device.key.public')} value={formatPublicKey(publicKey)} mono />
          )}
        </Card>

        <Card style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('device.cert')}
          </YachaqText>
          <YachaqText role="code">
            {serverCertSha256 !== null ? formatFingerprintBlocks(serverCertSha256) : t('device.none')}
          </YachaqText>
        </Card>

        <Card style={{ gap: theme.space.gutter * 0.5 }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('device.scopes')}
          </YachaqText>
          {scopes.length === 0 ? (
            <YachaqText muted>{t('device.none')}</YachaqText>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.gutter * 0.4 }}>
              {scopes.map((scope) => (
                <Pill key={scope} label={scope} />
              ))}
            </View>
          )}
        </Card>
      </View>
    </Screen>
  );
}

function formatPublicKey(key: DevicePublicKeyJwk): string {
  return `x ${key.x}\ny ${key.y}`;
}
