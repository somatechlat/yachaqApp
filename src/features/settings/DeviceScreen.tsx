import * as Device from 'expo-device';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { fetchBanners } from '@/api/banners';
import { getDeviceKeyInfo, type DeviceKeyInfo } from '@/auth/device-keys';
import { formatFingerprintBlocks } from '@/auth/trust';
import type { DevicePublicKeyJwk } from '../../../modules/yachaq-device-keys';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { Card, Field, Icon, IconTile, Screen, YachaqText } from '@/ui';

import {
  ActionBtn,
  Chip,
  DotPill,
  ListGroup,
  OK,
  RowIcon,
  ScopeCard,
  SectLabel,
  SecurityRow,
  TechBlock,
  WARN,
} from './device-parts';
import { groupScopes } from './device-scopes';
import { deviceSupportText, shareText, verifyStateLabel } from './device-support';

const BACKEND_KEYS: Record<DeviceKeyInfo['backend'], MessageKey> = {
  'secure-enclave': 'device.backend.secure-enclave',
  'android-keystore': 'device.backend.android-keystore',
  webcrypto: 'device.backend.webcrypto',
};

type VerifyState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'ok'; verifiedAt: number }
  | { status: 'fail' };

/**
 * "Dispositivos" — human first (approved mock: design/yachaq-settings-ux.html,
 * frame 3 + its orange annotations).
 *
 * Everything shown is real agent / device data: the phone model (expo-device),
 * the paired server host, the key-module facts, the scopes the server issued
 * and the pinned SHA-256 fingerprint. Technical values live only inside the
 * closed "Detalles técnicos" accordion; permission tokens hide behind
 * "ver detalle". "Verificar conexión" is a real signed round trip against the
 * paired agent (`POST /api/banners`), and "Desvincular este dispositivo" runs
 * the real teardown in `session-store.signOut()` — it claims nothing it does
 * not do (there is no device-revoke endpoint in the app's API).
 */
