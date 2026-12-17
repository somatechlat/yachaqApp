import type { ReactNode } from 'react';
import { TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import type { ConnectionTestResult } from '@/api/integrations';
import { useLocaleStore, useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Card, Pill, YachaqText } from '@/ui';

/**
 * Shared building blocks for the Canales cards. All copy is real: status text
 * is derived from real API state only, and connection-test rows are printed
 * exactly as the agent reports them.
 */

export type StatusTone = 'connected' | 'off' | 'attention';

/* ------------------------------------------------------------- status pill */

export function StatusPill({ tone, label }: { tone: StatusTone; label: string }) {
  return <Pill label={label} variant={tone === 'connected' ? 'brand' : 'outline'} />;
}

/* ------------------------------------------------------------- card header */

export function ChannelCardHeader({
  icon,
  title,
  subtitle,
  status,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  status: { tone: StatusTone; label: string };
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.rem * 0.85 }}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <YachaqText role="card" weight={700}>
          {title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {subtitle}
        </YachaqText>
      </View>
      <StatusPill tone={status.tone} label={status.label} />
    </View>
  );
}

/* ------------------------------------------------------------- test results */

/** Real connection-test rows, verbatim from the agent (never paraphrased). */
export function TestResultView({ result }: { result: ConnectionTestResult }) {
  const theme = useTheme();
  return (
    <Card inset style={{ gap: theme.rem * 0.45 }}>
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {'Resultado de la prueba'}
      </YachaqText>
      {result.rows.map((row, index) => (
        <View key={`${row.test}-${index}`} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.5 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 0.88}>
              {row.test}
            </YachaqText>
            <YachaqText role="pill" color={row.ok ? theme.colors.strong : theme.colors.brand}>
              {row.ok ? 'OK' : 'FALLÓ'}
            </YachaqText>
          </View>
          <YachaqText role="code" muted size={theme.rem * 0.72}>
            {row.message}
          </YachaqText>
        </View>
      ))}
    </Card>
  );
}

/** Localized API failure + the log-only detail (mirrors VoiceScreen). */
export function FailureView({ failure }: { failure: ApiFailure }) {
  const theme = useTheme();
  const locale = useLocaleStore((state) => state.locale);
  return (
    <Card inset style={{ gap: theme.rem * 0.35 }}>
      <YachaqText role="card" accent>
        {localizeApiFailure(failure, locale)}
      </YachaqText>
      <YachaqText role="code" muted size={theme.rem * 0.7}>
        {describeApiFailure(failure)}
      </YachaqText>
    </Card>
  );
}

/* ------------------------------------------------------------- text fields */

export interface LabeledInputProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  /** Credential fields (bot token, mailbox password). */
  secure?: boolean;
  mono?: boolean;
  keyboardType?: 'default' | 'number-pad' | 'email-address' | 'url';
  autoCapitalize?: 'none' | 'sentences';
  style?: StyleProp<ViewStyle>;
}

export function LabeledInput({
  label,
  value,
  onChangeText,
  placeholder,
  secure = false,
  mono = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  style,
}: LabeledInputProps) {
  const theme = useTheme();
  return (
    <View style={[{ gap: theme.rem * 0.35 }, style]}>
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {label}
      </YachaqText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.muted}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        accessibilityLabel={label}
        style={{
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          paddingHorizontal: theme.space.gutter * 0.8,
          height: theme.rem * 3,
          color: theme.colors.text,
          fontFamily: mono ? theme.fonts.mono : theme.fonts.body,
          fontSize: theme.rem * 0.88,
          backgroundColor: theme.colors.card,
        }}
      />
    </View>
  );
}

/** Comma-separated list ↔ `string[]` (real list fields: allowed numbers/users). */
export function CommaListInput({
  label,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  value: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  hint?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.rem * 0.35 }}>
      <LabeledInput
        label={label}
        value={value.join(', ')}
        onChangeText={(text) =>
          onChange(
            text
              .split(',')
              .map((item) => item.trim())
              .filter((item) => item !== ''),
          )
        }
        placeholder={placeholder}
        mono
        autoCapitalize="none"
      />
      {hint ? (
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {hint}
        </YachaqText>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------- misc */

/** Small inline "saved / saving" status line (real action outcomes). */
export function ActionNote({ text, accent = false }: { text: string; accent?: boolean }) {
  const theme = useTheme();
  return (
    <YachaqText role="code" muted={!accent} accent={accent} size={theme.rem * 0.78}>
      {text}
    </YachaqText>
  );
}

/** The shared loading spinner block used by the screen. */
export function LoadingBlock() {
  const theme = useTheme();
  const t = useT();
  return (
    <View style={{ paddingVertical: theme.space.gutter * 2, alignItems: 'center', gap: theme.space.gutter * 0.6 }}>
      <YachaqText role="body" muted>
        {t('common.loading')}
      </YachaqText>
    </View>
  );
}
