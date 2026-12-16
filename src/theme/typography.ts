import type { TextStyle } from 'react-native';

import { fontFamily, rem } from './tokens';

/**
 * The YACHAQ type scale (BRANDING.md, "Type scale"). Sizes are expressed in the
 * site's `rem` (= 13.6px, the site's 85% html base) so the app is faithful to
 * yachaq.ai. Letter-spacing values are converted from `em` to px the way CSS
 * would: `tracking: -0.06em` at 40px → `-2.4px`.
 */

/** Font weights available per family (BRANDING.md, "Type"). */
export type FontWeight = 400 | 500 | 600 | 700 | 900;
export type MonoWeight = 400 | 700;

/**
 * Hero display — Geist 900, `clamp(3rem, 12vw, 10rem)`, line-height 0.85,
 * tracking -0.06em, UPPERCASE.
 */
/**
 * Hero display size. The site's clamp is `3rem…12vw…10rem`, but that upper
 * bound is a desktop one: on a ~360dp phone a `12vw`-driven hero word overruns
 * the content column and bleeds off the right edge. Bound it to a phone-safe
 * cap (≤4rem) so no single word can exceed the column, while keeping the
 * `12vw` feel on wider screens.
 */
export const heroSize = (viewportWidth: number): number =>
  Math.min(Math.max(2.5 * rem, 0.12 * viewportWidth), 4 * rem);

export function heroStyle(fontSize: number): TextStyle {
  return {
    fontFamily: fontFamily.hero,
    fontWeight: '600',
    fontSize,
    lineHeight: 1.02 * fontSize,
    letterSpacing: -0.015 * fontSize,
  };
}

/** Section heading — Geist 900, ~2rem mobile, tracking -0.04em, UPPERCASE. */
export const sectionHeadingSize = 2 * rem;

export function sectionHeadingStyle(fontSize: number = sectionHeadingSize): TextStyle {
  return {
    fontFamily: fontFamily.display,
    fontWeight: '900',
    fontSize,
    lineHeight: 0.9 * fontSize,
    letterSpacing: -0.04 * fontSize,
    textTransform: 'uppercase',
  };
}

/** Card heading — Inter/Geist 900, 1rem–1.25rem, tracking -0.02em, UPPERCASE. */
export function cardHeadingStyle(fontSize: number = 1.25 * rem): TextStyle {
  return {
    fontFamily: fontFamily.body,
    fontWeight: '900',
    fontSize,
    lineHeight: 1.15 * fontSize,
    letterSpacing: -0.02 * fontSize,
    textTransform: 'uppercase',
  };
}

/** Body — Inter 400/500, 0.95rem–1rem, line-height 1.65. */
export function bodyStyle(fontSize: number = rem): TextStyle {
  return {
    fontFamily: fontFamily.body,
    fontWeight: '400',
    fontSize,
    lineHeight: 1.65 * fontSize,
    letterSpacing: 0,
  };
}

/** Lead paragraph — Inter 700, 1.25rem–2.25rem, line-height 1.05, tracking -0.01em. */
export const leadSizeMin = 1.25 * rem;
export const leadSizeMax = 2.25 * rem;

export function leadStyle(fontSize: number = leadSizeMin): TextStyle {
  return {
    fontFamily: fontFamily.body,
    fontWeight: '700',
    fontSize,
    lineHeight: 1.05 * fontSize,
    letterSpacing: -0.01 * fontSize,
  };
}

export const eyebrowSize = 10;
export const eyebrowSizeSmall = 9;

/**
 * Eyebrow / label — JetBrains Mono 700, ~10px, UPPERCASE, tracking 0.18em.
 * The app-design mockups set every label/eyebrow/pill in mono (not Inter); the
 * mono + wide tracking is the signature metadata treatment. Paired with the
 * 34px brand rule in `<Eyebrow>`.
 */
export function eyebrowStyle(
  fontSize: number = eyebrowSize,
  trackingEm: number = 0.18,
): TextStyle {
  return {
    fontFamily: fontFamily.mono,
    fontWeight: '700',
    fontSize,
    lineHeight: 1.2 * fontSize,
    letterSpacing: trackingEm * fontSize,
    textTransform: 'uppercase',
  };
}

/** Pill / badge — JetBrains Mono 700, ~10px, UPPERCASE, tracking 0.06em, radius 999px. */
export function pillStyle(fontSize: number = eyebrowSize): TextStyle {
  return {
    fontFamily: fontFamily.mono,
    fontWeight: '700',
    fontSize,
    lineHeight: 1.2 * fontSize,
    letterSpacing: 0.06 * fontSize,
    textTransform: 'uppercase',
  };
}

/** Code / mono — JetBrains Mono 400/700. */
export function codeStyle(fontSize: number = 0.9 * rem, weight: MonoWeight = 400): TextStyle {
  return {
    fontFamily: fontFamily.mono,
    fontWeight: String(weight) as TextStyle['fontWeight'],
    fontSize,
    lineHeight: 1.5 * fontSize,
    letterSpacing: 0,
  };
}

/**
 * The wordmark is set in type (BRANDING.md, "Logo"): `YACHAQ` in ink + `.AI` in
 * brand, both uppercase with tight tracking.
 */
export function wordmarkStyle(fontSize: number = 1.25 * rem): TextStyle {
  return {
    fontFamily: fontFamily.hero,
    fontWeight: '600',
    fontSize,
    lineHeight: fontSize,
    letterSpacing: 0.01 * fontSize,
    textTransform: 'uppercase',
  };
}

/** The whole scale as plain sizes, for tests and reference. */
export const typeScale = {
  hero: { family: fontFamily.hero, weight: 600, lineHeight: 1.02, tracking: -0.015 },
  sectionHeading: { family: fontFamily.display, weight: 900, size: sectionHeadingSize, tracking: -0.04, uppercase: true },
  cardHeading: { family: fontFamily.body, weight: 900, size: 1.25 * rem, tracking: -0.02, uppercase: true },
  body: { family: fontFamily.body, weight: 400, size: rem, lineHeight: 1.65 },
  lead: { family: fontFamily.body, weight: 700, size: leadSizeMin, lineHeight: 1.05, tracking: -0.01 },
  eyebrow: { family: fontFamily.body, weight: 900, size: eyebrowSize, tracking: 0.5, uppercase: true },
  pill: { family: fontFamily.body, weight: 900, size: eyebrowSize, tracking: 0.12, uppercase: true, radius: 999 },
  code: { family: fontFamily.mono, weight: 400, size: 0.9 * rem },
} as const;
