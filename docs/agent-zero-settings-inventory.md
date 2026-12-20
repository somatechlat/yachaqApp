# Agent Zero — Settings & Configuration Inventory

Researched 2026-12-15 from `agent-zero/` at commit `a6e41ca`.
This is the checklist for **Yachaq** settings parity. Every row here must exist in the app.

---

## 1. Settings shell & save flow

| Item | Detail |
|---|---|
| Modal shell | `webui/components/settings/settings.html` |
| Shell store | `webui/components/settings/settings-store.js` (Alpine store `settings`) |
| Persisted UI state | `localStorage["settingsActiveTab"]`, `location.hash` `#section-…` |
| Load | `settings_get` (GET/POST) → `{settings, additional}` |
| Save | `settings_set` with `{settings, browser_timezone}` → `{settings, additional}`; fires `settings-updated` |
| Footer | Save (`saveAndClose`) / Cancel (`closeSettings()`) |

**Tabs** — id: label → sections:

| Tab | Sections |
|---|---|
| `agent` "Agent Settings" | `section-agent-config`, `section-models-summary`, `section-voice`, `section-workdir`, `section-locale`, `section-interface`, `section-agent-plugins` |
| `file-browser` "File Browser" | `section-files-appearance`, `section-files-remote`, `section-files-limits`, `section-files-archives` |
| `skills` "Skills" | `section-skills-list`, `section-skills-import`, `section-skills-scan` |
| `external` "External Services" | `section-api-keys`, `section-litellm`, `section-secrets`, `section-auth`, `section-external-api`, `section-tunnel`, `section-external-plugins` |
| `mcp` "MCP/A2A" | `section-mcp-client`, `section-mcp-server`, `section-a2a-server` |
| `developer` "Developer" | `section-dev` |
| `backup` "Check for updates" | `section-self-update`, `section-backup-restore` |

Sub-modal map (`FIELD_BUTTON_MODAL_BY_ID`): `mcp_servers_config` → `settings/mcp/client/mcp-servers.html`; `backup_create` → `settings/backup/backup.html`; `backup_restore` → `settings/backup/restore.html`; `show_a2a_connection` → `settings/a2a/a2a-connection.html`; `external_api_examples` → `settings/external/api-examples.html`.

---

## 2. `settings_get` / `settings_set` shapes

### `settings_get` response (`SettingsOutput`)

```
{ "settings": { …all Settings keys… },
  "additional": {
     "chat_providers":      [ {value,label, …provider field options} ],
     "embedding_providers": [ …same… ],
     "agent_subdirs":       [ {value,label} ],
     "knowledge_subdirs":   [ {value,label} ],
     "timezones":           [ {value,label} ],
     "resolved_timezone":   str,
     "is_dockerized":       bool,
     "runtime_settings":    { "uvicorn_access_logs_enabled": bool }
  } }
```

### `settings_set` request

`{"settings": {…partial or full Settings…}, "browser_timezone": "<IANA>"}` — a bare
settings object is also accepted (`input.get("settings", input)`). `convert_in()`
merges the delta and converts `*_kwargs` env-text back into dicts.

### Storage

| Store | Holds |
|---|---|
| `usr/settings.json` | all non-secret keys |
| `usr/.env` | `AUTH_LOGIN`, `AUTH_PASSWORD`, `RFC_PASSWORD`, `ROOT_PASSWORD`, `API_KEY_<PROVIDER>` |
| `usr/secrets.env` | secrets blob (`helpers/secrets.py`) |
| `projects/<name>/.a0proj/mcp_servers.json` | project-scoped MCP config |

Any key can be seeded via `.env` `A0_SET_<key>` / `A0_SET_<KEY>`, type-normalised to
the default's type.

### Secret masking (`convert_out`)

| Key | Outgoing value |
|---|---|
| `api_keys[provider]` | `************` if set, else `""` |
| `auth_password`, `rfc_password`, `root_password` | `****PSWD****` if set, else `""` |
| `auth_login` | plaintext |
| `mcp_server_token` | derived 16-char; regenerated on every `normalize_settings`; stripped before writing |
| `secrets` | masked `***` per value (values <4 chars not masked); comments preserved |
| `*_kwargs` dicts | serialised to `KEY=VALUE` text for editing |

**Resubmitting a placeholder keeps the stored value.** `_remove_sensitive_settings`
blanks `api_keys`, `auth_login`, `auth_password`, `rfc_password`, `root_password`,
`mcp_server_token`, `secrets` before writing the JSON file.

