# Theme — `src/theme/`

**Area:** 6 files (641 lines) · **Depends on:** `state.md` (`theme-store`) ·
**Consumed by:** `ui/`, all screens.

## 1. Scope

Visual system: brand tokens, light/dark palettes, typography scale, fonts, and
the provider that resolves the active scheme from OS + user preference.

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `tokens.ts` | 150 | Raw brand constants (brand `#FF4D00`, ink, cards, borders) | `brand`, `ink`, `white`, `cardLight`, `cardDark`, … |
| `palette.ts` | 146 | Semantic palettes per scheme | `Palette`, `lightPalette`, `darkPalette`, `paletteFor`, `ColorScheme` |
| `typography.ts` | 162 | Type scale + text styles (hero, section heading, roles) | `heroSize`, `heroStyle`, `sectionHeadingStyle`, `FontWeight` |
| `fonts.ts` | 96 | Font family definitions loaded by the app | `yachaqFontFamilies`, `FontFamilyDefinition` |
| `ThemeProvider.tsx` | 82 | Context: resolves scheme, exposes `YachaqTheme` + `setPreference` | `YachaqThemeProvider`, `useTheme`, `YachaqTheme` |
| `index.ts` | 5 | Barrel | — |

## 3. Flow

`YachaqThemeProvider` reads the OS color scheme + `state/theme-store`
preference (`ThemePreference`: `system | light | dark`), resolves the final
scheme, and exposes it via `useTheme()` (colors + `rem` spacing + radius +
`raw` token access). The Settings → Interfaz → Tema selector writes
`theme-store` through the bridge in `InterfaceScreen` (commit `c4809c7` fixed
the selector being a no-op — before that, `ui-preferences-store.theme` was
display-only and never reached the engine).

## 4. Contracts

- `YachaqTheme` = `{ colors: Palette, rem, radius, space, raw, … }` —
  components never import `palette.ts`/`tokens.ts` directly.
- `rem` is the spacing unit; layouts express sizes in `theme.rem * n`.

## 5. Invariants

- Brand orange is exactly `#FF4D00` (`tokens.ts`) — the only brand color (R3).
- Dark mode is a real palette (`darkPalette`), not an inversion.
- Theme truth lives in `theme-store`; the UI pill mirrors it (see `state.md`
  §3.3).

## 6. Tests

No dedicated theme tests; scheme resolution is covered by device QA and the
visual audit. `paletteFor` is pure — unit-testable in the optimization pass.

## 7. Known gaps

- `expo-linear-gradient` decision pending (tracker backlog) — affects
  decorative gradients only, not tokens.
- No unit tests for typography scale math yet (optimization pass).
