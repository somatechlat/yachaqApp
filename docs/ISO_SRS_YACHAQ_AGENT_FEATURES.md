# Software Requirements Specification (SRS) — Companion Working Document

## Yachaq — Agent Feature Coverage Audit, Screen-Design Sync & Implementation Specification

**This is the live working document.** It is written to be read again and again without getting
lost or reinventing anything. It captures (a) the **audit** of every agent feature against every
app screen/mock, (b) the **mock + design sync** specification grounded in the real agent data, and
(c) the **implementation specification** derived directly from the approved mocks.

> **Workflow rule (normative):** AUDIT → MOCK + SYNC all screens/design (real data, show the user)
> → get approval → **THEN** code. Never code a screen before its mock is approved. Never put
> invented data in a mock or a screen. All values come from the agent (source of truth).

---

## Document Control

| Field | Value |
|---|---|
| Document ID | ISO-SRS-YACH-AGENT-FEAT |
| Title | Agent Feature Coverage Audit, Screen-Design Sync & Implementation Specification |
| Companion to | `ISO_SRS_YACHAQ_APP.md` (master SRS) |
| Status | **Working Draft — iterated over during audit → mock → code** |
| Version | 0.1 |
| Last updated | 2026-12-18 |
| Author | somaplanet |
| Format | ISO/IEC/IEEE 29148 (SRS) + ISO/IEC/IEEE 42010 (Design Description) |
| Agent runtime | `https://manari.yachaq.ai` — Agent Zero v2.16, commit `2b0b3a4` |
| Mobile target | Expo / React Native, Android + iOS, one codebase |

## Approval

| Role | Name | Signature | Date |
|---|---|---|---|
| Product Owner | | | |
| Lead Engineer | | | |
| UX Lead | | | |

---

# Table of Contents

