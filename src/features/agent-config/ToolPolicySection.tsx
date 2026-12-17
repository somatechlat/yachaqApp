import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type {
  PolicyDefault,
  ToolPolicyPatch,
  ToolPolicyRow,
  ToolPolicyState,
} from '@/api/agent-config';
import { useT } from '@/i18n';
import { useAgentConfigStore } from '@/state/agent-config-store';
import { useTheme } from '@/theme';
import { Button, Card, Pill, Segment, YachaqText } from '@/ui';
import { SaveStatusLine, SectionBody, SectionTitle } from './parts';

/**
 * "Política de herramientas" — the real `_tool_access` policy of the profile
 * (`helpers/tool_policy.py`), exactly as the `agent_editor` state reports it:
 * `mode` (`inherit` | `custom`), `default`, `mcp_default`, `allowed` and
 * `blocked` canonical IDs. Save writes `patch.tool_policy` — the three real
 * save modes of `_plan_tool_policy` (`inherit`, `off`, `custom`); nothing here
 * invents modes the server does not accept.
 */
type ModeChoice = ToolPolicyPatch['mode'];
type RowChoice = PolicyDefault | 'default';

/** Map the real stored policy onto the three real save modes. */
function modeFromPolicy(policy: ToolPolicyState): ModeChoice {
  if (policy.mode === 'inherit') return 'inherit';
  const nothingAllowed =
    policy.default === 'block' &&
    policy.mcpDefault === 'block' &&
    policy.allowed.length === 0 &&
    policy.blocked.length === 0;
  return nothingAllowed ? 'off' : 'custom';
}

function overridesFromPolicy(policy: ToolPolicyState): Record<string, RowChoice> {
  const overrides: Record<string, RowChoice> = {};
  for (const id of policy.allowed) overrides[id] = 'allow';
  for (const id of policy.blocked) overrides[id] = 'block';
  return overrides;
}

function patchFromDraft(
  mode: ModeChoice,
  defaultRule: PolicyDefault,
  mcpRule: PolicyDefault,
  overrides: Record<string, RowChoice>,
): ToolPolicyPatch {
  if (mode !== 'custom') return { mode };
  const allowed: string[] = [];
  const blocked: string[] = [];
  for (const [id, choice] of Object.entries(overrides)) {
    if (choice === 'allow') allowed.push(id);
    else if (choice === 'block') blocked.push(id);
  }
  return { mode: 'custom', default: defaultRule, mcpDefault: mcpRule, allowed, blocked };
}

