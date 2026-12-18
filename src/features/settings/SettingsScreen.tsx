import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';

import { fetchBanners, type ServerBanner } from '@/api/banners';
import { pollSnapshot } from '@/api/chat';
import { currentAppVersion } from '@/api/device-info';
import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import { disconnectAgentSocket } from '@/api/socket';
import { isBiometricLockEnabled, setBiometricLock } from '@/auth/security-prefs';
import { clearSession } from '@/auth/token-store';
import { formatFingerprintBlocks } from '@/auth/trust';
import { useLocaleStore, useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  YachaqMark,
  Button,
  Card,
  IconTile,
  MetricTile,
  Screen,
  SettingsGroup,
  SettingsNavRow,
  SettingsToggleRow,
  YachaqText,
} from '@/ui';

import { isSystemStatusBanner } from '../notifications/banner-placement';

/** The brand-tinted "paired / not paired" status chip on the device card. */
function StatusPill({ paired }: { paired: boolean }) {
  const theme = useTheme();
  const t = useT();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.4,
        height: 32,
        paddingHorizontal: theme.rem * 0.85,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.brandSoft,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.brandLine,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="pill" color={theme.colors.brand}>
        {paired ? t('settings.status.paired') : t('settings.status.unpaired')}
      </YachaqText>
    </View>
  );
}

/**
 * Settings tab — the intuitive settings hub (mockup: Yachaq-App-Design/settings.html).
 *
 * A live pairing panel with real connection metrics, then every Yachaq.ai
 * settings surface as a clean grouped list: "Canales" leads (connecting
 * WhatsApp / Telegram / correo is the most sought-after setting), followed by
 * the agent, data and appearance rows. Closes with the security toggle and the
 * danger unpair action.
 *
 * Nothing here is invented: the latency tile is the real round trip of a real
 * `POST /api/poll` against the paired agent, and values the agent does not
 * publish (storage space) stay an honest "—".
 */
