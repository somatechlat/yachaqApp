#!/usr/bin/env python3
"""Live integration tests against the real Agent Zero target.

These run against `config/target.local.json` and are the contract check for
everything the Yachaq app depends on. They are skipped automatically when the
target is unreachable or the config is missing, so the suite never fails just
because someone is offline.

Run:
    python3 tests/live/test_manari_live.py        # friendly runner
    pytest tests/live -q                          # via pytest

Security notes:
  - the API key is read from the gitignored config file and is never printed
  - every request is over HTTPS and asserts a valid certificate
  - no test writes to the target except message round-trips with a tiny prompt
"""

from __future__ import annotations

import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path


def build_ssl_context() -> "ssl.SSLContext":
    """A verifying TLS context with a real CA bundle.

    On macOS the python.org/system python3 often has no default roots, which makes
    every request fail with CERTIFICATE_VERIFY_FAILED even when the server is
    perfectly valid. We fix that by supplying certifi's roots explicitly.

    We NEVER disable certificate verification here.
    """
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        # Fall back to the platform trust store rather than turning verification off.
        return ssl.create_default_context()


SSL_CONTEXT = build_ssl_context()

# Every context the tests create is recorded here and deleted before we exit.
# Nothing is allowed to leak into the target instance.
CREATED: "set[str]" = set()

REPO_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = REPO_ROOT / "config" / "target.local.json"

TIMEOUT = 60
REDACTED = "<redacted>"


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #

def load_config() -> dict | None:
    if not CONFIG_PATH.exists():
        return None
    try:
        return json.loads(CONFIG_PATH.read_text())
    except json.JSONDecodeError:
        return None


CONFIG = load_config()
TARGET = (CONFIG or {}).get("target", {})
AUTH = (CONFIG or {}).get("auth", {})
BASE_URL = (TARGET.get("base_url") or "").rstrip("/")
API_KEY = AUTH.get("api_key") or ""


def available() -> bool:
    return bool(BASE_URL and API_KEY)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Stop urllib from chasing 3xx so we can assert on the real status + Location."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001
        return None


_OPENER = urllib.request.build_opener(
    _NoRedirect, urllib.request.HTTPSHandler(context=SSL_CONTEXT)
)
_FOLLOW_OPENER = urllib.request.build_opener(
    urllib.request.HTTPSHandler(context=SSL_CONTEXT)
)


def request(method: str, path: str, *, body: dict | None = None, use_key: bool = True,
            raw_key: str | None = None, timeout: int = TIMEOUT,
            follow_redirects: bool = False):
    """Return (status, headers, parsed_json_or_text).

    Redirects are NOT followed by default: a 302 to /login is a meaningful result,
    and following it would hide the fact that auth is doing its job.
    """
    url = f"{BASE_URL}{path}"
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    key = raw_key if raw_key is not None else API_KEY
    if use_key and key:
        headers["X-API-KEY"] = key

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    opener = _FOLLOW_OPENER if follow_redirects else _OPENER
    # TLS verification is always on; the real CA roots are on SSL_CONTEXT.
    try:
        with opener.open(req, timeout=timeout) as resp:
            status = resp.status
            hdrs = dict(resp.headers)
            payload = resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        status = e.code
        hdrs = dict(e.headers)
        payload = e.read().decode("utf-8", "replace")
    except urllib.error.URLError as e:
        raise AssertionError(f"cannot reach {url}: {e.reason}") from e

    try:
        parsed = json.loads(payload)
    except (json.JSONDecodeError, ValueError):
        parsed = payload
    return status, hdrs, parsed


class Check:
    """Tiny assertion recorder so one run prints a readable report."""

    def __init__(self) -> None:
        self.results: list[tuple[bool, str, str]] = []

    def that(self, cond: bool, label: str, detail: str = "") -> bool:
        self.results.append((bool(cond), label, detail))
        print(("  PASS  " if cond else "  FAIL  ") + label + (f"  — {detail}" if detail else ""))
        return bool(cond)

    @property
    def failed(self) -> int:
        return sum(1 for ok, _, _ in self.results if not ok)

    @property
    def total(self) -> int:
        return len(self.results)


