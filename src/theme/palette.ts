import {
  bgWarm,
  borderDark,
  borderWarm,
  brand,
  cardDark,
  cardWarm,
  chatTokens,
  ink,
  inkWarm,
  mutedDark,
  mutedWarm,
  subtleWarm,
  surfaceWarm,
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
  /** Translucent brand tint for icon tiles and soft chips (brand/12%). */
  readonly brandSoft: string;
  /** Translucent brand border for soft chips (brand/28%). */
  readonly brandLine: string;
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
  /** Chat: agent (AI) bubble fill. */
  readonly messageBg: string;
  /** Chat: panel / sheet / tool-card surface. */
  readonly panel: string;
  /** Chat: composer input fill. */
  readonly input: string;
  /** Chat: translucent brand chip / badge fill. */
  readonly chip: string;
  /** Chat: warm strong accent (✓ timeline, highlights). */
  readonly strong: string;
  /** Chat: inline / fenced code background. */
  readonly codeBg: string;
  /** Chat: user bubble gradient `[start, end]` (OpenAI-style). */
  readonly userGradient: readonly [string, string];
  /** Chat: text on the user (brand) bubble. */
  readonly onUser: string;
}

export type ColorScheme = 'light' | 'dark';

export const lightPalette: Palette = {
  scheme: 'light',
  background: bgWarm,
  text: inkWarm,
  muted: mutedWarm,
  subtle: subtleWarm,
  card: cardWarm,
  border: borderWarm,
  surfaceAlt: surfaceWarm,
  brand,
  onBrand: white,
  brandSoft: 'rgba(255,77,0,0.10)',
  brandLine: 'rgba(255,77,0,0.24)',
  cardPressed: brand,
  borderPressed: brand,
  onCardPressed: white,
  heroBackground: brand,
  heroText: white,
  heroMuted: 'rgba(255,255,255,0.85)',
  heroBorder: 'rgba(255,255,255,0.3)',
  heroPillFill: 'rgba(255,255,255,0.2)',
  messageBg: chatTokens.aiBubbleLight,
  panel: chatTokens.panelLight,
  input: chatTokens.inputLight,
  chip: chatTokens.chipLight,
  strong: chatTokens.strongLight,
  codeBg: chatTokens.codeBgLight,
  userGradient: chatTokens.userGradient,
  onUser: chatTokens.onUser,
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
  brandSoft: 'rgba(255,77,0,0.12)',
  brandLine: 'rgba(255,77,0,0.28)',
  cardPressed: brand,
  borderPressed: brand,
  onCardPressed: white,
  heroBackground: brand,
  heroText: white,
  heroMuted: 'rgba(255,255,255,0.85)',
  heroBorder: 'rgba(255,255,255,0.3)',
  heroPillFill: 'rgba(255,255,255,0.2)',
  messageBg: chatTokens.aiBubbleDark,
  panel: chatTokens.panelDark,
  input: chatTokens.inputDark,
  chip: chatTokens.chipDark,
  strong: chatTokens.strongDark,
  codeBg: chatTokens.codeBgDark,
  userGradient: chatTokens.userGradient,
  onUser: chatTokens.onUser,
} as const;

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === 'dark' ? darkPalette : lightPalette;
}
