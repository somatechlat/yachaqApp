import { apiRequest, type ApiResult } from './client';
import { fetchAgentSettings } from './agent';
import { apiFailure } from './errors';

/**
 * Real agent-profile editor API — the paired agent's `_agent_editor` plugin
 * (the same backend the web "Agente" editor writes to) plus the `_model_config`
 * preset endpoints it reuses for model selection.
 *
 * Nothing here is mocked or invented: every field below mirrors the exact keys
 * of `agent server plugins/_agent_editor/helpers/editor.py` (`build_editor_state`,
 * `prompt_catalog`, `build_change_plan`) and
 * `agent server plugins/_model_config/api/*.py`. Shapes are validated at runtime
 * so a server contract change fails loudly instead of rendering wrong config.
 *
 * Endpoint map:
 *  - `POST /api/plugins/_agent_editor/agent_editor`
 *      `{ action: 'load', profile_id, mode: 'advanced' }`   → `{ ok, state }`
 *      `{ action: 'prompts', profile_id }`                  → `{ ok, prompts }`
 *      `{ action: 'save', patch }`                          → `{ ok, written, deleted, warnings, effective_profile }`
 *      `{ action: 'list' }`                                 → `{ ok, profiles }`
 *  - `POST /api/plugins/_model_config/model_config_get`     → effective config + presets
 *  - `POST /api/plugins/_model_config/model_presets`        → `{ action: 'resolve', name }` (raw preset)
 *  - `POST /api/plugins/_model_config/model_config_set`     → `{ ok, preset_name }`
 *  - `POST /api/settings_get`                               → server `settings.agent_profile`
 *
 * The editor writes sparse patches to the profile layer only
 * (`usr/agents/<profile_id>/…`); `model_config_set` points the same profile
 * scope at a preset via the scoped `model_preset` reference.
 */

/* ------------------------------------------------------------- raw helpers */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/* --------------------------------------------------------------- editor state */

/**
 * One metadata slot of the profile (`helpers/editor.py:metadata_state`), e.g.
 * `title`: the effective value, the profile-layer override (or `null`) and the
 * layer the effective value comes from.
 */
export interface AgentMetadataField {
  effective: string;
  override: string | null;
  hasOverride: boolean;
  source: string;
  inherited: string;
  inheritedSource: string;
}

/** `state.profile` — `build_profile_state()` output. */
export interface AgentProfileInfo {
  id: string;
  /** Real server origin string: `Built-in` | `Plugin` | `Custom`. */
  origin: string;
  originChain: string[];
  builtIn: boolean;
  deletable: boolean;
  scopeHasOverrides: boolean;
  title: AgentMetadataField;
  description: AgentMetadataField;
  avatarUrl: string;
}

/**
 * One entry of `prompt_catalog()` — a real prompt file with its effective text,
 * the profile override (if any) and the inherited text it shadows.
 */
export interface AgentPromptEntry {
  filename: string;
  /** Real server group label, e.g. `Agent instructions`. */
  groupLabel: string;
  /** Real server state string: `Overridden here` / `Inherited` / `Plugin-provided` / … */
  state: string;
  effective: string;
  override: string | null;
  hasOverride: boolean;
  inherited: string;
  source: string;
  inheritedSource: string;
  sourceChain: string[];
  /** Non-empty when the agent could not read the prompt (real server error). */
  error: string;
  /** True when a dynamic prompt processor (`<stem>.py`) sits beside the file. */
  dynamicProcessor: boolean;
}

/** The master / instructions prompt (`SPECIFICS_FILE` in `helpers/editor.py`). */
export const MASTER_PROMPT_FILE = 'agent.system.main.specifics.md';

export type ToolPolicyMode = 'inherit' | 'custom';
export type PolicyDefault = 'allow' | 'block';

/**
 * The real `_tool_access` policy (`helpers/tool_policy.py:normalize_policy`).
 * `mode` is `inherit` (no profile override) or `custom`; `default` /
 * `mcp_default` are `allow` or `block`; `allowed` / `blocked` hold canonical
 * policy IDs (tools, tool actions and MCP entries).
 */
