import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { getDeviceKeyInfo, type DeviceKeyInfo } from '@/auth/device-keys';
import { formatFingerprintBlocks } from '@/auth/trust';
import type { DevicePublicKeyJwk } from '../../../modules/yachaq-device-keys';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  Card,
  Field,
  IconBtn,
  IconTile,
  ListRow,
  Screen,
  YachaqText,
} from '@/ui';

const BACKEND_KEYS: Record<DeviceKeyInfo['backend'], MessageKey> = {
  'secure-enclave': 'device.backend.secure-enclave',
  'android-keystore': 'device.backend.android-keystore',
  webcrypto: 'device.backend.webcrypto',
};

/* ---------------------------------------------------------------- mock atoms */

/** Mono section label (mock `.sect-lbl`). */
function SectLabel({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.15} color={theme.colors.subtle} style={style}>
      {children}
    </YachaqText>
  );
}

/** Dot + mono label on a translucent brand pill (mock `.pill.brand`). */
function DotPill({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.45,
          alignSelf: 'flex-start',
          paddingHorizontal: theme.rem * 0.8,
          paddingVertical: theme.rem * 0.37,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.brandSoft,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.brandLine,
        },
        style,
      ]}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="pill" color={theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Translucent brand chip (mock `.chip`). */
function Chip({ label, gray = false }: { label: string; gray?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: gray ? theme.colors.card : theme.colors.chip,
        borderRadius: theme.radius.pill,
        paddingVertical: theme.rem * 0.37,
        paddingHorizontal: theme.rem * 0.73,
        borderWidth: gray ? theme.space.hairline : 0,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqText role="body" weight={600} size={theme.rem * 0.72} color={gray ? theme.colors.muted : theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Hairline list group (mock `.list`) — rows sit edge-to-edge inside it. */
function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.card,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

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
      {/* Top bar (mock `.topbar`): back + screen title. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          paddingHorizontal: theme.rem * 0.95,
          paddingTop: theme.rem * 0.8,
          paddingBottom: theme.rem * 0.8,
        }}
      >
        <IconBtn
          name="back"
          onPress={() => router.back()}
          accessibilityLabel={t('common.back')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
        <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
          {t('settings.devices.eyebrow')}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.rem * 1.05, gap: theme.rem * 1.1 }}>
        <DotPill label={t('settings.devices.thisdevice')} />

        {/* Hero (mock `.hero`): glyph, serif name, id, honest chips. */}
        <Card plan style={{ alignItems: 'center', gap: theme.rem * 0.35, padding: theme.rem * 1.25 }}>
          <IconTile name="devices" size={62} solid />
          <YachaqText role="display" size={theme.rem * 1.55} style={{ marginTop: theme.rem * 0.45 }}>
            {t('device.hero')}
          </YachaqText>
          <YachaqText role="code" muted size={theme.rem * 0.72} style={{ textAlign: 'center' }}>
            {deviceId ?? t('device.none')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5, justifyContent: 'center', marginTop: theme.rem * 0.55 }}>
            {keyInfo !== null ? <Chip label={t(BACKEND_KEYS[keyInfo.backend])} /> : null}
            {keyInfo?.hardwareBacked === true ? <Chip label={t('device.key.secure')} /> : null}
          </View>
        </Card>

        {/* Key facts — the same real values the key module reports. */}
        <SectLabel>{t('device.key')}</SectLabel>
        <ListGroup>
          <ListRow
            icon="key"
            title={t('device.key.backend')}
            value={keyInfo !== null ? t(BACKEND_KEYS[keyInfo.backend]) : t('device.none')}
            chevron={false}
          />
          <ListRow
            icon="lock"
            title={t('device.key.hardware')}
            value={keyInfo?.hardwareBacked === true ? t('device.yes') : t('device.no')}
            chevron={false}
          />
          <ListRow
            icon="verified"
            title={t('device.key.strongbox')}
            value={keyInfo?.strongBox === true ? t('device.yes') : t('device.no')}
            chevron={false}
          />
          <ListRow
            icon="fingerprint"
            title={t('device.key.user_auth')}
            value={keyInfo?.userAuthRequired === true ? t('device.yes') : t('device.no')}
            chevron={false}
            divider={publicKey !== null}
          />
          {publicKey !== null ? (
            <View style={{ paddingHorizontal: theme.space.gutter * 0.9, paddingBottom: theme.space.gutter * 0.7 }}>
              <Field label={t('device.key.public')} value={formatPublicKey(publicKey)} mono />
            </View>
          ) : null}
        </ListGroup>

        {/* Pinned server fingerprint (real, from the stored session). */}
        <SectLabel>{t('device.cert')}</SectLabel>
        <Card>
          <YachaqText role="code">
            {serverCertSha256 !== null ? formatFingerprintBlocks(serverCertSha256) : t('device.none')}
          </YachaqText>
        </Card>

        {/* Issued scopes (real, from pairing). */}
        <SectLabel style={{ marginTop: 0 }}>{t('device.scopes')}</SectLabel>
        {scopes.length === 0 ? (
          <YachaqText muted>{t('device.none')}</YachaqText>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5 }}>
            {scopes.map((scope) => (
              <Chip key={scope} label={scope} />
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

function formatPublicKey(key: DevicePublicKeyJwk): string {
  return `x ${key.x}\ny ${key.y}`;
}
