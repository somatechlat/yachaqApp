import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

export type ButtonVariant = 'primary' | 'onHero' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The pill CTA (`.yq-plans-cta` on yachaq.ai): Inter 900, uppercase, tracking
 * 0.08em, radius 999px, `0.95rem 1.25rem` padding. The press state flips to the
 * ink/white pair the site uses on hover.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  accessibilityHint,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const [pressed, setPressed] = useState(false);

  const interactive = !disabled && !busy;

  let background: string;
  let colour: string;
  let border: ViewStyle;
  if (variant === 'primary') {
    background = pressed ? theme.raw.ink : theme.colors.brand;
    colour = theme.colors.onBrand;
    border = {};
  } else if (variant === 'onHero') {
    background = pressed ? theme.raw.ink : theme.colors.onBrand;
    colour = pressed ? theme.colors.onBrand : theme.colors.brand;
    border = {};
  } else {
    background = pressed ? theme.colors.brand : 'transparent';
    colour = pressed ? theme.colors.onBrand : theme.colors.text;
    border = {
      borderWidth: theme.space.hairline,
      borderColor: pressed ? theme.colors.brand : theme.colors.border,
    };
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={!interactive}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !interactive, busy }}
      style={[{ alignSelf: 'flex-start' }, style]}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.rem * 0.5,
          backgroundColor: background,
          borderRadius: theme.radius.pill,
          height: 52,
          paddingHorizontal: 1.5 * theme.rem,
          opacity: interactive ? 1 : 0.5,
          ...border,
        }}
      >
        {busy ? (
          <ActivityIndicator color={colour} size="small" />
        ) : (
          <YachaqText role="body" weight={700} size={theme.rem * 1.08} color={colour}>
            {label}
          </YachaqText>
        )}
      </View>
    </Pressable>
  );
}
