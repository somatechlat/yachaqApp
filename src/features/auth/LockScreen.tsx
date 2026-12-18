import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';

import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { YachaqMark, Button, Screen, YachaqText } from '@/ui';

/**
 * Locked state — the paired device is unlocked with one biometric / device
 * credential prompt per app open (see `auth/app-lock.ts`). Shown instead of the
 * pairing screen when the session exists but the prompt was refused, so the UI
 * never falsely claims "not paired".
 *
 * Route guard (design doc §4): this screen is deep-linkable like every route,
 * so it must never claim "Tu sesión está protegida" without a real session.
 * Only `status === 'locked'` (paired, prompt refused) belongs here — unpaired
 * goes to pairing, an already-unpaired-open session goes Home.
 */
export function LockScreen() {
  const theme = useTheme();
  const t = useT();
  const status = useSessionStore((s) => s.status);
  const unlock = useSessionStore((s) => s.unlock);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  if (status === 'unknown') return null;
  if (status === 'unpaired') return <Redirect href="/pair/welcome" />;
  if (status === 'paired') return <Redirect href="/home" />;

  return (
    <Screen>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: theme.space.gutter,
          gap: theme.rem * 1.1,
        }}
      >
        <YachaqMark size={theme.rem * 4} />
        <YachaqText role="eyebrow" tracking={0.24} muted>
          {t('lock.eyebrow')}
        </YachaqText>
        <YachaqText
          role="display"
          style={{ fontSize: theme.rem * 2.1, textAlign: 'center' }}
        >
          {t('lock.title')}
        </YachaqText>
        <YachaqText
          role="body"
          muted
          style={{ textAlign: 'center', maxWidth: theme.rem * 19, lineHeight: theme.rem * 1.5 }}
        >
          {t('lock.body')}
        </YachaqText>

        {error ? (
          <YachaqText role="body" accent style={{ textAlign: 'center' }}>
            {t('lock.denied')}
          </YachaqText>
        ) : null}

        <View style={{ alignSelf: 'stretch', marginTop: theme.rem * 0.6 }}>
          <Button
            label={t('lock.cta')}
            variant="primary"
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              setError(false);
              await unlock();
              if (useSessionStore.getState().status === 'paired') {
                router.replace('/home');
                return;
              }
              // Still locked → surface a retry message.
              setError(true);
              setBusy(false);
            }}
          />
        </View>
      </View>
    </Screen>
  );
}