export function ToolPolicySection() {
  const theme = useTheme();
  const t = useT();
  const editor = useAgentConfigStore((state) => state.editor);
  const toolSave = useAgentConfigStore((state) => state.toolSave);
  const saveToolPolicy = useAgentConfigStore((state) => state.saveToolPolicy);

  const tools = editor?.tools ?? null;
  const policy = tools?.policy ?? null;

  // The draft starts from the agent's real saved policy and is re-synced
  // explicitly after a successful save — never mid-edit.
  const [mode, setMode] = useState<ModeChoice>(() => (policy ? modeFromPolicy(policy) : 'inherit'));
  const [defaultRule, setDefaultRule] = useState<PolicyDefault>(() => policy?.default ?? 'allow');
  const [mcpRule, setMcpRule] = useState<PolicyDefault>(() => policy?.mcpDefault ?? 'allow');
  const [overrides, setOverrides] = useState<Record<string, RowChoice>>(() =>
    policy ? overridesFromPolicy(policy) : {},
  );
  const [dirty, setDirty] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const acceptSaved = () => {
    setDirty(false);
    const fresh = useAgentConfigStore.getState().editor?.tools.policy ?? null;
    if (fresh === null) return;
    setMode(modeFromPolicy(fresh));
    setDefaultRule(fresh.default);
    setMcpRule(fresh.mcpDefault);
    setOverrides(overridesFromPolicy(fresh));
  };

  if (tools === null || policy === null) return null;

  const saving = toolSave.phase === 'saving';
  const catalogIds = new Set(tools.catalog.map((row) => row.id));
  const retainedIds = [
    ...new Set([...Object.keys(overrides), ...policy.allowed, ...policy.blocked]),
  ].filter((id) => !catalogIds.has(id));

  const explicitCount = Object.values(overrides).filter((choice) => choice !== 'default').length;

  const onChangeMode = (value: ModeChoice) => {
    setMode(value);
    setDirty(true);
  };
  const onRowChange = (id: string, choice: RowChoice) => {
    setOverrides((current) => {
      const next = { ...current };
      if (choice === 'default') delete next[id];
      else next[id] = choice;
      return next;
    });
    setDirty(true);
  };

  return (
    <>
      <SectionTitle>{t('settings.agent.toolpolicy')}</SectionTitle>
      <SectionBody>
        <Card style={{ gap: theme.space.gutter * 0.7 }}>
          <YachaqText role="body" muted size={theme.rem * 0.82}>
            Qué herramientas puede usar este perfil. Se guardan solo las reglas
            explícitas; el agente hereda el resto.
          </YachaqText>

          <Segment<ModeChoice>
            accessibilityLabel={t('settings.agent.toolpolicy')}
            value={mode}
            onChange={onChangeMode}
            options={[
              { value: 'inherit', label: 'Heredada' },
              { value: 'off', label: 'Bloqueada' },
              { value: 'custom', label: 'Personalizada' },
            ]}
          />

          <YachaqText role="body" muted size={theme.rem * 0.82}>
            {mode === 'inherit'
              ? 'Usa la política heredada del agente, sin reglas propias de este perfil.'
              : mode === 'off'
                ? 'Todas las herramientas quedan bloqueadas para este perfil.'
                : 'Defines qué herramientas se permiten o se bloquean.'}
          </YachaqText>

          {mode === 'custom' ? (
            <>
              <View style={{ gap: theme.space.gutter * 0.5 }}>
                <PolicyDefaultRow
                  label="Herramientas sin regla"
                  value={defaultRule}
                  onChange={(value) => {
                    setDefaultRule(value);
                    setDirty(true);
                  }}
                  disabled={saving}
                />
                <PolicyDefaultRow
                  label="Herramientas MCP sin regla"
                  value={mcpRule}
                  onChange={(value) => {
                    setMcpRule(value);
                    setDirty(true);
                  }}
                  disabled={saving}
                />
              </View>

              <Pressable
                onPress={() => setExpanded((open) => !open)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.space.gutter * 0.5,
                    paddingTop: theme.space.gutter * 0.3,
                  }}
                >
                  <YachaqText role="body" weight={600} size={theme.rem * 0.85} style={{ flex: 1 }}>
                    Personalizar herramientas
                  </YachaqText>
                  <Pill
                    variant="outline"
                    label={`${explicitCount} con regla · ${tools.catalog.length} total`}
                  />
                  <YachaqText role="body" muted>
                    {expanded ? '▲' : '▼'}
                  </YachaqText>
                </View>
              </Pressable>

              {expanded ? (
                tools.catalog.length === 0 ? (
                  <YachaqText role="body" muted size={theme.rem * 0.82}>
                    El agente no reportó herramientas configurables.
                  </YachaqText>
                ) : (
                  <View>
                    {tools.catalog.map((row) => (
                      <ToolPolicyRowView
                        key={row.id}
                        row={row}
                        choice={overrides[row.id] ?? 'default'}
                        disabled={saving}
                        onChange={(choice) => onRowChange(row.id, choice)}
                      />
                    ))}
                  </View>
                )
              ) : null}

              {retainedIds.length > 0 ? (
                <View style={{ gap: theme.space.gutter * 0.4 }}>
                  <YachaqText role="label" muted size={theme.rem * 0.72}>
                    Reglas guardadas que ya no están en el catálogo
                  </YachaqText>
                  {retainedIds.map((id) => (
                    <ToolPolicyRowView
                      key={id}
                      row={{
                        id,
                        name: id,
                        label: id,
                        origin: '',
                        description: 'No aparece en el catálogo actual del agente.',
                        available: false,
                        toolNames: [],
                        parentTool: null,
                        actionLabel: null,
                      }}
                      choice={overrides[id] ?? 'default'}
                      disabled={saving}
                      onChange={(choice) => onRowChange(id, choice)}
                    />
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          <View style={{ gap: theme.space.gutter * 0.2 }}>
            <YachaqText role="label" muted size={theme.rem * 0.72}>
              Política efectiva
            </YachaqText>
            <YachaqText role="body" size={theme.rem * 0.85}>
              {`${tools.effectivePolicy.allowed.length} permitidas · ${tools.effectivePolicy.blocked.length} bloqueadas`}
            </YachaqText>
            <Pill
              variant={tools.hasOverride ? 'brand' : 'outline'}
              label={tools.hasOverride ? 'Con personalización' : 'Sin personalización'}
            />
          </View>

          <Button
            label="Guardar política"
            variant="primary"
            busy={saving}
            disabled={!dirty}
            accessibilityHint="Guarda la política de herramientas en el agente"
            onPress={() => {
              const patch = patchFromDraft(mode, defaultRule, mcpRule, overrides);
              void saveToolPolicy(patch).then((ok) => {
                if (ok) acceptSaved();
              });
            }}
          />

          <SaveStatusLine save={toolSave} savedLabel="Guardado en el agente" />
        </Card>
      </SectionBody>
    </>
  );
}

/* ---------------------------------------------------------------- sub-row */

function PolicyDefaultRow({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: PolicyDefault;
  onChange: (value: PolicyDefault) => void;
  disabled: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.5 }}>
      <YachaqText role="body" size={theme.rem * 0.82} style={{ flex: 1 }}>
        {label}
      </YachaqText>
      <Segment<PolicyDefault>
        accessibilityLabel={label}
        value={value}
        onChange={onChange}
        options={[
          { value: 'allow', label: 'Permitir' },
          { value: 'block', label: 'Bloquear' },
        ]}
      />
    </View>
  );
}

function ToolPolicyRowView({
  row,
  choice,
  disabled,
  onChange,
}: {
  row: ToolPolicyRow;
  choice: RowChoice;
  disabled: boolean;
  onChange: (choice: RowChoice) => void;
}) {
  const theme = useTheme();
  const subtitle = row.parentTool
    ? `${row.parentTool.label} · ${row.actionLabel ?? ''}`.trim()
    : row.description;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space.gutter * 0.5,
        paddingVertical: theme.space.gutter * 0.5,
        borderBottomWidth: theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 0.82} numberOfLines={1}>
          {row.label}
        </YachaqText>
        {subtitle !== '' ? (
          <YachaqText role="code" muted size={theme.rem * 0.68} numberOfLines={2}>
            {subtitle}
          </YachaqText>
        ) : null}
      </View>
      <PolicyChoice value={choice} disabled={disabled} onChange={onChange} />
    </View>
  );
}

/** Compact three-state control: Default (no rule) / allowed / blocked. */
function PolicyChoice({
  value,
  disabled,
  onChange,
}: {
  value: RowChoice;
  disabled: boolean;
  onChange: (choice: RowChoice) => void;
}) {
  const theme = useTheme();
  const options: { key: RowChoice; label: string }[] = [
    { key: 'default', label: 'Predet.' },
    { key: 'allow', label: 'Permitir' },
    { key: 'block', label: 'Bloquear' },
  ];
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        gap: 2,
        padding: 2,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.card,
      }}
    >
      {options.map((option) => {
        const on = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={option.label}
            style={({ pressed }) => ({
              paddingHorizontal: 7,
              height: 28,
              borderRadius: theme.radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on
                ? theme.colors.brand
                : pressed
                  ? theme.colors.brandSoft
                  : 'transparent',
            })}
          >
            <YachaqText
              role="pill"
              size={theme.rem * 0.62}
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
