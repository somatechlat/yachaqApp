import type { ReactNode } from 'react';
import { Pressable, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { YachaqText } from './Text';

/**
 * Settings building blocks (mockups: Yachaq-App-Design/settings-*.html).
 *
 * The brand carries no icon set (BRANDING.md), so the row language is purely
 * typographic: an uppercase title, a muted subtitle, and a trailing control —
 * separated by hairlines inside a card. Group headers use the eyebrow rule.
 */

export interface SettingsGroupProps {
  label: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A titled group of rows inside one hairline card. */
export function SettingsGroup({ label, children, style }: SettingsGroupProps) {
  const theme = useTheme();
  return (
    <View style={[{ gap: theme.space.gutter * 0.6 }, style]}>
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {label}
      </YachaqText>
      <View
        style={{
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.card,
          overflow: 'hidden',
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** Hairline between rows (the group card draws the outer border). */
function RowShell({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.space.gutter * 0.75,
          paddingHorizontal: theme.space.gutter * 0.9,
          paddingVertical: theme.space.gutter * 0.8,
          borderBottomWidth: theme.space.hairline,
          borderBottomColor: theme.colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function RowTexts({ title, subtitle }: { title: string; subtitle?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <YachaqText role="card" size={theme.rem * 0.95} weight={600}>
        {title}
      </YachaqText>
      {subtitle ? (
        <YachaqText role="body" size={theme.rem * 0.82} muted>
          {subtitle}
        </YachaqText>
      ) : null}
    </View>
  );
}

export interface SettingsNavRowProps {
  title: string;
  subtitle?: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}

/** Navigable row → a sub-screen. Trailing shows a value and a chevron. */
export function SettingsNavRow({ title, subtitle, value, onPress, danger, last }: SettingsNavRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [{ backgroundColor: pressed ? theme.colors.surfaceAlt : 'transparent' }]}
    >
      <RowShell style={last ? { borderBottomWidth: 0 } : undefined}>
        <RowTexts title={title} subtitle={subtitle} />
        {value ? (
          <YachaqText role="body" size={theme.rem * 0.82} muted>
            {value}
          </YachaqText>
        ) : null}
        <YachaqText role="body" color={danger ? theme.colors.brand : theme.colors.muted}>
          {'›'}
        </YachaqText>
      </RowShell>
    </Pressable>
  );
}

export interface SettingsToggleRowProps {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
}

/** A row with a trailing switch. */
export function SettingsToggleRow({ title, subtitle, value, onValueChange, last }: SettingsToggleRowProps) {
  const theme = useTheme();
  return (
    <RowShell style={last ? { borderBottomWidth: 0 } : undefined}>
      <RowTexts title={title} subtitle={subtitle} />
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.colors.border, true: theme.colors.brand }}
        thumbColor={theme.raw.white}
        ios_backgroundColor={theme.colors.border}
      />
    </RowShell>
  );
}

export interface SettingsValueRowProps {
  title: string;
  value: string;
  mono?: boolean;
  last?: boolean;
}

/** A read-only label / value row (identifiers, fingerprints). */
export function SettingsValueRow({ title, value, mono = false, last }: SettingsValueRowProps) {
  return (
    <RowShell style={last ? { borderBottomWidth: 0 } : undefined}>
      <RowTexts title={title} />
      <YachaqText role={mono ? 'code' : 'body'} size={undefined} muted style={{ flexShrink: 1 }}>
        {value}
      </YachaqText>
    </RowShell>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

export interface SettingsChoiceProps<T extends string> {
  options: ChoiceOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
}

/**
 * Segmented control (mockups' `.segment`): pill container, brand-filled
 * selection. Used for theme, chat-width, detail-level and locale choices.
 */
export function SettingsChoice<T extends string>({ options, selected, onSelect }: SettingsChoiceProps<T>) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.space.gutter * 0.3,
        padding: 4,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.card,
      }}
    >
      {options.map((option) => {
        const on = option.value === selected;
        return (
          <Pressable
            key={option.value}
            onPress={() => onSelect(option.value)}
            accessibilityRole="button"
            style={{
              flex: 1,
              height: theme.rem * 2.6,
              borderRadius: theme.radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? theme.colors.brand : 'transparent',
            }}
          >
            <YachaqText
              role="pill"
              color={on ? theme.colors.onBrand : theme.colors.muted}
              weight={700}
            >
              {option.label}
            </YachaqText>
          </Pressable>
        );
      })}
    </View>
  );
}
