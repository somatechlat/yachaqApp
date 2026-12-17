import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/**
 * The Yachaq brand mark (Andean staff-bearer). This is the brand logo used
 * wherever a mark is required: wordmark lockup, app bars, chat avatar, welcome.
 *
 * The PNG is recoloured per surface by swapping the asset — three pre-tinted
 * variants (white / ink / brand) so the mark is always crisp and correct on
 * dark, light and brand grounds without runtime tinting artefacts.
 */
export interface YachaqMarkProps {
  /** Rendered box size (width = height). */
  size: number;
  /**
   * Force the white mark (for brand/orange or otherwise dark grounds).
   * When omitted the mark follows the theme: white on dark, ink on light.
   */
  onBrandGround?: boolean;
  /** Force the brand-orange mark (on white/cream grounds where brand is wanted). */
  brand?: boolean;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

const white = require('../../assets/yachaq-mark-white.png');
const ink = require('../../assets/yachaq-mark-ink.png');
const brandMark = require('../../assets/yachaq-mark-brand.png');

export function YachaqMark({
  size,
  onBrandGround = false,
  brand = false,
  style,
  accessibilityLabel = 'Yachaq',
}: YachaqMarkProps) {
  const theme = useTheme();
  let source: ImageSourcePropType;
  if (brand) source = brandMark;
  else if (onBrandGround) source = white;
  else source = theme.scheme === 'dark' ? white : ink;

  return (
    <Image
      source={source}
      accessibilityLabel={accessibilityLabel}
      resizeMode="contain"
      style={[{ width: size, height: size }, style]}
    />
  );
}
