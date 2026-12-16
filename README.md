# Yachaq

Companion mobile client for a self-hosted **Agent Zero** instance — Expo (React
Native) + TypeScript, built on `create-expo-app` (Expo SDK 58, RN 0.88, React
19.3). It pairs a device with the server over the protocol in
`../docs/plans/2026-12-15-agent-zero-mobile-design.md` (§4), signs every request
with a hardware-backed key (§3), and mirrors the YACHAQ design language defined
in `../BRANDING.md`.

**Naming.** The product name is **Yachaq**: `app.json` `name`/`slug` are
`Yachaq` / `yachaq`, iOS `CFBundleDisplayName`/`CFBundleName` are `Yachaq`, and
the Android label comes from `expo.name` (Expo prebuild writes it into
`app_name`, i.e. `android:label="Yachaq"`). In prose and accessibility labels the
app says "Yachaq". The *wordmark lockup* stays `YACHAQ` in ink + `.AI` in brand,
uppercase with tight tracking, exactly as BRANDING.md specifies — that is the
logo, not the product name.

## Layout

```
modules/yachaq-device-keys/   local Expo module: non-extractable ECDSA P-256 keys
  ios/YachaqDeviceKeysModule.swift        Secure Enclave (kSecAttrTokenIDSecureEnclave)
  android/…/YachaqDeviceKeysModule.kt     Android Keystore (TEE / StrongBox) + BiometricPrompt
src/
  theme/      BRANDING.md tokens: colours, type scale, radii, motion, fonts
  ui/         primitives: YachaqText, HeroText, Eyebrow, IndentBlock, Pill,
              Card, CardBrand (brand press-fill), Button, Field, Screen, YachaqTabBar
  auth/       encoding, hashing, DER signatures, device keys, proof-of-possession
              signing, TOFU cert pinning, session/token store, pairing machine
  api/        §4 contract types + runtime validators, typed fetch client with
              PoP headers and single-flight refresh, Socket.IO client
  state/      zustand stores: session, pairing (drives the machine), connection,
              theme preference
  i18n/       es/en dictionary (Spanish-first, brand voice) + error-code mapping
  features/   auth (Welcome / Scan / Confirm), chat, files, settings, device
  app/        Expo Router routes
```

Routes: `/` (gate) → `/chat · /files · /settings` (tabs) when paired,
`/pair/welcome → /pair/scan → /pair/confirm` when not, and `/device` (modal).

## BRANDING.md fidelity

Every colour, size, radius and duration in `src/theme/tokens.ts` has a line in
BRANDING.md behind it — nothing was invented. Notable fidelity details:

- `rem` is `13.6px` (the site sets `html { font-size: 85% }`), so the whole type
  scale is dimensionally identical to yachaq.ai. Hero display is
  `clamp(3rem, 12vw, 10rem)` computed from the viewport exactly like the CSS.
- The eyebrow pattern is a `4rem` brand rule + Inter 900 uppercase label; the
  same rule/label motif is the tab bar's active-tab indicator.
- `CardBrand` reproduces the signature card behaviour: hairline border at rest,
  `brand` fill on press over 0.3s `ease`, **all** inner text turning `#fff`
  (via `CardBrandContext` + animated colour interpolation).
- The web layer (`src/global.css`) carries only what must live in CSS: the 4px
  brand scrollbar and the brand/white `::selection` pair.

## Fonts — two corrections to BRANDING.md

1. **The Geist URL printed in BRANDING.md is dead.** `npm/geist-font@1.0.1`
   (and that npm version) does not exist — it returns 404. The same three
   files live in the `geist` npm package; the app uses the verified live URLs:
   `https://cdn.jsdelivr.net/npm/geist@1.10.0/dist/fonts/geist-sans/{Geist-Regular,Geist-Bold,Geist-Black}.woff2`
   (checked: HTTP 200).
