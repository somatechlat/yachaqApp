import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  /** Set `false` for fixed-height content (camera preview, modals). */
  scroll?: boolean;
  /** Content container style (inside the max-width constraint). */
  contentStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /**
   * Keep the content's bottom edge clear of the system nav bar / home
   * indicator (the default — nothing may bleed under the device's menu bar).
   * Pass `false` only when the screen owns that clearance itself (the chat
   * composer, the welcome footer) or sits above the app's tab bar.
   */
  bottomInset?: boolean;
}

/**
 * App screen scaffold: safe-area view on the theme background, with the
 * content column capped at `maxContentWidth` (BRANDING.md: 1440px) and centred
 * so the desktop shell reads like yachaq.ai. The bottom edge always clears the
 * system bars unless `bottomInset` is explicitly waived.
 */
export function Screen({
  children,
  scroll = true,
  contentStyle,
  style,
  bottomInset = true,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = bottomInset ? insets.bottom : 0;

  const inner = (
    <View
      style={[
        {
          width: '100%',
          maxWidth: theme.maxContentWidth,
          alignSelf: 'center',
          flexGrow: 1,
          paddingBottom: scroll ? 0 : bottomPad,
        },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}
    >
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomPad }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}
