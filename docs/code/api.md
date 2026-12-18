# API Layer — `src/api/`

**Area:** 26 files, ~7.0k lines · **Depends on:** `01-architecture.md`, `auth.md` ·
**Consumed by:** `state.md`, feature screens.

## 1. Scope

Every network call the app makes. All traffic goes to the paired Yachaq agent
instance over the device's proof-of-possession session. **Nothing here is
mocked** (R1): each module documents the exact server handler it calls
(the agent server's `api/*.py` or a plugin's `api/*.py`), and every response shape is
validated at runtime by `parse*` functions so a server contract change fails
honestly instead of rendering garbage (R2).

`api/types.ts` is the **normative pairing contract** — transcribed from the
mobile design doc §4 and kept in sync with it exactly.

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `client.ts` | 272 | HTTP core: request envelope, auth modes, refresh, pairing exchange | `ApiResult`, `apiRequest`, `refreshSession`, `pairChallenge`, `pairExchange` |
| `types.ts` | 210 | Pairing protocol contract (design doc §4) | `QrPayload`, `PairExchangeRequest/Response`, `parseQrPayload`, `DEFAULT_SCOPES` |
| `errors.ts` | 83 | Failure model + localization (R2) | `ApiFailure`, `localizeApiFailure`, `describeApiFailure`, `KNOWN_API_ERROR_CODES` |
| `device-info.ts` | 32 | Device identity + app version for pairing | `currentDeviceInfo`, `currentAppVersion` |
| `chat.ts` | 321 | Chat lifecycle: create/remove/reset, send, snapshot polling | `sendMessage`, `pollSnapshot`, `SnapshotV1`, `AgentLogItem`, `RenderKind` |
| `history.ts` | 231 | Conversation transcript + token accounting (`history_get`) | `fetchHistory`, `ChatHistory`, `lastMessagePreview` |
| `socket.ts` | 149 | socket.io push channel from the agent | `connectAgentSocket`, `AgentSocket`, `requestState` |
| `chat-media.ts` | 342 | Attachment cache, uploads dir, transcription glue | `ensureCachedAttachment`, `transcribeWavUri`, `UPLOADS_DIR` |
| `files.ts` | 263 | Work-dir filesystem: the public calls (list/info/upload/download/delete/rename/limits/root) | `fetchWorkDirListing`, `fetchWorkDirFileInfo`, `uploadWorkDirFiles`, `downloadWorkDirFile`, `fetchWorkDirRoot` |
| `files-core.ts` | 370 | File-Browser shapes, runtime parsing, pure path model (root lock, symlink guard) | `WorkDirEntry`, `WorkDirListing`, `WorkDirFileInfo`, `WORK_DIR_ROOT`, `WORK_DIR_PROJECTS_DIR`, `resolveUnderRoot`, `resolveWorkDirSymlink` |
| `files-transport.ts` | 370 | Signed wire: PoP GET JSON, byte-exact multipart upload, raw byte downloads | `signedGet`, `multipartRequest`, `requestDownload`, `deliverDownload` (internal) |
| `projects.ts` | 425 | Projects API (`projects.py`): list/create/clone, git status | `ProjectData`, `parseProjectData`, `ChatProjectRef` |
| `agent.ts` | 114 | Agent settings endpoints (same as web UI) | `fetchProjects`, `fetchAgentSettings`, `setAgentSettings` |
| `agent-config.ts` | 620 | Agent-profile editor (`_agent_editor` + `_model_config`) | `AgentProfileInfo`, `ToolPolicyView`, `EditorModelSelection`, `MASTER_PROMPT_FILE` |
| `model-config.ts` | 300 | Model slots/presets (`_model_config`) | `ModelSlot`, `ModelPreset` |
| `voice.ts` | 239 | STT/TTS plugins (`_whisper_stt`, `_kokoro_tts`) | `transcribeAudio`, `synthesizeSpeech`, `whisperLanguageHint`, `whisperStatus` |
| `memory.ts` | 367 | Memory manager (`_memory` plugin) | `MemoryRecord`, `searchMemoryRecords`, `updateMemoryRecord`, `createMemoryRecord` |
| `knowledge.ts` | 484 | Knowledge base: subdirs, search, import, reindex | `searchMemories`, `importKnowledgeFiles`, `reindexKnowledge` |
| `integrations.ts` | 330 | Plugin management, WhatsApp bridge, connection tests | `fetchPluginConfig`, `savePluginConfig`, `togglePlugin`, `ConnectionTestRow`, `testTelegramBot` |
| `integrations-channels.ts` | 395 | Curated channel config: WhatsApp/Telegram/Email parse ↔ serialize + presets | `WhatsappChannelConfig`, `TelegramBotConfig`, `EmailHandlerConfig`, `EMAIL_PROVIDER_PRESETS` |
| `integrations-parse.ts` | 43 | Shared JSON vocabulary: `JsonObject` + coercion helpers | `JsonObject`, `asRecord`, `pickExtra` |
| `notifications.ts` | 122 | Agent notifications history (`notifications_history.py`) | `AgentNotification`, `fetchNotifications`, `markNotificationsRead` |
| `scheduler.ts` | 390 | Scheduled tasks (`_scheduler` plugin) | `SchedulerTask`, `createSchedulerTask`, `runSchedulerTask` |
| `backup.ts` | 366 | Backup archives + chat export | `createBackup`, `BackupArchive`, `exportChat` |
| `banners.ts` | 124 | Welcome banners (`banners` extension checks) | `ServerBanner`, `fetchBanners`, `bannerCheckContext` |
| `index.ts` | 4 | Barrel re-export | — |

