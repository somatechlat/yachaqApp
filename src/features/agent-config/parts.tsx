import type { ReactNode } from 'react';
import { View } from 'react-native';

import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useLocaleStore } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from '@/ui';
import type { SectionSave } from '@/state/agent-config-store';

/**
 * Shared presentation atoms for the "Configuración del agente" sections —
 * kept local to this feature so `src/ui/*` stays untouched.
 */

/** Mono section heading (the gallery's `.sect-lbl`). */
export function SectionTitle({ children, top = true }: { children: string; top?: boolean }) {
  const theme = useTheme();
  return (
    <YachaqText
      role="eyebrow"
      tracking={0.2}
      muted
      style={{ marginTop: top ? theme.space.gutter * 1.5 : 0 }}
    >
      {children}
    </YachaqText>
  );
}

/** Localized API failure text (never the raw server message). */
export function FailureText({ failure, prefix }: { failure: ApiFailure; prefix?: string }) {
  const theme = useTheme();
  const locale = useLocaleStore((state) => state.locale);
  return (
    <YachaqText role="body" muted size={theme.rem * 0.82} style={{ marginTop: theme.space.gutter * 0.4 }}>
      {`${prefix ? `${prefix} ` : ''}${localizeApiFailure(failure, locale)}`}
    </YachaqText>
  );
}

/** Save outcome line: idle → nothing, saved → confirmation, error → failure. */
export function SaveStatusLine({ save, savedLabel }: { save: SectionSave; savedLabel: string }) {
  const theme = useTheme();
  if (save.phase === 'idle' || save.phase === 'saving') return null;
  return (
    <View style={{ marginTop: theme.space.gutter * 0.4 }}>
      {save.phase === 'saved' ? (
        <YachaqText role="body" accent weight={600} size={theme.rem * 0.82}>
          {savedLabel}
        </YachaqText>
      ) : save.failure !== null ? (
        <FailureText failure={save.failure} />
      ) : null}
    </View>
  );
}

/** Compact card body row: a muted key beside its real value. */
export function MetaLine({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.gutter * 0.4 }}>
      <YachaqText role="label" muted size={theme.rem * 0.72}>
        {label}
      </YachaqText>
      <YachaqText
        role={mono ? 'code' : 'body'}
        size={mono ? theme.rem * 0.72 : theme.rem * 0.82}
        style={{ flexShrink: 1 }}
      >
        {value}
      </YachaqText>
    </View>
  );
}

export function SectionBody({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={{ marginTop: theme.space.gutter * 0.7, gap: theme.space.gutter * 0.7 }}>{children}</View>;
}
