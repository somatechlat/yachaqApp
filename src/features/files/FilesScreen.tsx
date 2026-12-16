import { router } from 'expo-router';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  Eyebrow,
  HeroText,
  IndentBlock,
  Pill,
  Screen,
  YachaqText,
} from '@/ui';

/**
 * Files tab — the workspace view. File browsing lands with the files feature
 * slice (design doc §7); what this screen shows today is real and live: the
 * file scopes the server granted this device at pairing (§4.2
 * `issued_scopes`), which are exactly what gates the future browser.
 */
export function FilesScreen() {
  const theme = useTheme();
  const t = useT();
  const sessionStatus = useSessionStore((state) => state.status);
  const scopes = useSessionStore((state) => state.scopes);

  const fileScopes = scopes.filter((scope) => scope.startsWith('files:'));

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <Eyebrow label={t('files.eyebrow')} />
        <HeroText>{t('files.hero')}</HeroText>
        <IndentBlock>
          <YachaqText role="lead">{t('files.lead')}</YachaqText>
        </IndentBlock>
      </View>

      <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
        {sessionStatus !== 'paired' ? (
          <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
            <YachaqText muted>{t('chat.not_paired.lead')}</YachaqText>
            <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
          </Card>
        ) : (
          <Card style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('device.scopes')}
            </YachaqText>
            {fileScopes.length === 0 ? (
              <YachaqText muted>{t('files.no_access')}</YachaqText>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.gutter * 0.4 }}>
                {fileScopes.map((scope) => (
                  <Pill key={scope} label={scopeLabel(scope, t)} />
                ))}
              </View>
            )}
          </Card>
        )}

        <YachaqText muted>{t('files.pending')}</YachaqText>
      </View>
    </Screen>
  );
}

function scopeLabel(scope: string, t: ReturnType<typeof useT>): string {
  if (scope === 'files:read') return t('files.scope.read');
  if (scope === 'files:write') return t('files.scope.write');
  return scope;
}
