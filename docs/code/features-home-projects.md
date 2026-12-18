# Home & Projects — `src/features/home/`, `src/features/projects/`

**Area:** 9 files (~3.1k lines) · **Depends on:** `state.md`, `api.md`
(projects, banners), `ui.md`, `features-chat.md` (previews).

## 1. Scope

Home (the landing tab with the real action banner and recents) and the
projects surface (list, detail, creation wizard, git import).

## 2. Module inventory

**Home**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `HomeScreen.tsx` | 394 | Landing: hero, banner, recent chats/projects | `HomeScreen` |
| `ActionBanner.tsx` | 500 | The rotating action banner (real facts) | `ActionBanner`, `ActionBannerProps` |
| `useActionBannerState.ts` | 72 | Banner facts from real data with loading/error states | `useActionBannerState`, `BannerFact` |

**Projects**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `NewProjectScreen.tsx` | 566 | Creation wizard | `NewProjectScreen` |
| `project-atoms.tsx` | 521 | Shared atoms: colors, labels, file-structure defaults | `PROJECT_COLORS`, `SectLabel`, `KickLabel`, `DEFAULT_FILE_STRUCTURE` |
| `ProjectsScreen.tsx` | 259 | Project list | `ProjectsScreen` |
| `ProjectDetailScreen.tsx` | 254 | Project detail | `ProjectDetailScreen` |
| `ProjectResultView.tsx` | 177 | Result rendering after create/clone | `ProjectResultView` |
| `GitImportScreen.tsx` | 162 | Clone-from-git flow | `GitImportScreen` |

## 3. Flows

- **Home banner:** `useActionBannerState` builds `BannerFact`s only from real
  agent data (counts, last activity) with explicit `loading | ready | error`
  — a failed fact shows nothing, never a fabricated number (R1). The WhatsApp
  chip truth is the real `test_connection` state (`api/integrations.ts`).
- **Recents:** real chat rows use `useHistoryPreviews` (`features-chat.md` §2)
  — human text of the last real message.
- **Projects:** list/detail from `api/projects.ts` (`ProjectData`, git status
  rendered read-only); create/clone via the same API with
  `project-atoms.tsx` vocabulary; `DEFAULT_FILE_STRUCTURE` seeds the wizard's
  file-tree choice (a real template value, not data).

## 4. Contracts

- `BannerFact<T>` = `{ state, value }` — the only banner-fact shape.
- `ProjectData` / `ProjectListEntry` parsed at the wire boundary
  (`parseProjectData`, `api/projects.ts`).
- Project colors: `PROJECT_COLORS` is the palette; `DANGER` is the only red.

## 5. Invariants

- R1: every number/name on Home is real agent data or an honest empty state.
- R2: banner/project failures → calm sentences, never raw JSON.
- The banner never claims an integration state that `test_connection` has not
  confirmed.

## 6. Tests

Device E2E (tracker: banner rotation, projects → Files rooted). Banner-fact
builders are pure — unit-testable in the optimization pass.

## 7. Known gaps

- `ActionBanner.tsx` (500) and `NewProjectScreen.tsx` (566) approach the 650
  threshold; split only if they grow.