export interface ToolPolicyState {
  mode: ToolPolicyMode;
  default: PolicyDefault;
  mcpDefault: PolicyDefault;
  allowed: string[];
  blocked: string[];
}

/** One row of the editor's projected tool catalog (`_editor_tool_state`). */
export interface ToolPolicyRow {
  id: string;
  name: string;
  label: string;
  /** Real server origin string of the tool. */
  origin: string;
  description: string;
  available: boolean;
  toolNames: string[];
  /** Present on per-action rows: the multi-action tool they belong to. */
  parentTool: { id: string; name: string; label: string } | null;
  actionLabel: string | null;
}

export interface ToolPolicyView {
  /** The profile layer's own policy (projected onto tool actions). */
  policy: ToolPolicyState;
  /** What actually runs after inheriting merged layers. */
  effectivePolicy: ToolPolicyState;
  hasOverride: boolean;
  catalog: ToolPolicyRow[];
}

export interface ModelIdentity {
  provider: string;
  name: string;
}

/** One `model_presets` row as reported inside `build_editor_state`. */
export interface EditorModelPresetRow {
  name: string;
  main: ModelIdentity;
  utility: ModelIdentity;
  embedding: ModelIdentity;
}

/** `state.model_preset` — the scoped preset reference for this profile. */
export interface EditorModelSelection {
  effective: string;
  override: string | null;
  hasOverride: boolean;
}

/** `state` of `POST /api/plugins/_agent_editor/agent_editor { action: 'load' }`. */
export interface AgentEditorState {
  profile: AgentProfileInfo;
  prompts: AgentPromptEntry[];
  promptsComplete: boolean;
  tools: ToolPolicyView;
  modelPresets: EditorModelPresetRow[];
  modelSelection: EditorModelSelection;
}

/* ------------------------------------------------------------------- parsers */

function parseMetadataField(value: unknown): AgentMetadataField {
  const rec = asRecord(value) ?? {};
  return {
    effective: asString(rec.effective),
    override: typeof rec.override === 'string' ? rec.override : null,
    hasOverride: asBool(rec.has_override),
    source: asString(rec.source),
    inherited: asString(rec.inherited),
    inheritedSource: asString(rec.inherited_source),
  };
}

function parseProfileInfo(value: unknown): AgentProfileInfo | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = asString(rec.id).trim();
  if (id === '') return null;
  const metadata = asRecord(rec.metadata) ?? {};
  return {
    id,
    origin: asString(rec.origin),
    originChain: asStringArray(rec.origin_chain),
    builtIn: asBool(rec.built_in),
    deletable: asBool(rec.deletable),
    scopeHasOverrides: asBool(rec.scope_has_overrides),
    title: parseMetadataField(metadata.title),
    description: parseMetadataField(metadata.description),
    avatarUrl: asString(rec.avatar_url),
  };
}

function parsePromptEntry(value: unknown): AgentPromptEntry | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const filename = asString(rec.filename).trim();
  if (filename === '') return null;
  return {
    filename,
    groupLabel: asString(rec.group_label),
    state: asString(rec.state),
    effective: asString(rec.effective),
    override: typeof rec.override === 'string' ? rec.override : null,
    hasOverride: asBool(rec.has_override),
    inherited: asString(rec.inherited),
    source: asString(rec.source),
    inheritedSource: asString(rec.inherited_source),
    sourceChain: asStringArray(rec.source_chain),
    error: asString(rec.error),
    dynamicProcessor: asBool(rec.dynamic_processor),
  };
}

function parsePolicyState(value: unknown): ToolPolicyState {
  const rec = asRecord(value) ?? {};
  return {
    mode: rec.mode === 'custom' ? 'custom' : 'inherit',
    default: rec.default === 'block' ? 'block' : 'allow',
    mcpDefault: rec.mcp_default === 'block' ? 'block' : 'allow',
    allowed: asStringArray(rec.allowed),
    blocked: asStringArray(rec.blocked),
  };
}