> **Yachaq implication:** the app can render secret fields with their placeholder and
> round-trip them untouched. It must never request or display the real value.

---

## 3. Complete settings key list

`get_default_settings()`, `helpers/settings.py:602`

| Key | Type | Default | .env? | Secret | Notes |
|---|---|---|---|---|---|
| `version` | str | git version | no | no | not user-editable |
| `api_keys` | dict[str,str] | `{}` | `API_KEY_<PROVIDER>` | **yes** | comma-separated = round-robin |
| `auth_login` | str | `""` | `AUTH_LOGIN` | partial | plaintext to UI |
| `auth_password` | str | `""` | `AUTH_PASSWORD` | **yes** | placeholder `****PSWD****` |
| `root_password` | str | `""` | `ROOT_PASSWORD` | **yes** | dockerized only; runs `chpasswd` |
| `agent_profile` | str | `"agent0"` | no | no | `"default"` remapped to `"agent0"` |
| `agent_knowledge_subdir` | str | `"custom"` | no | no | |
| `max_consecutive_unusable_responses` | int | 5 | no | no | clamped ≥ 1 |
| `timezone` | str | `"auto"` | no | no | `auto` or valid pytz name |
| `time_format` | str | `"12h"` | no | no | `12h` \| `24h` |
| `ui_control_visibility` | dict[str,{mobile,desktop}] | see §9 | no | no | `canvas:<id>` keys auto-added |
| `workdir_path` | str | `usr/workdir` | no | no | text + Browse |
| `workdir_show` | bool | True | no | no | gates the tree-limit block |
| `workdir_max_depth` | int | 5 | no | no | 0 = unlimited |
| `workdir_max_files` | int | 20 | no | no | 0 = unlimited |
| `workdir_max_folders` | int | 20 | no | no | 0 = unlimited |
| `workdir_max_lines` | int | 250 | no | no | 0 = unlimited |
| `workdir_gitignore` | str | `conf/workdir.gitignore` | no | no | textarea |
| `remote_tree_inherit` | bool | True | no | no | mirrors workdir limits to host map |
| `remote_tree_max_depth` | int | 5 | no | no | ≥0 |
| `remote_tree_max_files` | int | 20 | no | no | |
| `remote_tree_max_folders` | int | 20 | no | no | |
| `remote_tree_max_lines` | int | 250 | no | no | |
| `file_browser_remember_last_directory` | bool | True | no | no | |
| `file_browser_max_text_size_mb` | int | 10 | no | no | clamped 1–100 |
| `file_browser_max_transfer_size_mb` | int | 100 | no | no | ≥ 1 |
| `file_browser_max_extract_size_mb` | int | 100 | no | no | ≥ 1 |
| `file_browser_max_archive_entries` | int | 1000 | no | no | ≥ 1 |
| `rfc_auto_docker` | bool | True | no | no | **no UI binding** |
| `rfc_url` | str | `"localhost"` | no | no | only when NOT dockerized |
| `rfc_password` | str | `""` | `RFC_PASSWORD` | **yes** | masked input |
| `rfc_port_http` | int | 55080 | no | no | only when NOT dockerized |
| `websocket_server_restart_enabled` | bool | True | no | no | |
| `uvicorn_access_logs_enabled` | bool | False | no | no | "Applies after backend restart" |
| `mcp_servers` | str (JSON) | `'{\n    "mcpServers": {}\n}'` | no | no | MCP manager / raw JSON |
| `mcp_client_init_timeout` | int | 10 | no | no | |
| `mcp_client_tool_timeout` | int | 120 | no | no | |
| `mcp_server_enabled` | bool | False | no | no | |
| `mcp_server_token` | str | derived | no | derived | read-only in UI |
| `a2a_server_enabled` | bool | False | no | no | |
| `variables` | str | `""` | no | no | env-style, non-sensitive |
| `secrets` | str \| None | `""` | no | **yes** | `usr/secrets.env` |
| `litellm_global_kwargs` | dict | `{}` | no | no | `KEY=VALUE` text round-trip |
| `update_check_enabled` | bool | True | no | no | |
| `chat_inherit_project` | bool | True | no | no | |

`SettingsField`/`SettingsSection` TypedDicts in `helpers/settings.py` are legacy;
the current WebUI binds directly to `$store.settings.settings`.

---

## 4. Panel-by-panel

