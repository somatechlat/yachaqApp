import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_900Black,
} from '@expo-google-fonts/inter';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
  PlayfairDisplay_800ExtraBold,
} from '@expo-google-fonts/playfair-display';
import type { FontFamilyDefinition, FontSource } from 'expo-font';
import { Platform } from 'react-native';

/**
 * Font wiring per BRANDING.md, "Type":
 *
 * - Inter + JetBrains Mono come from Google Fonts (`@expo-google-fonts/*`).
 * - Geist is the display family. BRANDING.md pins the woff2 files served from
 *   jsdelivr. Two practical corrections were required and are documented in
 *   README.md:
 *   1. The URL printed in BRANDING.md (`npm/geist-font@1.0.1/…`) 404s — that npm
 *      version does not exist. The same three files (Geist-Regular/Bold/Black
 *      .woff2) live in the `geist` npm package, verified live at the pinned
 *      version used below.
 *   2. WOFF2 is a web-only container: CoreText (iOS) and android.graphics (both
 *      via `expo-font`) register SFNT fonts only. So web loads the woff2 from
 *   jsdelivr directly (exactly the site's @font-face block), while native loads
 *   those same files converted losslessly to TTF (fonttools) from
 *   `assets/fonts/`. Same outlines, same weights, real on every platform.
 */

const GEIST_WOFF2_BASE = 'https://cdn.jsdelivr.net/npm/geist@1.10.0/dist/fonts/geist-sans';

const geistSource = (weight: 400 | 700 | 900): FontSource => {
  const file = weight === 400 ? 'Geist-Regular' : weight === 700 ? 'Geist-Bold' : 'Geist-Black';
  if (Platform.OS === 'web') {
    return `${GEIST_WOFF2_BASE}/${file}.woff2`;
  }
  switch (weight) {
    case 400:
      return require('../../assets/fonts/Geist-Regular.ttf');
    case 700:
      return require('../../assets/fonts/Geist-Bold.ttf');
    case 900:
      return require('../../assets/fonts/Geist-Black.ttf');
  }
};

/**
 * One call declares every face of a family (expo-font multi-face API), so
 * `fontWeight` selects the face — the same behaviour as the site's
 * `@font-face` blocks with `font-weight`.
 */
export const yachaqFontFamilies: FontFamilyDefinition[] = [
  {
    fontFamily: 'Geist',
    fontDefinitions: [
      { path: geistSource(400), weight: 400 },
      { path: geistSource(700), weight: 700 },
      { path: geistSource(900), weight: 900 },
    ],
  },
  {
    fontFamily: 'Inter',
    fontDefinitions: [
      { path: Inter_400Regular, weight: 400 },
      { path: Inter_500Medium, weight: 500 },
      { path: Inter_600SemiBold, weight: 600 },
      { path: Inter_700Bold, weight: 700 },
      { path: Inter_900Black, weight: 900 },
    ],
  },
  {
    fontFamily: 'JetBrains Mono',
    fontDefinitions: [
      { path: JetBrainsMono_400Regular, weight: 400 },
      { path: JetBrainsMono_700Bold, weight: 700 },
    ],
  },
  {
    fontFamily: 'Playfair Display',
    fontDefinitions: [
      { path: PlayfairDisplay_400Regular, weight: 400 },
      { path: PlayfairDisplay_600SemiBold, weight: 600 },
      { path: PlayfairDisplay_700Bold, weight: 700 },
      { path: PlayfairDisplay_800ExtraBold, weight: 800 },
    ],
  },
];
