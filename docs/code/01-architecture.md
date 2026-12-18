# 01 — Architecture (cross-cutting)

**Area:** whole `src/` tree · **Depends on:** nothing · **Required by:** every other doc.

## 1. Scope

Yachaq is the mobile companion for a self-hosted Agent Zero instance. One
Expo/React Native codebase ships to Android and iOS. The phone is a *client*:
all intelligence lives on the server (`manari`); the app renders agent data
verbatim and adds device-native value (Secure Enclave keys, voice capture,
files, notifications).

This doc defines the rules every file obeys, the request lifecycle, and the
navigation/security gates. Area docs describe where each rule is implemented.

## 2. Non-negotiable rules

| # | Rule | Where enforced |
|---|---|---|
| R1 | **NEVER MOCK / NO FAKE / NO PLACEHOLDER** in product code or UI. Real agent data or an honest empty/error state. Outranks mock fidelity. | Reviews + tests (`api/errors.test.ts` §8 invariant) |
| R2 | **No raw tech in UI.** One calm localized sentence on errors; raw detail goes to logs only (`describeApiFailure`, `envelopeError`). | `api/errors.ts`, i18n keys `err.*` |
| R3 | **Brand is "Yachaq" only** — never "Amauta". | `i18n/messages.test.ts` brand sweep (tree-wide) |
| R4 | **i18n everything**** user-facing** in `src/i18n/messages.ts` (ES + EN). Agent data renders verbatim, never translated. | `messages.test.ts` key parity + resolution |
| R5 | **App lock is opt-in.** Default OFF; prompts only if the user enables it (`security-prefs.ts`). | `auth/security-prefs.ts`, `auth/app-lock.ts` |
| R6 | **No software-key fallback** for the device key: if the Secure Enclave is missing, pairing fails honestly. | `modules/yachaq-device-keys` |
| R7 | **Protected content never renders before the lock gate resolves.** Routes are deep-linkable; guards must be honest (see §5). | `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `features/auth/LockScreen.tsx` |
| R8 | **The phone never runs stale JS.** Old bundles are removed; dev Metro serves current code. | Build procedure (ops, not code) |
| R9 | **No shims, fakes, stubs or TODOs** left in the tree. Code is truth; math matches docs. | Review rule |

## 3. Layer map

```
src/app/            Expo Router routes (thin: re-export feature screens)
src/features/       Screens + screen-local parts (the UI layer)
src/ui/             Design-system components (no business logic)
src/theme/          Tokens + ThemeProvider (colors, spacing, type)
src/i18n/           Message catalogue + locale store
src/state/          Zustand stores (session, chat, projects, prefs…)
src/api/            HTTP/stream client for the Agent Zero wire protocol
src/auth/           Pairing crypto, tokens, app lock, security prefs
modules/            Native modules (expo-modules): yachaq-device-keys
patches/            patch-package patches (expo-modules-jsi Swift 6 fix)
```

Dependency direction is strictly downward: `app → features → (ui, state, api,
auth) → theme/i18n`. `ui/` never imports `state/` or `api/`. Stores never
import React components.

## 4. Request lifecycle (message → answer)

1. **Compose** — `features/chat/ChatScreen.tsx` composer (text, voice note,
   dictation, media) → `state/chat-store.ts`.
2. **Send** — `api/chat.ts` `sendMessage()` posts to the server's live chat
   handler over the device's proof-of-possession session (`api/client.ts`
   `apiRequest`, auth via `X-API-KEY` + pairing identity).
3. **Observe** — the turn is observed two ways: snapshot polling
   (`api/chat.ts` `pollSnapshot` → `SnapshotV1`, log items `AgentLogItem`)
   and push updates over socket.io (`api/socket.ts` `connectAgentSocket`).
   Conversation transcript + token accounting via `api/history.ts`.
4. **Render** — log items map to render kinds (`RenderKind`: user / agent /
   step / note) in `features/chat/`; the work card is hidden by default
   (simple mode, `ui-preferences-store.detail === 'no'`). Agent words render
   verbatim (R4).
5. **Errors** — any failure goes through `api/errors.ts`
   (`describeApiFailure`) → one calm localized sentence (R2), detail to
   console logs only.

Voice note path: record → `api/voice.ts` upload (Whisper `transcribe_audio`
plugin on the server) → transcript + answer. Device language hints the decode
language (`whisperLanguageHint`).

## 5. Session, pairing, and the lock gate

**Pairing** (`state/pairing-store.ts`, `auth/pairing-*.ts`):

1. QR payload `{url, pair, t}` (`handleScannedQr`, scanner in
   `features/auth/ScanScreen.tsx`).
2. `submitCode` — 6-digit code over the TLS channel.
3. `confirmFingerprint` — server identity pinned.
4. `commitPairing` — device key generated in the Secure Enclave
   (`modules/yachaq-device-keys`); token blob stored via
   `auth/token-store.ts` (encrypted, not per-op authenticated — see below).

**Session status** (`state/session-store.ts`): `unknown → paired | unpaired |
locked`. `hydrate()` runs at app start (root `_layout.tsx`), after
`hydrateSecurityPrefs()`.

**App lock** (`auth/app-lock.ts`): opt-in (R5). When enabled,
`ensureAppUnlocked()` prompts **once per app run** on the first gated access
(token read). Success latches the run open; refusal sets the `locked` state.
The gate sits at the token layer (`auth/token-store.ts`), and the navigator
gates on status (§6).

## 6. Navigation guards (deep-link honesty)

Every route is reachable by deep link (`yachaq://…`). Therefore:

