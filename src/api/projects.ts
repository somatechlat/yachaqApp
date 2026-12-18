import { apiRequest, type ApiResult } from './client';
import { apiFailure } from './errors';

/**
 * Real Agent-Zero / Yachaq projects API — `POST /api/projects { action, … }`
 * (`agent server api/projects.py` + `agent server helpers/projects.py`).
 *
 * Nothing here is mocked: every call is the same handler the web UI uses, and
 * every field below is a real field of the server's `BasicProjectData` /
 * `EditProjectData` / `GitStatusData` / `FileStructureInjectionSettings`.
 * Responses are validated at runtime (`parse*`) so a contract change fails
 * loudly instead of rendering invented data. Unknown keys returned by the
 * server (plugin "extended data", e.g. `llm`) are carried untouched in
 * `ProjectData.extras` and round-tripped on `update`, exactly like the web UI.
 *
 *  - `list`                    → `[{ name, title, description, color }]`
 *  - `load { name }`           → `EditProjectData`
 *  - `create { project }`      → `EditProjectData` (folder = `project.name`)
 *  - `clone { project }`       → `EditProjectData` (real `git clone`; `git_url`
 *                                required, `git_token` is transient — used for
 *                                the clone only, never persisted)
 *  - `update { project }`      → `EditProjectData`
 *  - `delete { name }`         → the deleted folder name
 *  - `activate { context_id, name }` / `deactivate { context_id }` → null
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Non-negative integer, or `null` when the value is not one (contract break). */
function asCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/* ------------------------------------------------------------------ shapes */

/** One row of `action: 'list'` — the agent's real project folder header. */
export interface ProjectListEntry {
  /** Real folder name under `usr/projects/`. */
  name: string;
  title: string;
  description: string;
  /** Real project colour (hex) or `''` — never invented. */
  color: string;
}

/** `FileStructureInjectionSettings` — the file tree injected into conversations. */
export interface ProjectFileStructure {
  enabled: boolean;
  maxDepth: number;
  maxFiles: number;
  maxFolders: number;
  maxLines: number;
  gitignore: string;
}

/** One `GitStatusData.last_commit` entry. */
export interface ProjectGitCommit {
  hash: string;
  message: string;
  author: string;
  date: string;
}

/** `GitStatusData` — real `git status` of the project folder (optional keys). */
export interface ProjectGitStatus {
  isGitRepo: boolean;
  remoteUrl: string;
  currentBranch: string;
  isDirty: boolean;
  untrackedCount: number;
  lastCommit: ProjectGitCommit | null;
  /** Real git error text when the status could not be read. */
  error: string | null;
}

/** `EditProjectData` — the full real project record (`load` / `create` / `update`). */
export interface ProjectData {
  name: string;
  title: string;
  description: string;
  instructions: string;
  includeAgentsMd: boolean;
  color: string;
  gitUrl: string;
  fileStructure: ProjectFileStructure;
  instructionFilesCount: number;
  knowledgeFilesCount: number;
  gitStatus: ProjectGitStatus;
  /** Unknown server/plugin keys (e.g. `llm`), carried untouched for `update`. */
  extras: Record<string, unknown>;
}

/** Wizard edits — the `BasicProjectData` fields the app owns. */
export interface ProjectEdits {
  title: string;
  description: string;
  instructions: string;
  includeAgentsMd: boolean;
  color: string;
  gitUrl: string;
  fileStructure: ProjectFileStructure;
}

/** `action: 'create'` input (`BasicProjectData` + the folder `name`). */
export interface CreateProjectInput extends ProjectEdits {
  name: string;
}

/** `action: 'clone'` input — the wire keys the web UI sends for a git clone. */
export interface CloneProjectInput {
  name: string;
  title: string;
  color: string;
  gitUrl: string;
  /** Transient credential: used for the clone only, never persisted. */
  gitToken: string;
  includeAgentsMd: boolean;
}

/** The `project` output data a chat context carries after `activate`. */
export interface ChatProjectRef {
  name: string;
  title: string;
  color: string;
}

/* ----------------------------------------------------------------- parsers */

function parseFileStructure(value: unknown): ProjectFileStructure | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const maxDepth = asCount(rec.max_depth);
  const maxFiles = asCount(rec.max_files);
  const maxFolders = asCount(rec.max_folders);
  const maxLines = asCount(rec.max_lines);
  if (
    typeof rec.enabled !== 'boolean' ||
    maxDepth === null ||
    maxFiles === null ||
    maxFolders === null ||
    maxLines === null ||
    typeof rec.gitignore !== 'string'
  ) {
    return null;
  }
  return {
    enabled: rec.enabled,
    maxDepth,
    maxFiles,
    maxFolders,
    maxLines,
    gitignore: rec.gitignore,
  };
}

