import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { YachaqTabBar } from '@/ui';

/**
 * The paired app (design doc §6): three tabs — live session, workspace,
 * settings. The bar itself is typographic (no icon set in the brand).
 */
export default function TabsLayout() {
  const theme = useTheme();
  const t = useT();
  const status = useSessionStore((state) => state.status);

  if (status === 'unknown') {
    return null;
  }
  if (status !== 'paired') {
    return <Redirect href="/pair/welcome" />;
  }

  return (
    <Tabs
      tabBar={(props) => <YachaqTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tabs.Screen name="chat" options={{ title: t('tabs.chat') }} />
      <Tabs.Screen name="files" options={{ title: t('tabs.files') }} />
      <Tabs.Screen name="projects" options={{ title: t('tabs.projects') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}
