# Agent Zero Mobile — Design

**Date:** 2026-12-15
**Status:** Approved to build
**Branding:** YACHAQ.AI — see `BRANDING.md`

## 1. Goal

A companion mobile/desktop app named **Yachaq** for a running Agent Zero instance:

- Scan a QR shown in the Agent Zero Web UI to pair and log in.
- Full parity with the Web UI: chat, file upload/browse, notifications, live desktop, and **every** settings/configuration panel.
- Web and app stay in sync because both speak the same server API. There is one source of truth: the Agent Zero server.

## 2. Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App | Expo (React Native) + TypeScript | One codebase, native iOS + Android, best camera/QR story |
| Desktop | Tauri 2 shell around the Expo web target | Same TS code, small native binary |
| QR scan | `expo-camera` + `vision-camera-code-scanner` | Hardware-accelerated |
| Secrets | `expo-secure-store` → Android Keystore / iOS Keychain | Hardware-backed |
| Crypto | `expo-crypto` + native P-256 via Keychain/Keystore (non-extractable) | Proof-of-possession |
| Backend | Python, added to the existing `agent-zero` repo as `api/*.py` + `helpers/*.py` | File-discovered handlers, no core surgery |

Agent Zero Web UI is **Alpine.js + vanilla JS**, settings centralised in
`helpers/settings.py` behind `api/settings_get.py` / `api/settings_set.py`. The app
uses those same endpoints, so settings sync is structural, not bolted on.

## 3. Threat model

| Threat | Mitigation |
| --- | --- |
| Server database stolen | Device private keys never leave phone hardware; DB holds public keys only |
| QR photographed / screen-shared | 6-digit confirmation code shown on both screens; must be confirmed in app |
| Pairing token brute force | Single-use, 60s TTL, burned on first attempt, 5 attempts / 15 min lockout |
| Stolen phone | Hardware-backed keystore with user authentication; per-device revocation |
| Replay of a captured request | Signature over `method + path + timestamp + nonce + body-hash`; 30s clock skew |
| Man in the middle (self-signed) | TOFU cert pinning; SHA-256 fingerprint displayed and confirmed |
| Over-privileged device | Scopes per device, default `chat` + `files:read`, revocable one tap |
| Refresh token theft | Rotation with reuse detection → device revoked |

## 4. Pairing protocol

### 4.1 Show the QR — `GET /api/mobile/pair_challenge`

Guarded by an authenticated web session or loopback. Returns:

```json
{
  "ok": true,
  "pair_id": "p_9f2c…",
  "token": "<32 random bytes, base64url>",
  "confirm_code": "481902",
  "expires_in": 60,
  "qr_payload": "{\"url\":\"https://a0.example.com\",\"pair\":\"p_9f2c…\",\"t\":\"<token>\"}"
}
```

The server stores `sha256(token)`, the confirm code, and an expiry. The plaintext
token is never written to disk.

### 4.2 Scan and exchange — `POST /api/mobile/pair_exchange`

Body:

```json
{
  "pair_id": "p_9f2c…",
  "token": "<from QR>",
  "confirm_code": "481902",
  "device": { "name": "Pixel 8", "platform": "android", "app_version": "1.0.0" },
  "public_key": { "kty": "EC", "crv": "P-256", "x": "…", "y": "…" },
  "scopes": ["chat", "files:read", "files:write", "notifications"]
}
```

Server checks, in this order, all constant-time where relevant:

1. `pair_id` exists and has not been used — **mark used immediately**, before any
   other check, so a failed guess cannot be retried.
2. `now < expiry`.
3. `sha256(token)` matches.
4. `confirm_code` matches; 5 failures locks the `pair_id` and raises a web banner.
5. `sha256(pair_id || token || canonical(public_key))` — binds the challenge to
   this specific device key, so a replayed token cannot register another key.

Response:

