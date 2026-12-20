# Agent Zero — Feature & Runtime Inventory

Researched 2026-12-15 from `agent-zero/` at `a6e41ca`. Companion to
`agent-zero-settings-inventory.md` (which covers the config panels only).
This is the checklist for **Yachaq** feature parity: what the product *does*.

**API routing:** `helpers/api.py:276` registers one rule `/api/<path:path>` →
`api/<path>.py`. Plugin handlers: `/api/plugins/<folder>/<handler>` →
`plugins/<folder>/api/<handler>.py`. User handlers: `usr/api/<path>.py`.
Auth stack per handler: `requires_auth` (session) → `requires_csrf`
(`X-CSRF-Token`) → `requires_api_key` (`X-API-KEY`) → `requires_loopback`.
External-API handlers (`api_message`, `api_reset_chat`, `api_terminate_chat`,
`api_files_get`, `api_log_get`) skip session/CSRF and take an API key instead.

---

# 0. THE BIG DISCOVERY — `_a0_connector`

`plugins/_a0_connector/` is a **remote-control surface built for companion apps**.
It is the closest thing to a ready-made Yachaq backend.

REST `api/v1/`:
`capabilities`, `chats_list`, `chat_get`, `chat_create`, `chat_delete`,
`chat_reset`, `compact_chat`, `message_send`, `log_tail`, `nudge`, `pause`,
`composer_controls`, `agents_list`, `agent_editor`, `agent_profile_set`,
`model_presets`, `model_switcher`, `token_status`, `projects`,
`settings_get/set`, `skills_list/activate/delete`, `installed_plugins`,
`browser_runtime`, `launcher_gateway_control/status`, `file_browser_transfer`

WS `ws_connector`: bounded history replay via paged
`connector_context_snapshot` with a `last_sequence` cursor.

**Decision required:** build Yachaq on `_a0_connector`, or on the core
`/api/*` + `SnapshotV1` poll path. See `docs/plans/…-design.md` §11.

---

# 1. AGENT PROFILES

## 1.1 What a profile is

`agents/` holds bundled profiles: `_example`, `agent0`, `default`, `developer`,
`hacker`, `researcher`, `tiny-local`.

| Part | Example | Purpose |
|---|---|---|
| `agent.yaml` | `agents/default/agent.yaml` | `title`, `description`, `context`; also `enabled`, `avatar`, `name` |
| `prompts/*.md` | `agents/agent0/prompts/agent.system.main.role.md` | per-profile prompt overrides, filenames must match core prompt names |
| `tools/*.py` | `agents/_example/tools/example_tool.py` | profile-local tools |
| `extensions/` | `agents/_example/extensions/agent_init/…` | profile-local extensions |
| `assets/avatar.webp` | written by Agent Editor | avatar |

## 1.2 Layered storage & merge order (`helpers/subagents.py`)

Later wins:

1. `agents/` (bundled, read-only)
2. `plugins/*/agents/` (plugin-provided)
3. `usr/agents/` (user custom)
4. `usr/projects/<project>/.a0proj/agents/` (project scope)

```python
class SubAgentListItem(BaseModel):
    name: str = ""; title: str = ""; description: str = ""; context: str = ""
    path: str = ""; origin: list[Origin] = []   # default|user|project|plugin
    enabled: bool = True; avatar: dict[str,str] | None = None

class SubAgent(SubAgentListItem):
    prompts: dict[str, str] = {}   # filename -> markdown content
```

`get_available_agents_dict(project_name)` applies project enable/disable
(`.a0proj/agents.json`) and drops disabled + `_example`.

## 1.3 Profile CRUD / import / export

| Endpoint | File | Input | Output | UI |
|---|---|---|---|---|
| `POST /api/agents` | `api/agents.py` | `{action:"list"}` | `{ok, data:[{key,label}]}` | pickers |
| `POST /api/subagents` | `api/subagents.py` | `{action:list\|load\|save\|delete, name, data?, context_id?}` | `{ok, data}` — save writes `usr/agents/<name>/agent.json` + `prompts/*.md` | programmatic CRUD |
| `POST /api/plugins/_agent_editor/agent_editor` | `plugins/_agent_editor/api/agent_editor.py` | see below | see below | **Agent Editor modal** `plugins/_agent_editor/webui/main.html` |
| `GET /api/plugins/_agent_editor/agent_editor_avatar` | `…/agent_editor_avatar.py` | `profile_id, v?, project_name?` | avatar image | |
| `POST /api/agent_profile_set` | `api/agent_profile_set.py` | `{context_id, agent_profile}` | `{ok, agent_profile, agent_profile_label}` | chat-top switcher |
| `POST /api/plugins/_migrate_agents/migration_preview\|migration_import` | `plugins/_migrate_agents/api/*` | import from Claude Code, Codex, OpenCode, Hermes, Pi, OpenClaw | preview + receipts | "Migrate Agents" |

