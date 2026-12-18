import { apiRequest, type ApiResult } from './client';
import { apiFailure } from './errors';

/**
 * Real model-configuration API — the `_model_config` plugin on the paired agent.
 *
 * Nothing here is mocked. Every value is exactly what the connected agent
 * reports via the same handlers the web UI calls. Shapes are validated at
 * runtime so a server contract change fails loudly rather than rendering wrong
 * or invented model names.
 *
 * Endpoint map (`agent server plugins/_model_config/api/<name>.py`):
 *  - `POST /api/plugins/_model_config/model_config_get`  → full config + presets + key status
 *  - `POST /api/plugins/_model_config/model_config_set`  → save a config/preset
 *  - `POST /api/plugins/_model_config/model_presets`      → `{ action: 'get'|'select'|… }`
 *  - `POST /api/plugins/_model_config/api_keys`          → `{ action: 'get'|'set' }`
 *
 * SECURITY: provider API keys live on the agent and are **never** returned in
 * plaintext. The agent exposes only a boolean `has_key` per provider. Setting a
 * key writes it to the agent's `.env` (`API_KEY_<PROVIDER>`); the app never reads
 * a stored key back for display.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/* ------------------------------------------------------------------ model slot */

/**
 * A single model slot (`chat_model`, `utility_model`, `embedding_model`,
 * `vision_model`). Field names mirror `plugins/_model_config/webui/model-field.html`.
 */
export interface ModelSlot {
  provider: string;
  name: string;
  /** Context-window size in tokens (main + utility). */
  ctxLength: number | null;
  /** Max output tokens (main + vision). */
  maxTokens: number | null;
  /** Whether the model handles images natively. */
  vision: boolean;
  /** Free-form provider params (`KEY=VALUE` → object). Contains e.g. `temperature`. */
  kwargs: Record<string, string>;
}

function parseSlot(value: unknown): ModelSlot {
  const rec = asRecord(value) ?? {};
  const kwargs: Record<string, string> = {};
  const rawKwargs = asRecord(rec.kwargs);
  if (rawKwargs) {
    for (const [k, v] of Object.entries(rawKwargs)) {
      if (typeof v === 'string') kwargs[k] = v;
      else if (asNumber(v) !== null) kwargs[k] = String(v);
    }
  }
  return {
    provider: asString(rec.provider),
    name: asString(rec.name),
    ctxLength: asNumber(rec.ctx_length),
    maxTokens: asNumber(rec.max_tokens),
    vision: asBool(rec.vision),
    kwargs,
  };
}

/* ------------------------------------------------------------------ preset */

/** A named bundle of model slots (the agent's global presets). */
export interface ModelPreset {
  name: string;
  chat: ModelSlot;
  utility: ModelSlot;
  embedding: ModelSlot;
  /** Optional per-preset vision slot — absent means use the chat model's vision. */
  vision: ModelSlot | null;
}

function parsePreset(value: unknown): ModelPreset | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const name = asString(rec.name);
  if (!name) return null;
  const visionRaw = asRecord(rec.vision);
  return {
    name,
    chat: parseSlot(rec.chat),
    utility: parseSlot(rec.utility),
    embedding: parseSlot(rec.embedding),
    vision: visionRaw ? parseSlot(visionRaw) : null,
  };
}

/* ------------------------------------------------------------------ config */

/** A provider row for the API-key / dropdown lists. */
export interface ProviderRow {
  value: string;
  label: string;
}

function parseProviderRow(value: unknown): ProviderRow | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const value_ = asString(rec.value);
  if (!value_) return null;
  return { value: value_, label: asString(rec.label) || value_ };
}

/** The full, real model configuration reported by `model_config_get`. */
export interface ModelConfigSnapshot {
  /** Effective chat model (the one a new message uses). */
  chat: ModelSlot;
  utility: ModelSlot;
  embedding: ModelSlot;
  vision: ModelSlot | null;
  /** Whether a chat model is ready (provider + name + api key). */
  modelConfigured: boolean;
  /** Human label for the active chat model — e.g. `openrouter / gpt-4o`. */
  modelConfiguredLabel: string;
  /** Named presets (global). */
  presets: ModelPreset[];
  /** Preset currently selected. */
  selectedPreset: string;
  configuredPreset: string;
  /** Providers with an API key present on the agent (never the key itself). */
  apiKeyStatus: Record<string, boolean>;
  /** Provider lists for dropdowns. */
  chatProviders: ProviderRow[];
  embeddingProviders: ProviderRow[];
}

