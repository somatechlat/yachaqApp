import type { ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

export interface IndentBlockProps {
  children: ReactNode;
  /** Border / rule colour — defaults to the current text colour. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The indent block (BRANDING.md, "Shape and space"): `padding-left:
 * clamp(1.5rem, 5vw, 4rem)` with `border-left: 1px solid currentColor`.
 */
export function IndentBlock({ children, color, style }: IndentBlockProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const padding = Math.min(Math.max(theme.space.indentMin, 0.05 * width), theme.space.indentMax);
  return (
    <View
      style={[
        {
          paddingLeft: padding,
          borderLeftWidth: theme.space.hairline,
          borderLeftColor: color ?? theme.colors.text,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