`agent_editor` actions (scoped to `context_id` **or** `project_name`, else Global):

| action | input | output |
|---|---|---|
| `list` | `context_id?`, `project_name?` | `profiles:[{id,title,description,origin,origin_chain,built_in,scope_has_overrides,deletable,avatar,avatar_url,enabled,available}]` |
| `load` | `profile_id`, `mode:"easy"\|"advanced"` | `state:{profile, prompts[…], prompts_complete, tools:{policy,effective_policy,has_override,catalog}, skills:{…}, model_presets, model_preset}` |
| `prompts` | `profile_id` | full prompt catalog |
| `quick_create` | `title, instructions, tool_policy?` | `{profile_id, effective_profile, written[], deleted[], warnings[]}` |
| `plan` / `save` | `patch:{profile_id, creating?, editor_mode, metadata:{set,reset}, prompts:{set,reset}, model_preset, tool_policy:{mode,default,mcp_default,allowed,blocked}, skill_policy}` | plan → `{written[],deleted[],warnings[]}`; save → + `effective_profile` |
| `set_enabled` | `profile_id, enabled, active_context_id?` | receipt + active profile |
| `duplicate` | `profile_id` | `{profile_id,title,profiles[],receipt}` |
| `plan_remove_changes` / `remove_changes` | `profile_id, destructive, confirm?` | sparse-restore plan / receipt |
| `delete_impact` | `profile_id` | `{impact:{files,references,sessions…}}` |
| `plan_delete` / `delete` | `profile_id, confirm:true` | custom-profile deletion |

Limits (`plugins/_agent_editor/helpers/editor.py:22-35`): profile id
`^[a-z0-9][a-z0-9_-]{0,62}[a-z0-9]$`, `MAX_PROMPT_BYTES=512KiB`,
`MAX_PROMPTS_BYTES=2MiB`, `MAX_AVATAR_BYTES=8MiB`. Writes only to
`usr/agents/<id>` or `usr/projects/<p>/.a0proj/agents/<id>`; atomic staged
writes with snapshot rollback. Prompt editor: ACE markdown in Advanced mode.

## 1.4 What `agent_profile` switches at runtime

- Settings default `agent_profile` (`helpers/settings.py:611`).
- `initialize.py:7-47` builds
  `AgentConfig(profile=settings["agent_profile"],
  knowledge_subdirs=[agent_knowledge_subdir, "default"], mcp_servers=…)`.
- Prompt resolution (`agent.py:696-716` → `subagents.get_paths(self,"prompts")`):
  `project/.a0proj/agents/<p>/prompts` → `project/.a0proj/prompts` →
  `usr/agents/<p>/prompts` → `plugins/*/agents/<p>/prompts` →
  `agents/<p>/prompts` → `usr/prompts` → plugin prompts → `prompts/` core.
- Core prompts `prompts/` ≈ 75 files (`agent.system.main.*`, `agent.system.tool.*`,
  `fw.*`, `agent.context.*`, `agent.system.projects.*`, `agent.system.skills*`,
  `agent.system.mcp_*`).
- Per-chat switch: `api/agent_profile_set.py` re-runs
  `initialize_agent(override_settings={"agent_profile":…})`, replaces
  `context.config` + `context.agent0.config`, persists, notifies other tabs.
- Per-message override: `api/api_message.py:47-91` (`agent_profile`, only on a new
  context or a matching existing one).
- Delegation: `tools/call_subordinate.py:_validate_subordinate_profile`.
- Per-profile plugin config + tool/skill policy scoped by `(project_name, agent_profile)`.
- `helpers/projects.py:reconcile_agent_profile(s)` keeps loaded chats valid when
  profiles are disabled/deleted.
- `helpers/state_snapshot.py:129-141` injects `agent_profile` +
  `agent_profile_label` into every context row.

---

# 2. CHAT & MESSAGES

## 2.1 Chat lifecycle

