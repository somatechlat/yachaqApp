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
/**
 * Opaque dark panel surface (the mock's documented `#141418`, same value as
 * `chatTokens.panelDark` — "Panel / sheet / tool-card surface"). Solid on every
 * background: modal sheets must never bleed the content behind them through
 * (user-reported: the chat upload window read as a confusing see-through
 * overlay). In-flow it matches the old glass's blended look on the page.
 */
export const cardDark = '#141418';
export const borderLight = 'rgba(0,0,0,0.05)';
export const borderDark = 'rgba(255,255,255,0.08)';
export const mutedLight = '#555555';
export const mutedLightAlt = '#666666';
export const mutedDark = 'rgba(255,255,255,0.55)';
export const surfaceAlt = '#fafafa';

/* Warm light scheme (yachaq.org "Knowledge Sovereignty" palette):
   cream page, white cards, warm ink text — the approved elegant look. */
export const bgWarm = '#faf6f2';
export const cardWarm = '#ffffff';
export const borderWarm = 'rgba(120,80,55,0.10)';
export const mutedWarm = '#6f635a';
export const subtleWarm = '#a3968b';
export const surfaceWarm = '#fdf3ef';
export const inkWarm = '#1a1410';

/**
 * Chat-surface tokens (source: the live `manari.yachaq.ai` chat-redesign +
 * Yachaq-App-Design mocks). These refine the base palette for the conversation
 * UI so bubbles, tool cards and the composer match the agent's own web chat.
 */
export const chatTokens = {
  /** Conversation background — deep near-black (`#0c0c0e`). */
  bgDark: '#0c0c0e',
  bgLight: '#fafafa',
  /** Agent (AI) bubble fill — the "message card" surface. */
  aiBubbleDark: '#1a1a20',
  aiBubbleLight: '#ffffff',
  /** Panel / sheet / tool-card surface. */
  panelDark: '#141418',
  panelLight: '#ffffff',
  /** Composer input fill. */
  inputDark: '#1c1c22',
  inputLight: '#ffffff',
  /** Gradient for the user bubble (OpenAI-style). */
  userGradient: ['#ff4d00', '#d94000'] as const,
  /** Translucent brand chip (badges, active pills). */
  chipDark: 'rgba(255,77,0,0.12)',
  chipLight: 'rgba(255,77,0,0.08)',
  /** Warm "strong" accent for the ✓ timeline and highlights. */
  strongDark: '#ff7a33',
  strongLight: '#d94000',
  /** Inline/fenced code background. */
  codeBgDark: '#141418',
  codeBgLight: '#f4f4f5',
  /** Text on the user (brand) bubble. */
  onUser: '#ffffff',
} as const;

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
  /** Elegant editorial headlines (hero, wordmark) — Playfair Display. */
  hero: 'Playfair Display',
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
