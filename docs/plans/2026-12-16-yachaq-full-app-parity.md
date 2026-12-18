# Yachaq Full-App Parity Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (or `subagent-driven-development` / `dispatching-parallel-agents`) to implement this plan task-by-task.

**Goal:** Make the real Expo app (`app/src`) match the approved HTML design gallery (`app/design/yachaq-all-screens.html`) screen-for-screen, with every screen backed by **live Yachaq agent data** — no mock, fake, or placeholder content anywhere.

**Architecture:** The design gallery is the *approval surface* (looks), the app code is the *runtime* (real data). Parity means: (1) each app screen reproduces its mock layout 1:1 using the shared Yachaq design system (Playfair/Geist/JetBrains Mono, ink `#0b0b0c` / warm cream `#faf6f2`, Yachaq brand mark); (2) each screen reads/writes real agent endpoints with honest loading/error/empty states. Shared design system + i18n + routes are owned by a single coordinator so feature work can proceed in parallel without collisions.

**Tech Stack:** Expo + React Native + expo-router, TypeScript, zustand, `apiRequest` + runtime `parse` validators, Metro hot-reload for JS screens, native modules (audio) via Gradle.

**Non-negotiable rule (outranks mock fidelity):** NOTHING mock/fake/placeholder/bypass in the running app. Every screen shows real agent data or an honest empty/error state. Field names come from handler source, never invented.

---

## Screen inventory (mock → app → real data)

| # | Mock screen | App screen (file) | Real data source | Status |
|---|---|---|---|---|
| 1 | Onboarding / QR | `pair/{welcome,scan,confirm}` | pairing exchange | ✅ done |
| 2 | Inicio / Buenos días | `features/home/HomeScreen.tsx` | `banners`, session | ❌ build |
| 3 | Conversaciones | `features/chat/ConversationsScreen.tsx` | `history_get`, `chat_load`, `chat_remove` | ❌ build |
| 4 | Chat con el agente | `features/chat/ChatScreen.tsx` | `message_async`, `poll`, socket | ⚠️ layout parity |
| 5 | Archivos | `features/files/FilesScreen.tsx` | scopes, `api_files_get`, `file_info` | ⚠️ layout parity |
| 6 | Agente | `features/settings/AgentScreen.tsx` | `agent_profile_set`, settings | ⚠️ layout parity |
| 7 | Ajustes | `features/settings/SettingsScreen.tsx` | session, security prefs | ⚠️ layout parity |
| 8 | Modelos | `features/settings/ModelsScreen.tsx` | `_model_config` | ✅ done (real) |
| 9 | Conocimiento | `features/knowledge/KnowledgeScreen.tsx` | `_memory` `memory_dashboard`, `import_knowledge`, `knowledge_reindex`, `knowledge_path_get` | ❌ build |
| 10 | Agenda / Tareas | `features/scheduler/AgendaScreen.tsx` | `_scheduler` `scheduler_tasks_list/create/run/update/delete`, `scheduler_tick` | ❌ build |
| 11 | Notificaciones | `features/notifications/NotificationsScreen.tsx` | `notifications_history/mark_read/clear` | 🔨 API done, screen ❌ |
| 12 | Exportar datos | `features/export/ExportScreen.tsx` | `backup_get_defaults/create`, `chat_export` | ❌ build |
| 13 | Dispositivos | `features/settings/DeviceScreen.tsx` | session, device info | ⚠️ layout parity |
| 14 | Seguridad / Bloqueo | `features/auth/LockScreen.tsx` | `app-lock`, `security-prefs`, device key | ✅ done |
| 15 | Voz + adjuntos | `features/chat` composer + `features/voice/` | `_whisper_stt/transcribe`, `_kokoro_tts/synthesize`, multipart `message_async` | ❌ build (native) |

---

## Data contracts (from handler source — authoritative)

- **history_get** `{context}` → `{history, tokens}`
- **banners** `{banners, context}` → `{banners}`
- **notifications_history** `{}` → `{notifications:[{no,id,type,priority,title,message,detail,timestamp,display_time,read,group}], guid, count}` · **mark_read** `{notification_ids|mark_all}` → `{success}` · **clear** `{}` → `{success}`
- **_memory** `memory_dashboard {action:get_memory_subdirs|get_current_memory_subdir|search|delete|bulk_delete|update}` → `{success, memories, total_count}`; `import_knowledge` → `{message, filenames}`; `knowledge_reindex` → `{ok, message}`; `knowledge_path_get` → `{ok, path}`
- **_scheduler** `scheduler_tasks_list` → tasks; `scheduler_task_create` → `{ok, task}`; `scheduler_task_run/update/delete {task_id}` → `{success|error, task}`; `scheduler_tick {timezone}` → `{scheduler, timestamp, tasks_count, tasks}`
- **backup_get_defaults** → `{success, default_patterns:{include,exclude}, metadata}`; **backup_create** `{include_patterns, exclude_patterns, include_hidden, backup_name, patterns}` → `{success}`; **chat_export** `{ctxid}` → `{message, ctxid, content}`
- **_whisper_stt/transcribe** `{audio: base64 wav, ctxid}` → `{success, text, language}`; **_kokoro_tts/synthesize** `{text}` → `{success, audio: base64 wav, mime_type}`; **message_async** `{text, context, message_id}` + multipart `attachments`