### 4.1 `agent` — `webui/components/settings/agent/agent-settings.html`

**Agent Config** — `agent/agent.html`

| Field | Key | Control | Notes |
|---|---|---|---|
| Default agent profile | `agent_profile` | select | `additional.agent_subdirs` |
| Consecutive unusable response limit | `max_consecutive_unusable_responses` | number | min 1 |
| Knowledge subdirectory | `agent_knowledge_subdir` | select | `additional.knowledge_subdirs` |
| Inherit active project | `chat_inherit_project` | switch | |

**Models** — `/plugins/_model_config/webui/models-summary.html` (plugin-provided)

**Voice** — `agent/voice.html`: no settings keys; extension slots only.

**Workdir** — `agent/workdir.html`

| Field | Key | Control |
|---|---|---|
| Workdir path | `workdir_path` | text + Browse |
| Show workdir structure to the agent | `workdir_show` | switch |
| Depth limit | `workdir_max_depth` | number min 0 |
| Line budget | `workdir_max_lines` | number min 0 |
| Folder limit | `workdir_max_folders` | number min 0 |
| File limit | `workdir_max_files` | number min 0 |
| Ignored files and folders | `workdir_gitignore` | textarea rows 5 |
| Preview workspace map | — | button → `settings_workdir_file_structure` |
| Host workspace: Use container settings | `remote_tree_inherit` | switch |
| Host Depth/Line/Folder/File limits | `remote_tree_max_*` | number min 0 |

**Locale** — `agent/locale.html`

| Field | Key | Control |
|---|---|---|
| Timezone | `timezone` | select (`auto` + `additional.timezones`) |
| Time format | `time_format` | select `12h` \| `24h` |

**Interface** — `agent/interface.html` (draft in `settings.uiVisibility`, written to
`settings.ui_control_visibility` on save)

| Control id | Label | Default mobile / desktop |
|---|---|---|
| `projectSelector` | Project selector | true / true |
| `time` | Time | **false** / true |
| `connectionStatus` | Connection status | true / true |
| `contextWindowUsage` | Context window usage | true / true |
| `rightCanvasRail` | Right canvas rail | true / true |
| `canvas:<id>` | per registered surface | true / true |

Each row: Mobile + Desktop toggles; state label "Shown everywhere / Mobile only /
Desktop only / Hidden everywhere".

### 4.2 `file-browser` — `settings/file-browser/file-browser-settings.html`

**Appearance and defaults** (`section-files-appearance`) — ⚠️ **mostly browser
`localStorage["fileBrowser.preferences"]`**, store
`webui/components/modals/file-browser/file-browser-store.js`, saved immediately:

| Field | Key (preferences) | Control | Default |
|---|---|---|---|
| Separate browsing per chat | `independent` | switch | true |
| Default sorting | `sortBy` | select `name` \| `size` \| `date` | |
| Sort direction | `sortDirection` | select `asc` \| `desc` | |
| View | `view` | select `list` \| `icons` | |
| Path bar style | `pathBar` | select `buttons` \| `raw` | |
| Show file tree when Files opens | `treeShown` | switch | false |
| File tree starting folder | `treeRoot` | text | `/a0` |
| Remember last location | `file_browser_remember_last_directory` | switch | **settings JSON** |

**Remote folders** (`section-files-remote`): connection table (name, type, Open
folder, Test, Edit, Remove), provider plugins (`connectionPluginOffers`), draft form
`name`, `provider`, per-provider dynamic fields (`field.name`, `label`, `secret?`,
`type` number 1–65535, `placeholder`, `reset`, `hidden`), permission toggles
`browse`, `download`, `upload`, `edit`, `rename`, `delete`. API
`/file_browser_connections` `{action, …}` (list/save/test/remove).

**File size limits** & **Archives** — applied immediately via `/file_browser_settings`:

| Field | Key | Validation |
|---|---|---|
| Maximum editable file size (MiB) | `file_browser_max_text_size_mb` | 1–100 |
| Maximum upload/download size (MiB) | `file_browser_max_transfer_size_mb` | ≥1 |
| Maximum expanded size (MiB) | `file_browser_max_extract_size_mb` | ≥1 |
| Maximum archive entries | `file_browser_max_archive_entries` | ≥1 |

### 4.3 `skills` — `settings/skills/skills-settings.html`