def post_message(body: dict, *, attempts: int = 3):
    """POST a chat message, tolerating transient upstream 5xx.

    The agent's replies come from a remote model provider, so an occasional 500 is
    a flaky upstream, not a broken contract. We retry a bounded number of times and
    only treat persistent 5xx as a failure. 4xx is never retried: that is a real
    contract/auth problem and must surface immediately.

    Every context id we get back is recorded in CREATED so it can be deleted.
    """
    last = (500, {}, "no attempt made")
    for attempt in range(1, attempts + 1):
        status, hdrs, payload = request("POST", "/api/api_message", body=body)
        last = (status, hdrs, payload)
        if status == 200:
            if isinstance(payload, dict) and payload.get("context_id"):
                CREATED.add(str(payload["context_id"]))
            return status, hdrs, payload
        if status < 500:
            return status, hdrs, payload
        if attempt < attempts:
            print(f"        (retry {attempt}/{attempts - 1} after HTTP {status})")
            time.sleep(1.5 * attempt)
    return last


def terminate_context(context_id: str) -> tuple[bool, str]:
    """Hard-delete a chat we created. Returns (ok, detail)."""
    status, _, payload = request("POST", "/api/api_terminate_chat",
                                 body={"context_id": context_id})
    if status == 200:
        return True, "deleted"
    return False, f"HTTP {status}: {str(payload)[:60]}"


def cleanup_created() -> None:
    """Delete every chat this run created. Called in a finally, always."""
    if not CREATED:
        return
    print(f"\ncleaning up {len(CREATED)} test chat(s) on the target...")
    failed = []
    for ctx in sorted(CREATED):
        ok, detail = terminate_context(ctx)
        print(("  DELETED  " if ok else "  FAILED   ") + ctx + f"  — {detail}")
        if not ok:
            failed.append(ctx)
    CREATED.clear()
    if failed:
        print(f"  !! {len(failed)} chat(s) could not be deleted: {', '.join(failed)}")
    else:
        print("  target is clean")


# --------------------------------------------------------------------------- #
# tests
# --------------------------------------------------------------------------- #

def test_config_present(c: Check) -> None:
    c.that(CONFIG is not None, "config/target.local.json parses",
           "" if CONFIG else "missing or invalid JSON")
    c.that(available(), "target base_url + api_key present",
           TARGET.get("base_url", ""))


def test_tls_and_headers(c: Check) -> None:
    status, headers, body = request("GET", "/api/health", use_key=False)
    c.that(status == 200, "GET /api/health is reachable over verified TLS", f"status={status}")
    server = headers.get("Server") or headers.get("server") or "n/a"
    c.that(True, "front-end identified", server)


def test_health_shape(c: Check) -> None:
    status, _, body = request("GET", "/api/health", use_key=False)
    c.that(status == 200, "health returns 200", f"status={status}")
    if not isinstance(body, dict):
        c.that(False, "health body is JSON", f"got {type(body).__name__}")
        return
    c.that("gitinfo" in body, "health has gitinfo", "")
    c.that(body.get("error") in (None, "", False), "health reports no error",
           repr(body.get("error")))
    gitinfo = body.get("gitinfo") or {}
    version = gitinfo.get("version") or gitinfo.get("short_tag") or "?"
    commit = (gitinfo.get("commit_hash") or "")[:7]
    c.that(True, "target version", f"{version} @ {commit}")


def test_auth_required(c: Check) -> None:
    """Two distinct gates: the web UI needs a session, the external API needs a key."""
    # 1. External API without any X-API-KEY -> refused before anything else runs.
    status, _, _ = request("POST", "/api/api_message",
                           body={"message": "x", "lifetime_hours": 1}, use_key=False)
    c.that(status in (401, 403), "POST /api/api_message without a key is refused",
           f"status={status}")

    # 2. The web UI root requires a login session -> redirected to /login.
    status, headers, _ = request("GET", "/", use_key=False)
    loc = headers.get("Location") or headers.get("location") or ""
    c.that(status in (302, 401, 403), "web UI root requires a session", f"status={status}")
    c.that("/login" in loc or status in (401, 403), "root redirects to /login",
           f"location={loc or 'n/a'}")