| Endpoint | File | Input | Output / side effects | UI |
|---|---|---|---|---|
| `/api/chat_create` | `api/chat_create.py` | `{project_name?, current_context?, new_context?}` | `{ok, ctxid, message}` | sidebar "New chat" |
| `/api/chat_load` | `api/chat_load.py` | `{chats:[jsonStr,…]}` | `{message, ctxids:[…]}` — ids stripped → new ids | "Load Chat" |
| `/api/chat_remove` | `api/chat_remove.py` | `{context}` | cancels scheduler tasks, `reset()`, `AgentContext.remove`, `remove_chat` | row delete |
| `/api/chat_reset` | `api/chat_reset.py` | `{context}` | `{message:"Agent restarted."}` | chat-top reset |
| `/api/chat_export` | `api/chat_export.py` | `{ctxid}` | `{message, ctxid, content}` | download |
| `/api/api_reset_chat` | `api/api_reset_chat.py` | `{context_id}` (key) | clears, keeps alive | external |
| `/api/api_terminate_chat` | `api/api_terminate_chat.py` | `{context_id}` (key) | **deletes** | external |
| `/api/nudge` | `api/nudge.py` | `{ctxid}` | kills process, unpauses, `fw.msg_nudge.md` | |
| `/api/pause` | `api/pause.py` | `{paused:bool, context}` | `{message, pause}` | pause |
| `/api/stop` | `api/stop.py` | `{context}` | `{message, context, stopped}` | stop |
| `/api/history_get` | `api/history_get.py` | `{context}` | `{history, tokens}` | History modal |
| `/api/ctx_window_get` | `api/ctx_window_get.py` | `{context}` | `{content, tokens}` | ctx-window indicator |
| `/api/chat_files_path_get` | `api/chat_files_path_get.py` | `{ctxid}` | `{ok, path}` | chat "files" |

Persistence: `usr/chats/<ctxid>/chat.json` (atomic), messages in
`usr/chats/<ctxid>/messages/`. `AgentContextType.BACKGROUND` is never persisted.

## 2.2 Sending messages

| Endpoint | Input | Output | Behaviour |
|---|---|---|---|
| `POST /api/message` | JSON `{text, context, message_id?}` **or** multipart `{text, context, message_id?, attachments[]}` | waits → `{message, context}` or `{message:"Model not configured.", model_not_configured:true, context}` | attachments → `usr/uploads/`, `user_message_ui` hook, `mq.log_user_message`, `context.communicate(UserMessage(...))` |
| `POST /api/message_async` | same | `{message:"Message received.", context}` immediately | **the WebUI send path** |
| `POST /api/api_message` | `{context_id?, message, attachments?:[{filename, base64}], lifetime_hours=24, project_name?, agent_profile?}` (key) | `{context_id, response}` | external API |
| `POST /api/upload` | multipart `file` (multi) | `{filenames[], files:[{filename,size,sha256,…}]}` | atomic stream to `usr/uploads/` |
| `POST /api/message_queue_add` | `{context, text, attachments:[filenames], item_id?}` | `{ok, item_id, queue_length}` | queue UI |
| `POST /api/message_queue_send` | `{context, item_id?, send_all?}` | `{ok, sent_item_id}` / `{ok, sent_count}` | |
| `POST /api/message_queue_remove` | `{context, item_id?}` | `{ok, remaining}` | null clears all |

Queue items live in `context.data["message_queue"]` with `message_queue_seq`;
`output_data["message_queue"]` mirrors `{id, seq, text(≤100), attachments[], attachment_count}`.

Composer behaviour: while running, typed text enqueues and Enter sends the queue;
empty composer + running = Stop; per-chat drafts; triple-backtick Enter = code
block; global send latch prevents duplicate `message_async`; model-setup gate
intercepts `model_not_configured`.

## 2.3 Streaming = snapshot deltas (NOT token streams)

There is no per-token HTTP stream. The UI synchronises via **state snapshots**:

- WS: `POST /api/ws_webui` (Socket.IO) — `state_push`, `server_restart`, and
  `state_request` with `{context, log_from, notifications_from, timezone, collections_delta}`.
- HTTP fallback: `POST /api/poll` with the same payload.

`SnapshotV1` (`helpers/state_snapshot.py:17-32`):

```python
{deselect_chat: bool, context: str,
 contexts: list[dict] | None, tasks: list[dict] | None,
 logs: list[dict], log_guid: str, log_version: int,
 log_progress: str|int, log_progress_active: bool, paused: bool,
 notifications: list[dict], notifications_guid: str, notifications_version: int}
```

- `contexts[i]` = `AgentContext.output()` (`agent.py:196-218`):
  `{id, name, created_at, no, log_guid, log_version, log_length, paused,
  last_message, type:"user"|"task"|"background", running, output_data}` plus
  `agent_profile`, `agent_profile_label`, `message_queue`.
