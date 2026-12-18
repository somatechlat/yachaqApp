import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { YachaqTabBar } from '@/ui';

/**
 * The paired app's bottom navigation — the approved mockup's `.tabbar`
 * exactly: five tabs, INICIO · CHATS · ARCHIVOS · AGENTE · AJUSTES.
 * Home (Inicio) is the landing; a chat is opened from the Chats list and is a
 * pushed detail route (`/chat`), not a tab.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const t = useT();
  const status = useSessionStore((state) => state.status);

  if (status === 'unknown') {
    return null;
  }
  // A refused app-lock prompt is not "not paired" — send it to the unlock
  // screen, never to the pairing flow (design doc §4: no misleading states).
  if (status === 'locked') {
    return <Redirect href="/lock" />;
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
      <Tabs.Screen name="home" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="chats" options={{ title: t('tabs.chats') }} />
      <Tabs.Screen name="files" options={{ title: t('tabs.files') }} />
      <Tabs.Screen name="agent" options={{ title: t('tabs.agent') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}
