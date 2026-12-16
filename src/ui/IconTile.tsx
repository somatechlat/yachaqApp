import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';

export interface IconTileProps {
  name: IconName;
  size?: number;
  /** Solid brand fill (hero/leading avatars) instead of the brand-tinted tile. */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * The brand-tinted leading icon tile (mockups' `.row .lead` / feature-card
 * icon): a rounded square filled `brand/12%` with a brand glyph at its centre.
 * `solid` gives the filled orange avatar used by the paired-device card.
 */
export function IconTile({ name, size = 38, solid = false, style, children }: IconTileProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.29),
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: solid ? theme.colors.brand : theme.colors.brandSoft,
          flexShrink: 0,
        },
        style,
      ]}
    >
      {children ?? (
        <Icon name={name} size={Math.round(size * 0.55)} color={solid ? theme.colors.onBrand : theme.colors.brand} />
      )}
    </View>
  );
}