- `logs[i]` = `LogItem.output()` (`helpers/log.py:199-208`):
  `{no, id, type, heading, content, kvps, timestamp, agentno}`.
  Incremental via `log_from = log_version`. Streaming model output updates the
  same item's `content` (`response` type).
- Log types (`helpers/log.py:44-59`): `agent, browser, code_exe, subagent, error,
  hint, info, progress, response, tool, mcp, input, user, util, warning`.

## 2.4 Message rendering

`webui/js/messages.js` (3,479 lines); `getMessageHandler(type)` (line 148) maps:
`user, agent, response, tool, mcp, subagent, warning, rate_limit, error, info,
util, hint, model_setup_gate` (+ plugin handlers).

- **Process steps / tool calls**: grouped (`webui/components/messages/process-group/process-group-dom.js`),
  `drawProcessStep` (messages.js:1302), collapse, detail modals, 50-step paging,
  per-type accent badges (`TXT` text_editor, `MEM` memory).
- **Actions**: Detail, Copy, Speak (TTS `webui/js/tts-service.js`).
- **Images/artifacts**: `GET /api/image_get?path=…` (`api/image_get.py`), cached,
  sandboxed SVG CSP; non-image → type icons from `webui/public/*.svg`.
  Upload previews: `/api/image_get?path=/a0/usr/uploads/<file>`.
- Utility messages hideable; bounded previews; virtualised message window with
  top/bottom navigation.
- Markdown safety `webui/js/safe-markdown.js`, markdown modal, image viewer,
  full-screen input modal.

## 2.5 Chat sidebar

`webui/components/sidebar/chats/` + plugins:

| Capability | Endpoint | Where |
|---|---|---|
| Chat list with **subagent tree** (`parent_context_id`, indented children) | snapshot `contexts[]` | `chat-tree.html` |
| Rename (manual + Utility-Model generated) | `/api/plugins/_chat_naming/chat_name` `{action:get\|generate\|set, kind, item_id, name?}` | `_chat_naming` |
| Pin chats/tasks/projects | `/api/plugins/_pin_to_top/toggle_pin` `{kind,item_id}`, `/get_pins` | `_pin_to_top` |
| Project folders, sorting, drag order, move | `/api/plugins/_sidebar_folders/layout`, `/move_chat` | `_sidebar_folders` |
| **Search chats** (≤200 chars, full text) | `/api/plugins/_sidebar_folders/search` `{query}` | `helpers/search.py` |
| Export / import | `/api/chat_export`, `/api/chat_load` | |
| **Chat branching** (fork from a message) | `/api/plugins/_chat_branching/branch_chat` | `_chat_branching` |
| **Chat compaction** (→ summary) | `/api/plugins/_chat_compaction/compact_chat` | `_chat_compaction` |
| **Goal strip** (`/goal`) | `/api/plugins/_goal/goal` `{action:get\|set\|update\|pause\|resume\|delete, context_id, objective?, created_by?, token_budget?}` | `_goal` |
| **Slash commands** | `/api/plugins/_commands/commands` `{action:list_effective\|list_scope\|get\|save\|delete\|duplicate\|scope_info\|resolve}` | `_commands` |

## 2.6 Files & artifacts

| Endpoint | Notes |
|---|---|
| `POST /api/api_files_get` | key; `{paths:[…]}` → contents (base64) |
| `GET /api/api_log_get` | key; log export |
| `POST /api/file_info` | `{path}` → `FileInfo` TypedDict |
| `api/get_work_dir_files.py` | `GET ?path=$WORK_DIR&limits=1` → `{data, limits}` |
| `api/upload_work_dir_files.py` | `files[]`, 413 on `FileLimitExceeded` |
| `api/download_work_dir_file(s).py` | streamed, `X-Content-SHA256`, `Content-Length` |
| `api/edit_work_dir_file.py`, `api/delete_work_dir_file(s).py`, `api/rename_work_dir_file.py`, `api/extract_work_dir_archive.py` | full file manager |
| `api/file_browser_connections.py`, `api/file_browser_settings.py` | remote connections (`helpers/file_connections.py`) |

---

# 3. CONTEXTS, TASKS & SUBAGENTS

## 3.1 `AgentContext` (`agent.py`)

- Types (`agent.py:50-53`): `USER="user"`, `TASK="task"`, `BACKGROUND="background"`.
- Fields (`agent.py:64-112`): `id` (8-char), `name`, `config`, `data`, `output_data`,
  `log`, `paused`, `streaming_agent`, `task`, `created_at`, `type`, `no`,
  `last_message`, `agent0`.
