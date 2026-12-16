import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

export interface EyebrowProps {
  label: string;
  /** Tracking in `em` — the site uses 0.5em for section eyebrows, 0.2em for labels. */
  tracking?: number;
  /** On the brand-coloured hero ground: rule and label in white. */
  onHero?: boolean;
  /** Render a leading child instead of the label text. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * The eyebrow pattern (BRANDING.md, "Shape and space"): a `4rem` horizontal
 * rule in brand, then the label — Inter 900, 10–11px, UPPERCASE.
 */
export function Eyebrow({ label, tracking = 0.5, onHero = false, children, style }: EyebrowProps) {
  const theme = useTheme();
  const colour = onHero ? theme.colors.heroText : theme.colors.brand;
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.space.gutter * 0.75,
        },
        style,
      ]}
    >
      <View
        style={{
          width: theme.space.eyebrowRuleWidth,
          height: theme.space.eyebrowRuleHeight,
          backgroundColor: colour,
        }}
      />
      {children ?? (
        <YachaqText role="eyebrow" tracking={tracking} color={colour} style={{ flexShrink: 1 }}>
          {label}
        </YachaqText>
      )}
    </View>
  );
}
