import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from './Text';

export interface NavHeaderProps {
  title: string;
  /** Rendered as a small brand pill under the title (sync state, count…). */
  badge?: string;
  onBack?: () => void;
}

/**
 * Sub-screen header (mockups' appbar): a typographic back affordance + the
 * uppercase screen title. The brand carries no icon set (BRANDING.md), so the
 * back control is a "‹" glyph in a hairline pill — sober and on-brand.
 */
export function NavHeader({ title, badge, onBack }: NavHeaderProps) {
  const theme = useTheme();
  const t = useT();
  return (
    <View style={{ gap: theme.space.gutter * 0.7 }}>
      <Pressable
        onPress={onBack ?? (() => router.back())}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={8}
        style={({ pressed }) => ({
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.space.gutter * 0.4,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <YachaqText role="body" color={theme.colors.brand} weight={700}>
          {'‹'}
        </YachaqText>
        <YachaqText role="eyebrow" tracking={0.2} muted>
          {title}
        </YachaqText>
      </Pressable>
      {badge ? <YachaqText role="code" muted size={theme.rem * 0.72}>{badge}</YachaqText> : null}
    </View>
  );
}