- Data keys: `project`, `chat_model_override`, `lifetime_hours`, `message_queue`,
  `message_queue_seq`, `_persist_chat_saved`, `parent_context_id`,
  `parent_agent_number`, `parent_context_kind`, `parent_context_label`,
  `subordinate_slot`, `loaded_skills`, `skills_chat_*`, `_recall_memories_*`.
  Agent-level: `_superior`, `_subordinate`, `_subordinates`, `ctx_window`,
  `responses_state`, `responses_tool_name_map`, `responses_computer_session_id`.
- Log (`helpers/log.py`): `guid`, `updates` (version = `len(updates)`), `logs`;
  `output(start=…)`; `set_progress`; `ProgressUpdate = persistent|temporary|none`.
- Lifecycle: `communicate(msg, broadcast_level)` (agent.py:269-286),
  `reset()`, `nudge()`.

## 3.2 Task scheduler (`helpers/task_scheduler.py`)

```python
TaskState(str, Enum)  # IDLE, RUNNING, ERROR
class TaskSchedule(BaseModel): minute, hour, day, month, weekday, timezone
class TaskPlan(BaseModel): todo: list[datetime], in_progress, done
class BaseTask(BaseModel):
    uuid, context_id, state, name, system_prompt, prompt, plugin_name,
    attachments: list[str], project_name, project_color,
    created_at, updated_at, last_run, last_result
class ScheduledTask(BaseTask): type="scheduled", schedule, schedule_anchor
class AdHocTask(BaseTask):    type="adhoc", token: str
class PlannedTask(BaseTask):  type="planned", plan: TaskPlan
```

`serialize_task` adds `next_run`, `dedicated_context`, `project:{name,color}`.

| Endpoint | Input → Output |
|---|---|
| `POST /api/scheduler_tick` | `{timezone?}` → `{scheduler:"tick", timestamp, tasks_count, tasks}` — **loopback only** |
| `/api/plugins/_scheduler/scheduler_tasks_list` | `{timezone?}` → `{ok, tasks}` |
| `…/scheduler_task_create` | `{name, system_prompt, prompt, state, attachments, project_name?, schedule\|token\|plan, timezone?}` |
| `…/scheduler_task_update`, `…/scheduler_task_delete`, `…/scheduler_task_run` | update / delete by uuid / run now |

UI: Scheduled Tasks modal `plugins/_scheduler/webui/scheduler/`, sidebar Tasks
list `plugins/_scheduler/webui/sidebar/`, welcome card. Agent tool:
`plugins/_scheduler/tools/scheduler.py` + `agent.system.tool.scheduler.md`.
Plugin-native tasks via `run_scheduled_task(task, cancel_event)`.

## 3.3 Subagents

Spawned by `tools/call_subordinate.py` — `execute(message="", reset="",
context_id="", **kwargs)` creates/uses a child context with
`parent_context_id`, `parent_agent_number`, `parent_context_kind`,
`parent_context_label`, `subordinate_slot`; validates `profile`;
registers `_superior/_subordinate/_subordinates`. Prompts
`agent.system.tool.call_sub.md`, `fw.msg_from_subordinate.md`, `fw.hint.call_sub.md`.
Parallel delegation `tools/parallel.py` + `agent.system.tool.parallel.md`.
Listed in the sidebar chat tree with running animation.

## 3.4 Projects (`helpers/projects.py`, `api/projects.py`)

`usr/projects/<name>/` with `.a0proj/` meta dir: `instructions/` (additional
instruction files), `agents/` (project profiles), `agents.json` (per-profile
enable), knowledge folder, secrets, MCP config, `FileStructureInjectionSettings`,
`SubAgentSettings`, `BasicProjectData` (projects.py:30-41).

`POST /api/projects` actions: `list`, `list_options`, `load`, `create`, `clone`
(git URL + token, PROGRESS/SUCCESS/ERROR notifications), `update`, `delete`,
`activate` (per `context_id`), `deactivate`, `file_structure`.
UI `webui/components/projects/` (create/edit/list/selector, tabs: basic-data,
instructions, llm, mcp, secrets, skills, file-structure).

Projects scope: settings, MCP, LLM preset, secrets/vars, skills, AGENTS.md +
instruction files (injected via `prompts/agent.protocol.projects.*`,
`agent.system.projects.*`), agent profiles, knowledge, chats, workdir.

## 3.5 Notifications (`helpers/notification.py`)

```python
NotificationType = INFO|SUCCESS|WARNING|ERROR|PROGRESS
NotificationPriority = NORMAL(10)|HIGH(20)
# output: {no, id, type, priority, title, message, detail(HTML), timestamp, display_time, read, group}
```

