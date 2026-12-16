import { createContext } from 'react';
import type { Animated } from 'react-native';

/**
 * Shared state between a `<CardBrand>` and the text rendered inside it.
 *
 * `progress` is 0 at rest and 1 while pressed; text interpolates its colour to
 * white across the same 0.3s fill (BRANDING.md, "Cards: hairline border,
 * hover/press fill brand with all inner text turning #fff").
 */
export interface CardBrandContextValue {
  progress: Animated.Value;
}

export const CardBrandContext = createContext<CardBrandContextValue | null>(null);
