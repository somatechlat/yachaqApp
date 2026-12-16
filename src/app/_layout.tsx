import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import '@/global.css';

import { hydrateSecurityPrefs } from '@/auth/security-prefs';
import { useLocaleStore } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useThemePreferenceStore } from '@/state/theme-store';
import { useTheme, YachaqThemeProvider } from '@/theme';
import { yachaqFontFamilies } from '@/theme/fonts';

SplashScreen.preventAutoHideAsync();

/**
 * Root layout: loads the YACHAQ type families (Geist / Inter / JetBrains Mono),
 * hydrates the persisted preferences and the paired session, then mounts the
 * navigator (design doc §6): `(tabs)` for the paired app, `pair/` for the
 * pairing stack, and the `device` modal.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(yachaqFontFamilies);

  useEffect(() => {
    // Security preferences decide how the session is read, so they hydrate
    // first (both are idempotent and cached in memory).
    void hydrateSecurityPrefs().then(() => useSessionStore.getState().hydrate());
    void useThemePreferenceStore.getState().hydrate();
    void useLocaleStore.getState().hydrate();
  }, []);

  useEffect(() => {
    if (fontError !== null) {
      // Loud, not silent: a missing type family is a real failure (BRANDING.md
      // is the contract). The app still renders in the system font.
      console.error('Failed to load the YACHAQ fonts', fontError);
    }
    if (fontsLoaded || fontError !== null) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && fontError === null) {
    return null;
  }

  return (
    <YachaqThemeProvider>
      <ThemedStatusBar />
      <RootNavigator />
    </YachaqThemeProvider>
  );
}

function ThemedStatusBar() {
  const theme = useTheme();
  return <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />;
}

function RootNavigator() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="pair" />
      <Stack.Screen name="device" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
