# Notifications, Memory, Knowledge, Integrations, Scheduler, Export — `src/features/`

**Area:** 16 files (~4.8k lines) — the remaining feature surfaces ·
**Depends on:** `state.md`, `api.md`, `ui.md`.

## 1. Scope

The agent-side surfaces: notifications inbox, memory manager, knowledge base,
channel integrations (WhatsApp/Telegram/Email), scheduled tasks (Agenda), and
backup/export.

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `notifications/NotificationsScreen.tsx` | 283 | Inbox screen: state, read/clear orchestration | `NotificationsScreen` |
| `notifications/notifications-parts.tsx` | 385 | View states, real date grouping, rows | `Load`, `BannerLoad`, `groupByDay`, `NotificationRow`, `BannerRow` |
| `notifications/store.ts` | 50 | Local dismissed-banners inbox state | `useDismissedBannersStore` |
| `notifications/banner-placement.ts` | 24 | Where a real server banner belongs | `isSystemStatusBanner` |
| `memory/MemoryScreen.tsx` | 499 | Memory manager (search, edit, delete) | `MemoryScreen` |
| `memory/MemoryRow.tsx` | 242 | Row rendering for `MemoryRecord` | `MemoryRow` |
| `knowledge/KnowledgeScreen.tsx` | 467 | Knowledge base: import, reindex, search | `KnowledgeScreen` |
| `knowledge/pick-import-files.ts` | 35 | Native picker for import | `pickImportFiles` |
| `integrations/WhatsappCard.tsx` | 468 | WhatsApp config card + real connection test | `WhatsappCard` |
| `integrations/EmailCard.tsx` | 382 | Email config card | `EmailCard` |
| `integrations/TelegramCard.tsx` | 323 | Telegram config card | `TelegramCard` |
| `integrations/parts.tsx` | 219 | Shared card parts: status pill, test view, failure view | `StatusPill`, `TestResultView`, `FailureView` |
| `integrations/ChannelsScreen.tsx` | 172 | Channel list shell | `ChannelsScreen` |
| `scheduler/AgendaScreen.tsx` | 320 | Scheduled-task list + actions | `AgendaScreen` |
| `scheduler/NewTaskForm.tsx` | 218 | Create/edit task form | `NewTaskForm` |
| `scheduler/TaskRow.tsx` | 163 | Task row rendering | `TaskRow` |
| `scheduler/schedule-text.ts` | 165 | Human text for real schedule values | `describeSchedule`, `describeTaskLine`, `relativeTime` |
| `export/ExportScreen.tsx` | 561 | Backup archive + chat export | `ExportScreen` |

## 3. Flows

- **Notifications:** `api/notifications.ts` (`AgentNotification` verbatim —
  R4) with real read/clear; kind → color mapping only (presentation).
  `banner-placement.ts` decides banner placement **only** from the banner's
  real `id`/`title`/`type` — never from app-side guessing.
- **Memory:** `memory-store` over `api/memory.ts` (`_memory` plugin): search,
  edit, delete, bulk delete — every field is what the agent reports.
- **Knowledge:** `knowledge-store` over `api/knowledge.ts`: subdirs, search,
  import (real files), reindex. Quick-vs-full cleanup is a pending product
  decision (tracker).
- **Integrations:** each channel card edits the real plugin config
  (`api/integrations.ts` `savePluginConfig`) and runs the real
  `test_connection`; `StatusPill` tones (`connected | off | attention`) come
  from that result only. `FailureView` localizes `ApiFailure` (R2).
- **Scheduler:** `scheduler-store` over `api/scheduler.ts` (`_scheduler`);
  `schedule-text.ts` derives human lines from real task fields (never
  invents times — missing → `null`).
- **Export:** `api/backup.ts` `createBackup` / `exportChat` — real archives.

## 4. Contracts

- `AgentNotification.kind` (`info | success | warning | error | progress`) is
  the server's vocabulary; the UI maps colors, not meanings.
- `ConnectionTestRow` / `ConnectionTestResult` are the test-result shapes.
- `SchedulerTaskState` / `SchedulerTaskType` are the scheduler vocabulary.

## 5. Invariants

- R1: no simulated notifications, memories, tasks, or test results.
- R2: every failure view is a calm localized sentence; raw payloads logged.
- R4: agent text (notification bodies, memory text, knowledge names) verbatim.
- Plugin toggles reflect the plugin's real state — never optimistic-only UI.

## 6. Tests

Device E2E (tracker rows for notifications/settings screens). Pure helpers
(`schedule-text.ts`, `banner-placement.ts`) are unit-testable in the
optimization pass.

## 7. Known gaps

- ~~`NotificationsScreen.tsx` (658) over the 650 rule~~ — **split done**:
  `notifications-parts.tsx` (view states, date grouping, rows); the screen is
  the 283-line state/orchestration body.
- Knowledge Base quick-vs-full decision pending (tracker backlog).
- Notification per-type settings surface — or conscious descoping — pending
  (tracker backlog).