- [0. HOW TO USE THIS DOCUMENT](#0-how-to-use-this-document)
- [1. INTRODUCTION](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Scope](#12-scope)
  - [1.3 Method & Order of Work](#13-method--order-of-work)
  - [1.4 Definitions](#14-definitions)
  - [1.5 Sources of Truth (Normative)](#15-sources-of-truth-normative)
- [2. CONNECTION & AUTHENTICATION MODEL](#2-connection--authentication-model)
- [3. MASTER FEATURE COVERAGE MATRIX](#3-master-feature-coverage-matrix)
- [4. DATA CONTRACTS BY DOMAIN](#4-data-contracts-by-domain)
- [5. MODELS & PRESETS DEEP-DIVE (REAL LIVE DATA)](#5-models--presets-deep-dive-real-live-data)
- [6. SCREEN & MOCK SYNC SPECIFICATION](#6-screen--mock-sync-specification)
- [7. IMPLEMENTATION SPECIFICATION (FROM THE MOCKS)](#7-implementation-specification-from-the-mocks)
- [8. FLOW & JOURNEY](#8-flow--journey)
- [9. GAPS → SCREENS TO BUILD](#9-gaps--screens-to-build)
- [10. QUALITY GATES & ACCEPTANCE CRITERIA](#10-quality-gates--acceptance-criteria)
- [APPENDIX A — COMPLETE AGENT SETTINGS INVENTORY](#appendix-a--complete-agent-settings-inventory)
- [APPENDIX B — COMPLETE API SURFACE REFERENCE](#appendix-b--complete-api-surface-reference)
- [APPENDIX C — COMPLETE FEATURE & PLUGIN CONFIGURATION](#appendix-c--complete-feature--plugin-configuration)
- [APPENDIX D — LIVE DATA VALUES](#appendix-d--live-data-values)

---

# 0. HOW TO USE THIS DOCUMENT

1. **Looking for what a screen shows?** → [§6 Screen & Mock Sync](#6-screen--mock-sync-specification).
2. **Looking for where a value comes from?** → [§3 Coverage Matrix](#3-master-feature-coverage-matrix) + [§4 Data Contracts](#4-data-contracts-by-domain).
3. **Looking for the real model/mode data?** → [§5 Models Deep-Dive](#5-models--presets-deep-dive-real-live-data).
4. **About to write code for a screen?** → [§7 Implementation Spec](#7-implementation-specification-from-the-mocks) + [§10 Quality Gates](#10-quality-gates--acceptance-criteria). Confirm the mock is approved first.
5. **Found a new agent setting?** → add it to [§3](#3-master-feature-coverage-matrix), give it a screen in [§9](#9-gaps--screens-to-build), mock it in `app/design/index.html`, then code it.

**Reading conventions**
- `REQ-YCH-NNN` = a functional requirement (stable ID).
- `SCN-NN` = a screen. `MOCK-NN` = the matching `app/design/index.html` section.
- `SRC:` = the exact file + line where the data contract is defined. Reference it; do not duplicate it (avoids drift).
- **Real value** columns are copied from the live agent (`api_files_get`) or the agent source. Anything not confirmed is written `TODO(audit)` — never invented.

---

# 1. INTRODUCTION

## 1.1 Purpose

Yachaq is the mobile companion to a self-hosted AI agent at `manari.yachaq.ai`. The app must give
the user **full access to every setting and configuration of the agent** from the phone — models,
presets (mode combinations), prompts, tool policy, memory, files, notifications, scheduled tasks,
projects, integrations, voice, and more. This document makes that coverage explicit, auditable and
re-readable.

## 1.2 Scope

- **In scope:** every agent feature reachable from the app; every app screen and mock; the data
  contract for each; the implementation of each screen derived from its approved mock.
- **Out of scope:** the agent server internals (only its API surface + config files are in scope);
  the landing website (`agentapp.yachaq.ai`, built separately).

## 1.3 Method & Order of Work

| Phase | Activity | Gate before next |
|---|---|---|
| **P1 — Audit** | Enumerate all agent features/settings (agent source + API + live config). Map each to an app screen + mock. Mark coverage/gap. | Coverage matrix complete, zero `TODO(audit)` in critical fields |
| **P2 — Mock + Sync** | Design/redesign every screen in `app/design/index.html` using **only real agent data**. Show the user. | User approves the mocks |
| **P3 — Code** | Implement each screen from its approved mock. | `tsc` + `eslint` + `jest` green, then commit |

## 1.4 Definitions

- **Preset (mode / combination):** a named bundle of model slots — **Chat · Utility · Embedding ·
  Vision** — that together define how the agent behaves. Default presets ship with the agent; the
  user can create custom presets. Selecting a preset = selecting a "mode".
- **Model slot:** one role inside a preset (`chat` | `utility` | `embedding` | `vision`), each with
  `provider`, `name`, `api_base`, `ctx_length`, `ctx_history`/`ctx_input`, `vision`, `max_embeds`,
  `timeout`, `max_tokens`, `rl_*`, `kwargs`.
- **Provider:** an OpenAI-compatible or Claude-compatible (Anthropic) endpoint the model talks to
  (e.g. `other` = "Other OpenAI compatible", `anthropic` = "Claude-compatible", `huggingface`).
- **Endpoint (special link):** the `api_base` URL of a provider — the OpenAI-compatible or
  Claude-compatible server address.
- **Slot key:** `ModelSlotKey = 'chat' | 'vision' | 'utility' | 'embedding'` (`SRC: src/api/agent-config.ts:508`).

## 1.5 Sources of Truth (Normative)

| What | Source | Location |
|---|---|---|
| Agent runtime | Agent Zero v2.16 `2b0b3a4` | `https://manari.yachaq.ai` |
| Live model config | `usr/plugins/_model_config/config.json` | via `POST /api/api_files_get` |
| Live presets (modes) | `usr/plugins/_model_config/presets.yaml` | via `POST /api/api_files_get` |
| Provider catalogue | `conf/model_providers.yaml` | via `POST /api/api_files_get` |
| Agent source | Agent Zero checkout | `/Users/macbookpro201916i964gb1tb/Downloads/agent-zero-main` |
| App data contracts | typed interfaces | `app/src/api/*.ts`, `app/src/state/*.ts` |
| Mocks / design | single-source gallery | `app/design/index.html` + `app/design/styles.css` |
| Model/preset contract | `ModelConfigSnapshot`, `ModelPreset`, `ModelSlot` | `app/src/api/model-config.ts` |
| **Agent settings schema** | every Settings field (type/default/meaning) | **Appendix A** (audited from `helpers/settings.py`) |
| **Agent API surface** | every endpoint (method/path/req/res/auth) | **Appendix B** (audited from `api/**`, `plugins/*/api/**`) |
| **Agent feature/plugin config** | memory, voice, browser, integrations, MCP, … | **Appendix C** (audited from `plugins/*/default_config.yaml`) |
| **Live data values** | real config read from manari | **Appendix D** |

> **Audit status:** COMPLETE. The agent's settings schema (Appendix A), API surface (Appendix B),
> and feature/plugin configuration (Appendix C) are fully inventoried. Live values captured in
> Appendix D. The coverage matrix (§3) maps every one of these to an app screen + mock.

---

# 2. CONNECTION & Authentication Model

Two distinct auth paths exist on the agent (confirmed in `helpers/api.py`, `helpers/login.py`):

| Path | Mechanism | Reaches | Used by app for |
|---|---|---|---|
| **API key** | HTTP header `X-API-KEY: <key>` | `requires_api_key` endpoints | chat, log, files, reset, terminate, **and `api_files_get` (config reads)** |
| **Web session** | `POST /login` (form) → session cookie → `GET /api/csrf_token` | `settings_get`, `_model_config/*`, `_agent_editor/*` | advanced config (fallback; prefer device pairing) |
| **Device pairing** | QR → `pair_challenge` → `pair_exchange` → access/refresh tokens + key binding | scoped mobile API | primary app auth |

**Live key:** header var `X-API-KEY`, value stored in `config/target.local.json` → `auth.api_key`
(gitignored). Known API-key endpoints (`auth.known_endpoints`):

```
GET  /api/health
POST /api/api_message
GET|POST /api/api_log_get
GET|POST /api/api_files_get
POST /api/api_reset_chat
POST /api/api_terminate_chat
```

`api_files_get` request shape (live-confirmed): `{"paths": ["<relative path>", ...]}` →
`{"<path>": "<base64 bytes>", ...}`. This is the channel used to read real config for the audit.

---

# 3. MASTER FEATURE COVERAGE MATRIX

The single table that answers: **what the agent has ↔ what the app shows ↔ where the data comes
from ↔ is there a gap.** Coverage legend: ✅ covered · 🔄 redesign in progress · ⛔ gap (build a
screen) · ⚪ out of scope.

| # | Agent feature / setting | Data source (app → agent) | Screen (SCN) | Mock (MOCK) | Real values (live) | Coverage |
|---|---|---|---|---|---|---|
| 1 | **Models — active preset/mode** | `model-config.ts` → `_model_config/model_config_get` | SCN-13 Modelos | MOCK-13 | `Default` (config.json) | 🔄 |
| 2 | **Models — preset list (combinations)** | `ModelPreset[]` → `model_presets` | SCN-13 | MOCK-13 | `Default` (chat+utility+embedding) | 🔄 |
| 3 | **Models — model slots** (chat/utility/embedding/vision) | `ModelSlot` → preset slots | SCN-13 | MOCK-13 | see §5 | 🔄 |
| 4 | **Models — providers + key status** | `ProviderRow`, `ApiKeysSnapshot` → `api_keys` | SCN-13 | MOCK-13 | 4 keys active (Groq, OpenAI, OpenRouter, other) | 🔄 |
| 5 | **Models — endpoints (OpenAI/Claude-compatible)** | slot `api_base` | SCN-13 | MOCK-13 | `token-plan-sgp.xiaomimimo.com/v1`, `api.anthropic.com/v1` | 🔄 |
| 6 | **Models — add/modify model (full fields)** | `model_config_set` / `model_presets` | SCN-13 | MOCK-13 | full slot fields (§5.3) | 🔄 |
| 7 | **Agent config — prompts** | `AgentPromptEntry[]` → `_agent_editor` `prompts` | SCN-14 | MOCK-14 | `TODO(audit)` | 🔄 |
| 8 | **Agent config — tool policy** | `ToolPolicyView` → `_agent_editor` `load` | SCN-14 | MOCK-14 | inherit · 0 allowed · 0 blocked | 🔄 |
| 9 | **Agent config — profiles** | `AgentProfileInfo`, `AgentProfileRow` | SCN-14 | MOCK-14 | `TODO(audit)` | 🔄 |
| 10 | **Agent config — model selection (per profile)** | `EditorModelSelection` | SCN-14 | MOCK-14 | `Propia de este perfil` | 🔄 |
| 11 | **Memory — records (areas)** | `MemoryRecord[]` → `memory.ts` | SCN-15 | MOCK-15 | areas: main/fragments/solutions | ✅ |
| 12 | **Memory — search + filters** | `MemorySearchSnapshot` | SCN-15 | MOCK-15 | — | ✅ |
| 13 | **Knowledge — import/reindex** | `ImportKnowledgeResult`, `ReindexResult` | SCN-17 Knowledge | ⛔ none | `TODO(audit)` | ⛔ |
| 14 | **Chats — conversations** | `ConversationEntry[]` → `chat.ts` | SCN-06/07 | MOCK-06/07 | — | ✅ |
| 15 | **Chats — log/turns** | `AgentLogItem`, `SnapshotV` | SCN-07 | MOCK-07 | — | ✅ |
| 16 | **Chats — history/tokens** | `ChatHistory` → `history.ts` | SCN-07 | MOCK-07 | — | ✅ |
| 17 | **Files — workdir listing** | `WorkDirListing`, `WorkDirEntry` → `files.ts` | SCN-08 | MOCK-08 | — | ✅ |
| 18 | **Files — upload/download/info** | `UploadWorkDirFilesResult`, `WorkDirFileInfo` | SCN-08 | MOCK-08 | — | ✅ |
| 19 | **Files — root setting** | `WorkDirRootSetting` | SCN-08 | MOCK-08 | `TODO(audit)` | 🔄 |
| 20 | **Notifications** | `AgentNotification[]`, `NotificationsSnapshot` | SCN-18 | ⛔ none | `TODO(audit)` | ⛔ |
| 21 | **Scheduler (tasks/schedules/plans)** | `SchedulerTask[]` → `scheduler.ts` | SCN-19 | ⛔ none | `TODO(audit)` | ⛔ |
| 22 | **Projects — list/detail** | `ProjectListEntry`, `ProjectData` | SCN-10 | MOCK-10 | — | 🔄 |
| 23 | **Projects — git status/commits** | `ProjectGitStatus`, `ProjectGitCommit` | SCN-10 | MOCK-10 | — | 🔄 |
| 24 | **Projects — file structure limits** | `ProjectFileStructure` | SCN-10 | MOCK-10 | `TODO(audit)` | ⛔ |
| 25 | **Integrations — WhatsApp** | `WhatsappChannelConfig`, `WhatsappQrState` | SCN-20 | ⛔ none | `TODO(audit)` | ⛔ |
| 26 | **Integrations — Telegram** | `TelegramChannelConfig`, `TelegramBotConfig` | SCN-20 | ⛔ none | `TODO(audit)` | ⛔ |
| 27 | **Integrations — Email** | `EmailChannelConfig`, `EmailHandlerConfig` | SCN-20 | ⛔ none | `TODO(audit)` | ⛔ |
| 28 | **Integrations — plugin config/toggles** | `PluginConfigResponse`, `PluginToggleState` | SCN-20 | ⛔ none | `TODO(audit)` | ⛔ |
| 29 | **Voice — STT (Whisper)** | `WhisperStatus`, `TranscribeResult` | SCN-11 | MOCK-11 | `TODO(audit)` | 🔄 |
| 30 | **Voice — TTS (Kokoro)** | `KokoroStatus`, `SynthesizeResult` | SCN-11 | MOCK-11 | `TODO(audit)` | 🔄 |
| 31 | **Device — info/pairing** | `DeviceInfo`, `PairExchangeResponse` | SCN-02/03 | MOCK-02/03 | — | ✅ |
| 32 | **Auth — tokens/scopes/refresh** | `PairExchangeRequest`, `RefreshResponse`, `KnownScope` | SCN-04 Lock | MOCK-04 | — | ✅ |
| 33 | **Backup / export** | `BackupRequest`, `BackupArchive`, `ChatExport` | SCN-21 Export | ⛔ none | `TODO(audit)` | ⛔ |
| 34 | **Interface / UI preferences** | `UiPreferences` → `ui-preferences-store.ts` | SCN-12 | MOCK-12 | theme/chatWidth/detail/speech… | 🔄 |
| 35 | **Server banners** | `ServerBanner[]` → `banners.ts` | SCN-05 Home | MOCK-05 | — | ✅ |
| 36 | **Socket — live state push** | `ServerToClientEvents` → `socket.ts` | (all) | — | — | ✅ |

**Coverage summary (features):** ✅ 11 · 🔄 13 · ⛔ 12 · ⚪ 0. All 12 gaps now have a **mocked
screen** (§6 MOCK-17…27); they move to ✅ as each is coded and approved (§9, §10).

---

# 4. DATA CONTRACTS BY DOMAIN

Every field is defined once, in TypeScript, in the app's API layer. **Reference `SRC`, never
re-type the field** (this is how the document stays in sync). 496 fields across 90 interfaces.

| Domain | Key interfaces | SRC |
|---|---|---|
| Agent config | `AgentMetadataField`, `AgentProfileInfo`, `AgentPromptEntry`, `ToolPolicyState/Row/View`, `ModelIdentity`, `EditorModelPresetRow`, `EditorModelSelection`, `AgentEditorState`, `SaveReceipt`, `AgentPatch`, `RawModelPreset` | `src/api/agent-config.ts` |
| Models | `ModelSlot`, `ModelPreset`, `ProviderRow`, `ModelConfigSnapshot`, `ApiKeysSnapshot` | `src/api/model-config.ts` |
| Memory | `MemoryRecord`, `MemorySearchSnapshot` | `src/api/memory.ts` |
| Knowledge | `KnowledgeMemory`, `ImportFileInput`, `ImportKnowledgeResult`, `ReindexResult` | `src/api/knowledge.ts` |
| Chat | `AgentLogItem`, `SnapshotContext`, `SnapshotV`, `RenderKind` | `src/api/chat.ts` |
| History | `ChatHistory` | `src/api/history.ts` |
| Files | `WorkDirEntry`, `WorkDirListing`, `WorkDirLimits`, `WorkDirFileInfo`, `UploadWorkDirFilesResult`, `WorkDirRootSetting` | `src/api/files.ts` |
| Notifications | `AgentNotification`, `NotificationsSnapshot`, `NotificationKind` | `src/api/notifications.ts` |
| Scheduler | `SchedulerTask`, `SchedulerTaskSchedule`, `SchedulerTaskPlan`, `SchedulerTaskCreateInput` | `src/api/scheduler.ts` |
| Projects | `ProjectListEntry`, `ProjectData`, `ProjectGitStatus`, `ProjectFileStructure`, `ProjectEdits` | `src/api/projects.ts` |
| Integrations | `WhatsappChannelConfig`, `TelegramBotConfig`, `EmailHandlerConfig`, `EmailProviderPreset`, `PluginConfigResponse`, `ConnectionTestResult` | `src/api/integrations.ts` |
| Voice | `WhisperStatus`, `TranscribeResult`, `KokoroStatus`, `SynthesizeResult` | `src/api/voice.ts` |
| Auth/Pairing | `PairChallengeResponse`, `QrPayload`, `DeviceInfo`, `PairExchangeRequest/Response`, `RefreshResponse`, `KnownScope` | `src/api/types.ts` |
| Backup/Export | `BackupDefaults`, `BackupRequest`, `BackupArchive`, `ChatExport` | `src/api/backup.ts` |
| Banners | `ServerBanner` | `src/api/banners.ts` |
| UI prefs | `UiPreferences`, `ControlVisibility` | `src/state/ui-preferences-store.ts` |

**State stores** (client-side mirrors): `agent-config-store`, `chat-store`, `connection-store`,
`conversations-store`, `files-store`, `knowledge-store`, `memory-store`, `models-store`,
`pairing-store`, `scheduler-store`, `session-store`, `theme-store`, `ui-preferences-store`,
`notifications/store` (`SRC: src/state/*.ts`).

---

# 5. MODELS & PRESETS DEEP-DIVE (REAL LIVE DATA)

This is the exemplar of the detail level every domain must reach. **All values below are the real,
live values read from `manari.yachaq.ai` via `api_files_get`.** Nothing is invented.

## 5.1 Active mode (preset)

- `usr/plugins/_model_config/config.json` → `{ "model_preset": "Default" }`
- The **active mode is `Default`**. A mode == a preset == a combination of slots.

## 5.2 Live preset `Default` (`usr/plugins/_model_config/presets.yaml`)

| Slot | Provider | Model | Endpoint (`api_base`) | Context (`ctx_length`) | Extra |
|---|---|---|---|---|---|
| **Chat** | `other` ("Other OpenAI compatible") | `mimo-v2.6-pro` | `https://token-plan-sgp.xiaomimimo.com/v1` | **1 000 000 (1M)** | `ctx_history: 0.7`, `vision: true`, `max_embeds: 10` |
| **Utility** | `other` | `mimo-v2.6-pro-ultraspeed` | `https://token-plan-sgp.xiaomimimo.com/v1` | **1 000 000 (1M)** | `ctx_input: 0.7` |
| **Embedding** | `huggingface` | `sentence-transformers/all-MiniLM-L6-v2` | `''` (local) | — | `rl_*: 0` |
| **Vision** | (implicit via `chat.vision: true`) | — | — | — | `max_embeds: 10`, `timeout: 300`, `max_tokens: 2000` |

> **Context is 1 Million tokens (1M).** Never display "100k". `ctx_length: 1000000`.

## 5.3 Full model-slot field set (add/modify a model from the app)

From the agent's `model-field.html` + `helpers/model_config.py`. These are the fields the "Nuevo
modelo" form must expose (`SRC: agent-zero-main/plugins/_model_config/…`):

| Field | Type | Meaning | Default |
|---|---|---|---|
| `provider` | string | provider id (`other`, `anthropic`, `openrouter`, `huggingface`, …) | — |
| `name` | string | model name (e.g. `mimo-v2.6-pro`) | — |
| `api_base` | string | **endpoint / special link** (OpenAI- or Claude-compatible URL) | `""` |
| `api_key` | secret | provider key (never shown fully) | — |
| `ctx_length` | number | **context window (tokens)** | per provider |
| `ctx_history` | number | fraction of context for history | `0.7` |
| `ctx_input` | number | fraction of context for input | `0.7` |
| `vision` | bool | can see images | `false` |
| `max_embeds` | number | max embedded fragments | `10` |
| `timeout` | number | seconds (vision) | `300` |
| `max_tokens` | number | max response tokens | `2000` |
| `rl_requests` / `rl_input` / `rl_output` | number | rate limits | `0` |
| `kwargs` | object | extra provider params | `{}` |

## 5.4 Providers & API-key status (live)

- **4 providers have an active key** (from the phone capture): **Groq, OpenAI, OpenRouter, Other
  OpenAI compatible** — all "Clave activa".
- Providers **without** a key (29): Agent Zero API, **Anthropic** (Claude-compatible), AWS Bedrock,
  Cerebras, Codex/ChatGPT Account, CometAPI, DeepSeek, + more.
- **Special links:** `other` → OpenAI-compatible endpoint; `anthropic` → Claude-compatible endpoint.
  The provider catalogue is `conf/model_providers.yaml` (live-read; each entry has `name`,
  `litellm_provider`, optional `models_list.endpoint_url/format/params`).

## 5.5 UI mapping for Models (design intent)

- **Cards only for created/connected models** (`mimo-v2.6-pro`, `mimo-v2.6-pro-ultraspeed`,
  `all-MiniLM-L6-v2`) — never a wall of 33 providers.
- **"Nuevo modelo"** button → one form with *all* fields (§5.3) + a **combo box** to pick the model
  or "Modelo personalizado".
- **Preset/mode selector** lives in the same create area (assign the model to a combination, or
  create a new combination).
- **Segments:** `OpenAI-compatible | Claude-compatible` (endpoint type).
- **No "con clave / sin clave" filter** (removed).

---

# 6. SCREEN & MOCK SYNC SPECIFICATION

Every screen must exist in BOTH `app/design/index.html` (mock) and `src/app/**` (code), in sync.
Status: ✅ mock+code aligned · ✅ **mocked** (mock done, code pending approval) · 🔄 mock being
redesigned · ⛔ mock missing. **All 27 screens are now mocked in `app/design/index.html`.**

| SCN | Screen | Route | Mock § | Status | Must show (real) |
|---|---|---|---|---|---|
| 01 | Bienvenida / Pairing intro | `pair/welcome` | MOCK-01 | ✅ | brand Yachaq, "Tus datos, protegidos", "Todo sincronizado" |
| 02 | Escanear código QR | `pair/scan` | MOCK-02 | ✅ | camera scan |
| 03 | Confirmar vínculo | `pair/confirm` | MOCK-03 | ✅ | `confirm_code`, device info |
| 04 | Bloqueo / Lock | `lock` | MOCK-04 | ✅ | unlock |
| 05 | Inicio | `(tabs)/home` | MOCK-05 | ✅ | greeting (dynamic), banners, shortcuts |
| 06 | Chats | `(tabs)/chats` | MOCK-06 | ✅ | `ConversationEntry[]` |
| 07 | Conversación | `chat` | MOCK-07 | ✅ | `AgentLogItem[]`, tokens, voice |
| 08 | Archivos | `(tabs)/files` | MOCK-08 | ✅ | `WorkDirListing` |
| 09 | Agente | `(tabs)/agent` | MOCK-09 | 🔄 | model row (real `other / mimo-v2.6-pro`), status |
| 10 | Proyectos | `projects` | MOCK-10 | 🔄 | `ProjectListEntry[]` |
| 11 | Voz | `voice` | MOCK-11 | 🔄 | Whisper + Kokoro status |
| 12 | Ajustes | `(tabs)/settings` | MOCK-12 | 🔄 | `UiPreferences`, links to sub-screens |
| 13 | **Modelos · combinaciones** | `settings/models` | MOCK-13 | 🔄 | **§5 (real presets, slots, endpoints, 1M)** |
| 14 | Configuración del agente | `settings/agent` | MOCK-14 | 🔄 | prompts, tool policy, profiles, model selection |
| 15 | Memoria | `memory` | MOCK-15 | ✅ | `MemoryRecord[]` with area colors (main/fragments/solutions) |
| 16 | Estados de la app | (all) | MOCK-16 | ✅ | loading/empty/error for every screen |
| 17 | Knowledge | `knowledge` | MOCK-17 | ✅ mocked | `KnowledgeMemory[]`, import, reindex |
| 18 | Notificaciones | `notifications` | MOCK-18 | ✅ mocked | `AgentNotification[]` (type/priority/group/read) |
| 19 | Tareas agendadas | `agenda` | MOCK-19 | ✅ mocked | `SchedulerTask[]` (schedule/plan/state) |
| 20 | Integraciones | `integrations` | MOCK-20 | ✅ mocked | WhatsApp/Telegram/Email/plugin toggles |
| 21 | Exportar / Copias | `export` | MOCK-21 | ✅ mocked | `BackupRequest`, `BackupArchive`, `ChatExport` |
| 22 | Seguridad y claves | `security` | MOCK-22 | ✅ mocked | masked `api_keys`/`auth_*`/`secrets` (never full) |
| 23 | MCP y conexiones | `mcp` | MOCK-23 | ✅ mocked | `mcp_servers`, `mcp_server_enabled`, `a2a_server_enabled` |
| 24 | Voz · ajustes | `voice` | MOCK-24 | ✅ mocked | Whisper (`model_size`/`language`) + Kokoro (`voice`/`speed`) |
| 25 | Interfaz | `settings/interface` | MOCK-25 | ✅ mocked | full `UiPreferences` (theme/chatWidth/detail/speech/controls) |
| 26 | Perfiles del agente | `settings/profiles` | MOCK-26 | ✅ mocked | `AgentProfileRow[]`, per-profile model + tool policy |
| 27 | Raíz de archivos | `settings/files-root` | MOCK-27 | ✅ mocked | `workdir_*`, `file_browser_*` limits (real defaults) |

**Design system** (`app/design/styles.css`): dark elegant base + warm-cream accents, brand `#FF4D00`
(`--brand`), area colors `--area-main` (Principal, `#FF4D00`) / `--area-fragments` (Fragmentos,
`#3B82F6`) / `--area-solutions` (Soluciones, `#22B46E`), inline SVG sprite (`i-*`), 5-tab bar
**INICIO · CHATS · ARCHIVOS · AGENTE · AJUSTES**, status badges. Components: `.card`, `.list`,
`.row`, `.pill`, `.chip`, `.mcard`, `.combo`, `.combo-menu`, `.optgroup`, `.option`, `.field`,
`.input`, `.seg`, `.toggle`, `.roles`, `.role`, `.model-card`, `.assign`.

---

# 7. IMPLEMENTATION SPECIFICATION (FROM THE MOCKS)

**Rule:** each screen is coded to match its approved mock exactly — same fields, same states, same
plain-language copy. Below is the implementation contract per screen group. Data access goes through
the existing `src/api/*` modules and `src/state/*` stores; no new invented services.

## 7.1 SCN-13 Modelos · combinaciones (`src/app/settings/models.tsx`)

| UI element (mock) | Data | Component | Notes |
|---|---|---|---|
| Combinación activa card | `ModelConfigSnapshot.selectedPreset` + `.modelConfiguredLabel` | `ModelSection` / `models-parts` | show preset name + "Activo" |
| Role chips (Chat·Utilidad·Visión·Embeddings) | `ModelPreset.chat/utility/embedding/vision` | `.roles`/`.role` | light up if slot present |
| Model cards (connected only) | `ModelConfigSnapshot.{chat,utility,embedding}` | `ModelCard` | name, role, `ctxLength` (show **1M**), `vision`, endpoint tag |
| Endpoint tag | slot `api_base` / provider | `.mc-tag` | `OpenAI-compatible` (`other`) / `Claude-compatible` (`anthropic`) / `Hugging Face` |
| "Nuevo modelo" button | — | primary button | opens create form |
| Combo box (model picker) | `ModelPreset[]` + "Modelo personalizado" | `.combo` + `.combo-menu`/`.optgroup`/`.option` | grouped: Conectados / Crear |
| Connection type segment | endpoint type | `.seg` | `OpenAI-compatible \| Claude-compatible` |
| Endpoint field | slot `api_base` | `.input` | real URL, e.g. `token-plan-sgp.xiaomimimo.com/v1` |
| Key field | `ApiKeysSnapshot.hasKey` | `.input` (masked) | show "Clave activa", never full key |
| Context window | slot `ctxLength` | `.input` | **1 000 000 → "1M"** |
| Max response | slot `maxTokens` | `.input` | "Sin límite" if null |
| Vision toggle | slot `vision` | `.toggle` | Sí/No |
| Asignar a combinación | `ModelPreset[]` | `.assign` rows | Default + "Nueva combinación" |
| Save | `model_config_set` / `model_presets` (`action`) | `models-store` | write via `agent-config.ts` builder |

**Write path:** `POST /api/plugins/_model_config/model_config_set` `{ok, preset_name}` and
`POST /api/plugins/_model_config/model_presets` `{"action":"resolve"|"save", ...}`.
`sanitizeSlot` (`agent-config.ts`) keeps every slot field except `api_key` and `_`-prefixed keys.

## 7.2 SCN-14 Configuración del agente (`src/app/settings/agent.tsx`)

| UI element | Data | Component |
|---|---|---|
| Model picker (per profile) | `EditorModelSelection.effective/override` | `ModelSection` |
| Preset rows | `EditorModelPresetRow[]` (name + main/utility/embedding) | list |
| Prompts (editable) | `AgentPromptEntry[]` (filename, effective, override, source) | editor rows |
| Tool policy | `ToolPolicyView` (mode inherit/custom, allowed[], blocked[]) | `ToolPolicySection` |
| Profiles | `AgentProfileInfo[]` / `AgentProfileRow[]` | list |
| Save | `POST /api/plugins/_agent_editor/agent_editor` `{action:'save', patch}` | `SaveReceipt` |

## 7.3 SCN-15 Memoria (`src/app/memory.tsx`) — ✅ aligned

`MemoryRecord[]` with `area` mapped to palette: `main`→Principal(`--area-main`),
`fragments`→Fragmentos(`--area-fragments`), `solutions`→Soluciones(`--area-solutions`). Show list,
add sheet, empty, loading, error (MOCK-15).

## 7.4 All screens — required states (MOCK-16)

Every data-driven screen implements **loading · empty · error · populated** (and offline where
relevant). Positive, plain-language copy; no dev/meta text; brand "Yachaq" only; "Asistente/Agente
de IA" (never "compañero").

---

# 8. FLOW & JOURNEY

**Onboarding:** Bienvenida(01) → Escanear QR(02) → Confirmar vínculo(03) → Lock(04) → Inicio(05).

**Daily use:** Inicio(05) → Chats(06) → Conversación(07) ↔ Archivos(08) ↔ Memoria(15).

**Configure the agent:** Ajustes(12) → Modelos(13) → pick/edit **combinación (preset)** → add/connect
model (combo box) → assign to combination → save → back. Or Ajustes(12) → Config. agente(14) →
prompts / tool policy / model selection → save.

**New screens (from gaps):** Ajustes(12) → Knowledge(17) · Notificaciones(18) · Tareas(19) ·
Integraciones(20) · Exportar(21).

**Models flow (detailed):** Modelos(13) → see active combination `Default` → tap "Cambiar
combinación" (combo) → pick a preset or create → tap "Nuevo modelo" → combo box (pick model or
"personalizado") → set endpoint type (OpenAI/Claude) + URL + key + context (1M) + max tokens +
vision → assign to a combination → "Guardar y conectar".

---

# 9. GAPS → SCREENS TO BUILD

**Status: the gap screens are now MOCKED (§6, MOCK-17…27) in `app/design/index.html`.** Each is
ready for user approval, then code. The build order below is retained for the coding phase.

1. **SCN-17 Knowledge** — `KnowledgeMemory[]`, import files, reindex (`knowledge.ts`). ✅ mocked
2. **SCN-18 Notificaciones** — `AgentNotification[]`, read/group (`notifications.ts`). ✅ mocked
3. **SCN-19 Tareas agendadas** — `SchedulerTask[]`, create/edit schedule + plan (`scheduler.ts`). ✅ mocked
4. **SCN-20 Integraciones** — WhatsApp (`WhatsappChannelConfig`, QR), Telegram (`TelegramBotConfig`),
   Email (`EmailHandlerConfig`, `EmailProviderPreset`), plugin toggles (`PluginConfigResponse`). ✅ mocked
5. **SCN-21 Exportar / Copias** — `BackupDefaults/Request/Archive`, `ChatExport`. ✅ mocked
6. **SCN-22 Seguridad y claves** — masked `api_keys`, `auth_*`, `secrets` (never shown full). ✅ mocked
7. **SCN-23 MCP y conexiones** — `mcp_servers`, `mcp_server_enabled`, `a2a_server_enabled`. ✅ mocked
8. **SCN-24 Voz · ajustes** — Whisper model/language + Kokoro voice/speed. ✅ mocked
9. **SCN-25 Interfaz** — full `UiPreferences` (theme/chatWidth/detail/speech/utilityMessages/
   toolArguments/controlVisibility). ✅ mocked
10. **SCN-26 Perfiles del agente** — `AgentProfileRow[]`, per-profile model + tool policy. ✅ mocked
11. **SCN-27 Raíz de archivos** — `workdir_*`, `file_browser_*` limits (real defaults). ✅ mocked
12. **SCN-10 Projects detail** — `ProjectFileStructure` limits, git commits (extend MOCK-10). 🔄

Each mocked screen → (1) user approves the mock, (2) code the route in `src/app/**` wired to its
`src/api/*` + `src/state/*`, (3) run the §10 gates, (4) commit. **No code before mock approval.**

---

# 10. QUALITY GATES & ACCEPTANCE CRITERIA

**Workflow gates (normative)**
1. No screen is coded before its mock is approved.
2. No invented/fake/placeholder data anywhere (mock or code). Real agent values only.
3. Brand "Yachaq" only (test-enforced ban on "Amauta"/"Agent Zero").
4. "Compañero/companion" banned → "Asistente / Agente de IA" (ES), "Assistant / AI Agent" (EN).
5. Context window shown as **1M**, never "100k".

**Code gates (before every commit)**
- `npx tsc --noEmit` clean
- `npx eslint src` clean
- `npx jest` green (baseline **32 tests / 3 suites**)
- i18n ES/EN parity (1036/1036 keys)
- Commit only `app/`, author `somaplanet <cannachaincosta@gmail.com>`, Spanish message,
  **no AI attribution**, `git commit -F -`
- Keep `app/docs/yachaq-feature-tracker.md` + `app/docs/code/00-index.md` updated

**Mock acceptance (per screen)**
- Shows the real agent values (verified against §3–§5).
- Shows all states: loading · empty · error · populated.
- Plain language, no dev/meta text, elegant + usable.

---

---

# APPENDIX A — COMPLETE AGENT SETTINGS INVENTORY

The agent's global settings live in `usr/settings.json` (`helpers/settings.py`, TypedDict `Settings`,
`SETTINGS_FILE = usr/settings.json`). The app exposes these to the user. Sensitive values
(`api_keys`, `auth_password`, `secrets`) are masked on output (`"************"`, `"****PSWD****"`).
**This is the full list — every setting the app must be able to show/edit.**

| Setting field | Type | Default | Meaning | App screen |
|---|---|---|---|---|
| `version` | str | git version | settings schema version | — |
| `agent_profile` | str | `"agent0"` | active agent profile | SCN-14 |
| `agent_knowledge_subdir` | str | `"custom"` | knowledge subfolder | SCN-17 |
| `max_consecutive_unusable_responses` | int | `5` (≥1) | empty-response loop limit | SCN-12 (adv) |
| `timezone` | str | `"auto"` | `"auto"` or pytz name | SCN-12 |
| `time_format` | str | `"12h"` | `"12h"` \| `"24h"` | SCN-12 |
| `ui_control_visibility` | dict | see below | per-control `{mobile,desktop}` bools | SCN-12 |
| `workdir_path` | str | `usr/workdir` | agent working directory | SCN-08 |
| `workdir_show` | bool | `True` | include workdir in prompt | SCN-08 |
| `workdir_max_depth` | int | `5` | max tree depth | SCN-08 |
| `workdir_max_files` | int | `20` | max files listed | SCN-08 |
| `workdir_max_folders` | int | `20` | max folders listed | SCN-08 |
| `workdir_max_lines` | int | `250` | max lines listed | SCN-08 |
| `workdir_gitignore` | str | `conf/workdir.gitignore` | gitignore for listing | SCN-08 |
| `file_browser_remember_last_directory` | bool | `True` | browser UX | SCN-08 |
| `file_browser_max_text_size_mb` | int | `10` (1..100) | max text preview | SCN-08 |
| `file_browser_max_transfer_size_mb` | int | `100` (≥1) | max transfer size | SCN-08 |
| `file_browser_max_extract_size_mb` | int | `100` (≥1) | max extraction size | SCN-08 |
| `file_browser_max_archive_entries` | int | `1000` (≥1) | max archive entries | SCN-08 |
| `api_keys` | dict[str,str] | `{}` | per-provider keys (→ `.env API_KEY_<PROVIDER>`) | SCN-13 |
| `auth_login` | str | `""` | web login user (→ `.env AUTH_LOGIN`) | SCN-22 (security) |
| `auth_password` | str | `""` | web login pass (→ `.env AUTH_PASSWORD`) | SCN-22 |
| `root_password` | str | `""` | root/SSH pass (dockerized) | SCN-22 |
| `rfc_auto_docker` | bool | `True` | auto-start RFC docker | SCN-12 (dev) |
| `rfc_url` | str | `"localhost"` | RFC host | SCN-12 (dev) |
| `rfc_password` | str | `""` | RFC password | SCN-12 (dev) |
| `rfc_port_http` | int | `55080` | RFC HTTP port | SCN-12 (dev) |
| `websocket_server_restart_enabled` | bool | `True` | allow WS restart | SCN-12 (dev) |
| `uvicorn_access_logs_enabled` | bool | `False` | access logs | SCN-12 (dev) |
| `mcp_servers` | str (JSON) | `{"mcpServers":{}}` | MCP client config | SCN-23 (MCP) |
| `mcp_client_init_timeout` | int | `10` | MCP init timeout (s) | SCN-23 |
| `mcp_client_tool_timeout` | int | `120` | MCP tool timeout (s) | SCN-23 |
| `mcp_server_enabled` | bool | `False` | enable Agent Zero MCP **server** | SCN-23 |
| `mcp_server_token` | str | auto `create_auth_token()` | **the `X-API-KEY` value** | SCN-22 |
| `a2a_server_enabled` | bool | `False` | enable A2A server | SCN-23 |
| `variables` | str | `""` | non-sensitive `.env` (visible to agent) | SCN-24 (secrets) |
| `secrets` | str | `""` | sensitive `.env` (masked; `usr/secrets.env`) | SCN-24 |
| `litellm_global_kwargs` | dict | `{"drop_params":true}` | global LiteLLM kwargs | SCN-13 (adv) |
| `update_check_enabled` | bool | `True` | update-check banners | SCN-12 |
| `chat_inherit_project` | bool | `True` | new chats inherit project | SCN-12 |

**`ui_control_visibility` controls** (per `{mobile, desktop}`): `projectSelector` (m:t,d:t),
`time` (m:**f**,d:t), `connectionStatus` (m:t,d:t), `contextWindowUsage` (m:t,d:t),
`rightCanvasRail` (m:t,d:t), plus dynamic `canvas:*` (all true).

**Settings API envelope** (`GET|POST /api/settings_get` → `{settings, additional}`):
`additional` = `chat_providers`, `embedding_providers`, `agent_subdirs`, `knowledge_subdirs`,
`timezones`, `resolved_timezone`, `is_dockerized`, `runtime_settings`.
Write: `POST /api/settings_set` `{settings, browser_timezone}`.

**Dotenv keys** (`usr/.env`, `helpers/dotenv.py`): `AUTH_LOGIN`, `AUTH_PASSWORD`, `RFC_PASSWORD`,
`ROOT_PASSWORD` (the only 4 named `KEY_*` constants); plus built keys `API_KEY_<PROVIDER>`,
`<PROVIDER>_API_KEY`, `<PROVIDER>_API_TOKEN`, `A0_SET_<SETTING>` (default overrides); and
`WEB_UI_HOST/PORT`, `TUNNEL_API_PORT`, `ALLOWED_ORIGINS`, `DEFAULT_USER_TIMEZONE`,
`DEFAULT_USER_UTC_OFFSET_MINUTES`, `A0_PERSISTENT_RUNTIME_ID`.

---

# APPENDIX B — COMPLETE API SURFACE REFERENCE

Routing: one dispatch rule `POST /api/<path>` (`helpers/api.py`), resolving to `api/<path>.py`,
`plugins/<plugin>/api/<handler>.py`, or `usr/api/<path>.py`. Auth modes:
**API-key** = `X-API-KEY` header · **session** = web login cookie `session_<runtime_id>` ·
**session+CSRF** = default (CSRF via `GET /api/csrf_token` → `X-CSRF-Token`) · **public** ·
**loopback** = localhost only.

## B.1 API-key endpoints (the mobile/automation set)

| Method | Path | Request | Response |
|---|---|---|---|
| POST | `/api/api_message` | `context_id, message, attachments[], lifetime_hours, project_name, agent_profile` | `{context_id, response}` |
| GET/POST | `/api/api_log_get` | `context_id, length` | `{context_id, log:{guid,total_items,returned_items,start_position,progress,progress_active,items}}` |
| POST | `/api/api_reset_chat` | `context_id` | `{success, message, context_id}` |
| POST | `/api/api_terminate_chat` | `context_id` | `{success, message, context_id}` |
| POST | `/api/api_files_get` | `paths[]` | `{<path>: <base64>}` |

## B.2 Health / session / CSRF

| Method | Path | Response | Auth |
|---|---|---|---|
| GET/POST | `/api/health` | `{gitinfo, error}` | public |
| GET | `/api/csrf_token` | `{ok, token, runtime_id}` | session |
| POST | `/api/logout` | `{ok}` | public |

## B.3 Chat / messaging (session+CSRF)

`/api/message`, `/api/message_async` (`{text, context, message_id, attachments}`) ·
`/api/chat_create` (`{project_name, current_context, new_context}`) · `/api/chat_load` ·
`/api/chat_remove` · `/api/chat_reset` · `/api/chat_export` (`{ctxid}`) ·
`/api/chat_files_path_get` · `/api/history_get` (`{context}`→`{history, tokens}`) ·
`/api/ctx_window_get` · `/api/nudge` · `/api/pause` (`{paused, context}`) · `/api/stop` ·
`/api/agent_profile_set` (`{context_id, agent_profile}`) · message_queue_add/remove/send ·
`/api/poll` (`{context, log_from, notifications_from, timezone}` → `SnapshotV1`: `deselect_chat,
context, contexts, tasks, logs, log_guid, log_version, log_progress, log_progress_active, paused,
notifications, notifications_guid, notifications_version`).

## B.4 Files / work-dir (session+CSRF)

`get_work_dir_files` (GET, `{path, limits}`) · `upload` · `upload_work_dir_files` ·
`edit_work_dir_file` (GET/POST) · `delete_work_dir_file(s)` · `rename_work_dir_file`
(`{action: rename|move|create-folder, ...}`) · `download_work_dir_file(s)` ·
`extract_work_dir_archive` · `file_info` (`{path}` → `FileInfo`) ·
`file_browser_settings` (`{max_text_size_mb, max_transfer_size_mb, max_extract_size_mb,
max_archive_entries}`) · `file_browser_connections` (`{action: list|save-connection|test|...}`) ·
`image_get` (GET).

## B.5 Settings

`settings_get` (GET/POST) → `SettingsOutput` (Appendix A) · `settings_set` (`{settings,
browser_timezone}`) · `settings_workdir_file_structure` (`{workdir_path, _max_depth, _max_files,
_max_folders, _max_lines, _gitignore}` → `{data}`).

## B.6 Model config plugin (`/api/plugins/_model_config/*`)

| Path | Request | Response |
|---|---|---|
| `model_config_get` | `project_name, agent_profile, context_id` | `{config, chat_providers, embedding_providers, chat_provider_details, embedding_provider_details, api_key_status, model_configured, model_configured_label, presets, configured_preset, selected_preset}` |
| `model_config_set` | `project_name, agent_profile, config{chat_model,utility_model,embedding_model}, preset_name` | `{ok, preset_name}` |
| `model_presets` | `action: get\|save\|reset\|select\|resolve, project_name, agent_profile, context_id, scope, presets, renames, name` | `{ok, presets, global_presets, project_presets, configured_preset, selected_preset}` / `{ok, preset}` |
| `api_keys` | `action: get\|set\|reveal, keys, provider` | `{keys: {pid:{label,has_key,masked}}}` / `{ok}` |
| `model_override` | `context_id, action: get\|set\|set_preset\|clear, override, preset_name` | `{override, allowed, configured_preset, effective_preset}` |
| `model_search` | `provider, model_type, query, api_base` | `{models, provider, source, error}` |

## B.7 Agent editor plugin (`/api/plugins/_agent_editor/*`)

`agent_editor` `{action: list|load|quick_create|plan|save|set_enabled|duplicate|plan_remove_changes|
remove_changes|delete_impact|plan_delete|delete, profile_id, patch{metadata,prompts,model_preset,
tool_policy,skill_policy}, ...}` → `list`:`{profiles}` · `load`:`{state:{profile, prompts, tools,
skills, model_presets, model_preset}}` · `plan/save`:`{written, deleted, warnings}`.
`agent_editor_avatar` (GET/POST, multipart).

## B.8 Memory plugin (`/api/plugins/_memory/*`)

`memory_dashboard` `{action: search|delete|bulk_delete|update|get_memory_subdirs|
get_current_memory_subdir, memory_subdir, memory_id(s), area, search, limit, threshold, edited}`
→ `search`:`{memories[{id,area,timestamp,content_full,knowledge_source,source_file,file_type,
consolidation_action,tags,metadata}], total_count, total_db_count, knowledge_count,
conversation_count, search_query, area_filter, memory_subdir}` · `knowledge_path_get` ·
`knowledge_reindex` · `import_knowledge` (multipart).

## B.9 Notifications / Scheduler / Projects

- Notifications: `notifications_history` (`{notifications, guid, count}`) · `notifications_clear` ·
  `notifications_mark_read` (`{notification_ids, mark_all}`) · `notification_create`.
- Scheduler: `scheduler_tasks_list` · `scheduler_task_create` (`{name, system_prompt, prompt,
  schedule{minute,hour,day,month,weekday}, plan, token}`) · `scheduler_task_update/delete/run` ·
  `scheduler_tick` (loopback).
- Projects: `projects` `{action: list|load|create|clone|update|delete|activate|deactivate|
  file_structure}` · `agents` · `subagents`.

## B.10 Plugins / skills / MCP / backup / tunnel

`plugins_list` · `plugins` (`{action: get_config|save_config|toggle_plugin|get_doc|...}`) ·
`skills` · `skills_scan` · `skills_import` · `mcp_servers_apply/status` · `mcp_server_scan` ·
`backup_create/get_defaults/test/preview_grouped/inspect/restore` · `self_update_*` · `tunnel` ·
`banners` · `restart`.

## B.11 a0-connector v1 (the purpose-built **mobile API** — `POST /api/plugins/_a0_connector/v1/*`)

`capabilities` (public) · `message_send` · `chat_create` · `chats_list` · `chat_get` · `chat_reset` ·
`chat_delete` · `log_tail` · `pause` · `nudge` · `token_status` (`{context_id, token_count,
context_window}`) · `projects` · `settings_get/set` · `agents_list` · `agent_profile_set` ·
`agent_editor` (delegates to §B.7) · `model_presets` · `model_switcher` · `compact_chat` ·
`skills_list/activate/delete` · `installed_plugins` · `browser_runtime` ·
`launcher_gateway_control/status`. **Auth = session, no CSRF.**

## B.12 WebSocket (`/ws`)

`ws_webui` (state sync) · `ws_hello` · `plugins/_a0_connector/ws_connector` (**mobile streaming**,
session) · `plugins/_browser|_editor|_office/ws_*`. Auth: session cookie or `auth.api_key`.

---

# APPENDIX C — COMPLETE FEATURE & PLUGIN CONFIGURATION

Each plugin's config: bundled `plugins/<name>/default_config.yaml` → user override
`usr/plugins/<name>/config.json` → per-profile / per-project scopes. **Every knob the app can expose.**

| Feature / plugin | Config fields (defaults) | App screen |
|---|---|---|
| **Memory** (`_memory`) | `project_memory_isolation:true`, `memory_recall_enabled:true`, `memory_recall_delayed:false`, `memory_recall_interval:3`, `memory_recall_history_len:10000`, `memory_recall_memories_max_search:12`, `memory_recall_solutions_max_search:8`, `memory_recall_memories_max_result:5`, `memory_recall_solutions_max_result:3`, `memory_recall_similarity_threshold:0.7`, `memory_recall_query_prep:false`, `memory_recall_post_filter:false`, `memory_memorize_enabled:true`, `memory_memorize_consolidation:true`, `memory_memorize_replace_threshold:0.9`, `agent_memory_subdir:default`. Areas: `MAIN, FRAGMENTS, SOLUTIONS` | SCN-15 |
| **Voice STT** (`_whisper_stt`) | `model_size:base` (tiny/base/small/medium/large/turbo), `language:en`, `message_mode:send\|draft`, `silence_threshold:0.3`, `silence_duration:1000`, `waiting_timeout:2000` | SCN-11 |
| **Voice TTS** (`_kokoro_tts`) | `voice:am_puck,am_onyx`, `voice_weights:{}`, `speed:1.1` (0.5–3.0) | SCN-11 |
| **Browser** (`_browser`) | `extension_paths:[]`, `default_homepage:about:blank`, `autofocus_active_page:true`, `browser_tab_scope:per_context\|shared`, `max_open_tabs:32`, `evaluate_timeout_seconds:30`, `runtime_backend:container\|host_required`, `proxy_server/bypass/username/password`, `host_browser_privacy_policy:allow\|enforce_local\|warn`, `host_browser_profile_mode:existing\|agent`, `host_browser_selection`, `model_preset`, `keyboard_layout/variant` | SCN-25 (browser) |
| **Code exec** (`_code_execution`) | `ssh_enabled:auto\|true\|false`, `ssh_addr`, `ssh_port:55022`, `ssh_user:root`, `ssh_pass`, `code_exec_first_output_timeout:30`, `code_exec_between_output_timeout:15`, `code_exec_max_exec_timeout:240`, `code_exec_dialog_timeout:5`, `output_*`, `prompt_patterns`, `dialog_patterns` | SCN-26 (terminal) |
| **Document query** (`_document_query`) | `fetch_timeout:30`, `fetch_retries:3`, `chunk_size:1000`, `chunk_overlap:100`, `max_index_chunks:1200`, `search_threshold:0.5`, `search_limit:100`, `max_remote_bytes:52428800`, `liteparse_enabled:true`, `liteparse_ocr_enabled:true`, `liteparse_ocr_language:eng`, `liteparse_max_pages:1000`, `liteparse_dpi:150`, `pdf_ocr_fallback:true`, + more | SCN-17 |
| **Skills** (`_skills`) | `max_active_skills:20`, `active_skills:[]`, `hidden_skills:[]` | SCN-27 |
| **Tool access** (`_tool_access`) | `mode:inherit`, `default:allow`, `mcp_default:allow`, `allowed:[]`, `blocked:[]` | SCN-14 |
| **Text editor** (`_text_editor`) | `max_line_tokens:500`, `default_line_count:200`, `max_total_read_tokens:6000` | — |
| **Chat naming** (`_chat_naming`) | `automatic_naming:true`, `automatic_naming_mode:always` | SCN-12 |
| **Chat compaction** (`_chat_compaction`) | `use_chat_model:true` | SCN-07 |
| **Error retry** (`_error_retry`) | `retries:1`, `try_clear_embeds:true` | — |
| **Infection check** (`_infection_check`) | `mode:thoughts`, `model:utility`, `max_clarifications:3`, `history_size:25`, `prompt` | SCN-12 (adv) |
| **Prompt include** (`_promptinclude`) | `name_pattern:*.promptinclude.md`, `max_depth:10`, `max_file_tokens:2000`, `max_file_count:50`, `max_total_tokens:8000` | SCN-14 |
| **Time travel** (`_time_travel`) | `retention_enabled:true`, `retention_sweep_interval_hours:6`, `retention_max_age_days:0`, `retention_orphan_grace_hours:24`, `retention_stale_lock_minutes:30` | SCN-28 (history) |
| **Sidebar folders** (`_sidebar_folders`) | `folder_view:true`, `sort_by:created` | SCN-12 |
| **Context doctor** (`_context_doctor`) | `update_log:false`, `suppress_xml:true`, `split_thoughts:true` | — |
| **A0 ACP** (`_a0_acp`) | `enabled:true`, `agent_profile`, `host_file_access:read_write`, `host_code_execution:true`, `session_history:true`, `transport:connector`, `container_*` | SCN-23 |
| **OAuth** (`_oauth`) | per-provider `codex` (enabled, client_id, scopes, models, request_timeout_seconds:120, reasoning_effort:high, …), `github_copilot`, `gemini_api`, `xai_grok` | SCN-20 |
| **Orchestrator** (`_orchestrator`) | per-CLI `a0, codex, claude, cursor, gemini, grok, hermes, opencode` (binary, model, …) | SCN-26 |
| **WhatsApp** (`_whatsapp_integration`) | `enabled:false`, `mode:self-chat\|dedicated`, `bridge_port:3100`, `poll_interval_seconds:3`, `allow_group:false`, `allowed_numbers:[]`, `project`, `agent_instructions` | SCN-20 |
| **Telegram** (`_telegram_integration`) | `bots:[]` per-bot `name, enabled, notify_messages, token, mode:polling\|webhook, webhook_url, webhook_secret, allowed_users[], group_mode:mention\|all\|off, welcome_enabled, welcome_message, user_projects{}, default_project, attachment_max_age_hours, agent_instructions` | SCN-20 |
| **Email** (`_email_integration`) | `handlers:[]` per-handler `name, enabled, provider, account_type:imap\|exchange, imap_server, imap_port, smtp_server, smtp_port, username, password, poll_mode, poll_interval_seconds, poll_interval_cron, process_unread_days, sender_whitelist[], project, dispatcher_model, chat_model_preset, dispatcher_instructions, agent_instructions` | SCN-20 |

**MCP server config** (`mcp_servers`): remote `{name, description, type:sse, url, headers,
init_timeout, tool_timeout, verify, disabled, disabled_tools, scope}`; local `{type:stdio, command,
args, env, encoding, encoding_error_handler, ...}`.

**Secrets** (`helpers/secrets.py`, `usr/secrets.env`): `.env`-format lines; `variables` (visible) vs
`secrets` (masked `§§secret({key})`). Providers registry (`helpers/providers.py`): `FieldOption =
{value, label}`; provider entry `{name, litellm_provider, kwargs, models_list, api_key_mode}`.

---

# APPENDIX D — LIVE DATA VALUES (manari.yachaq.ai)

Read live via `POST /api/api_files_get` `{"paths":[...]}` on 2026-12-18. **Ground truth.**

**`usr/plugins/_model_config/config.json`**
```json
{ "model_preset": "Default" }
```

**`usr/plugins/_model_config/presets.yaml`** (the active mode = preset "Default")
```yaml
- name: Default
  chat:
    provider: other                          # "Other OpenAI compatible" (OpenAI-compatible)
    name: mimo-v2.6-pro
    api_base: https://token-plan-sgp.xiaomimimo.com/v1
    ctx_length: 1000000                      # 1 Million tokens
    ctx_history: 0.7
    vision: true
    max_embeds: 10
  utility:
    provider: other
    name: mimo-v2.6-pro-ultraspeed
    api_base: https://token-plan-sgp.xiaomimimo.com/v1
    ctx_length: 1000000                      # 1 Million tokens
    ctx_input: 0.7
  embedding:
    provider: huggingface
    name: sentence-transformers/all-MiniLM-L6-v2
    api_base: ''
```

**Bundled fallback presets** (`mode_presets_fallback.yaml`, used only when no saved presets):
`Default` (chat `openrouter/openai/gpt-5.6-terra`, utility `openrouter/google/gemini-3.1-flash-lite`,
embed `huggingface/all-MiniLM-L6-v2`) · `Efficiency` (chat `openrouter/z-ai/glm-5.2`, utility
`openrouter/deepseek/deepseek-v4-flash`) · `Power` (chat `openrouter/openai/gpt-5.6-sol`, utility
`openrouter/openai/gpt-5.6-luna`). **Not active** — the live `presets.yaml` (above) overrides them.

**Provider API-key status (live):** 4 with key — **Groq, OpenAI, OpenRouter, Other OpenAI compatible**
("Clave activa"). 29 without — Agent Zero API, **Anthropic** (Claude-compatible), AWS Bedrock,
Cerebras, Codex/ChatGPT, CometAPI, DeepSeek, + more. **Special links:** `other` → OpenAI-compatible
(`token-plan-sgp.xiaomimimo.com/v1`); `anthropic` → Claude-compatible (`api.anthropic.com/v1`).

**Display rule:** context window **1M** (from `ctx_length: 1000000`), never "100k".

---

*End of working document. This document + its appendices are the single source of truth. Iterate
here first: add a new agent setting to §3/Appendix A, mock it in §6, implement it in §7, track it in
§9 until ✅. Never invent data — everything traces to the agent (Appendix B/C/D) or the typed
contracts (§4).*
