import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

/**
 * The tab bar is typographic (BRANDING.md — the brand carries no icon set):
 * an uppercase Inter 900 label per tab with the `4rem` brand rule above the
 * active one, the same rule/label motif as every section eyebrow on yachaq.ai.
 */
export function YachaqTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        backgroundColor: theme.colors.background,
        borderTopWidth: theme.space.hairline,
        borderTopColor: theme.colors.border,
        paddingTop: theme.space.gutter * 0.6,
        paddingBottom: Math.max(insets.bottom, theme.space.gutter * 0.5),
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            onPress={() => navigateToTab(route.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: theme.space.gutter * 0.4,
              paddingVertical: theme.space.gutter * 0.25,
            }}
          >
            <View
              style={{
                width: theme.space.eyebrowRuleWidth,
                height: theme.space.eyebrowRuleHeight,
                backgroundColor: focused ? theme.colors.brand : theme.colors.border,
              }}
            />
            <YachaqText role="pill" color={focused ? theme.colors.text : theme.colors.muted}>
              {label}
            </YachaqText>
          </Pressable>
        );
      })}
    </View>
  );
}
