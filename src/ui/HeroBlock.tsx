import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export interface HeroBlockProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The brand hero panel (mockups' `.hero-block`): an orange rounded panel that
 * holds the display headline, lede and hero pills. This is the one large brand
 * fill the design system permits (§2: "Accent … never used for large fills
 * except the one hero panel").
 */
export function HeroBlock({ children, style }: HeroBlockProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.heroBackground,
          borderRadius: 22,
          paddingHorizontal: theme.rem * 1.6,
          paddingVertical: theme.rem * 1.45,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
