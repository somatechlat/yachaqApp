import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { currentAppVersion } from '@/api/device-info';
import { disconnectAgentSocket } from '@/api/socket';
import { clearSession } from '@/auth/token-store';
import { formatFingerprintBlocks } from '@/auth/trust';
import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  AppBar,
  Button,
  Card,
  IconTile,
  Screen,
  SettingsGroup,
  SettingsNavRow,
  YachaqText,
} from '@/ui';

/** The brand-tinted "paired / not paired" status chip on the device card. */
function StatusPill({ paired }: { paired: boolean }) {
  const theme = useTheme();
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
        {paired ? 'Vinculado' : 'Sin vincular'}
      </YachaqText>
    </View>
  );
}

/**
 * Settings tab — the parity hub (mockup: Yachaq-App-Design/settings.html).
 *
 * An appbar over a live pairing panel, then every Yachaq.ai settings surface
 * grouped the way the web UI organises them, each row leading with a brand icon
 * tile and routing to a full sub-screen. Closes with a danger unpair action.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const t = useT();
  const status = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const serverCertSha256 = useSessionStore((state) => state.serverCertSha256);
  const paired = status === 'paired';

  const host = serverUrl ? serverUrl.replace(/^https?:\/\//, '') : t('app.name');

  const unpair = () => {
    Alert.alert('Desvincular dispositivo', `¿Seguro que quieres desvincular ${host}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desvincular',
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
    <Screen>
      <AppBar title={t('tabs.settings')} />

      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.5 }}>
        {/* live pairing / server panel */}
        <Card style={{ padding: theme.rem * 1.3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 1.05 }}>
            <IconTile name="verified" size={52} solid>
              <YachaqText role="card" color={theme.colors.onBrand} weight={900} size={theme.rem * 1.15}>
                YZ
              </YachaqText>
            </IconTile>
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <YachaqText role="body" weight={700} size={theme.rem * 1.02} numberOfLines={1}>
                {host}
              </YachaqText>
              <YachaqText role="code" muted size={theme.rem * 0.74} numberOfLines={1}>
                {`v${currentAppVersion().split('.').slice(0, 2).join('.')} · ${formatFingerprintBlocks(serverCertSha256 ?? '')}`}
              </YachaqText>
            </View>
            <StatusPill paired={paired} />
          </View>
        </Card>

        <View style={{ gap: theme.rem * 1.5 }}>
          <SettingsGroup label={t('settings.group.appearance')}>
            <SettingsNavRow
              icon="palette"
              title={t('settings.nav.interface')}
              subtitle={t('settings.nav.interface.sub')}
              onPress={() => router.push('/settings/interface')}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.intelligence')}>
            <SettingsNavRow
              icon="models"
              title={t('settings.nav.models')}
              subtitle={t('settings.nav.models.sub')}
              onPress={() => router.push('/settings/models')}
            />
            <SettingsNavRow
              icon="agent"
              title={t('settings.nav.agent')}
              subtitle={t('settings.nav.agent.sub')}
              onPress={() => router.push('/settings/agent')}
            />
            <SettingsNavRow
              icon="knowledge"
              title={t('settings.nav.knowledge')}
              subtitle={t('settings.nav.knowledge.sub')}
              onPress={() => Alert.alert(t('settings.nav.knowledge'))}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.automation')}>
            <SettingsNavRow
              icon="scheduler"
              title={t('settings.nav.scheduler')}
              subtitle={t('settings.nav.scheduler.sub')}
              onPress={() => Alert.alert(t('settings.nav.scheduler'))}
            />
            <SettingsNavRow
              icon="notifications"
              title={t('settings.nav.notifications')}
              subtitle={t('settings.nav.notifications.sub')}
              onPress={() => Alert.alert(t('settings.nav.notifications'))}
              last
            />
          </SettingsGroup>

          <SettingsGroup label={t('settings.group.data')}>
            <SettingsNavRow
              icon="devices"
              title={t('settings.nav.devices')}
              subtitle={t('settings.nav.devices.sub')}
              onPress={() => router.push('/device')}
            />
            <SettingsNavRow
              icon="export"
              title={t('settings.nav.export')}
              subtitle={t('settings.nav.export.sub')}
              onPress={() => Alert.alert(t('settings.nav.export'))}
              last
            />
          </SettingsGroup>
        </View>

        <Button label="Desvincular este dispositivo" variant="ghost" onPress={unpair} style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.5 }} />
      </View>
    </Screen>
  );
}