| Endpoint | Input → Output |
|---|---|
| `/api/notification_create` | `{type, priority, message*, title, detail, display_time=3, group, id}` |
| `/api/notifications_history` | → `{notifications, guid, count}` |
| `/api/notifications_clear`, `/api/notifications_mark_read` | |

Delivered live through snapshot `notifications[]` with `notifications_guid/version`
deltas. Tunnel channel keeps a `deque(maxlen=50)`.

---

# 4. KNOWLEDGE BASE

## 4.1 Structure

- `knowledge/` — built-in self-knowledge: `main/about/{identity,architecture,
  capabilities,configuration,setup-and-deployment}.md`; reserved `fragments/`,
  `instruments/`, `solutions/`.
- `usr/knowledge/<subdir>/main/` — user knowledge (subdir from
  `agent_knowledge_subdir`, default `custom`; `initialize.py:15` always appends
  `default`).
- Projects expose `knowledge_files_count`.

## 4.2 Ingestion (all in the `_memory` plugin)

| Endpoint | Input → Output | UI |
|---|---|---|
| `/api/plugins/_memory/import_knowledge` | multipart `files[]` + `ctxid` → `{message:"Knowledge Imported", filenames:[≤5]}`, then `Memory.reload` re-embeds | drag/drop, composer paperclip |
| `/api/plugins/_memory/knowledge_reindex` | `{ctxid}` → re-import/re-index | dashboard |
| `/api/plugins/_memory/knowledge_path_get` | `{ctxid}` → path info | "open folder" |
| `/api/plugins/_memory/memory_dashboard` | `{action:search\|delete\|bulk_delete\|update\|get_memory_subdirs\|get_current_memory_subdir, memory_subdir, memory_id(s)?, search?, area?, limit?}` | **Memory dashboard** |

Document Q&A is separate: `plugins/_document_query/`.

## 4.3 Runtime (embeddings, RAG)

- Store: **FAISS** via `plugins/_memory/helpers/memory.py` (`MyFaiss(FAISS)`,
  `abs_db_dir(memory_subdir)`, `abs_knowledge_dir(knowledge_subdir)`,
  `Memory.reload(agent)`, `asimilarity_search_with_score_by_vector`).
- Embedding models resolved per-call via `models.py` / `_model_config`; local
  sentence-transformers preloaded in `preload.py`.
- Recall flow: `_memory` extensions `monologue_start/_10_memory_init.py`,
  `message_loop_prompts_after/_50_recall_memories.py` (one embedding per query,
  reused for memory + solutions), `monologue_end/_50_memorize_fragments.py`,
  `_51_memorize_solutions.py`; prompts `agent.system.memories.md`,
  `agent.system.solutions.md`, `memory.*.md`.
- Memory tool: `action = load|save|delete|forget` (`plugins/_memory/tools/memory.py`);
  `load` takes `threshold`/`limit`; custom log type `memory` with `MEM` badge.
- **Caution:** every knowledge endpoint lives inside `_memory` and may be absent
  if that plugin is disabled.

---

# 5. EVERYTHING ELSE

## 5.1 Core tools (`tools/`)

`call_subordinate.py`, `response.py` (only loop-breaking tool; `break_loop`
contract — free text never ends the loop), `parallel.py`, `skills_tool.py`,
`document_query.py`, `vision_load.py`, `unknown.py`.
Disabled: `browser*._py`, `knowledge_tool._py`.
Tool policy gate `helpers/tool_policy.py` + `plugins/_tool_access/`
(per project/profile allow/block incl. per-action ids `local:…`, `plugin:…`, `mcp:…`).

## 5.2 Plugin capabilities