function fileStructureToWire(settings: ProjectFileStructure): Record<string, unknown> {
  return {
    enabled: settings.enabled,
    max_depth: settings.maxDepth,
    max_files: settings.maxFiles,
    max_folders: settings.maxFolders,
    max_lines: settings.maxLines,
    gitignore: settings.gitignore,
  };
}

function parseGitCommit(value: unknown): ProjectGitCommit | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  return {
    hash: asString(rec.hash),
    message: asString(rec.message),
    author: asString(rec.author),
    date: asString(rec.date),
  };
}

function parseGitStatus(value: unknown): ProjectGitStatus {
  const rec = asRecord(value);
  return {
    isGitRepo: rec?.is_git_repo === true,
    remoteUrl: asString(rec?.remote_url),
    currentBranch: asString(rec?.current_branch),
    isDirty: rec?.is_dirty === true,
    untrackedCount: asCount(rec?.untracked_count) ?? 0,
    lastCommit: rec?.last_commit == null ? null : parseGitCommit(rec.last_commit),
    error: typeof rec?.error === 'string' ? rec.error : null,
  };
}

/** Core wire keys of `EditProjectData` — everything else is plugin extended data. */
const CORE_WIRE_KEYS: ReadonlySet<string> = new Set([
  'name',
  'title',
  'description',
  'instructions',
  'include_agents_md',
  'mcp_servers',
  'color',
  'git_url',
  'file_structure',
  'git_status',
  'instruction_files_count',
  'knowledge_files_count',
  'variables',
  'secrets',
]);

/** Runtime validator for one `EditProjectData` payload. */
export function parseProjectData(value: unknown): ProjectData | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const name = rec.name;
  if (typeof name !== 'string') return null;
  const fileStructure = parseFileStructure(rec.file_structure);
  const instructionFilesCount = asCount(rec.instruction_files_count);
  const knowledgeFilesCount = asCount(rec.knowledge_files_count);
  if (fileStructure === null || instructionFilesCount === null || knowledgeFilesCount === null) {
    return null;
  }
  const extras: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(rec)) {
    if (!CORE_WIRE_KEYS.has(key)) extras[key] = raw;
  }
  return {
    name,
    title: asString(rec.title),
    description: asString(rec.description),
    instructions: asString(rec.instructions),
    // `include_agents_md` defaults to enabled when missing (server contract).
    includeAgentsMd: rec.include_agents_md !== false,
    color: asString(rec.color),
    gitUrl: asString(rec.git_url),
    fileStructure,
    instructionFilesCount,
    knowledgeFilesCount,
    gitStatus: parseGitStatus(rec.git_status),
    extras,
  };
}

/** Runtime validator for one `action: 'list'` row. */
export function parseProjectListEntry(value: unknown): ProjectListEntry | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.name !== 'string') return null;
  return {
    name: rec.name,
    title: asString(rec.title),
    description: asString(rec.description),
    color: asString(rec.color),
  };
}

/**
 * Runtime validator for the `project` key a chat context carries in the poll
 * snapshot (`AgentContext.output_data["project"]`, set by `activate`). Returns
 * `null` when the context has no project bound.
 */
export function parseChatProjectRef(value: unknown): ChatProjectRef | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.name !== 'string') return null;
  return { name: rec.name, title: asString(rec.title), color: asString(rec.color) };
}

/* ---------------------------------------------------------------- envelope */

interface ActionEnvelope {
  ok: boolean;
  data?: unknown;
  error?: string;
}

function parseEnvelope(value: unknown): ActionEnvelope | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.ok !== 'boolean') return null;
  return {
    ok: rec.ok,
    data: rec.data,
    error: typeof rec.error === 'string' ? rec.error : undefined,
  };
}

/** `POST /api/projects` with one action; returns the handler's real `data`. */
async function projectAction(body: Record<string, unknown>): Promise<ApiResult<unknown>> {
  const res = await apiRequest<ActionEnvelope>('POST', '/api/projects', {
    body,
    parse: parseEnvelope,
  });
  if (!res.ok) return res;
  const env = res.value;
  if (!env.ok) {
    // The handler's real error text (`str(e)`), kept as the failure detail.
    return { ok: false, failure: apiFailure('server_error', env.error ?? 'projects action failed') };
  }
  return { ok: true, value: env.data };
}

