import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import {
  slotTemperature,
  type ModelConfigSnapshot,
  type ModelPreset,
  type ModelSlot,
} from '@/api/model-config';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { modelsErrorText, useModelsStore } from '@/state/models-store';
import { useTheme } from '@/theme';
import { Button, EmptyState, Icon, Pill, SearchBar, YachaqText } from '@/ui';

/**
 * "Proveedores y claves" building blocks — design/yachaq-settings-ux.html,
 * frame 2 (approved look). Every rendered value is real agent data from the
 * `_model_config` plugin surface (active config, presets, `api_keys` status) or
 * an honest empty/error state; nothing on this screen is mocked.
 *
 * SECURITY: provider API keys are write-only. The entry field is a blank
 * `sk-…` placeholder (never a stored value) and `secureTextEntry` never echoes
 * the typed secret. There is no key-deletion affordance because the agent's
 * `api_keys` surface has no delete action — a key can only be replaced.
 */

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
function Chip({ label, tone }: { label: string; tone: ChipTone }) {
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
function MonoChip({ label }: { label: string }) {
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
function labelFor(snapshot: ModelConfigSnapshot, providerId: string): string | null {
  if (providerId === '') return null;
  const row = [...snapshot.chatProviders, ...snapshot.embeddingProviders].find(
    (p) => p.value === providerId,
  );
  return row ? row.label : null;
}

/** Real model names the agent reports for a provider (active config + presets). */
function providerModels(snapshot: ModelConfigSnapshot, providerId: string): ProviderModelInfo[] {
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
function buildProviders(snapshot: ModelConfigSnapshot): ProviderInfo[] {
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

/* --------------------------------------------------------------- summary card */

/** "Actualizado hace …" from the real time the last load landed. */
function updatedLabel(loadedAt: number | null, now: number, t: (key: MessageKey) => string): string {
  if (loadedAt === null) return t(msgKey('settings.models.updatedNow'));
  const minutes = Math.floor((now - loadedAt) / 60000);
  if (minutes < 1) return t(msgKey('settings.models.updatedNow'));
  if (minutes < 60) return fill(t(msgKey('settings.models.updatedAgo')), { m: minutes });
  return fill(t(msgKey('settings.models.updatedHours')), { h: Math.floor(minutes / 60) });
}

/** Hero summary: real active model + computed key coverage (design frame 2). */
export function SummaryCard({ loadedAt, now }: { loadedAt: number | null; now: number }) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  if (!snapshot) return null;

  const chat = snapshot.chat;
  const temp = slotTemperature(chat);
  const configured = snapshot.modelConfigured;
  const providers = buildProviders(snapshot);
  const withKey = providers.filter((p) => p.keyPresent).length;

  return (
    <View style={{ gap: theme.space.gutter * 0.6 }}>
      <YachaqText role="eyebrow" size={8.5} tracking={0.16} accent style={{ marginTop: theme.space.gutter * 1.2 }}>
        {t(msgKey('settings.models.kicker.active'))}
      </YachaqText>
      <View
        style={{
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.planCard,
          backgroundColor: theme.colors.card,
          padding: theme.rem * 1.1,
          gap: theme.rem * 0.65,
        }}
      >
        <YachaqText role="display" size={theme.rem * 1.45}>
          {configured ? snapshot.modelConfiguredLabel : t('settings.models.notConfigured')}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.82}>
          {configured ? t(msgKey('settings.models.heroBody')) : t('settings.models.notConfiguredBody')}
        </YachaqText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5 }}>
          {providers.length > 0 ? (
            <Chip
              tone="ok"
              label={fill(t(msgKey('settings.models.keysCount')), { n: withKey, m: providers.length })}
            />
          ) : null}
          <Chip tone="gray" label={updatedLabel(loadedAt, now, t)} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            paddingTop: theme.rem * 0.8,
            borderTopWidth: theme.space.hairline,
            borderTopColor: theme.colors.border,
            gap: theme.space.gutter,
          }}
        >
          <Stat label={t('settings.models.context')} value={formatTokens(chat.ctxLength)} />
          <Stat label={t('settings.models.temp')} value={temp === null ? '—' : String(temp)} />
          <Stat label={t('settings.models.vision')} value={chat.vision ? t('device.yes') : t('device.no')} />
        </View>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <YachaqText role="display" style={{ fontSize: theme.rem * 1.35 }}>
        {value}
      </YachaqText>
      <YachaqText role="pill" muted>
        {label}
      </YachaqText>
    </View>
  );
}

