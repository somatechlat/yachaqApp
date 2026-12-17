# Yachaq — Living Feature Tracker

Single source of truth for **what the app must do** and where each feature stands.
Statuses are evidence-based (verified against code + live agent), audited 2026-12-17.

**Legend:** ✅ live & verified · 🟡 built, needs device verification · 🔨 in-flight · ⏳ queued · ❌ gap (must build) · 🔑 needs user/deploy action

**Governing rule (outranks everything, incl. mock fidelity):** every byte on screen is
real agent data — or an honest loading/empty/error state. Never mock, never fake,
never placeholder. Field names come from handler source, never invented.

---

## A. Auth & security

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| One-time QR pairing (scan → confirm) | ✅ | pairing exchange, TOFU cert fingerprint | `features/auth/{Welcome,Scan,Confirm}Screen.tsx`, `auth/pairing-machine.ts` |
| Fingerprint/biometric unlock (once per open) | ✅ | `expo-local-authentication`, device key | `auth/app-lock.ts`, `auth/security-prefs.ts`, `features/auth/LockScreen.tsx` |
| Session refresh (single-flight, one retry) | ✅ | `POST /api/mobile/refresh` | `api/client.ts` `refreshSession()` |
| Hardware device keys (no stub) | ✅ | device keychain | `auth/device-keys.ts` |

## B. Chat

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Send/receive messages | ✅ | `message_async` multipart, `SnapshotV1` log items | `state/chat-store.ts`, `api/chat.ts` |
| Live updates (socket + 2.5 s poll fallback) | ✅ | `state_push` socket, `/api/poll` | `api/socket.ts`, `ChatScreen.tsx` |
| Conversations list (pin/delete/new, human names) | ✅ | `history_get`, `chat_load`, `chat_remove` | `ConversationsScreen.tsx`, `state/conversations-store.ts` |
| Simple mode vs "trabajo del agente" (steps) + detail levels | ✅ | real tool/thinking log items | `ChatScreen.tsx` `PreferencesSheet`, `ui-preferences-store.ts` |
| Attachments send: file / photo / screenshot / voice | ✅ | hand-built multipart → `message_async` | `attachments/{AttachmentsMenu,attachmentsApi,pickAttachments}.tsx` |
| **Image preview in bubble + full-screen viewer** | 🔨 | `downloadWorkDirFile /a0/usr/uploads/<f>` | `features/chat/media/{AttachmentImage,ImageViewer,MessageMedia}.tsx` (written, **not yet wired into ChatScreen**) |
| **Voice-note player + transcript in bubble** | 🔨 | real `expo-audio` playback + `_whisper_stt/transcribe` | `features/chat/media/VoiceNotePlayer.tsx`, `api/chat-media.ts` |
| **Human previews (no `{"thoughts":…}` / raw JSON)** | 🔨 | `history_get` transcript (user JSON template + AI JSON envelope → unwrap `user_message`/`text`) | `api/history.ts` (builder fixing both sides) |
| **Voice-note send flow (transcribe → send → answerable)** | 🔨 | `transcribeAudio` + `message_async` | in-flight builder spec |

## C. Voice

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Mic dictation (record → Whisper → draft) | 🟡 | `POST /api/plugins/_whisper_stt/transcribe` | `VoiceDictation.tsx`, `api/voice.ts`, `attachments/useVoiceRecorder.ts` |
| Voice-note recording (real PCM duration/levels) | 🟡 | WAV via `useVoiceRecorder` | `attachments/VoiceNoteRecorder.tsx` |
| TTS playback (Kokoro) | 🟡 | `_kokoro_tts/synthesize` | `features/voice/VoiceScreen.tsx` |
| Honest model states ("Preparando el modelo de voz…") + retry | ⏳ | `_whisper_stt/status` (`model.ready/loading`) | spec: pre-check + 502 retry |
| Mic-permission "Abrir ajustes" fallback | ⏳ | `canAskAgain:false` → `Linking.openSettings()` | spec queued |
| Server: auto-detect language (was forced `en` → garbled ES) | ✅→🔑 | `_whisper_stt` config seed + migration | `agent-zero/plugins/_whisper_stt/` — **needs manari redeploy** |
| Server: model pre-warm at startup (was 502 on first use) | ✅→🔑 | `status` kicks `DeferredTask(runtime.preload)` | same — **needs manari redeploy** |

## D. Files

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Work-dir tree + breadcrumb + search | ✅ | `get_work_dir_files` | `FilesScreen.tsx`, `api/files.ts` |
| Upload / download / rename / delete | ✅ | `upload_work_dir_files`, `download_work_dir_file`, … | `pickUploadFiles.ts`, `FileDetail.tsx`, `RenameDialog.tsx` |

## E. Knowledge & memory

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Knowledge base (subdirs, search, import) | ✅ | `_memory` `memory_dashboard` | `KnowledgeScreen.tsx`, `state/knowledge-store.ts` |
| Memory manager (search/create/update/delete/bulk) | ✅ | `_memory` actions | `MemoryScreen.tsx`, `MemoryRow.tsx`, `api/memory.ts` |