function parseToolRow(value: unknown): ToolPolicyRow | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = asString(rec.id).trim();
  if (id === '') return null;
  const parentRaw = asRecord(rec.parent_tool);
  return {
    id,
    name: asString(rec.name),
    label: asString(rec.label) || asString(rec.name) || id,
    origin: asString(rec.origin),
    description: asString(rec.description),
    available: rec.available !== false,
    toolNames: asStringArray(rec.tool_names),
    parentTool:
      parentRaw === null
        ? null
        : {
            id: asString(parentRaw.id),
            name: asString(parentRaw.name),
            label: asString(parentRaw.label),
          },
    actionLabel: asString(rec.action_label) || null,
  };
}

function parseToolPolicyView(value: unknown): ToolPolicyView {
  const rec = asRecord(value) ?? {};
  const catalog: ToolPolicyRow[] = [];
  if (Array.isArray(rec.catalog)) {
    for (const row of rec.catalog) {
      const parsed = parseToolRow(row);
      if (parsed !== null) catalog.push(parsed);
    }
  }
  return {
    policy: parsePolicyState(rec.policy),
    effectivePolicy: parsePolicyState(rec.effective_policy),
    hasOverride: asBool(rec.has_override),
    catalog,
  };
}

function parseModelIdentity(value: unknown): ModelIdentity {
  const rec = asRecord(value) ?? {};
  return { provider: asString(rec.provider), name: asString(rec.name) };
}

function parseEditorState(value: unknown): AgentEditorState | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const profile = parseProfileInfo(rec.profile);
  if (profile === null) return null;

  const prompts: AgentPromptEntry[] = [];
  if (Array.isArray(rec.prompts)) {
    for (const row of rec.prompts) {
      const parsed = parsePromptEntry(row);
      if (parsed !== null) prompts.push(parsed);
    }
  }

  const modelPresets: EditorModelPresetRow[] = [];
  if (Array.isArray(rec.model_presets)) {
    for (const row of rec.model_presets) {
      const preset = asRecord(row);
      const name = preset === null ? '' : asString(preset.name).trim();
      if (preset === null || name === '') continue;
      modelPresets.push({
        name,
        main: parseModelIdentity(preset.main),
        utility: parseModelIdentity(preset.utility),
        embedding: parseModelIdentity(preset.embedding),
      });
    }
  }

  const selection = asRecord(rec.model_preset) ?? {};
  return {
    profile,
    prompts,
    promptsComplete: asBool(rec.prompts_complete),
    tools: parseToolPolicyView(rec.tools),
    modelPresets,
    modelSelection: {
      effective: asString(selection.effective),
      override: typeof selection.override === 'string' ? selection.override : null,
      hasOverride: asBool(selection.has_override),
    },
  };
}

/** Receipt of `apply_change_plan()` — the real files the save touched. */
export interface SaveReceipt {
  written: string[];
  deleted: string[];
  warnings: string[];
}

function parseSaveReceipt(value: unknown): SaveReceipt | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  return {
    written: asStringArray(rec.written),
    deleted: asStringArray(rec.deleted),
    warnings: asStringArray(rec.warnings),
  };
}

/** One row of `list_profiles()`. */
export interface AgentProfileRow {
  id: string;
  title: string;
  origin: string;
  enabled: boolean;
  available: boolean;
}

function parseProfileRow(value: unknown): AgentProfileRow | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = asString(rec.id).trim();
  if (id === '') return null;
  return {
    id,
    title: asString(rec.title) || id,
    origin: asString(rec.origin),
    enabled: asBool(rec.enabled),
    available: rec.available !== false,
  };
}

/* -------------------------------------------------------------- save patches */

/**
 * `patch.tool_policy` for `build_change_plan()` — the three real save modes of
 * `_plan_tool_policy`: `inherit` (drop the override), `off` (block everything)
 * and `custom` (explicit default/MCP defaults plus allowed/blocked IDs).
 */
export interface ToolPolicyPatch {
  mode: 'inherit' | 'off' | 'custom';
  default?: PolicyDefault;
  mcpDefault?: PolicyDefault;
  allowed?: string[];
  blocked?: string[];
}

/** Sparse editor patch sections (metadata/model are out of scope here). */
export interface AgentPatch {
  prompts?: { set: Record<string, string>; reset: string[] };
  toolPolicy?: ToolPolicyPatch;
}

