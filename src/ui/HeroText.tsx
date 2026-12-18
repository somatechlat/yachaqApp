import type { ReactNode } from 'react';
import { useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';

import { heroSize, useTheme } from '@/theme';
import { YachaqText } from './Text';

export interface HeroTextProps {
  children: ReactNode;
  /** Rendered on the brand-coloured hero ground. */
  onHero?: boolean;
  numberOfLines?: number;
  /** Height-fit factor (1 = design scale). Screens that must fit one viewport
   *  pass < 1 so the display line never pushes content below the fold. */
  scale?: number;
  style?: StyleProp<TextStyle>;
}

/**
 * Hero display — Geist 900, `clamp(3rem, 12vw, 10rem)`, line-height 0.85,
 * tracking -0.06em, UPPERCASE (BRANDING.md, "Type scale"). The clamp is
 * computed from the viewport exactly like the site's CSS; `scale` shrinks it
 * proportionally when a screen has to complete at a glance.
 */
export function HeroText({ children, onHero = false, numberOfLines, scale = 1, style }: HeroTextProps) {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  return (
    <YachaqText
      role="display"
      size={heroSize(width) * scale}
      color={onHero ? theme.colors.heroText : undefined}
      numberOfLines={numberOfLines}
      style={style}
    >
      {children}
    </YachaqText>
  );
}
