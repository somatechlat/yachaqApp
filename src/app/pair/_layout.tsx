import { Redirect, Stack } from 'expo-router';

import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';

/**
 * Pairing stack (design doc §4): welcome → scan → confirm. Header-free — each
 * screen owns its chrome so the brand rules stay consistent. A device that is
 * already paired never sees this stack.
 */
export default function PairLayout() {
  const theme = useTheme();
  const status = useSessionStore((state) => state.status);

  if (status === 'paired') {
    return <Redirect href="/home" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}
