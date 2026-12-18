# Files — `src/features/files/`

**Area:** 5 files (1,282 lines) · **Depends on:** `api.md` (files), `state.md`
(`files-store`), `ui.md`.

## 1. Scope

The Files tab: browsing the agent's work dir and one real project folder,
file detail, rename, upload/download. Product rule (from `state/files-store`):
the **only** browsable roots are the agent's working directory and one real
project folder — never the agent's internal `/a0` tree.

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `FilesScreen.tsx` | 588 | Browser screen: state, guarded actions, assembly | `FilesScreen` |
| `files-parts.tsx` | 430 | Header/body views + leaf parts (props, same local names) | `FilesHeader`, `FilesBody`, `UploadButton`, `Breadcrumb`, `scopeLabel` |
| `files-model.ts` | 84 | View-state vocabulary + real guard helpers | `FilesRoot`, `RootState`, `ListingState`, `DetailState`, `Busy`, `Notice`, `CrumbSpec`, `symlinkInsideRoot` |
| `FileDetail.tsx` | 129 | File detail panel (metadata, preview, download) | `FileDetail` |
| `RenameDialog.tsx` | 95 | Rename with honest busy/error states | `RenameDialog` |
| `format.ts` | 90 | Presentation helpers — real values in, human text out | `formatBytes`, `formatModified`, `formatPermissions`, `entrySubtitle`, `iconForEntry` |
| `pickUploadFiles.ts` | 33 | Native file picker → exact bytes for upload | `pickWorkDirUploadFiles` |

## 3. Flow

- Root selection (work dir or the project folder) → `api/files.ts`
  `WorkDirListing` → rows with `entrySubtitle` (real size/date/permissions —
  `format.ts` never invents a value: missing renders as `''`).
- Upload: `pickWorkDirUploadFiles` reads real bytes → `api/files.ts` upload
  with `WorkDirLimits`.
- Preview: images/text preview via `FileDetail`; unknown types render the
  honest "no preview" state (R1/R2).

## 4. Contracts

- `WorkDirEntry` / `WorkDirEntryType` (`api/files.ts`) are the row model;
  `iconForEntry` maps them to `IconName`.
- `DayLabels` keeps date formatting localized without baking i18n into
  `format.ts`.

## 5. Invariants

- R1: listings and previews show only real server data; empty dir → honest
  empty state.
- R2: failures (permissions, missing file) → calm localized sentence.
- The `/a0` internal tree is never browsable (product rule, `files-store`).

## 6. Tests

Device E2E (tracker). `format.ts` is pure — unit tests queued for the
optimization pass.

## 7. Known gaps

- ~~`FilesScreen.tsx` over the 650 rule~~ — **split done**: `files-parts.tsx`
  (header/body views, JSX byte-identical via same-named props) +
  `files-model.ts` (view states + guards); screen is 588 lines.