export function DeviceScreen() {
  const theme = useTheme();
  const t = useT();
  const deviceId = useSessionStore((state) => state.deviceId);
  const scopes = useSessionStore((state) => state.scopes);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const serverCertSha256 = useSessionStore((state) => state.serverCertSha256);
  const publicKey = useSessionStore((state) => state.publicKey);

  const [keyInfo, setKeyInfo] = useState<DeviceKeyInfo | null>(null);
  const [techOpen, setTechOpen] = useState(false);
  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [supportLabel, setSupportLabel] = useState<string | null>(null);
  const [unpairBusy, setUnpairBusy] = useState(false);
  const [unpairedDone, setUnpairedDone] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // The "Verificado · hace …" label follows the real elapsed time.
  useEffect(() => {
    if (verify.status !== 'ok') return;
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, [verify.status]);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
      if (navTimer.current !== null) clearTimeout(navTimer.current);
    },
    [],
  );

  const runVerify = useCallback(async () => {
    setVerify({ status: 'checking' });
    // Real signed round trip to the paired agent (PoP + token). Success proves
    // the whole path: key signing, session token and the pinned server.
    const result = await fetchBanners();
    setVerify(result.ok ? { status: 'ok', verifiedAt: Date.now() } : { status: 'fail' });
  }, []);

  const handleSupportShare = useCallback(async () => {
    const outcome = await shareText(deviceSupportText(deviceId));
    const label =
      outcome === 'shared' ? t('device.share.done') : outcome === 'error' ? t('device.share.failed') : null;
    if (label === null) return;
    setSupportLabel(label);
    if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSupportLabel(null), 2000);
  }, [deviceId, t]);

  const handleTechShare = useCallback((value: string) => shareText(value), []);

  const runUnpair = useCallback(async () => {
    setUnpairBusy(true);
    // The real teardown: socket closed, session tokens erased, pinned cert
    // cleared and the device key wiped from the phone (`session-store.signOut`).
    await useSessionStore.getState().signOut();
    setUnpairedDone(true);
    navTimer.current = setTimeout(() => router.replace('/pair/welcome'), 1400);
  }, []);

  const confirmUnpair = useCallback(() => {
    Alert.alert(t('settings.unpair'), t('device.unpair.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.sign_out.confirm_action'),
        style: 'destructive',
        onPress: () => void runUnpair(),
      },
    ]);
  }, [runUnpair, t]);

  if (unpairedDone) {
    // Honest final state (mock: «Dispositivo desvinculado») on the way back to
    // the real pairing screen.
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.rem * 1, padding: theme.rem * 1.5 }}>
          <IconTile name="devices" size={56} solid />
          <YachaqText role="display" size={theme.rem * 1.35} style={{ textAlign: 'center' }}>
            {t('device.unpair.done')}
          </YachaqText>
        </View>
      </Screen>
    );
  }

  const host = serverUrl !== null ? serverUrl.replace(/^https?:\/\//, '') : t('device.none');
  const modelName = Device.modelName;
  const pinned = serverCertSha256 !== null;
  const scopeGroups = groupScopes(scopes);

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
        <IconBtnBack />
        <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
          {t('settings.devices.eyebrow')}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.rem * 1.05, gap: theme.rem * 1.1 }}>
        {/* Hero (mock `.hero`): real device model + honest identity. The model
            is omitted entirely when the platform reports none — never faked. */}
        <Card plan style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.9, padding: theme.rem * 1.1 }}>
          <IconTile name="devices" size={48} />
          <View style={{ flex: 1, minWidth: 0, gap: theme.rem * 0.3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.rem * 0.5 }}>
              {modelName !== null && modelName !== '' ? (
                <YachaqText role="display" size={theme.rem * 1.32}>
                  {modelName}
                </YachaqText>
              ) : null}
              <DotPill label={t('settings.devices.thisdevice')} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.3 }}>
              <YachaqText role="body" muted size={theme.rem * 0.85}>
                {t('device.paired_to')}
              </YachaqText>
              <YachaqText role="body" weight={700} size={theme.rem * 0.85}>
                {host}
              </YachaqText>
            </View>
          </View>
        </Card>

        {/* Security state in plain Spanish (mock `.list`): real values, each
            with a one-line human explanation. */}
        <SectLabel>{t('device.section.security')}</SectLabel>
        <ListGroup>
          <SecurityRow
            icon="check"
            title={t('device.security.conn.title')}
            desc={pinned ? t('device.security.conn.desc_pinned') : t('device.security.conn.desc')}
          />
          <SecurityRow
            icon="lock"
            title={t('device.security.key.title')}
            desc={
              keyInfo === null
                ? t('device.security.key.desc_unknown')
                : keyInfo.hardwareBacked
                  ? t('device.security.key.desc_hw')
                  : t('device.security.key.desc_sw')
            }
            divider={false}
            chips={
              keyInfo !== null ? (
                <>
                  <Chip
                    tone={keyInfo.hardwareBacked ? 'ok' : 'gray'}
                    label={t(keyInfo.hardwareBacked ? 'device.security.chip.keystore' : 'device.security.chip.no_keystore')}
                  />
                  <Chip
                    tone={keyInfo.userAuthRequired ? 'brand' : 'gray'}
                    label={t(keyInfo.userAuthRequired ? 'device.security.chip.bio_on' : 'device.security.chip.bio_off')}
                  />
                </>
              ) : undefined
            }
          />
        </ListGroup>

        {/* Permissions as human cards — the real issued scopes, tokens hidden
            behind "ver detalle". */}
        <SectLabel style={{ marginTop: 0 }}>{t('device.section.scopes')}</SectLabel>
        {scopeGroups.length === 0 ? (
          <Card>
            <YachaqText role="body" muted>
              {t('device.scopes.empty')}
            </YachaqText>
          </Card>
        ) : (
          <View style={{ gap: theme.rem * 0.6 }}>
            {scopeGroups.map((group) => (
              <ScopeCard
                key={group.tokens.join(' ')}
                icon={group.icon}
                title={group.titleKey !== null ? t(group.titleKey) : group.tokens[0]}
                titleMono={group.titleKey === null}
                desc={t(group.descKey)}
                tokens={group.tokens}
                detailLabel={t('device.scope.detail')}
                tokensLabel={t('device.scope.tokens_label')}
              />
            ))}
          </View>
        )}

        {/* Technical accordion (mock `.acc`) — closed by default. Every id,
            key and fingerprint lives only behind this door. */}
        <Pressable
          onPress={() => setTechOpen((value) => !value)}
          accessibilityRole="button"
          accessibilityLabel={t('device.tech.title')}
          accessibilityState={{ expanded: techOpen }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.rem * 0.8,
            backgroundColor: theme.colors.card,
            borderRadius: theme.radius.card,
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            paddingHorizontal: theme.rem * 0.95,
            paddingVertical: theme.rem * 0.95,
            minHeight: 52,
          }}
        >
          <RowIcon name="terminal" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 0.92}>
              {t('device.tech.title')}
            </YachaqText>
            <YachaqText role="body" muted size={theme.rem * 0.74} style={{ marginTop: 2 }}>
              {t('device.tech.sub')}
            </YachaqText>
          </View>
          <Chip tone="gray" label={techOpen ? t('device.tech.open') : t('device.tech.closed')} />
          <View style={{ transform: [{ rotate: techOpen ? '-90deg' : '90deg' }] }}>
            <Icon name="chevron" size={18} color={theme.colors.subtle} />
          </View>
        </Pressable>
        {techOpen ? (
          <ListGroup>
            <TechBlock
              label={t('device.tech.id')}
              value={deviceId}
              shareLabel={t('device.tech.share')}
              sharedLabel={t('device.share.done')}
              failedLabel={t('device.share.failed')}
              onShare={handleTechShare}
            />
            <TechBlock
              label={t('device.key.public')}
              value={publicKey !== null ? formatPublicKey(publicKey) : null}
              shareLabel={t('device.tech.share')}
              sharedLabel={t('device.share.done')}
              failedLabel={t('device.share.failed')}
              onShare={handleTechShare}
            />
            <TechBlock
              label={t('device.tech.sha256')}
              value={serverCertSha256 !== null ? formatFingerprintBlocks(serverCertSha256) : null}
              explain={pinned ? t('device.tech.fingerprint_explain') : t('device.tech.fingerprint_none')}
              shareLabel={t('device.tech.share')}
              sharedLabel={t('device.share.done')}
              failedLabel={t('device.share.failed')}
              onShare={handleTechShare}
            />
            <View style={{ paddingHorizontal: theme.rem * 0.95, paddingVertical: theme.rem * 0.8, gap: 2 }}>
              <SectLabel>{t('device.tech.key_facts')}</SectLabel>
              <Field
                label={t('device.key.backend')}
                value={keyInfo !== null ? t(BACKEND_KEYS[keyInfo.backend]) : t('device.none')}
                mono
              />
              <Field
                label={t('device.key.hardware')}
                value={keyInfo === null ? t('device.none') : keyInfo.hardwareBacked ? t('device.yes') : t('device.no')}
              />
              <Field
                label={t('device.key.strongbox')}
                value={keyInfo === null ? t('device.none') : keyInfo.strongBox ? t('device.yes') : t('device.no')}
              />
              <Field
                label={t('device.key.user_auth')}
                value={keyInfo === null ? t('device.none') : keyInfo.userAuthRequired ? t('device.yes') : t('device.no')}
              />
            </View>
          </ListGroup>
        ) : null}

        {/* Action row (mock `.actrow`): safe support share + the real
            connection check. */}
        <View style={{ flexDirection: 'row', gap: theme.rem * 0.6, marginTop: theme.rem * 0.35 }}>
          <ActionBtn label={supportLabel ?? t('device.share.support')} onPress={() => void handleSupportShare()} />
          <ActionBtn
            variant="primary"
            label={
              verify.status === 'checking'
                ? t('device.verify.checking')
                : verify.status === 'fail'
                  ? t('common.retry')
                  : t('device.verify.action')
            }
            disabled={verify.status === 'checking'}
            onPress={() => void runVerify()}
          />
        </View>
        {verify.status === 'ok' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.45 }}>
            <Icon name="check" size={15} color={OK} />
            <YachaqText role="body" size={theme.rem * 0.85} color={OK}>
              {verifyStateLabel(verify.verifiedAt, nowTick)}
            </YachaqText>
          </View>
        ) : null}
        {verify.status === 'fail' ? (
          <YachaqText role="body" size={theme.rem * 0.85} color={WARN}>
            {t('device.verify.fail')}
          </YachaqText>
        ) : null}

        {/* Danger zone — separated from the safe actions (mock annotation:
            "Botón fijo al final de la pantalla, en rojo, separado de las
            acciones seguras"). */}
        <ActionBtn
          variant="danger"
          label={t('settings.unpair')}
          disabled={unpairBusy}
          onPress={confirmUnpair}
          style={{ marginTop: theme.rem * 0.9 }}
        />
        <View style={{ height: theme.rem * 1.2 }} />
      </View>
    </Screen>
  );
}

/** The mock `.iconbtn` back affordance (36px glyph in a bordered square). */
function IconBtnBack() {
  const theme = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={{
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.card,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
        }}
      >
        <Icon name="back" size={19} color={theme.colors.text} />
      </View>
    </Pressable>
  );
}

/** `x …\ny …` — the real JWK coordinates, only inside the technical accordion. */
function formatPublicKey(key: DevicePublicKeyJwk): string {
  return `x: ${key.x}\ny: ${key.y}`;
}
