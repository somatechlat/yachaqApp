# Voice — `src/features/voice/`

**Area:** 2 files (485 lines) · **Depends on:** `api.md` (voice), `ui.md`,
`features-chat.md` (recorder) · Cross-ref: the composer voice journey lives in
`features-chat.md` §3.

## 1. Scope

The dedicated Voice screen (`/voice`): full voice-note recording and playback
against the real STT/TTS plugins. The composer's gesture model is in
`features-chat.md`; this screen is the standalone voice surface (record →
transcribe → answer, spoken via Kokoro when the Voz toggle is on).

## 2. Module inventory

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `VoiceScreen.tsx` | 401 | The screen: record, transcript, agent answer, playback | `VoiceScreen` |
| `audio.ts` | 84 | Real audio byte helpers (file ↔ base64 ↔ cache) | `readFileBytes`, `writeBase64ToCacheFile`, `bytesToBase64`, `formatDurationMs` |

## 3. Flow

1. Record with the real recorder (`chat/attachments/useVoiceRecorder.ts`).
2. Upload/transcribe via `api/voice.ts` `transcribeAudio` (`_whisper_stt`);
   decode language hinted from app locale (`whisperLanguageHint`).
3. Transcript shown verbatim (R4); the turn proceeds like a chat message.
4. If the Voz toggle (`ui-preferences-store.speech`) is on, the agent answer
   is synthesized with `synthesizeSpeech` (`_kokoro_tts`) and played.
5. `audio.ts` moves actual bytes only — recordings read from the recorder's
   file, cached via `writeBase64ToCacheFile`.

## 4. Contracts

- `TranscribeResult` / `SynthesizeResult` wire shapes (`api/voice.ts`), parsed
  defensively.
- Duration/duration formatting is presentation-only (`formatDurationMs`).

## 5. Invariants

- R1: real recordings, real transcripts — no simulated speech.
- R2: STT/TTS failures → calm sentence, detail logged.
- Whisper config truth: `model_size: small` on the server (container limit);
  the app never requests oversized models.

## 6. Tests

`api/voice.test.ts` (wire parsers + language hint, incl. the `en,es,fr`
regression). Server-side pytest for `_whisper_stt` config. Live E2E in
`tests/live/repro_voice.py` (workspace root).

## 7. Known gaps

- Kokoro toggle backlog decision (tracker) — the `speech` pref exists; the
  per-answer control is pending product decision.
