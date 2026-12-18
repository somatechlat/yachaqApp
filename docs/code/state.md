# State — `src/state/`

**Area:** 13 files (~2.6k lines; `pairing-store.ts` is documented in
`auth.md`) · **Depends on:** `api.md`, `auth.md` · **Consumed by:** all screens.

## 1. Scope

Zustand stores — the app's single source of client truth. Stores own async
I/O through `api/` and persistence through `auth/secure-storage.ts`; screens
subscribe and render. No screen calls `api/` directly for state it must
remember (chat, conversations, session, prefs all live here).

Store conventions: a `LoadStatus` (`idle | loading | ready | error`) where
there is loading, honest failure states carrying `ApiFailure` (localized at
render via `api/errors.ts`, R2), and hydration functions run once at startup
(root `_layout.tsx`).

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `session-store.ts` | 110 | Pairing status + identity; the guard truth | `useSessionStore`, `SessionStatus` (`unknown \| unpaired \| paired \| locked`), `commitPairing`, `signOut`, `unlock` |
| `chat-store.ts` | 462 | Current chat: log items, pending sends, voice state | `useChatStore`, `PendingMessage`, `PendingVoiceState` |
| `conversations-store.ts` | 320 | Chat list: recency, pins, naming, counts | `useConversationsStore`, `ConversationEntry`, `sortByRecency`, `formatRelativeTime` |
| `memory-store.ts` | 345 | Memory manager CRUD + bulk ops | `useMemoryStore`, `ActionFailure` |
| `knowledge-store.ts` | 334 | Knowledge base: import, reindex, search | `useKnowledgeStore`, `BusyAction` |
| `agent-config-store.ts` | 242 | Agent profile editor with per-section save phases | `useAgentConfigStore`, `SectionSave`, `SavePhase` |
| `models-store.ts` | 121 | Model slots/presets + error text helper | `useModelsStore`, `modelsErrorText` |
| `scheduler-store.ts` | 125 | Scheduled tasks list + run/create/update | `useSchedulerStore` |
| `ui-preferences-store.ts` | 132 | Appearance sync half (web ↔ app) | `useUiPreferencesStore`, `UiPreferences`, `UI_PREFERENCES_DEFAULTS`, `DetailLevel` |
| `theme-store.ts` | 35 | Theme engine preference (see `theme.md`) | `useThemePreferenceStore`, `ThemePreference` |
| `files-store.ts` | 31 | Which visible root the Files tab is locked to | `useFilesRootStore`, `FilesProject` |
| `connection-store.ts` | 35 | Socket connection status events | `useConnectionStore`, `ConnectionStatus` |
| `pairing-store.ts` | 262 | Pairing orchestration (→ `auth.md` §3.1) | `usePairingStore` |

## 3. Flows

### 3.1 Session lifecycle (the spine)

`root _layout.tsx` → `hydrateSecurityPrefs()` → `useSessionStore.hydrate()` →
`auth/token-store.loadSession()` (lock-gated, `auth.md` §3.3) → status:
`paired` (session loaded) | `locked` (prompt refused) | `unpaired` (nothing
stored). Guards consume status (`app-routes.md` §3). `unlock()` re-arms the
lock and re-hydrates; `signOut()` clears session + cert pin + device key.

### 3.2 Chat turn

`chat-store` holds the optimistic `PendingMessage`/`PendingVoiceState` while
`api/chat.ts` sends, then reconciles against `pollSnapshot` / socket events.
Rendering kinds (`RenderKind`) map log items; the work card visibility is
`ui-preferences-store.detail` (default `'no'` = simple mode).

### 3.3 Appearance sync (the two-theme fix, commit `c4809c7`)

`ui-preferences-store` is the agent-synced vocabulary (`ThemeSetting`:
`dark | light | auto`); `theme-store` is the local engine (`ThemePreference`:
`system | light | dark`). `features/settings/InterfaceScreen.tsx` bridges the
two (`toThemePreference` / `toThemeSetting`) so the Tema pill drives the real
theme — before the bridge the pill was a no-op (audit finding).

## 4. Contracts

- `LoadStatus` + `ApiFailure` are the shared vocabulary (from `api/errors.ts`).
- `ConversationEntry` normalization: `parseServerDateTime`,
  `humanConversationName` never invent names — unknown ids render as ids.
- `files-store` product rule: the only browsable roots are the agent work dir
  and one real project folder — never the internal `/a0` tree.

## 5. Invariants

- R1: stores hold only real server data or explicit empty states.
- `session.status` is the only guard input (R7) — screens never re-derive it.
- `UI_PREFERENCES_DEFAULTS.detail === 'no'` keeps simple mode the default;
  changes flow through `update()` (persisted, agent-syncable).
- Theme truth: `theme-store` is the engine; UI mirrors it (never the reverse).

## 6. Tests

Store internals are thin; behavior is covered by the api/i18n suites and by
device E2E (`tests/live/`). `conversations-store` pure helpers
(`sortByRecency`, `formatRelativeTime`, `formatMessageCount`) are candidates
for unit tests in the optimization pass.

## 7. Known gaps

- No dedicated unit tests for store reducers/helpers yet (optimization pass —
  tracker).
- `ui-preferences-store.theme` persists a mirror of the theme for agent sync;
  if the agent ever pushes a conflicting value the bridge direction (agent →
  engine) is decided in the sync feature, not yet implemented on device.
