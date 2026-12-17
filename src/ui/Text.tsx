import { useContext, type ReactNode } from 'react';
import {
  Animated,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import {
  bodyStyle,
  cardHeadingStyle,
  codeStyle,
  eyebrowStyle,
  heroStyle,
  leadStyle,
  pillStyle,
  rem,
  sectionHeadingStyle,
  useTheme,
  wordmarkStyle,
} from '@/theme';
import { CardBrandContext } from './CardBrandContext';
import { YachaqMark } from './YachaqMark';

export type TextRole =
  | 'display'
  | 'section'
  | 'card'
  | 'body'
  | 'lead'
  | 'eyebrow'
  | 'pill'
  | 'code'
  | 'label';

export interface YachaqTextProps extends Omit<TextProps, 'style' | 'role'> {
  /** Which rung of the type scale to render (default `body`). */
  role?: TextRole;
  /** Secondary text colour. */
  muted?: boolean;
  /** Accent the text in brand. */
  accent?: boolean;
  /** Explicit colour override (wins over `muted` / `accent`). */
  color?: string;
  /** Font size override (some roles scale, e.g. hero). */
  size?: number;
  /** Letter-spacing override in px. */
  letterSpacing?: number;
  /** Eyebrow tracking in `em` (0.2–0.5 per BRANDING.md). */
  tracking?: number;
  /** Body weight override (Inter 400/500/600/700/900). */
  weight?: 400 | 500 | 600 | 700 | 900;
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
}

/**
 * The single typographic primitive. Every text in the app goes through it so
 * the YACHAQ scale is applied in exactly one place — and so text inside a
 * pressed `<CardBrand>` turns white automatically.
 */
export function YachaqText({
  role = 'body',
  muted = false,
  accent = false,
  color,
  size,
  letterSpacing,
  tracking,
  weight,
  style,
  ...rest
}: YachaqTextProps) {
  const theme = useTheme();
  const card = useContext(CardBrandContext);

  const base = roleStyle(role, size, tracking, weight);
  const baseColor = color ?? (accent ? theme.colors.brand : muted ? theme.colors.muted : theme.colors.text);

  const animatedColour =
    card !== null
      ? card.progress.interpolate({
          inputRange: [0, 1],
          outputRange: [baseColor, theme.colors.onCardPressed],
        })
      : undefined;

  const textStyle: TextStyle = {
    ...base,
    ...(letterSpacing !== undefined ? { letterSpacing } : null),
  };

  if (animatedColour !== undefined) {
    return (
      <Animated.Text
        {...rest}
        style={[textStyle, { color: animatedColour }, style]}
      />
    );
  }
  return <Text {...rest} style={[textStyle, { color: baseColor }, style]} />;
}

function roleStyle(
  role: TextRole,
  size: number | undefined,
  tracking: number | undefined,
  weight: 400 | 500 | 600 | 700 | 900 | undefined,
): TextStyle {
  switch (role) {
    case 'display':
      // Hero display; callers pass the clamped size (see `HeroText`).
      return heroStyle(size ?? 3 * rem);
    case 'section':
      return sectionHeadingStyle(size);
    case 'card':
      return { ...cardHeadingStyle(size), ...(weight ? { fontWeight: String(weight) as TextStyle['fontWeight'] } : null) };
    case 'lead':
      return leadStyle(size);
    case 'eyebrow':
      return eyebrowStyle(size, tracking ?? 0.5);
    case 'pill':
      return pillStyle(size);
    case 'code':
      return codeStyle(size, weight === 700 ? 700 : 400);
    case 'label':
      return {
        ...bodyStyle(size),
        ...(weight ? { fontWeight: String(weight) as TextStyle['fontWeight'] } : { fontWeight: '500' as TextStyle['fontWeight'] }),
      };
    case 'body':
    default:
      return {
        ...bodyStyle(size),
        ...(weight ? { fontWeight: String(weight) as TextStyle['fontWeight'] } : null),
      };
  }
}

export interface WordmarkProps {
  size?: number;
  /** On a brand-coloured ground (hero): `YACHAQ` white, `.AI` ink, mark white. */
  onBrandGround?: boolean;
  /** Hide the leading brand mark (when the mark is shown separately). */
  hideMark?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * The brand lockup (BRANDING.md, "Logo"): the brand mark + `YACHAQ` in ink +
 * `.AI` in brand. The mark is the Yachaq logo — it leads the wordmark wherever a
 * brand mark is required. The product name in prose is "Yachaq".
 */
export function Wordmark({
  size,
  onBrandGround = false,
  hideMark = false,
  style,
}: WordmarkProps) {
  const theme = useTheme();
  const fontSize = size ?? 1.25 * theme.rem;
  const main = onBrandGround ? theme.colors.heroText : theme.colors.text;
  const accent = onBrandGround ? theme.raw.ink : theme.colors.brand;
  return (
    <View
      accessibilityLabel="Yachaq"
      style={[{ flexDirection: 'row', alignItems: 'center', gap: fontSize * 0.5 }, style]}
    >
      {!hideMark ? (
        <YachaqMark size={fontSize * 1.18} onBrandGround={onBrandGround} />
      ) : null}
      <Text
        style={[wordmarkStyle(fontSize), { color: main }]}
        allowFontScaling={false}
      >
        YACHAQ
        <Text style={[wordmarkStyle(fontSize), { color: accent }]}>.AI</Text>
      </Text>
    </View>
  );
}