| Capability | Plugin | Endpoints / surfaces |
|---|---|---|
| **Browser tool + panel** | `_browser` (Playwright) | `/api/plugins/_browser/{status,stop,extensions,host_browser_setup}`, WS `ws_browser`, canvas `canvas:browser` |
| **Code/terminal execution** | `_code_execution` | terminal/Python/Node tools, log type `code_exe` |
| **Desktop control** | `_desktop` | `/api/plugins/_desktop/desktop_session`, WS, canvas `canvas:desktop` |
| **Text editor tool** | `_text_editor` | read/write/patch, `TXT` badge |
| **Shared editor** | `_editor` | `/api/plugins/_editor/editor_session`, `ws_editor`, `canvas:editor` |
| **Office docs** | `_office` (LibreOffice) | `/api/plugins/_office/office_session`, `ws_office` |
| **TTS (voice out)** | `_kokoro_tts` | `POST /api/plugins/_kokoro_tts/synthesize` `{text}` → `{success, audio(base64 wav), mime_type}`; `status` |
| **STT (voice in)** | `_whisper_stt` | `POST /api/plugins/_whisper_stt/transcribe` `{audio, ctxid?}` → `{success, text, language}` |
| **Web search** | `_search_engine` | local SearXNG |
| **Memory / knowledge** | `_memory` | §4 |
| **Scheduler** | `_scheduler` | §3.2 |
| **Model config** | `_model_config` | `/api/plugins/_model_config/{model_config_get,model_config_set,model_presets,model_override,model_search,api_keys}`, chat-top switcher, per-chat `chat_model_override` |
| **OAuth providers** | `_oauth` | `start_login`, `start_device_login`, `poll_device_login`, `manual_callback`, `models`, `status`, `disconnect` |
| **Chat extras** | `_chat_naming`, `_chat_branching`, `_chat_compaction`, `_pin_to_top`, `_sidebar_folders`, `_goal`, `_commands`, `_context_window`, `_context_doctor` | §2.4 |
| **Integrations** | `_telegram_integration`, `_whatsapp_integration` (incl. `qr_code`), `_email_integration`, `_a2a_chat` | bot chats |
| **Time travel** | `_time_travel` | `history_list/history_diff/history_present/history_preview/history_revert/history_snapshot/history_travel/history_workspaces` |
| **Cleaner** | `_a0_cleaner` | `/api/plugins/_a0_cleaner/cleaner` |
| **Plugin management** | `_plugin_installer`, `_plugin_scan`, `_plugin_validator` | Plugin Hub |
| **Skills** | `_skills` + `skills/` | `/api/skills`, `/api/skills_scan`, `/api/skills_import`, `/api/skills_import_preview`, `/api/plugins/_skills/skills_catalog` |
| **Behavior / safety** | `_behavior_adjustment`, `_infection_check`, `_wait`, `_error_retry`, `_notify_user`, `_promptinclude`, `_onboarding`, `_whats_new`, `_discovery`, `_a0_acp` | |

## 5.3 A0 MCP server (expose Agent Zero to other agents)

`helpers/mcp_server.py`, configured by settings `mcp_servers`:

- **`send_message(message, attachments?, chat_id?, persistent_chat?)`** →
  `ToolResponse{response, chat_id}`. New chat → `BACKGROUND` (deleted after run
  unless `persistent_chat`); `chat_id` forces persistence. Attachments are paths
  or web URLs.
- **`finish_chat(chat_id)`** → resets + removes the persistent chat (destructive).

MCP client side: `mcp_servers` setting + `api/mcp_servers_status.py`,
`api/mcp_servers_apply.py`, `api/mcp_server_scan.py`,
`api/mcp_server_get_detail.py`, `api/mcp_server_get_log.py`.

## 5.4 RFC / remote execution

`POST /api/rfc` (`api/rfc.py`, no auth/CSRF) → `runtime.handle_rfc(input)` —
Remote Function Call used in dev to run helpers inside the Dockerised runtime
(used by `image_get`, `file_info`, workdir endpoints).

## 5.5 Lifecycle & ops

| Endpoint | Output |
|---|---|
| `/api/self_update_get` | `{success, supported: is_dockerized, …update_info, pending?}` |
| `/api/self_update_schedule` | schedules update (Docker only) |
| `/api/self_update_tags` | selector options |
| `/api/backup_create` | `{include_patterns, exclude_patterns, include_hidden, backup_name, patterns?}` |
| `/api/backup_get_defaults` | `{success, default_patterns:{include,exclude}, metadata}` |
| `/api/backup_inspect` | multipart `backup_file` |
| `/api/backup_preview_grouped`, `backup_restore_preview`, `backup_restore`, `backup_test` | |
| `/api/restart` | reload |
| `/api/cache_reset` | loopback only |
| `/api/health` | `{gitinfo, error?}` |
| `/api/logout`, `/api/csrf_token`, `/api/settings_get`, `/api/settings_set`, `/api/settings_workdir_file_structure`, `/api/plugins`, `/api/plugins_list`, `/api/load_webui_extensions` | |

## 5.6 Banners & welcome

`POST /api/banners` — cards `{id, type:"info"|"warning"|"error"|"hero"|"feature",
priority, title, html, description, thumbnail, icon, cta_text, cta_action,
dismissible}`; CTA actions `open-plugin-config:<folder>`, `open-plugin-hub`,
`open-url:<url>`. UI `webui/components/welcome/` + `_discovery`, `_whats_new`,
`_onboarding`.

