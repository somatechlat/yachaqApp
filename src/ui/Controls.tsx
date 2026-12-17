import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from './Text';

/* ------------------------------------------------------------- segment */

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Pill segmented control (mockups' `.segment` / `.seg`). */
export function Segment<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentProps<T>) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.card,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.pill,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={option.label}
            style={({ pressed }) => ({
              flex: 1,
              height: 40,
              borderRadius: theme.radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? theme.colors.brand : pressed ? theme.colors.brandSoft : 'transparent',
            })}
          >
            <YachaqText
              role="body"
              weight={600}
              size={theme.rem * 0.82}
              color={on ? theme.colors.onBrand : theme.colors.muted}
            >
              {option.label}
            </YachaqText>
          </Pressable>
        );
      })}
    </View>
  );
}

/* --------------------------------------------------------------- toggle */

export interface ToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel: string;
}

/** Track/thumb switch (mockups' `.toggle`). On = brand. */
export function Toggle({ value, onChange, accessibilityLabel }: ToggleProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={{
        width: 50,
        height: 30,
        borderRadius: theme.radius.pill,
        backgroundColor: value ? theme.colors.brand : 'rgba(255,255,255,0.12)',
        justifyContent: 'center',
        paddingHorizontal: 3,
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: theme.colors.onBrand,
          alignSelf: value ? 'flex-end' : 'flex-start',
        }}
      />
    </Pressable>
  );
}

/* ----------------------------------------------------------- code boxes */

export interface CodeBoxesProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
}

/**
 * Discrete code-entry boxes (mockups' `.code-boxes` / `.cb`). A single hidden
 * input drives N boxes so paste and system keyboards work; filled boxes get the
 * brand border.
 */
export function CodeBoxes({ value, onChange, length = 6, autoFocus = true }: CodeBoxesProps) {
  const theme = useTheme();
  const t = useT();
  const [focused, setFocused] = useState(false);
  const digits = value.slice(0, length).split('');

  return (
    <View style={{ position: 'relative' }}>
      <View style={{ flexDirection: 'row', gap: theme.rem * 0.72, justifyContent: 'center' }}>
        {Array.from({ length }).map((_, index) => {
          const filled = digits[index] !== undefined;
          const active = focused && index === digits.length;
          return (
            <View
              key={index}
              style={{
                width: 46,
                height: 56,
                borderRadius: 12,
                borderWidth: theme.space.hairline,
                borderColor: filled || active ? theme.colors.brand : theme.colors.border,
                backgroundColor: theme.colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <YachaqText role="code" weight={700} size={theme.rem * 1.5}>
                {digits[index] ?? ''}
              </YachaqText>
            </View>
          );
        })}
      </View>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        autoFocus={autoFocus}
        maxLength={length}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={t('confirm.code_label')}
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0,
          color: 'transparent',
        }}
      />
    </View>
  );
}