## F. Agenda & notifications

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Tasks CRUD + run now | ✅ | `_scheduler` tasks/notifications | `AgendaScreen.tsx`, `NewTaskForm.tsx`, `api/scheduler.ts` |
| Notifications view (fetch/mark-read/clear) | ✅ | `notifications_history/mark_read/clear`, `banners` | `NotificationsScreen.tsx`, `api/notifications.ts` |
| Banner placement (Notificaciones + Ajustes→Sistema, never Home) | ✅ | classifier | `features/notifications/banner-placement.ts` |
| Notification **settings** (per-type prefs) | ❌ | no surface yet (view only) | gap: `settings.nav.notifications` links to view |

## G. Channels (WhatsApp / Telegram / Email)

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| WhatsApp: QR, connect, bridge | 🟡 | plugin `get_config/save_config/toggle_plugin` | `integrations/WhatsappCard.tsx`, `api/integrations.ts` |
| Telegram: config + test | 🟡 | plugin config actions | `TelegramCard.tsx` |
| Email: config + test | 🟡 | plugin config actions | `EmailCard.tsx` |

## H. Settings & agent config

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Agent config: prompt + tool policy + model | 🟡 | `_agent_editor` (`load/prompts/save`), `_model_config` | `AgentConfigScreen.tsx`, `features/agent-config/*`, `api/agent-config.ts` |
| Models & keys | ✅ | `_model_config` presets | `ModelsScreen.tsx`, `api/model-config.ts` |
| Server status (host, cert SHA-256, version, banners) | ✅ | session + socket | `SettingsScreen.tsx` hero, `AgentScreen.tsx` |
| Backup (real ZIP stream) | 🟡 | `backup_create` | `api/backup.ts` `createBackup`, `ExportScreen.tsx` |
| Chat export | ❌ | `exportChat(ctxid)` **implemented but dead — no UI** | `api/backup.ts:345` unused |
| Interface (theme, chat width, detail, visibility) | ✅ | local prefs | `InterfaceScreen.tsx` |
| Language / locale switcher UI | ❌ | `useLocaleStore.setLocale` exists, **no screen calls it** | gap: add selector (e.g. InterfaceScreen) |

## I. Home & projects

| Feature | Status | Real data source | Evidence |
|---|---|---|---|
| Inicio: hero, recent conversations (previews + tokens) | ✅→🔨 | `history_get` via conversations-store | `HomeScreen.tsx` (preview fix in-flight) |
| Quick tiles (voz, archivos, conocimiento, agenda) | ✅ | real routes | `HomeScreen.tsx` |
| Projects list | ✅ | `POST /api/projects {action:'list'}` | `ProjectsScreen.tsx`, `api/agent.ts` |

## J. Design & UX invariants (all screens)

| Invariant | Status | Notes |
|---|---|---|
| Nothing cut off / overlapping (incl. Android nav bar) | 🟡 | `flex:1` sweep done — re-verify on S10e at final pass |
| Sheets opaque (`cardDark #141418`), never see-through | ✅ | `theme/tokens.ts` + BRANDING.md synced |
| No non-human text (raw UUIDs, JSON, jargon, English leaks) | 🔨 | conversations done; transcript previews in-flight; AgentConfig heading fixed |
| ≥44 px touch targets | 🟡 | verify at final device pass |
| Spanish-first, Playfair · Geist · JetBrains Mono | ✅ | theme tokens |

## K. i18n

| Feature | Status | Notes |
|---|---|---|
| `i18n/messages.ts` (ES + EN twins, ~382 keys) | ✅ | `t()` routed for most copy |
| **Extraction of accumulated hardcoded strings** | ⏳ | ~150 Spanish literals in ~40 files (worst: `WhatsappCard` 18, `NewTaskForm` 9, `MemoryScreen` 8, `ChatScreen` 5+); extract to `messages.ts` ES+EN |

## L. Ship & ops

| Item | Status | Owner |
|---|---|---|
| Full `tsc` + `eslint` clean, design-parity sweep | ⏳ | me |
| Device E2E: picture preview + voice note + previews (test chats deleted via `api_terminate_chat`) | ⏳ | me + you (phone attached) |
| Commit `app/` only — author `somaplanet`, no AI attribution | ⏳ | me |
| Redeploy `manari-agent-zero` (whisper language+preload fixes, memory-create fix) | 🔑 | **you: deploy method needed** |
| ~~Rotate exposed keys~~ | ➖ | **not needed** — user confirms they expire soon (2026-12-17) |

---

## Remaining work, in order

1. 🔨 **Chat media** (in-flight): wire `features/chat/media/*` into `ChatScreen`; image preview + viewer, voice player + transcript, human previews both sides of the transcript.
2. ⏳ **Voice hardening**: honest model states + 502 retry; mic "Abrir ajustes" fallback.
3. ⏳ **i18n extraction** (~150 strings → ES+EN keys) + **locale switcher UI**.
4. ❌ **Chat-export UI** (real `exportChat` is built, needs a surface in Exportar).
5. ❌ **Notification settings** surface (per-type prefs) — or consciously descope.
6. ⏳ **Verification pass** (tsc/eslint + S10e sweep) → **E2E on phone** → **commit**.
7. 🔑 **Redeploy manari** + **rotate keys**.

*Update this file whenever a status changes. It commits with the app.*
