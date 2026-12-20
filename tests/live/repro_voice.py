#!/usr/bin/env python3
"""Reproduce the Yachaq app's voice failures against the live target.

Exactly what the app does:
  1. POST /api/plugins/_whisper_stt/status          (voice model state)
  2. POST /api/message_async  (multipart: text/context/message_id + attachments wav)
  3. POST /api/plugins/_whisper_stt/transcribe {audio:<base64 wav>, ctxid}

Uses a real synthesized Spanish sentence (macOS TTS) as the WAV. The test chat
created here is deleted before exit (api_terminate_chat), always.
"""

from __future__ import annotations

import base64
import json
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CONFIG = json.loads((REPO_ROOT / "config" / "target.local.json").read_text())
BASE_URL = CONFIG["target"]["base_url"].rstrip("/")
API_KEY = CONFIG["auth"]["api_key"]

try:
    import certifi

    SSL = ssl.create_default_context(cafile=certifi.where())
except Exception:
    SSL = ssl.create_default_context()


def call(path, *, body=None, raw=None, content_type="application/json", timeout=120):
    url = f"{BASE_URL}{path}"
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    headers = {"Accept": "application/json", "X-API-KEY": API_KEY}
    if data is not None:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        return -1, f"{type(e).__name__}: {e}"


def make_spanish_wav() -> bytes:
    """Real Spanish speech as 16 kHz mono 16-bit WAV (the shape Whisper takes)."""
    aiff = "/tmp/yachaq_repro.aiff"
    wav = "/tmp/yachaq_repro.wav"
    subprocess.run(
        ["say", "-v", "Monica", "Hola, esto es una prueba de voz para el agente.", "-o", aiff],
        check=True,
    )
    subprocess.run(
        ["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", aiff, wav],
        check=True,
    )
    return Path(wav).read_bytes()


def multipart(fields: dict, file_name: str, file_bytes: bytes) -> bytes:
    """Byte-exact multipart/form-data like the app's attachmentsApi."""
    bound = f"----yachaq{uuid.uuid4().hex}"
    out = bytearray()
    for name, value in fields.items():
        out += f'--{bound}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    out += (
        f'--{bound}\r\nContent-Disposition: form-data; name="attachments"; '
        f'filename="{file_name}"\r\nContent-Type: audio/wav\r\n\r\n'
    ).encode()
    out += file_bytes
    out += f"\r\n--{bound}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={bound}"


def show(label: str, status: int, body: str) -> None:
    print(f"\n=== {label} ===")
    print(f"HTTP {status}")
    print(body[:700])


def main() -> int:
    ctxid = f"yachaq-repro-{uuid.uuid4().hex[:8]}"
    wav = make_spanish_wav()
    print(f"repro context id: {ctxid}   wav bytes: {len(wav)}")

    try:
        show("1. whisper status", *call("/api/plugins/_whisper_stt/status", body={}))

        raw, ctype = multipart(
            {"text": "ping", "context": ctxid, "message_id": uuid.uuid4().hex},
            "prueba-voz.wav",
            wav,
        )
        show("2. message_async with WAV attachment", *call("/api/message_async", raw=raw, content_type=ctype, timeout=180))

        show(
            "3. whisper transcribe (real Spanish audio)",
            *call(
                "/api/plugins/_whisper_stt/transcribe",
                body={"audio": base64.b64encode(wav).decode(), "ctxid": ctxid},
                timeout=300,
            ),
        )
    finally:
        status, body = call("/api/api_terminate_chat", body={"context_id": ctxid})
        print(f"\n=== cleanup: terminate test chat ===\nHTTP {status} {body[:200]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
