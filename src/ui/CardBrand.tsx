import { useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { motion, useTheme } from '@/theme';
import { CardBrandContext } from './CardBrandContext';

export interface CardBrandProps {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  /** Plan cards use the larger 1.25rem radius (BRANDING.md, "Shape and space"). */
  plan?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The brand's signature card (BRANDING.md, "Cards"): hairline border; on
 * hover/press the fill becomes `brand` and all inner text turns `#fff`, over
 * 0.3s ease. Text anywhere under `<CardBrand>` participates automatically via
 * `<YachaqText>`.
 */
export function CardBrand({
  children,
  onPress,
  onLongPress,
  disabled = false,
  plan = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: CardBrandProps) {
  const theme = useTheme();
  // Lazy useState initializer (not useRef) so the Animated.Value is created once
  // without reading a ref during render — StrictMode-safe and lint-clean.
  const [progress] = useState(() => new Animated.Value(0));

  const animateTo = (value: number) => {
    Animated.timing(progress, {
      toValue: value,
      duration: motion.card,
      easing: Easing.bezier(motion.ease[0], motion.ease[1], motion.ease[2], motion.ease[3]),
      useNativeDriver: false, // colour interpolation
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || (onPress === undefined && onLongPress === undefined)}
      onPressIn={() => animateTo(1)}
      onPressOut={() => animateTo(0)}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
    >
      <Animated.View
        style={[
          {
            borderRadius: plan ? theme.radius.planCard : theme.radius.card,
            borderWidth: theme.space.hairline,
            padding: theme.space.gutter,
            backgroundColor: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [theme.colors.card, theme.colors.cardPressed],
            }),
            borderColor: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [theme.colors.border, theme.colors.borderPressed],
            }),
          },
          style,
        ]}
      >
        <CardBrandContext.Provider value={{ progress }}>
          {children}
        </CardBrandContext.Provider>
      </Animated.View>
    </Pressable>
  );
}
