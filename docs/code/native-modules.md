# Native Modules & SDK Patch — `app/modules/`, `app/patches/`

**Area:** 1 native module (iOS Swift + Android Kotlin + TS façade), 1 SDK
patch · **Depends on:** `auth.md` (device-keys contract).

## 1. Scope

Hardware-backed key generation/signing (the core of the trust model, R6) and
the one SDK patch that makes the iOS build compile under Swift 6.

## 2. `modules/yachaq-device-keys`

Expo module implementing `auth/device-keys.ts` on both platforms:

| Piece | File | Notes |
|---|---|---|
| TS façade | `index.ts` | Exports the async functions wired to the native module |
| iOS | `ios/YachaqDeviceKeysModule.swift` | EC P-256 key in the **Secure Enclave** (`kSecAttrTokenIDSecureEnclave`) with `SecAccessControl` (`kSecAttrAccessControl`) |
| Android | `android/…/YachaqDeviceKeysModule.kt` | EC key in **Android Keystore** — TEE, **StrongBox when the device has it** (`StrongBoxUnavailableException` → honest fallback to TEE), `KeyGenParameterSpec` |
| Config | `expo-module.config.json` | Platform registration |

### Contracts (the `DeviceKeyInfo` surface)

- `generateDeviceKey(tag)` — creates the key; `hasDeviceKey`, `deleteDeviceKey`
  manage it; `signWithDeviceKey(tag, message)` returns a signature (DER wire
  format per `auth/der.ts`).
- `DeviceKeyInfo` reports the real backend (`secure-enclave |
  android-keystore | webcrypto`) and StrongBox presence on Android.

### Invariants (R6 — no software-key fallback)

- The private key **cannot be read out of hardware** — both platforms use
  non-exportable key slots (documented in the Swift/Kotlin headers).
- If no secure element exists, key creation **fails honestly**
  (`DeviceKeyError` with a typed code) — there is no software-key fallback to
  hide a missing secure element. (Consequence: pairing is impossible on iOS
  simulators — a hardware fact, tracked in the tracker.)
- The web path (`auth/web-device-keys.ts`, WebCrypto) is a separately-named
  backend for the desktop shell — not a silent fallback on native.

## 3. `patches/expo-modules-jsi+58.0.24.patch`

- **Why:** Xcode 26 / Swift 6 strict concurrency rejects
  `withEncodedValue` in `JavaScriptObject.swift` (captured mutable state in an
  isolated closure). No patched 58.x exists upstream; the 59.x source is
  byte-identical at that function.
- **What:** wraps the buffer pointer in the package's own `UncheckedSendable`
  (`apple/Sources/ExpoModulesJSI/Utilities/UncheckedSendable.swift` — shipped
  in the package, documented pattern) at `withEncodedValue`. One file, 1.7 KB.
- **Applied by:** `"postinstall": "patch-package"` (`package.json`).
- **Verified:** applies clean to pristine `expo-modules-jsi@58.0.24` and
  yields byte-identical source to the tree that built iOS build #3 (audit,
  2026-12-17).

## 4. Invariants

- Patch hygiene: `patches/` contains **source-only** diffs — never build
  output (the original 11 MB patch captured DerivedData junk; trimmed and
  re-verified, commit `c4809c7`).
- Native module changes require hardware QA (tracker rows) — no mocks for
  key paths (R1/R6).

## 5. Tests

No unit tests (native boundary) — device QA: pairing flow (physical iPhone
required; Android device), signature verification exercised on every signed
request in live E2E (`tests/live/`).

## 6. Known gaps

- iOS paired QA pending physical device (tracker).
- `expo-modules-jsi` may fix `withEncodedValue` upstream in a future 58.x —
  when upgrading, re-check and drop the patch.
