import type { ReactNode } from 'react';
import { Pressable, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Eyebrow } from './Eyebrow';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';
import { YachaqText } from './Text';

/**
 * Settings building blocks (mockups: Yachaq-App-Design/settings-*.html).
 *
 * Rows lead with a brand-tinted icon tile, then an uppercase title over a muted
 * subtitle, with a trailing value / chevron — separated by hairlines inside a
 * card. Group headers use the mono eyebrow with its brand rule.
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
    <View style={[{ gap: theme.space.gutter * 0.55 }, style]}>
      <Eyebrow label={label} />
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
      <YachaqText role="body" size={theme.rem * 0.96} weight={600}>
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
  icon?: IconName;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}

/** Navigable row → a sub-screen. Leading icon tile, trailing value and chevron. */
export function SettingsNavRow({ title, subtitle, value, icon, onPress, danger, last }: SettingsNavRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [{ backgroundColor: pressed ? theme.colors.brandSoft : 'transparent' }]}
    >
      <RowShell style={last ? { borderBottomWidth: 0 } : undefined}>
        {icon ? <IconTile name={icon} size={38} /> : null}
        <RowTexts title={title} subtitle={subtitle} />
        {value ? (
          <YachaqText role="body" size={theme.rem * 0.82} muted>
            {value}
          </YachaqText>
        ) : null}
        <ChevronIcon danger={danger} />
      </RowShell>
    </Pressable>
  );
}

function ChevronIcon({ danger }: { danger?: boolean }) {
  const theme = useTheme();
  return <Icon name="chevron" size={22} color={danger ? theme.colors.brand : theme.colors.muted} />;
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