## 3. Flows

### 3.1 Request envelope (`client.ts`)

`apiRequest<T>()` is the single funnel: method, path, JSON body, `AuthMode`
(`X-API-KEY` / pairing proof / anonymous — declared per endpoint), and a
runtime `parse` for the response. It returns `ApiResult<T>` — a discriminated
union (`ok: true | false`) so **callers cannot ignore failures**; there are no
thrown exceptions on the wire path. `refreshSession()` rotates the session;
`pairChallenge`/`pairExchange` implement the pairing handshake (contract in
`types.ts`).

### 3.2 Chat turn (see `01-architecture.md` §4)

`chat.ts` owns the turn: `createChat` → `sendMessage` → `pollSnapshot` (typed
`SnapshotV1`, parsed defensively) with socket.io (`socket.ts`) for push.
`history.ts` supplies the authoritative transcript and token counts.

### 3.3 Voice

`chat-media.ts` caches attachments under `UPLOADS_DIR` (`/a0/usr/uploads`),
records/encodes WAV (`transcribeWavUri`) and calls `voice.ts`
`transcribeAudio` (`_whisper_stt`). The decode language is hinted from the app
locale (`whisperLanguageHint`) — forced `es` measurably beats auto-detect on
short clips. TTS via `synthesizeSpeech` (`_kokoro_tts`).

### 3.4 Files & projects

`files.ts` (with `files-core.ts` + `files-transport.ts`) maps the server work
dir (`WORK_DIR_ROOT`), with the projects tree
rooted at `WORK_DIR_PROJECTS_DIR` (`/a0/usr/projects`). Upload/download are
chunked with limits (`WorkDirLimits`). `projects.ts` adds project-level
operations and git status/commits (read-only rendering of the agent's git
state).

## 4. Contracts

- `types.ts` is the normative pairing contract (design doc §4): challenge →
  QR payload `{url, pair, t}` → exchange → refresh. Scope list
  (`DEFAULT_SCOPES`) is the capability vocabulary.
- Every plugin module names its plugin id in a constant
  (`WHATSAPP_PLUGIN`, `TELEGRAM_PLUGIN`, `EMAIL_PLUGIN`) — plugin routes are
  the plugin's own `api/*.py`, not core endpoints.
- All `parse*` functions return `null` on malformed input; the caller surfaces
  the honest error state (R2) — never a raw payload.

## 5. Invariants

- R1: no mocked/faked responses anywhere in this layer.
- R2: `errors.ts` is the only failure vocabulary; the server `message` is
  logged (`describeApiFailure`) but never shown raw (test-enforced).
- `ApiResult` forces explicit handling; UI must not read `.value` without the
  `ok` check.
- Runtime validation at the boundary (`parse*`) — types alone are not trusted.

## 6. Tests

- `errors.test.ts` — §8 invariant: no raw server text reaches UI strings;
  envelope extraction.
- `voice.test.ts` — wire-contract parsers (`parseTranscribeResult`,
  `parseSynthesizeResult`) + `whisperLanguageHint` cases (incl. the
  `en,es,fr` regression).
- Live end-to-end: `tests/live/` (workspace root) runs against manari with a
  real key from `config/target.local.json` (never committed).

## 7. Known gaps

- `agent-config.ts` (620 lines) is near the 650 split threshold — planned for
  the split pass only if it crosses; currently compliant.
- ~~`files.ts` (921) over the 650 rule~~ — **split done**: `files-core.ts`
  (shapes/parsing/paths) + `files-transport.ts` (signed wire); `files.ts` is
  the 263-line public surface (re-exports the core, so `@/api/files` imports
  are unchanged).
- ~~`integrations.ts` (726) over the 650 rule~~ — **split done**:
  `integrations-channels.ts` (curated channel config) +
  `integrations-parse.ts` (JSON vocabulary); `integrations.ts` is the
  330-line calls surface (re-exports the old API unchanged).