2. **WOFF2 cannot be registered natively.** CoreText (iOS) and
   `android.graphics` accept SFNT fonts only; `expo-font` therefore cannot load
   `.woff2` on native. Split by platform, same outlines either way:
   - web: the woff2 files loaded from jsdelivr (the site's own `@font-face`);
   - native: the same files converted losslessly to TTF with fonttools
     (`assets/fonts/Geist-*.ttf`, `usWeightClass` 400/700/900 verified).

Both paths are declared through `expo-font`'s multi-face API
(`src/theme/fonts.ts`), so `fontWeight` selects the face — Inter 400/500/600/
700/900, Geist 400/700/900, JetBrains Mono 400/700.

## Device keys — hardware backed, no software fallback

The private key is generated **inside the platform's secure element** and can
never be extracted (`modules/yachaq-device-keys`):

| Platform | Backend | User auth per signature |
|---|---|---|
| iOS | Secure Enclave (`kSecAttrTokenIDSecureEnclave`, `.userPresence`) | Touch ID / passcode |
| Android | Android Keystore, EC P-256 (TEE; StrongBox attempted first) | `BiometricPrompt` + `CryptoObject` |
| Web / Tauri shell | WebCrypto `generateKey(…, extractable: false)` in IndexedDB | not available |

**Documented deviations (honest, not silent):**

- **Web/Tauri** has no secure element API and no per-operation user
  authentication for WebCrypto keys, so `userAuthRequired` is `false` there and
  the key is OS/origin-protected rather than hardware-backed. The mobile paths
  are the hardware ones; nothing pretends otherwise (`hardwareBacked` is
  reported per key in the Device screen).
- **Android StrongBox** is attempted first; if the device lacks it
  (`StrongBoxUnavailableException`) the key is recreated in the TEE and
  `strongBox: false` is reported through `getKeyInfo()` — TEE-backed and still
  non-extractable. Whether StrongBox is really in use is only claimed on API 31+
  where the Keystore exposes `KeyInfo.securityLevel`.
- **No silent fallback anywhere:** if no non-extractable key can be created the
  module throws `ERR_HARDWARE_KEY_UNAVAILABLE` and the pairing UI blocks.

Error codes surfaced by the module: `ERR_HARDWARE_KEY_UNAVAILABLE`,
`ERR_DEVICE_KEYS_MODULE_UNAVAILABLE`, `ERR_KEY_NOT_FOUND`, `ERR_SIGNING_FAILED`,
`ERR_USER_AUTH_REQUIRED`, `ERR_USER_AUTH_CANCELLED`.

Note: the module needs a dev client / native build — Expo Go cannot host custom
native modules.

## Proof-of-possession signing (§4.3)

Headers on every authenticated call and on the Socket.IO handshake:

```
X-Device-Id:  d_71aa…            (from the pairing)
X-Timestamp:  1797264000         (unix seconds, decimal string)
X-Nonce:      <16 random bytes, base64url>
X-Signature:  base64url(ECDSA-P256-SHA256(canonical))
```

`canonical` is the LF-joined string
`METHOD \n path \n timestamp \n nonce \n sha256(body)`, where `sha256(body)` is
the **lowercase hex** SHA-256 of the exact UTF-8 request body (`''` when there
is none — the client serialises the body once so what is sent is what is hashed).

`X-Signature` is `base64url` of the ASN.1 DER `ECDSA-Sig-Value`. §4.3 leaves the
signature encoding open; DER was chosen because OpenSSL / Python `cryptography`
/ Java verify it natively (the server side is Python). iOS
(`SecKeyCreateSignature(.ecdsaSignatureMessageX962SHA256)`) and Android
(`SHA256withECDSA`) emit DER directly; WebCrypto emits raw `r‖s` and
`src/auth/der.ts` converts.

## Pairing state machine (§4, §7)

```
idle → scanning → confirming → exchanging → paired
                                  ↓
                               failed
```

Pure reducer in `src/auth/pairing-machine.ts`; effects (QR parsing, key
generation, `pair_exchange`, pinning) in `src/state/pairing-store.ts`.

Semantics taken straight from the contract:

- §4.2 marks `pair_id` **used before any other check**, so a processed exchange
  can never be retried — `RETRY` after an exchange failure starts a fresh scan.
  Only a pure `network` failure (the request may never have reached the server)
  re-opens the code entry; if the server *did* process it, the retry gets a
  clean `pair_id_used` error.
- §8: a certificate fingerprint that differs from the pinned one is a hard
  block with both fingerprints shown. Only the user can accept the new one;
  there is no silent continue. The fingerprint is pinned on first use (TOFU)
  only after the user confirms it on screen.

## Contract notes (places where §4 leaves a shape open)

- **`POST /api/mobile/refresh`** — §4.3 pins the rotation semantics but no body.
  The client defines the minimal shape: request `{"refresh_token": "…"}`,
  response `{"ok": true, "access_token": "…", "refresh_token": "…"}`. The call
  carries the PoP headers and **no** `Authorization` header (the refresh token
  in the body is the credential; the access token may already be expired).
  Refresh is single-flight: concurrent 401s share one rotation, because
  presenting a rotated token revokes the device (§4.3).
- **Scopes** requested at exchange: `chat`, `files:read`, `files:write`,
  `notifications` (the §4.2 example set); the server's `issued_scopes` is what
  the app displays and works with.
- **Error envelope** is `{ ok: false, error: { code, message } }` (§8). The
  user only ever sees the localised text for `code`
  (`src/i18n/messages.ts::messageKeyForApiCode`); the raw `message` is
  log-only.

## Session storage

`expo-secure-store` over the Android Keystore / iOS Keychain with
`WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Session secrets are read with
`requireAuthentication: true` by default (threat model: "stolen phone →
hardware-backed keystore with user authentication"); Settings can turn the
authentication lock off, and rewrites the stored session under the new mode
(items written with `requireAuthentication` can only be read back with the same
mode). Tokens are cached in memory after the first unlock so there is no prompt
per request.

**Web/Tauri caveat:** `expo-secure-store` has no web implementation, so the web
target keeps values in IndexedDB (origin-scoped storage, not OS secret storage).
That is a storage-level protection only — documented, not disguised.

## Transport notes

- **Self-signed / LAN servers.** The pairing QR accepts `http(s)://` URLs, and
  the iOS build keeps Expo's permissive App Transport Security settings,
  because a self-hosted Agent Zero with a self-signed certificate would fail a
  strict ATS policy. The trust anchor in that model is the **pinned SHA-256
  fingerprint** (§3), not the system CA store.
- **Socket.IO** (§5): the handshake carries `X-Device-Id` + `X-Signature` —
  via `extraHeaders` on native and via the handshake `auth` packet on every
  platform (browsers cannot set WebSocket headers). The server validates
  whichever arrived.
- **`web.output: "static"`** — the web target exports static assets for the
  Tauri desktop shell (design doc §2).

## What is intentionally not in this slice

The approved build order (§7) puts the chat message pipeline in slice 2 and the
file browser in the files slice. This build delivers the pairing/transport
slice in full — real hardware keys, real PoP-authenticated HTTP + Socket.IO, TOFU
pinning — and the Chat/Files tabs show the live connection state, event stream
and granted scopes instead of pretending to have a message list. Nothing in the
codebase is a stub, fake or `TODO`; the screens say plainly which slice brings
the remaining surface (`files.pending`).

## Verification

Run from `app/`:

```sh
npx expo export --platform web   # bundles every route (also generates .expo/types)
npx tsc --noEmit                 # strict TypeScript, no errors
npx expo-doctor                  # 20/20 checks passed
```

Also verified: `npx expo config --type introspect` shows `CFBundleDisplayName`
`Yachaq`, `NSCameraUsageDescription` + `NSFaceIDUsageDescription`, Android
permissions reduced to `CAMERA` + `INTERNET` (the camera is used only to read
the pairing QR), and `npx expo-modules-autolinking resolve` links
`yachaq-device-keys` on both platforms. The Kotlin/Swift of the native module
are not compiled in this pass (no native build was run) — they target the
ExpoModulesCore APIs shipped in this project (`Exception(name:description:
code:)`, `CodedException(code, message, cause)`, `AsyncFunction … Coroutine`).

`dist/` is generated by `expo export` and can be deleted at any time.

## Commands

```sh
npx expo start              # dev server (use a dev client for the native module)
npx expo run:ios            # native build (needed for Secure Enclave keys)
npx expo run:android        # native build (needed for Android Keystore keys)
npx expo export --platform web
```
