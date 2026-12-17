import { Pressable, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { YachaqText } from './Text';

/**
 * Shared building blocks the mockups use across screens — one implementation so
 * every screen matches the gallery exactly. Spanish-first (BRANDING.md "Voice").
 */

/* ------------------------------------------------------------------ EmptyState */

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  body?: string;
  /** Optional call-to-action (e.g. "Nueva conversación"). */
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

/** Centered icon + title + muted body (+ optional action) — the gallery's empty views. */
export function EmptyState({ icon, title, body, action, style }: EmptyStateProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.rem * 0.6,
          paddingVertical: theme.space.gutter * 1.5,
          paddingHorizontal: theme.space.gutter,
        },
        style,
      ]}
    >
      <View
        style={{
          width: theme.rem * 3.6,
          height: theme.rem * 3.6,
          borderRadius: theme.radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.brandSoft,
        }}
      >
        <Icon name={icon} size={theme.rem * 1.7} color={theme.colors.strong} />
      </View>
      <YachaqText role="card" style={{ textAlign: 'center' }}>
        {title}
      </YachaqText>
      {body ? (
        <YachaqText role="body" muted style={{ textAlign: 'center', maxWidth: theme.rem * 18 }}>
          {body}
        </YachaqText>
      ) : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          style={{
            marginTop: theme.rem * 0.3,
            paddingHorizontal: theme.rem * 1.1,
            height: theme.rem * 2.3,
            borderRadius: theme.radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.strong,
          }}
        >
          <YachaqText role="pill" style={{ color: theme.colors.onBrand }}>
            {action.label}
          </YachaqText>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ SearchBar */

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}

/** Rounded search input with a leading glyph — the gallery's `.search` field. */
export function SearchBar({ value, onChangeText, placeholder, style }: SearchBarProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.5,
          height: theme.rem * 2.8,
          paddingHorizontal: theme.rem * 0.9,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.input,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
        },
        style,
      ]}
    >
      <Icon name="search" size={theme.rem * 1.1} color={theme.colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          flex: 1,
          color: theme.colors.text,
          paddingVertical: 0,
          fontSize: theme.rem * 0.95,
        }}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ MetricTile */

export interface MetricTileProps {
  icon?: IconName;
  label: string;
  value: string;
  style?: StyleProp<ViewStyle>;
}

/** Compact label/value metric — the gallery's model/context tiles ("OpenAI · 400K"). */
export function MetricTile({ icon, label, value, style }: MetricTileProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flex: 1,
          minWidth: theme.rem * 7,
          gap: theme.rem * 0.25,
          padding: theme.rem * 0.8,
          borderRadius: theme.rem * 0.7,
          backgroundColor: theme.colors.card,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.35 }}>
        {icon ? <Icon name={icon} size={theme.rem * 0.85} color={theme.colors.muted} /> : null}
        <YachaqText role="label" muted>
          {label}
        </YachaqText>
      </View>
      <YachaqText role="card" numberOfLines={1}>
        {value}
      </YachaqText>
    </View>
  );
}
