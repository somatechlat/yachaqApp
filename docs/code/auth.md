# Auth & Pairing — `src/auth/`, `src/state/pairing-store.ts`, `src/features/auth/`

**Area:** 15 auth files (~1.3k lines) + pairing store (262) + 4 screens ·
**Depends on:** `01-architecture.md` · **Consumed by:** `api.md` (signed
requests), `state.md` (session), `app-routes.md` (guards).

## 1. Scope

Everything that makes the phone a trusted device: the pairing handshake, the
hardware-backed device key, proof-of-possession request signing, server trust
(TOFU pinning), session persistence, and the opt-in app lock.

Threat model anchors (design doc §3): *stolen phone → opt-in app lock*,
*MITM (self-signed) → TOFU cert pinning*, *token theft → Secure Enclave /
Keystore key, no software-key fallback* (R6).

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `pairing-machine.ts` | 209 | Pure reducer for the pairing flow (design doc §7) | `PairingState`, `PairingEvent`, `PairingStatus`, `pairingFailure` |
| `device-keys.ts` | 172 | Native device key façade (Secure Enclave / Android Keystore) | `generateDeviceKey`, `signWithDeviceKey`, `deleteDeviceKey`, `DeviceKeyError` |
| `web-device-keys.ts` | 128 | Web/Tauri key path (WebCrypto), same contract | `webGenerateDeviceKey`, `webSignWithDeviceKey` |
| `trust.ts` | 121 | TOFU server-cert pinning + fingerprint formatting | `pinServerCert`, `assertTrustedServerCert`, `formatFingerprintBlocks`, `CertMismatchError` |
| `token-store.ts` | 117 | Session blob persistence (loads gated by the app lock) | `PairedSession`, `loadSession`, `saveSession`, `clearSession` |
| `encoding.ts` | 104 | base64url (RFC 4648 §5), hex, utf8, timing-safe compare | `bytesToBase64Url`, `base64UrlToBytes`, `timingSafeEqualStrings` |
| `app-lock.ts` | 89 | Opt-in lock: one prompt per app run at first gated access | `ensureAppUnlocked`, `isAppLocked`, `resetAppLock`, `UNLOCK_PROMPT` |
| `der.ts` | 82 | ECDSA signature wire format (ASN.1 DER ↔ raw r‖s) | `rawP256SignatureToDer`, `derToRawP256Signature` |
| `pop.ts` | 78 | Proof-of-possession request signing (`X-Signature` + nonce) | `signRequest`, `signSocketHandshake`, `NotPairedError` |
| `secure-storage.ts` | 67 | Encrypted KV (expo-secure-store) for session secrets | `getSecureItem`, `setSecureItem`, `deleteSecureItem` |
| `secure-storage.web.ts` | 60 | Web/Tauri backend for the same contract | same surface |
| `key-binding.ts` | 38 | JWK → unpadded base64url binding (matches server `_b64url`) | `computeKeyBinding` |
| `security-prefs.ts` | 48 | **The lock knob** — opt-in, default OFF (R5) | `isBiometricLockEnabled`, `setBiometricLock`, `hydrateSecurityPrefs` |
| `hash.ts` | 22 | sha256 hex + random bytes | `sha256Hex`, `randomBytes` |
| `index.ts` | 7 | Barrel | — |
| `state/pairing-store.ts` | 262 | Async orchestration over the pure machine | `usePairingStore` (`handleScannedQr`, `submitCode`, `confirmFingerprint`) |
| `features/auth/ScanScreen.tsx` | — | Camera QR step ("PASO 1 DE 2"), honest no-camera state | `ScanScreen` |
| `features/auth/ConfirmScreen.tsx` | — | Fingerprint confirm step ("PASO 2 DE 2") | `ConfirmScreen` |
| `features/auth/WelcomeScreen.tsx` | — | Pairing landing ("Tu agente. En todas partes.") | `WelcomeScreen` |
| `features/auth/LockScreen.tsx` | — | Unlock screen; route-guarded (see §5) | `LockScreen` |