**List Skills** — `skills/list.html` + `skills-list-store.js`: project filter
(`projectName`, from `/projects` `{action:"list_options"}`), search (`skillSearch`),
Refresh (`/skills` `{action:"list"}`), Open, Delete (`/skills` `{action:"delete"}`).

**Import Skills** — `skills/import.html` + `skills-import-store.js`: `.zip` input,
Project (`projectKey`), Namespace (`namespace`), Conflict policy (`conflict`:
`skip` \| `rename` \| `overwrite`). Actions: Scan (`/skills_scan` prepare,
multipart), Preview (`/skills_import_preview`), Import (`/skills_import`).

**Scan Skills** — `skills/scan.html` + `skills-scan-store.js`: target textarea
(`sectionTarget`), checks `structure`, `promptInjection`, `maliciousPayloads`,
`credentials`, `untrustedContent`, `dangerousActions`; `scanOptions.useSnykAgentScan`
(default true); `scanPrompt`. Actions: Scan installed (`/skills_scan`
`{action:"targets"}`), Scan manual target, Copy prompt, Run agent scan
(`/chat_create`, `/message_queue_add`, `/message_queue_send`, `/poll`).

### 4.4 `external` — `settings/external/external-settings.html`

**API Keys** — `external/api_keys.html`: one input per provider from
`additional.chat_providers ∪ embedding_providers`, bound to `api_keys[provider.value]`,
placeholder `************`, comma-separated = round-robin. → `.env API_KEY_<PROVIDER>`.

**LiteLLM** — `external/litellm.html`: `litellm_global_kwargs` textarea, `KEY=VALUE`
per line.

**Secrets Management** — `external/secrets.html`:

| Field | Key | Control | Notes |
|---|---|---|---|
| Variables | `variables` | textarea 16em | non-sensitive |
| Secrets | `secrets` | textarea 16em | masked `***`, merge-save |

**Authentication** — `external/auth.html`:

| Field | Key | Control | Notes |
|---|---|---|---|
| UI Login | `auth_login` | text | `.env AUTH_LOGIN` |
| UI Password | `auth_password` | masked text | placeholder `****PSWD****` |
| Container root password | `root_password` | masked text | **only if `additional.is_dockerized`** |

**External API** — `external/external_api.html`: "Show API Examples" → read-only
docs for `/api/api_message`, `api_log_get`, `api_terminate_chat`, `api_reset_chat`,
`api_files_get`; token = `mcp_server_token`.

**Remote Control (Tunnel)** — `settings/tunnel/tunnel-section.html` + `tunnel-store.js`

| Field | Store key | Control |
|---|---|---|
| Link provider | `tunnelStore.provider` | select `cloudflared`, `tailscale`, `microsoft`, `serveo` |

No settings-JSON keys. State: `localStorage["agent_zero_tunnel_url"]`. Actions via
`/tunnel_proxy`: `create`, `stop`, `get`, `verify`, `notifications`; Microsoft
device-code login flow; QR render (existing `webui/vendor/qrcode.min.js`).

### 4.5 `mcp` — `settings/mcp/mcp-settings.html`

**External MCP Servers** — `mcp/mcp_client.html`: "MCP Servers Configuration" button
→ `mcp/client/mcp-servers.html`; `mcp_client_init_timeout`; `mcp_client_tool_timeout`.

**MCP manager** — `mcp/client/mcp-servers.html` + `mcp-servers-store.js`
(`mcpServersStore`): scope `global` (`mcp_servers`) or `project`
(`projects/<name>/.a0proj/mcp_servers.json`); views Manager / Raw JSON (Ace); server
card actions Edit, Enable/Disable (`config.disabled`), Remove, "N tools"
(`mcp_server_get_detail` → per-tool `disabled_tools`), Log (`mcp_server_get_log`).

Add/Edit form, modes `local` (command) / `remote` (URL):

| Field | Form key | Notes |
|---|---|---|
| Name | `name` | derived from URL/command if empty |
| Remote MCP server URL | `url` | required remote |
| Transport | `type` | `streamable-http`, `sse` |
| Command line | `command` | required local |
| Arguments | `argsText` | one per line / shell-split |
| Headers | `headersText` | `Key=Value` lines |
| Environment | `envText` | `KEY=VALUE` lines |
| Description | `description` | |
| Startup timeout | `init_timeout` | min 0 |
| Tool timeout | `tool_timeout` | min 0 |
| Disabled | `disabled` | checkbox |
| Verify SSL | `verify` | remote only, default true |

