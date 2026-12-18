# UI System — `src/ui/`

**Area:** 25 files (2,171 lines) · **Depends on:** `theme.md`, `i18n.md` ·
**Consumed by:** all feature screens.

## 1. Scope

The design-system layer: presentational components with no business logic and
no data fetching. They take props, apply the theme, and render. Screens own
all state; `ui/` owns all look. This is what keeps the app visually consistent
and makes the approved mockups reproducible.

## 2. Module inventory

**Layout & chrome**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `Screen.tsx` | 59 | Base screen container (scroll, insets, background) | `Screen` |
| `AppBar.tsx` | 95 | Top bar: left slot, title, right slot | `AppBar`, `IconBtn`, `IconBtnProps` |
| `NavHeader.tsx` | 48 | Back + title + optional badge | `NavHeader` |
| `YachaqTabBar.tsx` | 76 | The approved `.tabbar`: INICIO · CHATS · ARCHIVOS · AGENTE · AJUSTES | `YachaqTabBar` |
| `HeroBlock.tsx` | 35 | Hero container (brand orange) | `HeroBlock` |
| `IndentBlock.tsx` | 35 | Indent rail for nested content | `IndentBlock` |

**Text & brand**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `Text.tsx` | 184 | Text roles (display/body/card/eyebrow…) + wordmark | `YachaqText`, `Wordmark`, `TextRole` |
| `HeroText.tsx` | 34 | Hero-scale display text | `HeroText` |
| `Eyebrow.tsx` | 50 | Tracked uppercase labels | `Eyebrow` |
| `YachaqMark.tsx` | 51 | The brand mark (Andean staff-bearer) — the only logo | `YachaqMark` |
| `Markdown.tsx` | 314 | Agent-message markdown renderer (links, code, lists) | `Markdown` |

**Surfaces & controls**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `Card.tsx` | 37 | Base card | `Card` |
| `CardBrand.tsx` | 90 | Brand card variant | `CardBrand` |
| `CardBrandContext.ts` | 15 | Text-in-brand-card context (contrast) | `CardBrandContext` |
| `Button.tsx` | 100 | Buttons (primary / onHero / ghost) | `Button`, `ButtonVariant` |
| `Pill.tsx` | 51 | Pills (brand / onHero / outline) | `Pill`, `PillVariant` |
| `Controls.tsx` | 177 | `Segment`, `Toggle`, `CodeBoxes` (the 6-digit pairing input) | `Segment`, `Toggle`, `CodeBoxes` |
| `Field.tsx` | 45 | Label + value field (mono option for fingerprints) | `Field` |
| `ListRow.tsx` | 74 | Standard list row (icon, title, subtitle, chevron) | `ListRow` |
| `Settings.tsx` | 224 | Settings vocabulary: group, nav row, toggle row | `SettingsGroup`, `SettingsNavRow`, `SettingsToggleRow` |
| `IconTile.tsx` | 43 | Rounded icon tile | `IconTile` |
| `EmptyState.tsx` | 169 | Honest empty states + `SearchBar` + `MetricTile` | `EmptyState`, `SearchBar`, `MetricTile` |
| `FeatureCard.tsx` | 41 | Welcome-screen feature cards | `FeatureCard` |
| `Icon.tsx` | 101 | Material-Symbols-derived icon set | `Icon`, `IconName` (the complete vocabulary) |
| `index.ts` | 23 | Barrel | — |

## 3. Flow

Screens compose `ui/` primitives; every component styles through
`useTheme()` (`theme.md`) — no hardcoded colors. Icons are referenced by
`IconName` only. `Markdown` renders agent text verbatim (R4) with safe link
handling (`onLinkPress` — external URLs go through an allow/deny check).

## 4. Contracts

- Props are plain data; `ui/` imports only `theme/` and `i18n/` (for nothing
  user-visible — labels arrive as props, already localized).
- Accessibility labels are passed in as props (localized upstream).
- `YachaqText` roles map to the type scale in `theme/typography.ts` — a new
  role is a theme change, not a component change.

## 5. Invariants

- R3: the only brand mark is `YachaqMark` (formerly `YachaqMark` replaced the
  misnamed component; zero legacy names — test-enforced brand sweep).
- No business logic, no `api/` imports, no stores in this layer.
- `EmptyState` copy is localized and calm (R2) — raw tech never enters via
  props (callers localize before passing).

## 6. Tests

Covered by the i18n sweep (all labels) and device QA. `Icon`'s `IconName`
union is compiler-checked at call sites.

## 7. Known gaps

- `expo-linear-gradient` yes/no pending (backlog) — if yes, it lands as a
  `ui/` primitive, not inline gradients.
- No visual regression tests (out of scope for the current mandate).