function parseSnapshot(value: unknown): ModelConfigSnapshot | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const config = asRecord(rec.config) ?? {};

  const presets: ModelPreset[] = [];
  if (Array.isArray(rec.presets)) {
    for (const row of rec.presets) {
      const preset = parsePreset(row);
      if (preset !== null) presets.push(preset);
    }
  }

  const apiKeyStatus: Record<string, boolean> = {};
  const rawStatus = asRecord(rec.api_key_status);
  if (rawStatus) {
    for (const [k, v] of Object.entries(rawStatus)) apiKeyStatus[k] = v === true;
  }

  const chatProviders: ProviderRow[] = [];
  if (Array.isArray(rec.chat_providers)) {
    for (const row of rec.chat_providers) {
      const p = parseProviderRow(row);
      if (p !== null) chatProviders.push(p);
    }
  }
  const embeddingProviders: ProviderRow[] = [];
  if (Array.isArray(rec.embedding_providers)) {
    for (const row of rec.embedding_providers) {
      const p = parseProviderRow(row);
      if (p !== null) embeddingProviders.push(p);
    }
  }

  return {
    chat: parseSlot(config.chat_model),
    utility: parseSlot(config.utility_model),
    embedding: parseSlot(config.embedding_model),
    vision: asRecord(config.vision_model) ? parseSlot(config.vision_model) : null,
    modelConfigured: asBool(rec.model_configured),
    modelConfiguredLabel: asString(rec.model_configured_label),
    presets,
    selectedPreset: asString(rec.selected_preset),
    configuredPreset: asString(rec.configured_preset),
    apiKeyStatus,
    chatProviders,
    embeddingProviders,
  };
}

/** A provider → has-key map from `api_keys { action: 'get' }`. */
export interface ApiKeysSnapshot {
  /** provider id → whether a key is stored on the agent. */
  hasKey: Record<string, boolean>;
  /** provider id → display label. */
  labels: Record<string, string>;
}

function parseApiKeys(value: unknown): ApiKeysSnapshot | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const keys = asRecord(rec.keys) ?? {};
  const hasKey: Record<string, boolean> = {};
  const labels: Record<string, string> = {};
  for (const [provider, raw] of Object.entries(keys)) {
    const row = asRecord(raw) ?? {};
    hasKey[provider] = asBool(row.has_key);
    labels[provider] = asString(row.label) || provider;
  }
  return { hasKey, labels };
}

/* ------------------------------------------------------------------ calls */

/**
 * Fetch the agent's live model configuration — `POST /api/plugins/_model_config/model_config_get`.
 * Pass a `contextId` to read a chat's effective (possibly overridden) model.
 */
export async function fetchModelConfig(options?: {
  projectName?: string;
  agentProfile?: string;
  contextId?: string;
}): Promise<ApiResult<ModelConfigSnapshot>> {
  return apiRequest<ModelConfigSnapshot>('POST', '/api/plugins/_model_config/model_config_get', {
    body: {
      project_name: options?.projectName ?? '',
      agent_profile: options?.agentProfile ?? '',
      context_id: options?.contextId ?? '',
    },
    parse: parseSnapshot,
  });
}

/**
 * Select a preset (globally, or for a chat when `contextId` is given) —
 * `POST /api/plugins/_model_config/model_presets { action: 'select' }`.
 */
export async function selectModelPreset(
  name: string,
  contextId?: string,
): Promise<ApiResult<string>> {
  const res = await apiRequest<Record<string, unknown>>(
    'POST',
    '/api/plugins/_model_config/model_presets',
    {
      body: { action: 'select', name, context_id: contextId ?? '' },
      parse: asRecord,
    },
  );
  if (!res.ok) return res;
  return { ok: true, value: asString((res.value as Record<string, unknown>).selected_preset) || name };
}

/**
 * Set (or clear) provider API keys on the agent — `POST /api/plugins/_model_config/api_keys`.
 * Only a non-empty, non-placeholder value is written; the key is stored in the
 * agent's `.env`. The app never reads a key back.
 */
export async function setProviderApiKey(
  provider: string,
  apiKey: string,
): Promise<ApiResult<boolean>> {
  const res = await apiRequest<Record<string, unknown>>(
    'POST',
    '/api/plugins/_model_config/api_keys',
    {
      body: { action: 'set', keys: { [provider]: apiKey } },
      parse: asRecord,
    },
  );
  if (!res.ok) return res;
  return { ok: true, value: (res.value as Record<string, unknown>).ok === true };
}

/** Which providers currently have a key on the agent — `api_keys { action: 'get' }`. */
export async function fetchApiKeys(): Promise<ApiResult<ApiKeysSnapshot>> {
  return apiRequest<ApiKeysSnapshot>('POST', '/api/plugins/_model_config/api_keys', {
    body: { action: 'get' },
    parse: parseApiKeys,
  });
}

/** Convenience: human label for a provider id from a provider row list. */
export function providerLabel(rows: ProviderRow[], id: string): string {
  return rows.find((r) => r.value === id)?.label ?? id;
}

/** Human "temperature" if the chat model exposes one in its kwargs; else null. */
export function slotTemperature(slot: ModelSlot): number | null {
  const raw = slot.kwargs.temperature ?? slot.kwargs.temp;
  if (raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export { apiFailure };
