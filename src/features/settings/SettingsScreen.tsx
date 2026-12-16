import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { currentAppVersion } from '@/api/device-info';
import { formatFingerprintBlocks } from '@/auth/trust';
import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { Card, Eyebrow, HeroText, Pill, Screen, SettingsGroup, SettingsNavRow, YachaqText } from '@/ui';

/**
 * Settings tab — the parity hub (mockup: Yachaq-App-Design/settings.html).
 *
 * A live pairing/session panel on top, then every Yachaq.ai settings surface,
 * grouped the way the web UI organises them (BRANDING.md "Structure"): the
 * parity map over Appearance & interface, Intelligence, Automation, and
 * Data & security. Each row routes to a full sub-screen.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const t = useT();
  const status = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const serverCertSha256 = useSessionStore((state) => state.serverCertSha256);
  const paired = status === 'paired';

  return (
    <Screen>
      <Eyebrow label={t('tabs.settings')} />
      <HeroText>{t('tabs.settings')}</HeroText>

      {/* live pairing / server panel */}
      <Card style={{ marginTop: theme.space.gutter * 1.6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.9 }}>
          <View
            style={{
              width: theme.rem * 3.4,
              height: theme.rem * 3.4,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.brand,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <YachaqText role="card" color={theme.colors.onBrand} weight={900} tracking={0.02}>
              YZ
            </YachaqText>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <YachaqText role="card" weight={700}>
              {serverUrl ? serverUrl.replace(/^https?:\/\//, '') : t('app.name')}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {`v${currentAppVersion().split('.').slice(0, 2).join('.')} · ${formatFingerprintBlocks(serverCertSha256 ?? '')}`}
            </YachaqText>
          </View>
          <Pill variant="brand" label={paired ? t('settings.synced') : t('app.name')} />
        </View>
      </Card>

      <View style={{ gap: theme.space.gutter * 1.5, marginTop: theme.space.gutter * 1.7 }}>
        <SettingsGroup label={t('settings.group.appearance')}>
          <SettingsNavRow
            title={t('settings.nav.interface')}
            subtitle={t('settings.nav.interface.sub')}
            onPress={() => router.push('/settings/interface')}
          />
        </SettingsGroup>

        <SettingsGroup label={t('settings.group.intelligence')}>
          <SettingsNavRow
            title={t('settings.nav.models')}
            subtitle={t('settings.nav.models.sub')}
            onPress={() => router.push('/settings/models')}
          />
          <SettingsNavRow
            title={t('settings.nav.agent')}
            subtitle={t('settings.nav.agent.sub')}
            onPress={() => router.push('/settings/agent')}
          />
          <SettingsNavRow
            title={t('settings.nav.knowledge')}
            subtitle={t('settings.nav.knowledge.sub')}
            onPress={() => Alert.alert(t('settings.nav.knowledge'))}
            last
          />
        </SettingsGroup>

        <SettingsGroup label={t('settings.group.automation')}>
          <SettingsNavRow
            title={t('settings.nav.scheduler')}
            subtitle={t('settings.nav.scheduler.sub')}
            onPress={() => Alert.alert(t('settings.nav.scheduler'))}
          />
          <SettingsNavRow
            title={t('settings.nav.notifications')}
            subtitle={t('settings.nav.notifications.sub')}
            onPress={() => Alert.alert(t('settings.nav.notifications'))}
            last
          />
        </SettingsGroup>

        <SettingsGroup label={t('settings.group.data')}>
          <SettingsNavRow
            title={t('settings.nav.devices')}
            subtitle={t('settings.nav.devices.sub')}
            onPress={() => router.push('/device')}
          />
          <SettingsNavRow
            title={t('settings.nav.export')}
            subtitle={t('settings.nav.export.sub')}
            onPress={() => Alert.alert(t('settings.nav.export'))}
            last
          />
        </SettingsGroup>
      </View>
    </Screen>
  );
}
