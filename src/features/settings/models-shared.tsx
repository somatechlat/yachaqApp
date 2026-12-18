/**
 * Shared primitives for the Models screen: message helpers (`msgKey`,
 * `fill`, `formatTokens`), the status/model chips (design `.chip` /
 * `.mchip`), and the real provider data the agent reports (`buildProviders`
 * — chat + embedding providers de-duplicated by id, with real key coverage
 * and presets). Pure data shaping + small UI atoms — no store access.
 * Split out of `models-parts.tsx` (`docs/code/features-settings.md`) under
 * the 650-line rule.
 */
import { View } from 'react-native';

import type { ModelConfigSnapshot, ModelSlot } from '@/api/model-config';
import type { MessageKey } from '@/i18n/messages';
import { useTheme } from '@/theme';
import { YachaqText } from '@/ui';

/** Green "ok" pair from the approved design (`--ok:#22B46E`, `.chip.ok`). */
const OK_INK = '#22B46E';
const OK_FILL = 'rgba(34,180,110,0.15)';

/**
 * Keys in `src/i18n/_pending/providers.json` are merged into `messages.ts` by
 * the i18n pipeline; until the merge they are outside `MessageKey`. This keeps
 * the call sites type-clean while still going through the single `t` entry
 * point.
 */
export function msgKey(key: string): MessageKey {
  return key as MessageKey;
}

/** `{n}`-style interpolation for the few plural/count messages. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

/** Format a token count like `128000` → `128k`; `null` → `—`. */
export function formatTokens(n: number | null): string {
  if (n === null || !Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1000) {
    const k = n / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(n);
}

/* --------------------------------------------------------------- chips */

type ChipTone = 'ok' | 'gray' | 'brand';

/** Status chip (design `.chip`): Inter 600, sentence case, radius 999px. */
export function Chip({ label, tone }: { label: string; tone: ChipTone }) {
  const theme = useTheme();
  const palette: Record<ChipTone, { bg: string; ink: string }> = {
    ok: { bg: OK_FILL, ink: OK_INK },
    gray: { bg: theme.colors.input, ink: theme.colors.muted },
    brand: { bg: theme.colors.chip, ink: theme.colors.brand },
  };
  const { bg, ink } = palette[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: bg,
        borderRadius: theme.radius.pill,
        paddingVertical: theme.rem * 0.32,
        paddingHorizontal: theme.rem * 0.7,
      }}
    >
      <YachaqText role="body" weight={600} size={theme.rem * 0.72} color={ink}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Model chip (design `.mchip`): mono, brand-tinted. */
export function MonoChip({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: theme.colors.chip,
        borderRadius: theme.radius.pill,
        paddingVertical: theme.rem * 0.12,
        paddingHorizontal: theme.rem * 0.5,
      }}
    >
      <YachaqText role="code" size={theme.rem * 0.62} color={theme.colors.brand} letterSpacing={0.04 * theme.rem * 0.62}>
        {label}
      </YachaqText>
    </View>
  );
}

/* --------------------------------------------------------------- providers data */

/** A real model the agent reports for a provider (active config + presets). */
export interface ProviderModelInfo {
  name: string;
  /** Real context window when the agent reports one (chat slots only). */
  ctxLength: number | null;
  /** True when this is the active chat model. */
  active: boolean;
}

export interface ProviderInfo {
  id: string;
  /** Real provider label from the agent — never a raw id. */
  label: string;
  /** Real `api_keys` status: a key is stored on the agent. */
  keyPresent: boolean;
  models: ProviderModelInfo[];
}

/** Human label for a provider id, or `null` when the agent reports none. */
export function labelFor(snapshot: ModelConfigSnapshot, providerId: string): string | null {
  if (providerId === '') return null;
  const row = [...snapshot.chatProviders, ...snapshot.embeddingProviders].find(
    (p) => p.value === providerId,
  );
  return row ? row.label : null;
}

/** Real model names the agent reports for a provider (active config + presets). */
export function providerModels(snapshot: ModelConfigSnapshot, providerId: string): ProviderModelInfo[] {
  const found = new Map<string, ProviderModelInfo>();
  const add = (slot: ModelSlot | null, chat: boolean, active: boolean) => {
    if (slot === null || slot.provider !== providerId || slot.name === '') return;
    const prev = found.get(slot.name);
    found.set(slot.name, {
      name: slot.name,
      ctxLength: (chat ? slot.ctxLength : null) ?? prev?.ctxLength ?? null,
      active: active || (prev?.active ?? false),
    });
  };
  add(snapshot.chat, true, true);
  add(snapshot.vision, false, false);
  add(snapshot.utility, false, false);
  add(snapshot.embedding, false, false);
  for (const preset of snapshot.presets) {
    add(preset.chat, true, false);
    add(preset.vision, false, false);
    add(preset.utility, false, false);
    add(preset.embedding, false, false);
  }
  return [...found.values()];
}

/** Union of chat + embedding providers, de-duplicated by id, with real status. */
export function buildProviders(snapshot: ModelConfigSnapshot): ProviderInfo[] {
  const rows = new Map<string, string>();
  for (const p of [...snapshot.chatProviders, ...snapshot.embeddingProviders]) {
    if (!rows.has(p.value)) rows.set(p.value, p.label);
  }
  return [...rows.entries()].map(([id, label]) => ({
    id,
    label,
    keyPresent: snapshot.apiKeyStatus[id] === true,
    models: providerModels(snapshot, id),
  }));
}
