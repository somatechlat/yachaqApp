import {
  borderDark,
  borderLight,
  brand,
  cardDark,
  cardLight,
  ink,
  mutedDark,
  mutedLight,
  mutedLightAlt,
  surfaceAlt,
  white,
} from './tokens';

/**
 * Light and dark palettes. Dark mode is first-class: background `#050505`,
 * text `#ffffff` (BRANDING.md, "Colour").
 */
export interface Palette {
  readonly scheme: ColorScheme;
  /** Page background: `#FFFFFF` light, `#050505` dark. */
  readonly background: string;
  /** Primary text: `#050505` light, `#FFFFFF` dark. */
  readonly text: string;
  /** Secondary text. */
  readonly muted: string;
  /** Tertiary text (`#666666` on light). */
  readonly subtle: string;
  /** Card fill: `cardLight` / `cardDark`. */
  readonly card: string;
  /** Hairline borders: `borderLight` / `borderDark`. */
  readonly border: string;
  /** FAQ / inset panels: `#fafafa` light, `cardDark` dark. */
  readonly surfaceAlt: string;
  /** Primary accent — identical in both schemes. */
  readonly brand: string;
  /** Text on brand fills. */
  readonly onBrand: string;
  /** Card fill when pressed (always brand). */
  readonly cardPressed: string;
  /** Hairline border of a pressed card. */
  readonly borderPressed: string;
  /** Text inside a pressed card. */
  readonly onCardPressed: string;
  /** Hero block background (the yachaq.ai hero is brand-coloured). */
  readonly heroBackground: string;
  /** Hero display text. */
  readonly heroText: string;
  /** Hero secondary text / indent block on the brand hero. */
  readonly heroMuted: string;
  /** Hairline on the brand hero (white/30 on the site). */
  readonly heroBorder: string;
  /** Translucent hero pills (white/20 on the site). */
  readonly heroPillFill: string;
}

export type ColorScheme = 'light' | 'dark';

export const lightPalette: Palette = {
  scheme: 'light',
  background: white,
  text: ink,
  muted: mutedLight,
  subtle: mutedLightAlt,
  card: cardLight,
  border: borderLight,
  surfaceAlt,
  brand,
  onBrand: white,
  cardPressed: brand,
  borderPressed: brand,
  onCardPressed: white,
  heroBackground: brand,
  heroText: white,
  heroMuted: 'rgba(255,255,255,0.85)',
  heroBorder: 'rgba(255,255,255,0.3)',
  heroPillFill: 'rgba(255,255,255,0.2)',
} as const;

export const darkPalette: Palette = {
  scheme: 'dark',
  background: ink,
  text: white,
  muted: mutedDark,
  subtle: mutedDark,
  card: cardDark,
  border: borderDark,
  surfaceAlt: cardDark,
  brand,
  onBrand: white,
  cardPressed: brand,
  borderPressed: brand,
  onCardPressed: white,
  heroBackground: brand,
  heroText: white,
  heroMuted: 'rgba(255,255,255,0.85)',
  heroBorder: 'rgba(255,255,255,0.3)',
  heroPillFill: 'rgba(255,255,255,0.2)',
} as const;

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkPalette : lightPalette;
}
