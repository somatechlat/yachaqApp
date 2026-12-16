import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

export type PillVariant = 'brand' | 'onHero' | 'outline';

export interface PillProps {
  label: string;
  variant?: PillVariant;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pill / badge (BRANDING.md, "Type scale"): Inter 900, 10–11px, UPPERCASE,
 * tracking 0.12em, radius 999px. Padding matches `.yq-plans-badge` on the site.
 */
export function Pill({ label, variant = 'brand', style }: PillProps) {
  const theme = useTheme();

  const background =
    variant === 'brand'
      ? theme.colors.brand
      : variant === 'onHero'
        ? theme.colors.heroPillFill
        : 'transparent';
  const colour = variant === 'outline' ? theme.colors.muted : theme.colors.onBrand;
  const border =
    variant === 'outline' ? { borderWidth: theme.space.hairline, borderColor: theme.colors.border } : null;

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: background,
          borderRadius: theme.radius.pill,
          paddingVertical: 0.35 * theme.rem,
          paddingHorizontal: 0.75 * theme.rem,
          ...border,
        },
        style,
      ]}
    >
      <YachaqText role="pill" color={colour}>
        {label}
      </YachaqText>
    </View>
  );
}
