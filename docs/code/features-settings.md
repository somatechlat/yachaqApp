# Settings & Agent Config — `src/features/settings/`, `src/features/agent-config/`

**Area:** 17 files (~4.6k lines) · **Depends on:** `state.md`, `api.md`,
`ui.md`, `theme.md` (bridge), `auth.md` (device/lock).

## 1. Scope

Settings screens (hub, interface prefs, models, device, agent) and the
agent-profile editor rebuilt from the approved mocks
(`design/yachaq-settings-ux.html`): organized instructions, providers & keys,
devices + "Desvincular".

## 2. Module inventory — `settings/`

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `models-parts.tsx` | 457 | Providers/keys UI (search, filters, key status) + re-export surface | `ProvidersSection` (consumed by `ModelsScreen`) |
| `models-cards.tsx` | 250 | Summary card + presets section | `SummaryCard`, `PresetsSection` |
| `models-shared.tsx` | 164 | Message helpers, chips, real provider data shaping | `msgKey`, `fill`, `formatTokens`, `buildProviders`, `Chip`, `MonoChip` |
| `DeviceScreen.tsx` | 440 | Device identity, scopes, verify, "Desvincular" | `DeviceScreen` |
| `device-parts.tsx` | 432 | Human security cards + tech accordion | `device-parts` surface |
| `SettingsScreen.tsx` | 350 | Settings hub (appearance, language, security, rows) | `SettingsScreen` |
| `InterfaceScreen.tsx` | 335 | Tema / Idioma / chat width / detail / Voz / controls | `InterfaceScreen` |
| `AgentScreen.tsx` | 244 | Agent server surface | `AgentScreen` |
| `AgentConfigScreen.tsx` | 111 | Entry to the profile editor sections | `AgentConfigScreen` |
| `device-scopes.ts` | 79 | Real pairing scopes → human groups | `groupScopes`, `ScopeGroup` |
| `ModelsScreen.tsx` | 77 | Models screen shell | `ModelsScreen` |
| `device-support.ts` | 65 | Support text, verify-state labels, share | `deviceSupportText`, `verifyStateLabel`, `shareText` |

## 3. Module inventory — `agent-config/` (the prompt editor)

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `ToolPolicySection.tsx` | 420 | Tool policy editor (inherit/allow/block rows) | `ToolPolicySection` |
| `PromptSection.tsx` | 419 | Organized-instructions editor (real master prompt) | `PromptSection` |
| `PromptSectionCard.tsx` | 185 | Section card (byte-identical reassembly) | `PromptSectionCard` |
| `ModelSection.tsx` | 172 | Model selection section | `ModelSection` |
| `prompt-sections.ts` | 130 | Markdown segmentation of the real prompt | `parsePromptSegments`, `replaceSegmentBody`, `changedSegments` |
| `parts.tsx` | 80 | Shared small parts | — |

## 4. Flows

### 4.1 Interface prefs (and the theme bridge)

`InterfaceScreen` reads/writes: **Tema** → theme engine via
`toThemePreference` bridge (`state.md` §3.3) + `update({theme})` mirror;
**Idioma** → `useLocaleStore.setLocale`; chat width / detail / Voz / utility
messages / tool arguments / control visibility → `ui-preferences-store`
(agent-synced). The theme bridge fix (commit `c4809c7`) made the Tema pill
live — it was a no-op before.

### 4.2 Device ("Desvincular este dispositivo")

`DeviceScreen` shows real identity (fingerprint via `auth/trust.ts`
formatters), real scopes (`groupScopes` over `PairExchangeResponse.issued_scopes`),
verify state, and the teardown: clears session + cert pin + device key
(`auth.md`). Tech detail sits in an honest accordion; the human cards carry
the security story.

### 4.3 Prompt editor

The agent's **real** master prompt
(`MASTER_PROMPT_FILE = 'agent.system.main.specifics.md'`) is parsed into
sections (`parsePromptSegments`), edited per card, and reassembled
**byte-identical** when unchanged (`replaceSegmentBody` +
`changedSegments`). Saving goes through `agent-config-store` per-section save
phases (`idle | saving | saved | error`).

### 4.4 Models

`models-parts` (search + filters + real key status) over `api/model-config.ts`
slots/presets; errors localize via `modelsErrorText`.

## 5. Contracts

- Scopes vocabulary comes from pairing (`api/types.ts` `KnownScope`) —
  `groupScopes` only labels, never invents capabilities.
- Prompt segmentation contract: `PromptSegment` covers the full text;
  reassembly must be byte-identical (test-verifiable invariant).
- `ThemeSetting` ↔ `ThemePreference` mapping lives in `InterfaceScreen`
  (`toThemePreference` / `toThemeSetting`).

## 6. Invariants

- R1: settings show real agent/device state only — the WhatsApp chip truth is
  the real `test_connection` state, never a plugin toggle.
- R2: save/load failures show calm sentences (`err.*`), raw detail logged.
- R4: prompt text and model names render verbatim.
- "Desvincular" is a real teardown — no mock reset.

## 7. Tests

Device E2E (tracker rows: settings screens + language switcher). The prompt
reassembly invariant is a candidate unit test (optimization pass).

## 8. Known gaps

- ~~`models-parts.tsx` (816) over the 650 rule~~ — **split done**:
  `models-cards.tsx` (summary + presets) + `models-shared.tsx` (helpers, chips,
  provider data); `models-parts.tsx` keeps the providers/keys UI (457) and
  re-exports the old surface, so `ModelsScreen` is unchanged.
- `NotificationsScreen` (in `features-misc.md`)
  is over the 650 rule — split scheduled.
