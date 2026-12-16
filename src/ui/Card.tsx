import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export interface CardProps {
  children: ReactNode;
  /** Plan cards use the larger 1.25rem radius (BRANDING.md, "Shape and space"). */
  plan?: boolean;
  /** FAQ / inset panels use the `surfaceAlt` fill. */
  inset?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Static card (BRANDING.md, "Cards"): hairline border, 1rem radius. The
 * interactive variant with the brand press-fill is `<CardBrand>`.
 */
export function Card({ children, plan = false, inset = false, style }: CardProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderRadius: plan ? theme.radius.planCard : theme.radius.card,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          backgroundColor: inset ? theme.colors.surfaceAlt : theme.colors.card,
          padding: theme.space.gutter,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