## 5.7 Right canvas surfaces (`canvas:<id>`)

`webui/js/surfaces.js` (`registerSurface/open/dock/recordMode`,
`normalizeSurfaceId`), `webui/components/canvas/`, extension points
`right_canvas_register_surfaces`, `right-canvas-panels`.
Surfaces: **`canvas:files`**, **`canvas:editor`**, **`canvas:browser`**,
**`canvas:desktop`**, office sessions, plugin panels.
Contract: rail + docked shell ≥768px; mobile routes to floating modals;
visibility entries `canvas:<id>` per device.

## 5.8 Extension points (parity hooks)

Python (`extensions/python/` + plugin `extensions/python/<point>/`):
`agent_init, banners, before_main_llm_call, error_format, hist_add_before,
hist_add_tool_result, job_loop, message_loop_{start,end,result,prompts_before,prompts_after},
monologue_{start,end}, process_chain_end, reasoning_stream{,_chunk,_end},
response_stream{,_chunk,_end}, startup_migration, system_prompt,
tool_execute_{before,after}, user_message_ui, util_model_call_before,
webui_ws_{connect,disconnect,event}`, plus per-function hooks
`extensions/python/_functions/<module>/<qualname>/<start|end>/`.

WebUI (`extensions/webui/` + plugin equivalents): `fetch_api_call_{before,after}`,
`json_api_call_{before,after}`, `get_message_handler`, `get_tool_message_handler`,
`get_process_step_types`, `initFw_end`, `right_canvas_register_surfaces`,
`right-canvas-panels`, `set_messages_{before,after}_loop`, `webui_ws_push`.

---

# 6. Cautions for Yachaq parity

1. **Streaming = snapshot deltas**, not token streams. Implement the
   `SnapshotV1` envelope exactly, including `log_from`/`log_version` incremental
   logs and `notifications_*`.
2. **`model_not_configured: true`** is a first-class UI state from
   `/api/message_async` — reproduce the model-setup gate flow.
3. **`message_id`** matters: send it so optimistic user rows merge with backend
   log entries.
4. **Chat import drops `id`** — imported chats always get new ctxids.
5. **`BACKGROUND` contexts must never be listed** (snapshot already filters them).
6. Per-profile plugin config and tool/skill policies are **scoped objects**
   `(project_name, agent_profile)`, not flat settings.
7. **`_memory`-owned knowledge endpoints may be absent** when the plugin is disabled
   — detect and degrade gracefully.
8. `api_terminate_chat` **deletes**; `api_reset_chat` only clears. Use terminate
   for test/scratch cleanup (verified 2026-12-15).

# 7. Resolution — no `yachaq-companion` plugin is needed

The original plan called for a dedicated `yachaq-companion` plugin to expose the
~6 surfaces the connector did not cover (knowledge, scheduler/tasks,
notifications, chat export/import, `image_get`, full model/API-key config).
**This was verified unnecessary on 2026-12-15.**

The device-auth gate added to `helpers/api.py::requires_auth` accepts a paired
device (proof-of-possession + bearer token) as an alternative to the web session,
and it gates **every** `ApiHandler`. Since all the gap handlers use the default
posture (`requires_auth=True`, `requires_csrf=True`, `required_scope=None`), a
paired device reaches them through their **existing** endpoints — no duplicate
surface to build or maintain:

| Gap surface | Existing handlers | Posture |
|---|---|---|
| Knowledge import / reindex / dashboard | `plugins/_memory/api/{import_knowledge,knowledge_reindex,memory_dashboard}` | `auth=True` |
| Scheduler / task CRUD + run | `plugins/_scheduler/api/*` | `auth=True` |
| Notifications history / clear / mark-read | `api/{notifications_history,notifications_clear,notifications_mark_read,notification_create}` | `auth=True` |
| Chat export / load / import | `api/{chat_export,chat_load}` | `auth=True` |
| Image fetch | `api/image_get` | `auth=True` |
| Model config + API keys | `plugins/_model_config/api/{model_config_get,model_config_set,model_override,model_presets,model_search,api_keys}` | `auth=True` |

CSRF is waived for signed device requests (PoP already defeats CSRF), so these
are reachable by the app with the same signed-request flow as the connector.

**Decision:** drop the `yachaq-companion` plugin entirely. Yachaq's data plane is
the `_a0_connector` REST + WS for its 35 features **plus** these existing core and
plugin endpoints for the rest, all behind the one device-auth gate. The only
purpose-built backend additions that remain are `helpers/mobile_auth.py`
(pairing/PoP) and the `ui_preferences` sync key — both done.
