import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

export interface FieldProps {
  /** Short uppercase label (eyebrow style). */
  label: string;
  /** The value — set in mono for ids, fingerprints and key material. */
  value: string;
  mono?: boolean;
  align?: 'start' | 'end';
  style?: StyleProp<ViewStyle>;
}

/**
 * Label / value row used by the session and device panels. The label follows
 * the eyebrow scale; values that are identifiers or key material go in
 * JetBrains Mono (BRANDING.md, "Type": code / mono).
 */
export function Field({ label, value, mono = false, align = 'start', style }: FieldProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: align === 'end' ? 'flex-end' : 'flex-start',
          gap: theme.space.gutter * 0.5,
          paddingVertical: theme.space.gutter * 0.35,
        },
        style,
      ]}
    >
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {label}
      </YachaqText>
      <YachaqText role={mono ? 'code' : 'body'} style={{ flexShrink: 1 }}>
        {value}
      </YachaqText>
    </View>
  );
}