/* --------------------------------------------------------------- presets */

export function PresetsSection({
  busy,
  onSelect,
}: {
  busy: boolean;
  onSelect: (name: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  if (!snapshot) return null;

  const presets = snapshot.presets;

  return (
    <View style={{ marginTop: theme.space.gutter * 1.1, gap: theme.space.gutter * 0.55 }}>
      <YachaqText role="eyebrow" size={8.5} tracking={0.15} muted>
        {t('settings.models.presets')}
      </YachaqText>
      {presets.length === 0 ? (
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            padding: theme.rem * 1.1,
          }}
        >
          <YachaqText role="body" muted>
            {t('settings.models.empty')}
          </YachaqText>
        </View>
      ) : (
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            overflow: 'hidden',
          }}
        >
          {presets.map((preset, index) => (
            <PresetRow
              key={preset.name}
              preset={preset}
              active={preset.name === snapshot.selectedPreset}
              busy={busy}
              last={index === presets.length - 1}
              onSelect={onSelect}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function PresetRow({
  preset,
  active,
  busy,
  last,
  onSelect,
}: {
  preset: ModelPreset;
  active: boolean;
  busy: boolean;
  last: boolean;
  onSelect: (name: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshot = useModelsStore((s) => s.snapshot);

  const model = preset.chat;
  const providerName = snapshot ? labelFor(snapshot, model.provider) : null;
  const subtitle = [model.name, providerName].filter((part): part is string => part !== '' && part !== null).join(' · ');

  const select = async () => {
    setPending(true);
    setError(null);
    await onSelect(preset.name);
    const failure = useModelsStore.getState().failure;
    setPending(false);
    setError(failure !== null ? modelsErrorText(failure, t(msgKey('settings.models.selectPresetError'))) : null);
  };

  return (
    <View
      style={{
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.85,
        borderBottomWidth: last ? 0 : theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <Pressable
        onPress={() => void select()}
        disabled={busy || pending}
        accessibilityRole="button"
        accessibilityLabel={preset.name}
        accessibilityState={{ selected: active, disabled: busy || pending, busy: pending }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          minHeight: theme.rem * 2.2,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <YachaqText role="body" weight={600} size={theme.rem * 0.95}>
            {preset.name}
          </YachaqText>
          {subtitle !== '' ? (
            <YachaqText role="code" muted size={theme.rem * 0.7}>
              {subtitle}
            </YachaqText>
          ) : null}
        </View>
        {pending ? <Icon name="sync" size={20} color={theme.colors.brand} /> : null}
        {active ? <Pill variant="brand" label={t('settings.models.selected')} /> : null}
      </Pressable>
      {error !== null ? (
        <YachaqText role="body" muted size={theme.rem * 0.78} style={{ marginTop: theme.rem * 0.35 }}>
          {error}
        </YachaqText>
      ) : null}
    </View>
  );
}

/* --------------------------------------------------------------- providers */

type KeyFilter = 'all' | 'withKey' | 'withoutKey';

/**
 * Filter segment (design `.seg`) — the shared `Segment` draws 40px options,
 * below the 44px tap-target rule, so this one mirrors its look at 44px.
 */
function FilterSegment({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { value: KeyFilter; label: string }[];
  value: KeyFilter;
  onChange: (value: KeyFilter) => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        gap: 4,
        padding: 4,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.card,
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
              minHeight: 44,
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

export function ProvidersSection({
  busy,
  onSetKey,
}: {
  busy: boolean;
  onSetKey: (provider: string, secret: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const snapshot = useModelsStore((s) => s.snapshot);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<KeyFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  if (!snapshot) return null;

  const providers = buildProviders(snapshot);
  const needle = query.trim().toLowerCase();
  const visible = providers.filter(
    (p) =>
      (filter === 'all' || (filter === 'withKey' ? p.keyPresent : !p.keyPresent)) &&
      (needle === '' || p.label.toLowerCase().includes(needle)),
  );
  const withKey = visible.filter((p) => p.keyPresent);
  const withoutKey = visible.filter((p) => !p.keyPresent);

  const filterOptions: { value: KeyFilter; label: string }[] = [
    { value: 'all', label: t(msgKey('settings.models.filter.all')) },
    { value: 'withKey', label: t(msgKey('settings.models.filter.withKey')) },
    { value: 'withoutKey', label: t(msgKey('settings.models.filter.withoutKey')) },
  ];

  const group = (rows: ProviderInfo[], title: string) =>
    rows.length === 0 ? null : (
      <View style={{ gap: theme.space.gutter * 0.55 }}>
        <YachaqText role="eyebrow" size={8.5} tracking={0.15} muted>{`${title} · ${rows.length}`}</YachaqText>
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.card,
            overflow: 'hidden',
          }}
        >
          {rows.map((provider, index) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              expanded={openId === provider.id}
              busy={busy}
              last={index === rows.length - 1}
              onToggle={() => setOpenId(openId === provider.id ? null : provider.id)}
              onSetKey={onSetKey}
            />
          ))}
        </View>
      </View>
    );

  return (
    <View style={{ marginTop: theme.space.gutter * 1.3, gap: theme.space.gutter * 0.7 }}>
      <SearchBar
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setOpenId(null);
        }}
        placeholder={t(msgKey('settings.models.searchPlaceholder'))}
        style={{ height: theme.rem * 3.4 }}
      />
      <FilterSegment
        options={filterOptions}
        value={filter}
        onChange={(value) => {
          setFilter(value);
          setOpenId(null);
        }}
        accessibilityLabel={t('settings.models.providers')}
      />

      {providers.length === 0 ? (
        <EmptyState icon="key" title={t(msgKey('settings.models.noProviders'))} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="search"
          title={fill(t(msgKey('settings.models.noResultsFor')), { q: query.trim() })}
          action={{
            label: t(msgKey('settings.models.clearSearch')),
            onPress: () => {
              setQuery('');
              setFilter('all');
            },
          }}
        />
      ) : (
        <>
          {group(withKey, t(msgKey('settings.models.filter.withKey')))}
          {group(withoutKey, t(msgKey('settings.models.filter.withoutKey')))}
        </>
      )}
    </View>
  );
}

function ProviderRow({
  provider,
  expanded,
  busy,
  last,
  onToggle,
  onSetKey,
}: {
  provider: ProviderInfo;
  expanded: boolean;
  busy: boolean;
  last: boolean;
  onToggle: () => void;
  onSetKey: (provider: string, secret: string) => Promise<void>;
}) {
  const theme = useTheme();
  const t = useT();
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Reset the key box when the row collapses (state adjusted during render —
  // the sanctioned pattern; a draft never leaks into a later expand).
  const [prevExpanded, setPrevExpanded] = useState(expanded);
  if (expanded !== prevExpanded) {
    setPrevExpanded(expanded);
    if (!expanded) {
      setDraft('');
      setSaveError(null);
    }
  }

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    await onSetKey(provider.id, draft);
    const failure = useModelsStore.getState().failure;
    setSaving(false);
    if (failure !== null) {
      // Keep the entry open so the typed secret can be corrected in place.
      setSaveError(modelsErrorText(failure, t(msgKey('settings.models.saveKeyError'))));
      return;
    }
    setDraft('');
    onToggle();
  };

  const initial = provider.label.trim().charAt(0).toUpperCase();
  const keyState = saving ? 'saving' : provider.keyPresent ? 'ok' : 'none';
  const statusChip =
    keyState === 'saving' ? (
      <Chip tone="brand" label={t(msgKey('settings.models.savingKey'))} />
    ) : keyState === 'ok' ? (
      <Chip tone="ok" label={t(msgKey('settings.models.keyActive'))} />
    ) : (
      <Chip tone="gray" label={t(msgKey('settings.models.filter.withoutKey'))} />
    );

  return (
    <View
      style={{
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.85,
        borderBottomWidth: last ? 0 : theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <Pressable
        onPress={onToggle}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel={provider.label}
        accessibilityState={{ expanded, disabled: saving || busy, busy: saving }}
        style={({ pressed }) => ({ backgroundColor: pressed ? theme.colors.brandSoft : 'transparent' })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.rem * 0.8 }}>
          <View
            style={{
              width: 35,
              height: 35,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: provider.keyPresent ? theme.colors.brandSoft : theme.colors.input,
            }}
          >
            <YachaqText
              role="code"
              weight={700}
              size={theme.rem}
              color={provider.keyPresent ? theme.colors.brand : theme.colors.text}
            >
              {initial}
            </YachaqText>
          </View>

          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 0.95}>
              {provider.label}
            </YachaqText>
            {provider.models.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.rem * 0.35 }}>
                {provider.models.slice(0, 2).map((model) => (
                  <MonoChip key={model.name} label={model.name} />
                ))}
                {provider.models[0].ctxLength !== null ? (
                  <YachaqText role="code" muted size={theme.rem * 0.62}>
                    {fill(t(msgKey('settings.models.ctxTokens')), {
                      n: formatTokens(provider.models[0].ctxLength),
                    })}
                  </YachaqText>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={{ alignItems: 'flex-end', gap: 5 }}>
            {statusChip}
            {expanded ? null : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <YachaqText role="eyebrow" size={8} tracking={0.11} accent>
                  {t(msgKey('settings.models.configure'))}
                </YachaqText>
                <Icon name="chevron" size={13} color={theme.colors.brand} />
              </View>
            )}
          </View>
        </View>
      </Pressable>

      {expanded ? (
        <KeyBox
          providerName={provider.label}
          value={draft}
          onChangeText={setDraft}
          onSave={() => void save()}
          onCancel={onToggle}
          saving={saving}
          error={saveError}
        />
      ) : null}
    </View>
  );
}

/**
 * Key entry (design `.keybox`): a blank, masked field plus save — the app never
 * holds a stored key, so there is nothing to reveal and nothing to delete.
 */
function KeyBox({
  providerName,
  value,
  onChangeText,
  onSave,
  onCancel,
  saving,
  error,
}: {
  providerName: string;
  value: string;
  onChangeText: (text: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const theme = useTheme();
  const t = useT();

  return (
    <View
      style={{
        marginTop: theme.rem * 0.7,
        borderTopWidth: theme.space.hairline,
        borderTopColor: theme.colors.border,
        paddingTop: theme.rem * 0.7,
        marginLeft: 35 + theme.rem * 0.8,
        gap: theme.rem * 0.55,
      }}
    >
      <YachaqText role="eyebrow" size={8} tracking={0.13} muted>
        {`${t(msgKey('settings.models.apiKeyOf'))} ${providerName}`}
      </YachaqText>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.5,
          minHeight: 46,
          paddingHorizontal: theme.rem * 0.8,
          backgroundColor: theme.colors.input,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: 10,
        }}
      >
        <Icon name="lock" size={theme.rem * 1.05} color={theme.colors.brand} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={t('settings.models.keyPlaceholder')}
          placeholderTextColor={theme.colors.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={`${t(msgKey('settings.models.apiKeyOf'))} ${providerName}`}
          style={{
            flex: 1,
            color: theme.colors.text,
            fontFamily: theme.fonts.mono,
            fontSize: theme.rem * 0.85,
          }}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.5 }}>
        <Button
          label={t('settings.models.saveKey')}
          variant="primary"
          busy={saving}
          disabled={value.length < 8}
          onPress={onSave}
          style={{ flex: 1 }}
        />
        <Button label={t('common.cancel')} variant="ghost" disabled={saving} onPress={onCancel} style={{ flex: 1 }} />
      </View>

      {error !== null ? (
        <YachaqText role="body" muted size={theme.rem * 0.8}>
          {error}
        </YachaqText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.5 }}>
        <Icon name="lock" size={theme.rem} color={theme.colors.muted} style={{ marginTop: 1 }} />
        <YachaqText role="body" muted size={theme.rem * 0.74} style={{ flex: 1 }}>
          {t(msgKey('settings.models.keysNote'))}
        </YachaqText>
      </View>
    </View>
  );
}