Actions: Add to config, **Apply** (`mcp_servers_apply` `{mcp_servers, project_name?}`),
Refresh (`mcp_servers_status`), Examples, Format JSON, Scan (`mcp_server_scan`
`{server, inspect_runtime, allow_local_execution, allow_remote_network}`; checks
`configuration`, `provenance`, `secrets`, `remoteCommunication`, `agentManipulation`,
`runtimeTools`).

**A0 MCP Server** — `mcp/mcp_server.html`: `mcp_server_enabled` switch; read-only
internal tools `send_message`, `finish_chat`; connection example modal.

**A0 A2A Server** — `settings/a2a/a2a-server.html`: `a2a_server_enabled` switch;
connection modal with read-only `mcp_server_token`, project selector, URL
`${origin}/a2a/t-${token}[/p-${project}]`.

### 4.6 `developer` — `settings/developer/developer-settings.html`

| Field | Key | Control | Visibility |
|---|---|---|---|
| RFC destination URL | `rfc_url` | text | `!is_dockerized` |
| RFC password | `rfc_password` | masked text | always |
| RFC HTTP port | `rfc_port_http` | number | `!is_dockerized` |
| Broadcast restart events | `websocket_server_restart_enabled` | switch | |
| Uvicorn access logs | `uvicorn_access_logs_enabled` | switch | restart hint when draft ≠ runtime |
| WebSocket test harness | — | button | `!is_dockerized` |
| WebSocket event console | — | button | `!is_dockerized` |

### 4.7 `backup` ("Check for updates") — `settings/backup/backup-settings.html`

**Self Update** — `backup/self-update.html` + `self-update-store.js` (`selfUpdateStore`)

| Field | Key | Notes |
|---|---|---|
| Update notifications | `update_check_enabled` | also bound in `external/update_checker.html` (**orphaned panel**) |

Status card + "Review Update" (disabled unless `is_dockerized`) → modal with tabs
Quick / Advanced:

| Field | Form key | Options |
|---|---|---|
| Target branch | `form.branch` | default `main` |
| Version | `form.tag` | from `self_update_tags` |
| Back up `/a0/usr` first | `form.backup_usr` | default true |
| Backup directory | `form.backup_path` | |
| Backup filename | `form.backup_name` | |
| If filename exists | `form.backup_conflict_policy` | `rename` \| `overwrite` \| `fail` |

Endpoints: `self_update_get`, `self_update_tags`, `self_update_schedule`, then
`POST /api/restart` + `/api/health` polling (600s timeout + 30s buffer).

**Backup & Restore** — `backup/backup_restore.html`, `backup-store.js` (`backupStore`)

Create (`backup/backup.html`): Ace JSON editor, metadata from `/backup_get_defaults`
→ `{backup_name, description?, include_patterns: [], exclude_patterns: [], …}`.
Buttons: Format, Reset, Dry Run (`dryRunBackup`), Create (`POST /backup_create`),
download (`POST /backup_download`), file-operations log, preview grouped/flat,
search filter, export list.

Restore (`backup/restore.html`):

| Field | Store key | Control |
|---|---|---|
| Backup file | `backupFile` | `.zip` → `POST /backup_inspect` |
| Overwrite policy | `overwritePolicy` | `overwrite` \| `skip` \| `backup` |
| Clean before restore | `cleanBeforeRestore` | checkbox |
| Restore patterns | `restorePatterns` | JSON editor |

Buttons: Format, Reset, Dry Run (`/backup_restore_preview`), Restore
(`/backup_restore`). Restart required after restore.

### 4.8 Plugin settings — `settings/plugins/`

`plugins-subsection.html` + `plugins-subsection-store.js`: loads `plugins_list`
`{filter:{custom:true,builtin:true}}`, filters `has_config_screen &&
settings_sections.includes(tab)` where `tab` is `data-tab` (`agent` or `external`).

---

## 5. Sidebar preferences — ⚠️ **all browser-local, never settings JSON**

`webui/components/sidebar/bottom/preferences/preferences-panel.html` +
`preferences-store.js` (store `preferences`):

| Control | Store key | localStorage key | Type | Default |
|---|---|---|---|---|
| Dark mode | `darkMode` | `darkMode` | switch | true |
| Width | `chatWidth` | `chatWidth` | segmented | `"55"` (`40` / `55` / `80` / `full`) |
| Detail | `detailMode` | `detailMode` | segmented | `"current"` (`collapsed` / `list` / `current` / `expanded`) |
| Speech | `speech` | `speech` | switch | false |
| Utility messages | `showUtils` | `showUtils` | switch | false |
| Tool args | `showToolArgs` | `showToolArgs` | switch | false |
| Auto scroll | `autoScroll` | — | state only | true |

