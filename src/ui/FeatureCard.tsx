import { View } from 'react-native';

import { useTheme } from '@/theme';
import { IconTile } from './IconTile';
import { YachaqText } from './Text';
import type { IconName } from './Icon';

export interface FeatureCardProps {
  icon: IconName;
  title: string;
  body: string;
}

/**
 * Feature card (mockups' `.grid2 .card`): a brand-tinted icon tile over an
 * uppercase card heading and a muted body line. Two of these sit side-by-side on
 * the welcome screen.
 */
export function FeatureCard({ icon, title, body }: FeatureCardProps) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.card,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        padding: theme.rem * 1.05,
      }}
    >
      <IconTile name={icon} size={34} />
      <YachaqText role="card" size={theme.rem * 0.98} style={{ marginTop: theme.rem * 0.7 }}>
        {title}
      </YachaqText>
      <YachaqText role="body" muted size={theme.rem * 0.84} style={{ marginTop: theme.rem * 0.35 }}>
        {body}
      </YachaqText>
    </View>
  );
}