## 3. Flows

### 3.1 Pairing (design doc §7)

1. **Scan** — `ScanScreen` camera → `handleScannedQr(payload)` parses
   `{url, pair, t}` (`api/types.ts` `parseQrPayload`); anything else keeps the
   camera open with a calm message (R2).
2. **Code** — `submitCode` sends the 6-digit code over the TLS channel
   (`api/client.ts` `pairChallenge` / `pairExchange`).
3. **Trust** — `confirmFingerprint` compares the server's SHA-256 fingerprint
   (TOFU: first trust is explicit, later mismatches hard-fail with
   `CertMismatchError` — `trust.ts`).
4. **Keys** — `generateDeviceKey` (`device-keys.ts` → native module
   `modules/yachaq-device-keys`) creates the EC P-256 key **in the Secure
   Enclave / Keystore**; `key-binding.ts` binds the public key to the session.
5. **Commit** — `commitPairing` (session store) persists the session via
   `token-store.ts` and the cert via `trust.ts`.

### 3.2 Every request afterwards

`pop.ts` `signRequest` proves possession for each call: nonce + message signed
with `signWithDeviceKey`, signature encoded **DER** (`der.ts`) → `X-Signature`
header. The socket handshake signs the same way (`SOCKET_HANDSHAKE_PATH`).

### 3.3 App lock (R5)

- `security-prefs.ts` is the single knob: only an explicit stored `'on'`
  enables it (`hydrateSecurityPrefs` caches the flag). Default **OFF** —
  the app never prompts unless the user turned it on in Settings.
- When on: `token-store.loadSession` → `ensureAppUnlocked()` shows the
  platform biometric/credential prompt **once per app run**
  (`disableDeviceFallback: false` so PIN/pattern devices work). Success latches
  (`unlocked`), refusal sets `isAppLocked()` → session hydrates to status
  `locked` and the guard routes to `/lock` (`app-routes.md` §3).

## 4. Contracts

- **Pairing contract** is normative in `api/types.ts` (design doc §4) — this
  area implements its crypto, nothing more.
- `X-Signature: base64url(DER(ECDSA-P-256-SHA256(nonce‖message)))`.
- `SecureItem` contract has two backends (`secure-storage.ts`,
  `secure-storage.web.ts`) — same surface, platform file resolution.
- `DeviceKeyErrorCode` enumerates honest failure kinds (incl. missing secure
  element) — surfaced as calm UI states, never raw (R2).

## 5. Invariants

- **R6:** `device-keys.ts` has **no software-key fallback** on native —
  missing enclave/keystore fails honestly (`DeviceKeyError`). The web path is
  a separate, explicitly-named backend, not a fallback.
- **R5:** nothing prompts unless `isBiometricLockEnabled()` is true.
- **R7:** `LockScreen` only renders for `status === 'locked'`; `unpaired` →
  `/pair/welcome`, `paired` → `/home`. It never claims a protected session
  that does not exist (fixed in the simulator audit, commit `c4809c7`).
- Private keys never leave hardware; only signatures do (doc comment in
  `modules/yachaq-device-keys/ios/YachaqDeviceKeysModule.swift`).
- `timingSafeEqualStrings` for any secret comparison (`encoding.ts`).

## 6. Tests

Pairing machine and token-store behavior are covered indirectly by the i18n
and error suites' import sweeps; dedicated pairing/backoff suites from earlier
iterations are tracked for restoration in the optimization pass (see §7).
Native key behavior is QA on hardware (iOS device QA pending — tracker).

## 7. Known gaps

- The dedicated `pairing-machine` / `token-store` unit suites (existed in
  earlier iterations as `tests/pair.test.ts`, `tests/session-token.test.ts`)
  are not in the current 29-test set — **restore during the optimization
  pass** (tracker: "Split + optimize" follow-up).
- Simulator dead-end finding (audit §1): with no biometrics and no passcode
  enrolled, `LocalAuthentication` can show an unsatisfiable system sheet —
  the honest-message handling for that exact case is queued for the fix pass.