Also owns runtime UI-visibility (`setUiVisibility`, `uiVisibilitySnapshot`,
`registerUiControlVisibility`); mobile breakpoint 768px.

---

## 6. Plugin settings — namespacing & storage

Each plugin's settings are a flat JSON dict in `config.json`
(`CONFIG_FILE_NAME`), resolved by `find_plugin_assets` priority:

1. `projects/<project>/.a0proj/agents/<profile>/plugins/<plugin>/config.json`
2. `projects/<project>/.a0proj/plugins/<plugin>/config.json`
3. `agents/<profile>/plugins/<plugin>/config.json`
4. `plugins/<plugin>/config.json` or `usr/plugins/<plugin>/config.json`

Scopes offered only when `plugin_meta.per_project_config` / `per_agent_config` are
set. UI reports `loaded_path`, `loaded_project_name`, `loaded_agent_profile` and
shows a scope-mismatch notice.

Modal UI: enable toggle (`.toggle-1`/`.toggle-0`), Project select ("" = Global),
Agent profile select ("" = All), "Show existing configurations", per-plugin form
`<x-component path="/plugins/<name>/webui/config.html">` bound to
`$store.pluginSettingsPrototype.settings`, Reset to default, Save, Cancel,
unsaved-changes confirm on scope switch.

**API (`POST /plugins`)**: `get_config`, `get_default_config`, `save_config`,
`list_configs` (`asset_type:"toggle"`), `delete_config`, `toggle_plugin`,
`get_toggle_status`, `delete_plugin`, `get_doc`, `run_execute_script`,
`get_execute_record`. Toggles persist as `enabled`/`disabled` marker files per
scope (wildcard `*` for global).

---

## 7. Environment / capability-dependent visibility

| Condition | Effect |
|---|---|
| `!additional.is_dockerized` | shows `rfc_url`, `rfc_port_http`, WS test harness & event console; hides root password |
| `additional.is_dockerized` | self-update enabled; root password via `chpasswd` |
| `runtime_settings.uvicorn_access_logs_enabled` ≠ draft | "Applies after backend restart." |
| `workdir_show == false` | hides tree-limit advanced block |
| `remote_tree_inherit == true` | host limits disabled and bound to `workdir_*` |
| `form.mode` (MCP add) | remote → url/type/headersText/verify; local → command/argsText/envText |
| `field.hidden` | hides provider field |
| `draftProvider.permissions` | enables the 6 connection toggles |
| `connection.managed` | hides Edit/Remove |
| `additional.agent_subdirs` / `knowledge_subdirs` / `timezones` | dropdown options; missing profile labelled "(unavailable)" |
| mobile vs desktop (768px) | `ui_control_visibility[control][mobile\|desktop]` |

---

## 8. Read-only / derived values

| Value | Source | UI treatment |
|---|---|---|
| `mcp_server_token` | `create_auth_token()` = base64url(sha256(`runtime_id:auth_login:auth_password`))[:16] | read-only input in `mcp/server/example.html` and `a2a/a2a-connection.html` |
| `auth_password`, `rfc_password`, `root_password` | `.env` | placeholder `****PSWD****`; resubmit = unchanged |
| `api_keys` | `.env API_KEY_*` | placeholder `************` |
| `secrets` | `usr/secrets.env` | masked `***`; `***` resubmit keeps value |
| `version`, `additional.*`, `resolved_timezone`, `runtime_settings` | derived | read-only |

---

## 9. `ui_control_visibility` exact shape

```json
{
  "projectSelector":  {"mobile": true,  "desktop": true},
  "time":             {"mobile": false, "desktop": true},
  "connectionStatus": {"mobile": true,  "desktop": true},
  "contextWindowUsage": {"mobile": true,  "desktop": true},
  "rightCanvasRail":  {"mobile": true,  "desktop": true},
  "canvas:<surfaceId>": {"mobile": true, "desktop": true}
}
```

Normalised by `_normalize_ui_control_visibility` (backend) and
`normalizeUiVisibility` (frontend). Non-bools fall back to defaults; `canvas:` keys
are preserved even when the plugin is absent.

---