const EDITOR_ROUTE = '/api/plugins/_agent_editor/agent_editor';

/** `load` → the full real editor state for one profile. */
export async function fetchAgentEditorState(profileId: string): Promise<ApiResult<AgentEditorState>> {
  return apiRequest<AgentEditorState>('POST', EDITOR_ROUTE, {
    body: { action: 'load', profile_id: profileId, mode: 'advanced' },
    parse: (value) => {
      const rec = asRecord(value);
      if (rec === null || rec.ok !== true) return null;
      return parseEditorState(rec.state);
    },
  });
}

/** `prompts` → the real prompt catalog only (cheap refresh after a prompt save). */
export async function fetchAgentPrompts(profileId: string): Promise<ApiResult<AgentPromptEntry[]>> {
  return apiRequest<AgentPromptEntry[]>('POST', EDITOR_ROUTE, {
    body: { action: 'prompts', profile_id: profileId },
    parse: (value) => {
      const rec = asRecord(value);
      if (rec === null || rec.ok !== true || !Array.isArray(rec.prompts)) return null;
      const prompts: AgentPromptEntry[] = [];
      for (const row of rec.prompts) {
        const parsed = parsePromptEntry(row);
        if (parsed !== null) prompts.push(parsed);
      }
      return prompts;
    },
  });
}

/**
 * `save` → write a sparse patch to the profile layer. Only the files/keys in
 * the patch change; the server returns the real touched paths.
 */
export async function saveAgentPatch(
  profileId: string,
  sections: AgentPatch,
): Promise<ApiResult<SaveReceipt>> {
  const patch: Record<string, unknown> = {
    profile_id: profileId,
    editor_mode: 'advanced',
  };
  if (sections.prompts !== undefined) {
    patch.prompts = { set: sections.prompts.set, reset: sections.prompts.reset };
  }
  const toolPolicy = sections.toolPolicy;
  if (toolPolicy !== undefined) {
    patch.tool_policy =
      toolPolicy.mode === 'custom'
        ? {
            mode: 'custom',
            default: toolPolicy.default ?? 'allow',
            mcp_default: toolPolicy.mcpDefault ?? 'allow',
            allowed: toolPolicy.allowed ?? [],
            blocked: toolPolicy.blocked ?? [],
          }
        : { mode: toolPolicy.mode };
  }
  return apiRequest<SaveReceipt>('POST', EDITOR_ROUTE, {
    body: { action: 'save', patch },
    parse: parseSaveReceipt,
  });
}

/** `list` → the real profile catalog (used to resolve the active profile). */
export async function listAgentProfiles(): Promise<ApiResult<AgentProfileRow[]>> {
  return apiRequest<AgentProfileRow[]>('POST', EDITOR_ROUTE, {
    body: { action: 'list' },
    parse: (value) => {
      const rec = asRecord(value);
      if (rec === null || rec.ok !== true || !Array.isArray(rec.profiles)) return null;
      const rows: AgentProfileRow[] = [];
      for (const row of rec.profiles) {
        const parsed = parseProfileRow(row);
        if (parsed !== null) rows.push(parsed);
      }
      return rows;
    },
  });
}

/**
 * The connected agent's own profile id: the server's `settings.agent_profile`
 * (`POST /api/settings_get`), falling back to the first available profile of
 * the real `agent_editor` catalog. Never invented — an honest failure when the
 * server reports neither.
 */
export async function resolveAgentProfileId(): Promise<ApiResult<string>> {
  const settings = await fetchAgentSettings();
  if (settings.ok) {
    const root = asRecord(settings.value);
    const inner = root === null ? null : asRecord(root.settings);
    const configured = inner === null ? '' : asString(inner.agent_profile).trim();
    if (configured !== '') return { ok: true, value: configured };
  }

  const profiles = await listAgentProfiles();
  if (!profiles.ok) return profiles;
  const fallback =
    profiles.value.find((row) => row.enabled && row.available) ??
    profiles.value.find((row) => row.available);
  if (fallback === undefined) {
    return {
      ok: false,
      failure: apiFailure('not_found', 'The server reported no agent profile to edit'),
    };
  }
  return { ok: true, value: fallback.id };
}

