import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useThemePreferenceStore, type ThemePreference } from '@/state/theme-store';
import { paletteFor, type ColorScheme, type Palette } from './palette';
import {
  fontFamily as fontFamilies,
  maxContentWidth,
  motion,
  radius,
  rem,
  space,
  brand,
  ink,
  white,
} from './tokens';

export interface YachaqTheme {
  readonly scheme: ColorScheme;
  readonly colors: Palette;
  /** Manual override of the system scheme. */
  readonly preference: ThemePreference;
  readonly setPreference: (preference: ThemePreference) => void;
  readonly fonts: typeof fontFamilies;
  readonly rem: number;
  readonly radius: typeof radius;
  readonly space: typeof space;
  readonly motion: typeof motion;
  readonly maxContentWidth: number;
  readonly raw: {
    readonly brand: string;
    readonly ink: string;
    readonly white: string;
  };
}

const ThemeContext = createContext<YachaqTheme | null>(null);

export interface YachaqThemeProviderProps {
  children: ReactNode;
}

/**
 * Honours the system colour scheme with a manual override (persisted), and
 * exposes the full YACHAQ token set through `useTheme()`.
 */
export function YachaqThemeProvider({ children }: YachaqThemeProviderProps): ReactNode {
  const systemScheme = useColorScheme();
  const preference = useThemePreferenceStore((state) => state.preference);
  const setPreference = useThemePreferenceStore((state) => state.setPreference);

  const scheme: ColorScheme =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const theme = useMemo<YachaqTheme>(
    () => ({
      scheme,
      colors: paletteFor(scheme),
      preference,
      setPreference,
      fonts: fontFamilies,
      rem,
      radius,
      space,
      motion,
      maxContentWidth,
      raw: { brand, ink, white },
    }),
    [scheme, preference, setPreference],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): YachaqTheme {
  const theme = useContext(ThemeContext);
  if (theme === null) {
    throw new Error('useTheme() must be used inside <YachaqThemeProvider>');
  }
  return theme;
}