## 10. Endpoint index for the app

| Action | Endpoint | Payload highlights |
|---|---|---|
| Load all settings | `settings_get` | — |
| Save settings | `settings_set` | `{settings, browser_timezone}` |
| Preview workdir tree | `settings_workdir_file_structure` | `{workdir_path, workdir_max_depth, workdir_max_files, workdir_max_folders, workdir_max_lines, workdir_gitignore}` |
| File-browser limits | `/file_browser_settings` | `{max_text_size_mb\|max_transfer_size_mb\|max_extract_size_mb\|max_archive_entries}` |
| MCP status / apply | `mcp_servers_status`, `mcp_servers_apply` | `{project_name?}`, `{mcp_servers, project_name?}` |
| MCP scan / detail / log | `mcp_server_scan`, `mcp_server_get_detail`, `mcp_server_get_log` | `{server, inspect_runtime, allow_local_execution, allow_remote_network}`, `{server_name, project_name?}` |
| Skills list / delete | `/skills` | `{action:"list"\|"delete", …}` |
| Skills import | `/skills_import_preview`, `/skills_import` | multipart `namespace`, `conflict`, `project_name` |
| Skills scan | `/skills_scan` | `{action:"targets"}` / multipart prepare |
| Backup | `/backup_get_defaults`, `/backup_create`, `/backup_download`, `/backup_inspect`, `/backup_restore_preview`, `/backup_restore` | metadata JSON, `overwrite_policy`, `clean_before_restore` |
| Self update | `self_update_get`, `self_update_tags`, `self_update_schedule`, `POST /api/restart` | `{branch, tag, backup_usr, backup_path, backup_name, backup_conflict_policy}` |
| Tunnel | `/tunnel_proxy` | `{action:"create"\|"stop"\|"get"\|"verify"\|"notifications", …}` |
| Plugins | `/plugins`, `plugins_list` | see §6 |
| Restart | `/restart` | `{}` |
| File-browser connections | `/file_browser_connections` | `{action, …}` |

---

## 11. Gap against the "web ↔ app sync" requirement

Two surfaces are **browser-local and therefore do not sync today**:

1. **Sidebar preferences** (§5) — dark mode, chat width, detail level, speech,
   utility messages, tool args. All `localStorage`.
2. **File-browser appearance** (§4.2) — sort, view, path bar, tree root, tree shown,
   independent browsing. All `localStorage`.

Everything else is already server state and syncs structurally.

**Resolved (decision b):** a server-side `ui_preferences` settings key now backs
both surfaces, so a change on the web appears in the app and vice versa. The key
holds two sections:

- `ui_preferences.sidebar` — `darkMode`, `speech`, `chatWidth`, `detailMode`,
  `showUtils`, `showToolArgs`.
- `ui_preferences.fileBrowser` — `sortBy`, `sortDirection`, `view`, `treeShown`,
  `treeRoot`, `pathBar`, `independent`.

Implementation (mirrors the `ui_control_visibility` slice):

- `helpers/settings.py` — `ui_preferences` field, `UI_PREFERENCES_DEFAULTS`,
  `_normalize_ui_preferences` (type coercion + default fill), wired into
  `normalize_settings` and `get_default_settings`.
- `api/ui_preferences_set.py` — merge-safe delta endpoint (`POST
  /api/ui_preferences_set`) that merges only the submitted sections over the
  current value. Unlike `settings_set` (full replace), a partial push never wipes
  the other section or sibling keys. Reachable by web session (CSRF) and paired
  device (proof-of-possession, CSRF waived).
- `helpers/ui_server.py` + `webui/index.html` — inject the current value as
  `runtimeInfo.uiPreferences` for instant seed on load.
- `webui/js/ui-preferences-sync.js` — debounced, coalesced push of section
  patches to `/api/ui_preferences_set`; non-fatal on failure.
- `webui/components/sidebar/bottom/preferences/preferences-store.js` and
  `webui/components/modals/file-browser/file-browser-store.js` — seed from
  `runtimeInfo.uiPreferences` (server wins) over `localStorage` (offline cache),
  and push changes back on set/save.

`localStorage` remains as a fast offline cache only; the server key is the source
of truth. Cross-surface refresh is on load (the web pulls the fresh key at page
load; the app reads it via `settings_get`) — there is no cross-surface push
channel by design (see design doc §11: "no sync engine — server is source of
truth"). Covered by `tests/test_ui_preferences.py`.
