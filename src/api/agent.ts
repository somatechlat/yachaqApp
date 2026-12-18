import { apiRequest, type ApiResult } from './client';
import { apiFailure } from './errors';

/**
 * Real Agent-Zero / Yachaq server data API.
 *
 * Every function here calls a **live** `/api/<name>` endpoint on the paired
 * server (the same `helpers/api.py` handlers the web UI uses) over the device's
 * proof-of-possession session. Nothing is mocked, simulated, or fabricated: the
 * values returned are exactly what the connected agent reports. Response shapes
 * are validated at runtime (the `parse` validators) so a contract change fails
 * loudly rather than rendering wrong data.
 *
 * Endpoint map (agent server api/<name>.py → POST /api/<name>): the request body
 * is the handler's `input` dict; the response is the handler's JSON output.
 * Action endpoints such as `projects` return `{ ok, data | error }`.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/* --------------------------------------------------------------- projects */

export interface AgentProject {
  name: string;
  title: string;
  description: string;
  color: string;
}

/** `{ ok, data | error }` envelope used by action endpoints. */
interface ActionEnvelope {
  ok: boolean;
  data?: unknown;
  error?: string;
}

function parseEnvelope(value: unknown): ActionEnvelope | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.ok !== 'boolean') return null;
  return { ok: rec.ok, data: rec.data, error: typeof rec.error === 'string' ? rec.error : undefined };
}

function parseProject(value: unknown): AgentProject | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const { name, title, description, color } = rec;
  if (typeof name !== 'string') return null;
  return {
    name,
    title: typeof title === 'string' ? title : '',
    description: typeof description === 'string' ? description : '',
    color: typeof color === 'string' ? color : '',
  };
}

/**
 * Fetch the agent's active projects — `POST /api/projects { action: 'list' }`.
 * The list is exactly what the connected agent has on disk.
 */
export async function fetchProjects(): Promise<ApiResult<AgentProject[]>> {
  const res = await apiRequest<ActionEnvelope>('POST', '/api/projects', {
    body: { action: 'list' },
    parse: parseEnvelope,
  });
  if (!res.ok) return res;
  const env = res.value;
  if (!env.ok) {
    return { ok: false, failure: apiFailure('server_error', env.error ?? 'projects action failed') };
  }
  const rows = Array.isArray(env.data) ? env.data : [];
  const projects: AgentProject[] = [];
  for (const row of rows) {
    const project = parseProject(row);
    if (project !== null) projects.push(project);
  }
  return { ok: true, value: projects };
}

/* --------------------------------------------------------------- settings */

function parseSettings(value: unknown): Record<string, unknown> | null {
  return asRecord(value);
}

/**
 * Fetch the agent's full settings — `POST /api/settings_get`.
 * Returns the raw `settings.convert_out(...)` object; screens read the real
 * fields they need (model config, agent profile, etc.). Typed as a record and
 * validated per-field at the call site so no shape is invented here.
 */
export async function fetchAgentSettings(): Promise<ApiResult<Record<string, unknown>>> {
  const res = await apiRequest<Record<string, unknown>>('POST', '/api/settings_get', {
    body: {},
    parse: parseSettings,
  });
  return res;
}

/**
 * Write settings back to the agent — `POST /api/settings_set`.
 * `settings_set` merges a delta into the agent's real settings (the same
 * surface the web UI writes to), so app changes affect the real agent.
 */
export async function setAgentSettings(
  delta: Record<string, unknown>,
): Promise<ApiResult<Record<string, unknown>>> {
  const res = await apiRequest<Record<string, unknown>>('POST', '/api/settings_set', {
    body: delta,
    parse: parseSettings,
  });
  return res;
}
