# Secrets policy

Rule: **everything is tracked in git except secrets.** If a file can grant access to
something, it is gitignored and never committed.

## What is gitignored

| Path | Why |
| --- | --- |
| `.env`, `.env.*` | Live credentials |
| `config/target.local.json` | Live instance URL + API key |
| `*.pem`, `*.key` | Private key material |
| `agent-zero/usr/devices.json` | Registered device public keys + refresh hashes |
| `agent-zero/usr/*.audit.json` | Device audit trail |
| `node_modules/`, build outputs | Regenerable |

`config/target.example.json` and `.env.example` **are** committed — they contain
placeholders only, so a new developer can see what is needed without seeing values.

## What is tracked

`app/`, `desktop/`, `docs/`, `branding/`, `BRANDING.md`, `config/target.example.json`,
and `patches/agent-zero/` (our changes to Agent Zero as a reviewable patch series).
`agent-zero/` itself is vendored third-party code with its own git history, so the
parent repo does not re-track it — our work on it lives on the `mobile-pairing`
branch of that clone and is exported into `patches/agent-zero/`.

## How the phone holds secrets

**Never in plain files, never in AsyncStorage/MMKV/UserDefaults, never in the
JS bundle, never in a QR or log.**

| Secret | Storage | Notes |
| --- | --- | --- |
| Device private key (ECDSA P-256) | **Android Keystore / iOS Secure Enclave**, non-extractable | Generated on device. The private key cannot be read out, even by the app. Signing happens inside the hardware boundary. |
| Device id | Not secret | Stored with normal preferences |
| Access token | Memory only | 10-minute lifetime, re-minted as needed |
| Refresh token | **Keystore/Keychain**, or encrypted blob sealed to the hardware key | Rotating; reuse revokes the device |
| Server cert fingerprint | Normal preferences | Public information, pinned after TOFU confirm |
| Agent Zero `X-API-KEY` | **Never shipped in the app** | That key is for server-to-server. The app uses per-device keys instead. |

Additional hardening on the device:

- Keystore entries are bound to device unlock (biometric/PIN) where the platform
  supports it, so a copied filesystem image is useless.
- The app clears all credentials on logout and on "revoke this device".
- No secret is ever written to a log, crash report, analytics event or URL.
- Screenshots of the pairing screen are blocked while a confirm code is visible.

## If a secret is exposed

1. Rotate it immediately — do not wait.
2. Revoke every device that was issued a key.
3. Audit `agent-zero/usr/*.audit.json` for use after the exposure window.
4. Confirm the rotation landed and the old value no longer authenticates.