| Status | `(tabs)` renders | `/lock` renders | `/` routes to |
|---|---|---|---|
| `unknown` | null (one frame) | null | — |
| `paired` | tabs | redirect `/home` | `/home` |
| `unpaired` | redirect `/pair/welcome` | redirect `/pair/welcome` | `/pair/welcome` |
| `locked` | redirect `/lock` | the unlock screen | `/lock` |

Implemented in `app/(tabs)/_layout.tsx` and `features/auth/LockScreen.tsx`.
A pairing route is never mountable inside the protected group; the lock
screen never claims a protected session that does not exist.

## 7. Platform notes

- **iOS:** Secure Enclave keys (`kSecAttrTokenIDSecureEnclave`); simulator has
  no camera and no Enclave → pairing requires a physical iPhone (hardware
  fact, documented in the tracker).
- **Android:** Keystore-backed keys; app lock via `expo-local-authentication`.
- **Both:** one Metro serves `app/`; platform-conditional modules explain the
  bundle-module-count difference. Same JS code runs everywhere (R8).

## 8. Invariants

- R1–R9 hold everywhere; a change violating one is rejected at review.
- `session.status` is the single truth for guards; screens never re-derive
  pairing from cached data.
- Secrets never committed (`SECRETS.md` policy at workspace root);
  `config/target.local.json` is gitignored and holds live keys.
- Every wire response that can fail is parsed defensively
  (`api/chat.ts` `parseSnapshotV1`, `api/types.ts` `parse*`, `api/files.ts`) —
  a malformed payload shows the honest error state, never raw JSON in UI.

## 9. Tests

`npx jest` — 3 suites / 29 tests: `api/voice.test.ts` (wire contracts +
language hint), `api/errors.test.ts` (R2 invariant + envelope extraction),
`i18n/messages.test.ts` (R3/R4: key parity, resolution, brand sweep).
Server-side plugin tests live in the agent-zero tree (pytest).
Gates before every commit: `npx tsc --noEmit` · `npx eslint src` · `npx jest`.

## 10. Known gaps

- Paired iOS QA pending physical device (tracker: "iOS paired QA").
- Lock gate is token-layer; a cached-content-before-unlock render path is
  prevented by the `unknown → null` frame in the guards (verified in the
  simulator audit) but has no dedicated test — add one with the next test pass.