---

## Parallel-deployment strategy (collision avoidance)

Shared files are the collision risk (i18n `messages.ts`, `ui/index.ts`, `app/*` routes, `theme/*`). To parallelize safely:

- **Phase 0 — Coordinator (single writer):** build ALL shared scaffolding **before** dispatching feature agents:
  - Every i18n key (es + en) for all new screens into `src/i18n/messages.ts`.
  - Every route file `src/app/<screen>.tsx` + tab nav entries in `src/app/(tabs)/_layout.tsx`.
  - Any new shared UI primitives (`SectionHeader`, `SearchBar`, `SegmentedFilter`, `EmptyState`, `ListRow` variants, `MetricTile`) exported from `src/ui/index.ts`.
  - A per-workstream **mock extract** (that screen's HTML slice) + **contract card** handed to each agent.
- **Phase 1 — Feature agents (parallel, strict file ownership):** each agent writes **only** its own `src/api/<slice>.ts`, `src/state/<slice>-store.ts` (optional), `src/features/<slice>/*.tsx`. Agents **must not** edit `messages.ts`, `ui/index.ts`, `theme/*`, or `app/*` routes. They consume the pre-made i18n keys + UI primitives.
- **Phase 2 — Coordinator (single writer):** integrate, `npx tsc --noEmit`, `npx eslint src/`, fix, hot-reload to device, on-device verify, commit.

---

## Workstream → agent decomposition (6 build agents + 1 coordinator)

| Agent | Owns (files) | Mock screen(s) | Data |
|---|---|---|---|
| **A1 Home + Conversaciones** | `api/history.ts`, `api/banners.ts`, `features/home/HomeScreen.tsx`, `features/chat/ConversationsScreen.tsx` | Inicio, Conversaciones | history_get, chat_load/remove, banners |
| **A2 Conocimiento** | `api/knowledge.ts`, `features/knowledge/KnowledgeScreen.tsx` | Conocimiento (Base, Colecciones, Backup) | _memory dashboard/import/reindex |
| **A3 Agenda** | `api/scheduler.ts`, `features/scheduler/AgendaScreen.tsx` | Agenda (Tareas, Resumen) | _scheduler list/create/run/update/delete |
| **A4 Notificaciones + Exportar** | `features/notifications/NotificationsScreen.tsx`, `api/backup.ts`, `features/export/ExportScreen.tsx` | Notificaciones, Exportar | notifications_*, backup_*, chat_export |
| **A5 Voz + adjuntos** | `api/voice.ts`, `features/chat` composer modules, `features/voice/*`, native audio module | Voz, composer "+" menu | _whisper_stt, _kokoro_tts, message_async multipart |
| **A6 Layout parity** | `features/chat/ChatScreen.tsx`, `features/files/FilesScreen.tsx`, `features/settings/{Agent,Device,Settings,Interface}Screen.tsx` | Chat, Archivos, Agente, Dispositivos, Ajustes | existing real data, re-laid-out to mock |
| **Coordinator (me)** | `i18n/messages.ts`, `ui/*`, `app/*`, `theme/*`, integration, tests, deploy, commit | — | — |

Each feature agent must: (1) read its mock HTML slice + contract card; (2) write the API client with runtime `parse` validators (exact field names); (3) build the screen to the mock layout using shared Yachaq components; (4) real data + honest loading/error/empty states; (5) run `npx tsc --noEmit` + `npx eslint` on its own files; (6) never touch shared files.

---

## Verification (per agent + final)

- `npx tsc --noEmit` → 0 errors
- `npx eslint src/` → 0 errors/0 warnings
- Every screen renders real data or an honest empty/error state (no invented strings/values).
- On-device: Metro hot-reload lands JS screens live; native (audio) needs `./gradlew :app:installDebug` from `app/android`.

## Deploy to phone

- JS screens → Metro (`:8081`, `adb reverse tcp:8081`) hot-reload. Already running + installed (`ai.yachaq.app`, SM-G970U).
- Native audio module → `cd app/android && ./gradlew :app:installDebug`.
- Test against the paired agent (manari) with **real data**; delete test chats afterward (`api_terminate_chat`).

## Execution handoff

Two options:
1. **Subagent-driven (this session)** — I dispatch a fresh subagent per workstream, integrate + review between them.
2. **Parallel sessions** — separate sessions per workstream.

Given the strict-file-ownership split, **option 1 with 6 parallel subagents** is recommended.