/* ---------------------------------------------------------------- actions */

/** `action: 'list'` — the agent's real project folders. */
export async function fetchProjectList(): Promise<ApiResult<ProjectListEntry[]>> {
  const res = await projectAction({ action: 'list' });
  if (!res.ok) return res;
  const rows = Array.isArray(res.value) ? res.value : [];
  const entries: ProjectListEntry[] = [];
  for (const row of rows) {
    const entry = parseProjectListEntry(row);
    if (entry !== null) entries.push(entry);
  }
  return { ok: true, value: entries };
}

/** `action: 'load'` — the full real record used to prefill the wizard and detail. */
export async function loadProject(name: string): Promise<ApiResult<ProjectData>> {
  const res = await projectAction({ action: 'load', name });
  if (!res.ok) return res;
  const data = parseProjectData(res.value);
  if (data === null) {
    return { ok: false, failure: apiFailure('invalid_response', 'load returned an unexpected project shape') };
  }
  return { ok: true, value: data };
}

/** `action: 'create'` — creates the real folder `input.name` under `usr/projects`. */
export async function createProject(input: CreateProjectInput): Promise<ApiResult<ProjectData>> {
  const res = await projectAction({
    action: 'create',
    project: {
      name: input.name,
      title: input.title,
      description: input.description,
      instructions: input.instructions,
      include_agents_md: input.includeAgentsMd,
      color: input.color,
      git_url: input.gitUrl,
      file_structure: fileStructureToWire(input.fileStructure),
    },
  });
  if (!res.ok) return res;
  const data = parseProjectData(res.value);
  if (data === null) {
    return { ok: false, failure: apiFailure('invalid_response', 'create returned an unexpected project shape') };
  }
  return { ok: true, value: data };
}

/**
 * `action: 'update'` — edits the real project `project.name`. The wizard's
 * fields override the loaded record; unknown plugin keys round-trip untouched
 * (the web UI does the same), while derived/masked fields (`git_status`,
 * `secrets`, `variables`, `mcp_servers`, counts) are left to the server's merge.
 */
export async function updateProject(
  project: ProjectData,
  edits: ProjectEdits,
): Promise<ApiResult<ProjectData>> {
  const res = await projectAction({
    action: 'update',
    project: {
      ...project.extras,
      name: project.name,
      title: edits.title,
      description: edits.description,
      instructions: edits.instructions,
      include_agents_md: edits.includeAgentsMd,
      color: edits.color,
      git_url: edits.gitUrl,
      file_structure: fileStructureToWire(edits.fileStructure),
    },
  });
  if (!res.ok) return res;
  const data = parseProjectData(res.value);
  if (data === null) {
    return { ok: false, failure: apiFailure('invalid_response', 'update returned an unexpected project shape') };
  }
  return { ok: true, value: data };
}

/** `action: 'clone'` — a real `git clone` into a new project folder. */
export async function cloneProject(input: CloneProjectInput): Promise<ApiResult<ProjectData>> {
  const res = await projectAction({
    action: 'clone',
    project: {
      name: input.name,
      title: input.title,
      color: input.color,
      git_url: input.gitUrl,
      include_agents_md: input.includeAgentsMd,
      git_token: input.gitToken,
    },
  });
  if (!res.ok) return res;
  const data = parseProjectData(res.value);
  if (data === null) {
    return { ok: false, failure: apiFailure('invalid_response', 'clone returned an unexpected project shape') };
  }
  return { ok: true, value: data };
}

/** `action: 'delete'` — deletes the real project folder. Returns its name. */
export async function deleteProject(name: string): Promise<ApiResult<string>> {
  const res = await projectAction({ action: 'delete', name });
  if (!res.ok) return res;
  return { ok: true, value: typeof res.value === 'string' ? res.value : name };
}

/** `action: 'activate'` — binds the project to the real chat context. */
export async function activateProject(contextId: string, name: string): Promise<ApiResult<null>> {
  const res = await projectAction({ action: 'activate', context_id: contextId, name });
  if (!res.ok) return res;
  return { ok: true, value: null };
}

/** `action: 'deactivate'` — unbinds the project from the real chat context. */
export async function deactivateProject(contextId: string): Promise<ApiResult<null>> {
  const res = await projectAction({ action: 'deactivate', context_id: contextId });
  if (!res.ok) return res;
  return { ok: true, value: null };
}
