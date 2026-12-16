import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';
import { YachaqText } from './Text';

export interface ListRowProps {
  icon: IconName;
  title: string;
  subtitle?: string;
  /** Right-hand value text (replaces the chevron when set). */
  value?: string;
  onPress?: () => void;
  /** Show the trailing chevron (default true when `onPress` is set). */
  chevron?: boolean;
  /** Divider under the row (last row in a group omits it). */
  divider?: boolean;
}

/**
 * Settings / list row (mockups' `.row`): a brand-tinted icon tile, a title over
 * a muted subtitle, and a trailing chevron (or value). Rows sit inside a
 * hairline group card and are separated by inset dividers.
 */
export function ListRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  chevron = true,
  divider = true,
}: ListRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={onPress === undefined}
      accessibilityRole={onPress === undefined ? undefined : 'button'}
      accessibilityLabel={title}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1.1,
        paddingHorizontal: theme.rem * 1.15,
        backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      })}
    >
      <IconTile name={icon} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 1.02}>
          {title}
        </YachaqText>
        {subtitle ? (
          <YachaqText role="body" muted size={theme.rem * 0.82} style={{ marginTop: 2 }}>
            {subtitle}
          </YachaqText>
        ) : null}
      </View>
      {value ? (
        <YachaqText role="body" muted size={theme.rem * 0.86}>
          {value}
        </YachaqText>
      ) : null}
      {chevron && onPress !== undefined ? (
        <Icon name="chevron" size={22} color={theme.colors.muted} />
      ) : null}
    </Pressable>
  );
}
