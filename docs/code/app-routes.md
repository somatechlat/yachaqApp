# Routes — `src/app/`

**Area:** 29 files (198 lines) · **Depends on:** `01-architecture.md` §5–6,
`state.md` · **Consumed by:** Expo Router (file-based).

## 1. Scope

The Expo Router map. Route files are **thin by design** (1-line re-exports of
feature screens) plus the two navigation guards. All real UI lives in
`src/features/`.

## 2. Route map

| Route | File | Renders | Guard |
|---|---|---|---|
| `/` | `index.tsx` | status redirect (below) | — |
| `/(tabs)/home` | `(tabs)/home.tsx` → `features/home/HomeScreen` | Home | tabs guard |
| `/(tabs)/chats` | `(tabs)/chats.tsx` | Chat list | tabs guard |
| `/(tabs)/files` | `(tabs)/files.tsx` | Files | tabs guard |
| `/(tabs)/agent` | `(tabs)/agent.tsx` | Agent | tabs guard |
| `/(tabs)/settings` | `(tabs)/settings.tsx` | Settings | tabs guard |
| `/chat` | `chat.tsx` | Chat detail (pushed, not a tab) | tabs group |
| `/voice` | `voice.tsx` | Voice screen | tabs group |
| `/pair/welcome` | `pair/welcome.tsx` | Pairing landing | public |
| `/pair/scan` | `pair/scan.tsx` → `features/auth/ScanScreen` | QR step 1/2 | public |
| `/pair/confirm` | `pair/confirm.tsx` → `ConfirmScreen` | Fingerprint step 2/2 | public |
| `/lock` | `lock.tsx` → `LockScreen` | Unlock | status-guarded |
| `/settings/interface` | `settings/interface.tsx` | Interface prefs | tabs group |
| `/settings/models` | `settings/models.tsx` | Models | tabs group |
| `/settings/agent` | `settings/agent.tsx` | Agent profile | tabs group |
| `/agenda`, `/memory`, `/knowledge`, `/integrations`, `/notifications`, `/projects`, `/device`, `/export` | 1-line re-exports | feature screens | tabs group |

## 3. Guards (R7 — deep-link honesty)

Every route is deep-linkable (`yachaq://…`), so guards live in layouts:

- **`index.tsx`** — `unknown` → null (hydration frame); `paired` → `/home`;
  `locked` → `/lock`; else → `/pair/welcome`.
- **`(tabs)/_layout.tsx`** — `unknown` → null; `locked` → `/lock`;
  `unpaired` → `/pair/welcome`; else render the tab bar.
- **`lock.tsx` (`LockScreen`)** — `unpaired` → `/pair/welcome`; `paired` →
  `/home`; only `locked` renders the unlock UI. It never claims a protected
  session that does not exist.

The truth table is in `01-architecture.md` §6. A pairing route is never
mountable inside the protected group.

## 4. Contracts

- Route files re-export: `export { XScreen as default } from '@/features/…'`.
- Deep-link scheme `yachaq://` is the automation entry (used by the simulator
  audit and device QA).
- `(tabs)/_layout.tsx` owns the tab order and titles (i18n `tabs.*`).

## 5. Invariants

- No UI logic in `src/app/` beyond guards and re-exports.
- Guards read `useSessionStore.status` only (never re-derived).

## 6. Tests

Guard behavior verified by deep-link probes in the simulator audit (evidence:
audit screenshots; `/home`, `/chat`, `/lock`, `/settings/interface`) — covered
in the tracker's "iOS simulator audit" row. Dedicated router tests are queued
for the optimization pass.

## 7. Known gaps

- The dead-end lock sheet finding (no biometrics + no passcode device) is a
  `LockScreen`/`app-lock` behavior fix queued for the fix pass (see
  `auth.md` §7).