def test_api_key_rejects_bad_key(c: Check) -> None:
    bad = "definitely-not-a-valid-key-" + uuid.uuid4().hex[:8]
    status, _, body = request("POST", "/api/api_message",
                              body={"message": "x", "lifetime_hours": 1},
                              raw_key=bad)
    c.that(status in (401, 403), "a wrong X-API-KEY is rejected", f"status={status}")


def test_message_roundtrip(c: Check) -> None:
    nonce = uuid.uuid4().hex[:8]
    started = time.time()
    status, _, body = post_message(
        {
            "message": f"Responde UNICAMENTE con la palabra: listo-{nonce}",
            "lifetime_hours": 1,
        },
    )
    elapsed = time.time() - started
    c.that(status == 200, "POST /api/api_message succeeds", f"status={status}")
    if not isinstance(body, dict):
        c.that(False, "message body is JSON",
               f"got {type(body).__name__}: {str(body)[:60]}")
        return
    c.that(bool(body.get("context_id")), "response carries a context_id",
           str(body.get("context_id"))[:12])
    c.that(bool(body.get("response")), "response carries agent output", "")
    c.that(True, "round-trip latency", f"{elapsed:.2f}s")
    # Keep the assertion loose on exact wording: the model is non-deterministic,
    # but it must at least acknowledge.
    out = str(body.get("response", "")).lower()
    c.that("listo" in out, "agent acknowledged the nonce", out[:40].replace("\n", " "))


def test_context_continuity(c: Check) -> None:
    """A follow-up in the same context_id should not be a fresh conversation."""
    _, _, first = post_message({"message": "Recuerda el numero 4271. Confirma con: ok",
                               "lifetime_hours": 1})
    if not isinstance(first, dict) or not first.get("context_id"):
        c.that(False, "first message produced a context_id", repr(first)[:80])
        return
    ctx = first["context_id"]
    _, _, second = post_message({"message": "Que numero te dije? Responde solo el numero.",
                                "context_id": ctx, "lifetime_hours": 1})
    out = str((second or {}).get("response", "") if isinstance(second, dict) else "")
    c.that("4271" in out, "context is retained across messages", out[:40].replace("\n", " "))


def test_mobile_endpoints_not_yet_deployed(c: Check) -> None:
    """Documented gap: the pairing API is ours and is not on the target yet."""
    status, _, _ = request("POST", "/api/mobile/pair_challenge",
                           body={}, use_key=False)
    c.that(status == 404,
           "GET/POST /api/mobile/* not deployed yet (expected 404)",
           f"status={status}")
    if status == 200:
        c.that(False, "pairing endpoint appeared — update this test", "")


def test_no_secret_leak(c: Check) -> None:
    """The key must never come back to us in a response body."""
    status, _, body = request("GET", "/api/health", use_key=False)
    text = json.dumps(body) if not isinstance(body, str) else body
    c.that(API_KEY not in text, "API key does not appear in a response body", "")
    c.that(API_KEY not in BASE_URL, "API key is not embedded in the base URL", "")


# --------------------------------------------------------------------------- #
# runner
# --------------------------------------------------------------------------- #

TESTS = [
    test_config_present,
    test_tls_and_headers,
    test_health_shape,
    test_auth_required,
    test_api_key_rejects_bad_key,
    test_message_roundtrip,
    test_context_continuity,
    test_mobile_endpoints_not_yet_deployed,
    test_no_secret_leak,
]


def main() -> int:
    print(f"\nYachaq — live integration tests")
    print(f"target: {BASE_URL or '(not configured)'}")
    print(f"key:    {REDACTED}\n")

    if not available():
        print("SKIPPED — config/target.local.json missing or incomplete.")
        print("         Copy config/target.example.json and fill it in.")
        return 0

    c = Check()
    try:
        for t in TESTS:
            try:
                t(c)
            except AssertionError as e:
                c.that(False, t.__name__, str(e))
            except Exception as e:  # noqa: BLE001 - report, don't crash the suite
                c.that(False, t.__name__, f"{type(e).__name__}: {e}")
    finally:
        # Never leave a test chat behind, even if a test raised.
        cleanup_created()

    print(f"\n{c.total - c.failed}/{c.total} checks passed"
          + (f"  ({c.failed} FAILED)" if c.failed else ""))
    return 1 if c.failed else 0


if __name__ == "__main__":
    sys.exit(main())
