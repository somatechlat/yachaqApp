import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { YachaqText } from './Text';

export interface IconBtnProps {
  name: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/** Circular hairline icon button (mockups' `.icon-btn`). */
export function IconBtn({ name, onPress, accessibilityLabel, color, style }: IconBtnProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [
        {
          width: 38,
          height: 38,
          borderRadius: theme.radius.pill,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.card,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      <Icon name={name} size={20} color={color ?? theme.colors.text} />
    </Pressable>
  );
}

export interface AppBarProps {
  /** Left slot — an `IconBtn`, the wordmark, or nothing. */
  left?: ReactNode;
  /** Centred uppercase screen title (Geist 900). */
  title?: string;
  /** Right slot — one or more `IconBtn`s. */
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Top app bar (mockups' `.appbar`): a left affordance, a centred uppercase
 * display title, and right-hand actions. With equal-width side slots the title
 * sits centred.
 */
export function AppBar({ left, title, right, style }: AppBarProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.rem,
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.rem * 0.4,
          paddingBottom: theme.rem * 1.1,
        },
        style,
      ]}
    >
      <View style={{ minWidth: 38, alignItems: 'flex-start' }}>{left}</View>
      {title ? (
        <YachaqText
          role="section"
          size={theme.rem * 1.35}
          numberOfLines={1}
          style={{ flexShrink: 1, textAlign: 'center' }}
        >
          {title}
        </YachaqText>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={{ minWidth: 38, flexDirection: 'row', justifyContent: 'flex-end', gap: theme.rem * 0.6 }}>
        {right}
      </View>
    </View>
  );
}
