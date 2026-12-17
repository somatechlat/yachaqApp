import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { YachaqText } from './Text';

/**
 * The app tab bar (mockups' `.tabbar` / `.tab`): a Material glyph over a mono
 * UPPERCASE label per tab, the active one in brand. Five tabs — Inicio, Chats,
 * Archivos, Agente, Ajustes — mirroring the app-design mockups exactly.
 */

const TAB_ICON: Record<string, IconName> = {
  home: 'home',
  chats: 'chat',
  files: 'files',
  agent: 'agent',
  settings: 'settings',
};

export function YachaqTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        backgroundColor: theme.colors.background,
        borderTopWidth: theme.space.hairline,
        borderTopColor: theme.colors.border,
        paddingTop: theme.rem * 0.75,
        paddingBottom: Math.max(insets.bottom, theme.rem * 1.2),
        paddingHorizontal: theme.rem,
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        const icon = TAB_ICON[route.name] ?? 'chat';
        const colour = focused ? theme.colors.brand : theme.colors.muted;
        return (
          <Pressable
            key={route.key}
            onPress={() => navigateToTab(route.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={typeof label === 'string' ? label : route.name}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: theme.rem * 0.32,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={22} color={colour} />
            </View>
            <YachaqText
              role="code"
              color={colour}
              size={theme.rem * 0.62}
              letterSpacing={0.12 * theme.rem * 0.62}
              style={{ textTransform: 'uppercase' }}
            >
              {typeof label === 'string' ? label : route.name}
            </YachaqText>
          </Pressable>
        );
      })}
    </View>
  );
}