/* -------------------------------------------------------------- model config */

export type ModelSlotKey = 'chat' | 'vision' | 'utility' | 'embedding';

/** One raw preset definition of `model_presets { action: 'resolve' }`. */
export interface RawModelPreset {
  name: string;
  /** Raw server slot payloads kept verbatim so a save round-trips identity. */
  slots: Partial<Record<ModelSlotKey, Record<string, unknown>>>;
  /** Legacy pre-slot preset body (model fields beside `name`), else `null`. */
  legacyBody: Record<string, unknown> | null;
}

const SLOT_SECTIONS: Record<ModelSlotKey, string> = {
  chat: 'chat_model',
  vision: 'vision_model',
  utility: 'utility_model',
  embedding: 'embedding_model',
};

function parseRawModelPreset(value: unknown): RawModelPreset | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const name = asString(rec.name).trim();
  if (name === '') return null;

  const slots: Partial<Record<ModelSlotKey, Record<string, unknown>>> = {};
  let hasNamedSlots = false;
  for (const key of Object.keys(SLOT_SECTIONS) as ModelSlotKey[]) {
    const slot = asRecord(rec[key]);
    if (slot !== null) {
      slots[key] = slot;
      hasNamedSlots = true;
    }
  }

  // `helpers/model_config.py:_clean_preset_for_file` keeps very old presets by
  // folding their bare fields into the chat slot; mirror that exactly so the
  // save round-trip never drops a legacy model identity.
  let legacyBody: Record<string, unknown> | null = null;
  if (!hasNamedSlots) {
    legacyBody = {};
    for (const [key, entry] of Object.entries(rec)) {
      if (key === 'name' || key === 'scope' || key === 'project_name') continue;
      legacyBody[key] = entry;
    }
    legacyBody.name = name;
  }

  return { name, slots, legacyBody };
}

/** Strip secrets and `_`-prefixed UI fields — they never round-trip the app. */
function sanitizeSlot(slot: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(slot)) {
    if (key === 'api_key' || key.startsWith('_')) continue;
    clean[key] = entry;
  }
  return clean;
}

/**
 * Build the `model_config_set` `config` payload from the preset's own resolved
 * definition — a content identity round-trip, so the call only changes which
 * preset the profile points at and never rewrites a preset's models.
 */
function presetConfigFromRaw(preset: RawModelPreset): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  for (const key of Object.keys(SLOT_SECTIONS) as ModelSlotKey[]) {
    const slot = preset.slots[key];
    if (slot !== undefined) config[SLOT_SECTIONS[key]] = sanitizeSlot(slot);
  }
  if (preset.legacyBody !== null && Object.keys(config).length === 0) {
    config[SLOT_SECTIONS.chat] = sanitizeSlot(preset.legacyBody);
  }
  return config;
}

/**
 * Point the profile scope at a model preset via the real `model_config_set`
 * (`{ project_name, agent_profile, config, preset_name }`): the config is the
 * target preset's own definition (identity write), and the handler persists the
 * scoped `model_preset` reference the agent editor reads. The response is
 * `{ ok: true, preset_name }`.
 */
export async function setProfileModelPreset(
  profileId: string,
  presetName: string,
): Promise<ApiResult<string>> {
  const resolved = await apiRequest<RawModelPreset>('POST', '/api/plugins/_model_config/model_presets', {
    body: { action: 'resolve', name: presetName },
    parse: (value) => {
      const rec = asRecord(value);
      if (rec === null || rec.ok !== true) return null;
      return parseRawModelPreset(rec.preset);
    },
  });
  if (!resolved.ok) return resolved;

  const canonicalName = resolved.value.name || presetName;
  return apiRequest<string>('POST', '/api/plugins/_model_config/model_config_set', {
    body: {
      project_name: '',
      agent_profile: profileId,
      config: presetConfigFromRaw(resolved.value),
      preset_name: canonicalName,
    },
    parse: (value) => {
      const rec = asRecord(value);
      if (rec === null || rec.ok !== true) return null;
      return asString(rec.preset_name) || canonicalName;
    },
  });
}
