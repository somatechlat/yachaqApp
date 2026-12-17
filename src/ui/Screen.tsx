import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  /** Set `false` for fixed-height content (camera preview, modals). */
  scroll?: boolean;
  /** Content container style (inside the max-width constraint). */
  contentStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}

/**
 * App screen scaffold: safe-area view on the theme background, with the
 * content column capped at `maxContentWidth` (BRANDING.md: 1440px) and centred
 * so the desktop shell reads like yachaq.ai.
 */
export function Screen({ children, scroll = true, contentStyle, style }: ScreenProps) {
  const theme = useTheme();

  const inner = (
    <View
      style={[
        {
          width: '100%',
          maxWidth: theme.maxContentWidth,
          alignSelf: 'center',
          flexGrow: 1,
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
          contentContainerStyle={{ flexGrow: 1 }}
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
