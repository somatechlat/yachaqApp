/**
 * YACHAQ design tokens.
 *
 * Extracted 1:1 from BRANDING.md (yachaq.ai, 2026-12-15). Do not invent new
 * colours, typefaces, radii or motion values — every value here has a line in
 * BRANDING.md behind it.
 */

/* ------------------------------------------------------------------ colour */

export const brand = '#FF4D00';
export const ink = '#050505';
export const white = '#FFFFFF';
export const cardLight = '#f5f5f5';
export const cardDark = 'rgba(255,255,255,0.03)';
export const borderLight = 'rgba(0,0,0,0.05)';
export const borderDark = 'rgba(255,255,255,0.08)';
export const mutedLight = '#555555';
export const mutedLightAlt = '#666666';
export const mutedDark = 'rgba(255,255,255,0.55)';
export const surfaceAlt = '#fafafa';

/** The raw token table from BRANDING.md, exported for tests and docs. */
export const colorTokens = {
  brand,
  ink,
  white,
  cardLight,
  cardDark,
  borderLight,
  borderDark,
  mutedLight,
  mutedLightAlt,
  mutedDark,
  surfaceAlt,
} as const;

export type ColorToken = keyof typeof colorTokens;

/* --------------------------------------------------------------- typeface */

export const fontFamily = {
  /** Display / headings — Geist 400, 700, 900. */
  display: 'Geist',
  /** Body / UI — Inter 400, 500, 600, 700, 900. */
  body: 'Inter',
  /** Code / mono — JetBrains Mono 400, 700. */
  mono: 'JetBrains Mono',
} as const;

export type FontRole = keyof typeof fontFamily;

/**
 * The site sets `html { font-size: 85% }`, so every `rem` on yachaq.ai is
 * 13.6px. The mobile type scale is expressed in that same `rem` so the app is
 * dimensionally faithful to the web design (BRANDING.md, "Type scale").
 */
export const rem = 16 * 0.85;

/* --------------------------------------------------------- shape & space */

export const radius = {
  /** Cards — 1rem */
  card: rem,
  /** Plan cards — 1.25rem */
  planCard: 1.25 * rem,
  /** Buttons and badges — 999px */
  pill: 999,
} as const;

export const space = {
  /** Content gutter — 1.5rem */
  gutter: 1.5 * rem,
  /** Indent block padding-left: clamp(1.5rem, 5vw, 4rem) */
  indentMin: 1.5 * rem,
  indentMax: 4 * rem,
  /** Section rhythm — large, generous vertical padding */
  sectionY: 3.5 * rem,
  /** The eyebrow pattern: a 4rem horizontal rule in brand */
  eyebrowRuleWidth: 4 * rem,
  eyebrowRuleHeight: 1,
  /** Hairline borders */
  hairline: 1,
} as const;

/** Content max width 1440px (used by wide layouts / desktop shell). */
export const maxContentWidth = 1440;

/* ----------------------------------------------------------------- motion */

export const motion = {
  /** Menu / fade transitions — 0.25s */
  fast: 250,
  /** Card hover / press fill — 0.3s */
  card: 300,
  /** CSS `ease` */
  ease: [0.25, 0.1, 0.25, 1] as const,
} as const;