```json
{
  "ok": true,
  "device_id": "d_71aa…",
  "access_token": "<jwt, 10 min>",
  "refresh_token": "<opaque, rotating>",
  "server_cert_sha256": "AB:CD:…",
  "issued_scopes": ["chat", "files:read"]
}
```

### 4.3 Ongoing auth

`Authorization: Bearer <access_token>` plus proof-of-possession headers on every
call and on the Socket.IO handshake:

```
X-Device-Id: d_71aa…
X-Timestamp: 1797264000
X-Nonce: <16 random bytes, base64url>
X-Signature: base64url(ECDSA-P256-SHA256(method "\n" path "\n" ts "\n" nonce "\n" sha256(body)))
```

Nonces are remembered for 60s; duplicates are rejected. Timestamp skew > 30s is
rejected.

`POST /api/mobile/refresh` rotates the refresh token. Presenting an already-rotated
token revokes the device and writes an audit entry.

## 5. Socket.IO change

`helpers/ws.py::validate_ws_origin` requires `Origin == Host` or a tunnel origin.
Native clients send no `Origin`. Change: accept a handshake that carries
`X-Device-Id` + `X-Signature` and validates, and keep the existing rule for
browser clients. This is a narrow, testable exception, not an open door.

## 6. App architecture

```
app/
  src/
    theme/            YACHAQ tokens (colour, type, spacing) + Tailwind-equivalent
    api/              typed client: HTTP (fetch + PoP signing) and Socket.IO
    auth/             pairing flow, keystore, token refresh
    features/
      chat/           messages, streaming, attachments, artifacts
      files/          browse, preview, download
      settings/       mirrors webui/components/settings/* one panel at a time
      desktop/        live view of the agent VM
      notifications/  local + push
    state/            Zustand stores, server state via TanStack Query
    ui/               shared primitives built on the theme
```

**State:** server state in TanStack Query (cache = the sync surface), ephemeral UI
state in Zustand. Settings writes optimistically update the cache and then call
`settings_set`; the Socket.IO state-sync event reconciles it.

**Offline:** queue messages and uploads; retry on reconnect. Read-only cache of
the last chat and file tree.

## 7. Feature slices (build order)

1. **Pairing + auth** — QR scan, keypair, keystore, token refresh, cert pinning.
2. **Chat** — `/api/message_async`, `/api/poll`, Socket.IO `ws_webui`, attachments.
3. **Settings parity** — panel by panel against `webui/components/settings/`.
4. **Files** — browse, preview, download, upload.
5. **Notifications** — `api/notifications_*`, local first, then push.
6. **Desktop** — live view of the agent VM.

Each slice ships independently and is tested before the next starts.

## 8. Error handling

- All API errors are `{ ok: false, error: { code, message } }`. The app maps `code`
  to a localised message; `message` is for the log, never shown raw.
- 401 → attempt one refresh → on failure, return to pairing with a clear reason.
- Cert mismatch → hard block with the fingerprint shown; never a silent continue.
- Network loss → banner + queued writes, never a lost message.
- Every retry is bounded and jittered. No infinite spinners.

## 9. Testing

- **Backend (pytest, in the agent-zero suite):** pairing happy path, single-use,
  expiry, confirm-code lockout, key binding, replay, nonce reuse, refresh rotation
  and reuse detection, WS native handshake, and that the browser path is unchanged.
  Existing `tests/test_ws_security.py` must stay green.
- **App (Jest + Maestro):** theme contract, PoP signing vectors (fixed keys),
  pairing state machine, settings write/reconcile, offline queue.
- No test may need a real API key or network.

## 10. Repo layout

```
AgentZeroApp/
  agent-zero/          clone, with our api/ + helpers/ additions
  app/                 Expo + TypeScript
  desktop/             Tauri 2 shell
  branding/            YACHAQ assets fetched from yachaq.ai
  docs/plans/          this file
  BRANDING.md          extracted design tokens
```