export function SettingsScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const status = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const serverCertSha256 = useSessionStore((state) => state.serverCertSha256);
  const paired = status === 'paired';
  const [biometricLock, setBiometricLockState] = useState(() => isBiometricLockEnabled());

  /** Real measured round trip of `/api/poll`, in milliseconds. */
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  /**
   * The agent's real system-status banners ("System Resources" style — the
   * real CPU / memory / disk data its `banners` extensions publish), routed
   * here by `isSystemStatusBanner`. `null` while the first load is in flight.
   */
  const [systemBanners, setSystemBanners] = useState<ServerBanner[] | null>(null);
  const [systemFailure, setSystemFailure] = useState<ApiFailure | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const result = await fetchBanners();
        if (cancelled) return;
        if (result.ok) {
          setSystemBanners(result.value.filter(isSystemStatusBanner).sort((a, b) => b.priority - a.priority));
          setSystemFailure(null);
        } else {
          setSystemBanners([]);
          setSystemFailure(result.failure);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        // `/api/poll` validates the timezone; without one there is nothing to
        // measure honestly, so the tile keeps its "—".
        if (timezone === '') return;
        const started = Date.now();
        try {
          const result = await pollSnapshot({ context: null, logFrom: 0, timezone });
          if (cancelled) return;
          setLatencyMs(result.ok ? Date.now() - started : null);
        } catch {
          if (!cancelled) setLatencyMs(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const host = serverUrl ? serverUrl.replace(/^https?:\/\//, '') : t('app.name');

  const unpair = () => {
    Alert.alert(t('settings.sign_out'), t('settings.sign_out.confirm').replace('{host}', host), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.sign_out.confirm_action'),
        style: 'destructive',
        onPress: async () => {
          disconnectAgentSocket();
          await clearSession();
          router.replace('/pair/welcome');
        },
      },
    ]);
  };

  return (
    <Screen bottomInset={false}>
      {/* Top bar (mock `.topbar`): brand glyph + title + live version. */}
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
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.brand,
          }}
        >
          <YachaqMark size={22} onBrandGround />
        </View>
        <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
          {t('tabs.settings')}
        </YachaqText>
        <View style={{ flex: 1 }} />
        <YachaqText role="eyebrow" size={8.5} tracking={0.12} color={theme.colors.subtle}>
          {`v${currentAppVersion()}`}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.rem * 1.05, gap: theme.rem * 1.35 }}>
        {/* Live pairing hero (mock `.hero`): glyph, serif host, real fingerprint,
            status pill, and the real connection metrics. */}
        <Card plan style={{ alignItems: 'center', gap: theme.rem * 0.35, padding: theme.rem * 1.3 }}>
          <IconTile name="verified" size={62} solid>
            <YachaqMark size={34} onBrandGround />
          </IconTile>
          <YachaqText role="display" size={theme.rem * 1.55} numberOfLines={1} style={{ marginTop: theme.rem * 0.45 }}>
            {host}
          </YachaqText>
          <YachaqText role="code" muted size={theme.rem * 0.72} numberOfLines={1}>
            {`v${currentAppVersion().split('.').slice(0, 2).join('.')} · ${formatFingerprintBlocks(serverCertSha256 ?? '')}`}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5, justifyContent: 'center', marginTop: theme.rem * 0.55 }}>
            <StatusPill paired={paired} />
          </View>
          <View style={{ flexDirection: 'row', gap: theme.rem * 0.6, alignSelf: 'stretch', marginTop: theme.rem * 0.75 }}>
            <MetricTile icon="parity" label={t('settings.metric.latency')} value={latencyMs === null ? '—' : `${latencyMs} ms`} />
            <MetricTile icon="data" label={t('settings.metric.space')} value="—" />
          </View>
        </Card>

        {/* Sistema — the agent's real system-status banners ("System
            Resources" style: real CPU / memoria / disco data) or an honest
            empty state. Alerts never live here (see `banner-placement.ts`). */}
        <SettingsGroup label={t('settings.group.system')}>
          <View
            style={{
              paddingHorizontal: theme.rem * 1,
              paddingVertical: theme.rem * 0.9,
              gap: theme.rem * 0.35,
            }}
          >
            <YachaqText role="body" weight={600} size={theme.rem * 0.92}>
              {t('settings.system.status')}
            </YachaqText>
            {systemFailure !== null ? (
              <>
                <YachaqText role="body" muted size={theme.rem * 0.84}>
                  {localizeApiFailure(systemFailure, locale)}
                </YachaqText>
              </>
            ) : systemBanners === null ? null : systemBanners.length > 0 ? (
              systemBanners.map((banner) => (
                <View key={banner.id} style={{ gap: theme.rem * 0.2, marginTop: theme.rem * 0.35 }}>
                  {banner.title !== '' ? (
                    <YachaqText role="body" muted size={theme.rem * 0.84}>
                      {banner.title}
                    </YachaqText>
                  ) : null}
                  {banner.body !== '' ? (
                    <YachaqText role="code" muted size={theme.rem * 0.72}>
                      {banner.body}
                    </YachaqText>
                  ) : null}
                </View>
              ))
            ) : (
              <>
                <YachaqText role="body" muted size={theme.rem * 0.84}>
                  {t('settings.system.ok')}
                </YachaqText>
                <YachaqText role="code" muted size={theme.rem * 0.72}>
                  {t('settings.system.empty')}
                </YachaqText>
              </>
            )}
          </View>
        </SettingsGroup>

        <View style={{ gap: theme.rem * 1.5 }}>
          {/* Canales first — the easiest to find row in the hub. */}
          <SettingsGroup label={t('settings.group.connections')}>
            <SettingsNavRow
              icon="link"
              title={t('settings.nav.channels')}
              subtitle={t('settings.nav.channels.sub')}
              // Route owned by the sibling building the integrations screen.
              onPress={() => router.push('/integrations' as Href)}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.intelligence')}>
            <SettingsNavRow
              icon="agent"
              title={t('settings.agent.title')}
              subtitle={t('settings.nav.agent.sub')}
              onPress={() => router.push('/settings/agent')}
            />
            <SettingsNavRow
              icon="models"
              title={t('settings.nav.models')}
              subtitle={t('settings.nav.models.sub')}
              onPress={() => router.push('/settings/models')}
            />
            <SettingsNavRow
              icon="knowledge"
              title={t('settings.nav.knowledge')}
              subtitle={t('settings.nav.knowledge.sub')}
              onPress={() => router.push('/knowledge')}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.automation')}>
            <SettingsNavRow
              icon="scheduler"
              title={t('agenda.eyebrow')}
              subtitle={t('agenda.lead')}
              onPress={() => router.push('/agenda')}
            />
            <SettingsNavRow
              icon="notifications"
              title={t('settings.nav.notifications')}
              subtitle={t('settings.nav.notifications.sub')}
              onPress={() => router.push('/notifications')}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.data')}>
            <SettingsNavRow
              icon="export"
              title={t('settings.nav.backup')}
              subtitle={t('settings.nav.export.sub')}
              onPress={() => router.push('/export')}
            />
            <SettingsNavRow
              icon="devices"
              title={t('settings.nav.device_access')}
              subtitle={t('settings.nav.devices.sub')}
              onPress={() => router.push('/device')}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.appearance')}>
            <SettingsNavRow
              icon="palette"
              title={t('settings.nav.interface')}
              subtitle={t('settings.nav.interface.sub')}
              onPress={() => router.push('/settings/interface')}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.security')}>
            <SettingsToggleRow
              title={t('settings.security.biometric')}
              subtitle={t('settings.security.biometric.hint')}
              value={biometricLock}
              onValueChange={(next) => {
                setBiometricLockState(next);
                void setBiometricLock(next);
              }}
              last
            />
          </SettingsGroup>
        </View>

        <Button label={t('settings.unpair')} variant="ghost" onPress={unpair} style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.5 }} />
      </View>
    </Screen>
  );
}
