# Chat & Media — `src/features/chat/`

**Area:** 22 files (~4.4k lines) · **Depends on:** `state.md`, `api.md`,
`ui.md`, `i18n.md` · Cross-refs: `features-voice.md` (voice screen),
`features-home-projects.md` (list surfaces).

## 1. Scope

The conversation experience: the chat screen and its composer, the one voice
journey (voice note + dictation), the conversations list, attachments/media
rendering, and transcript previews shared with Home.

## 2. Module inventory

**Screens & flows**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `ChatScreen.tsx` | 458 | The chat screen: header, transcript wiring, composer, send orchestration | `ChatScreen` |
| `chat-bubbles.tsx` | 331 | Transcript renderers: bubbles, work card, notes | `UserBubble`, `AgentBubble`, `PendingBubble`, `ProcessCard`, `NoteRow` |
| `chat-sheets.tsx` | 219 | Conversation switcher + chat preferences sheets | `ChatsSheet`, `PreferencesSheet` |
| `chat-blocks.ts` | 99 | Log → block grouping model (pure) | `deriveBlocks`, `Block`, `LOG_TYPE_KEYS`, `KVPS_KEYS` |
| `ConversationsScreen.tsx` | 626 | Chat list (recency, pins, search, naming) | `ConversationsScreen` |
| `VoiceDictation.tsx` | 381 | **The one voice journey** (below) | `useVoiceDictation`, `VoiceDictationBar`, `VoiceRecordBar`, `VoiceDictationMode` (`note \| dictation`) |
| `historyPreviews.ts` | 48 | Real transcript previews for list rows | `useHistoryPreviews`, `HistoryPreviewInfo` |

**Media rendering (`media/`)**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `MessageMedia.tsx` | 308 | Attachment rendering inside bubbles | `MessageMedia` |
| `VoiceNotePlayer.tsx` | 216 | Voice-note playback UI | `VoiceNotePlayer` |
| `ImageViewer.tsx` | 120 | Full-screen image viewer | `ImageViewer` |
| `AttachmentImage.tsx` | 113 | Image thumbnail (real cached file) | `AttachmentImage` |
| `media-model.ts` | 90 | Attachment model derived from log items | `attachmentsFromItem`, `isVoiceMessage`, `attachmentKind` |
| `useCachedAttachment.ts` | 75 | Download-once cache hook | `useCachedAttachment` |
| `index.ts` | 22 | Barrel | — |

**Composer attachments (`attachments/`)**

| File | Lines | Responsibility | Key exports |
|---|---|---|---|
| `attachmentsApi.ts` | 296 | Multipart send path | `sendMessageWithAttachments`, `buildMultipartBody`, `parseSendWithAttachments` |
| `useVoiceRecorder.ts` | 281 | Recording state machine + levels | `useVoiceRecorder`, `VoiceRecorderState`, `LEVEL_HISTORY_SIZE` |
| `AttachmentsMenu.tsx` | 220 | ＋ menu (file, photo, screenshot, **Nota de voz**) | `AttachmentsMenu` |
| `VoiceNoteRecorder.tsx` | 153 | Inline voice-note recorder | `VoiceNoteRecorder` |
| `AttachmentPreview.tsx` | 141 | Pre-send attachment chips | `AttachmentPreview` |
| `pickAttachments.ts` | 97 | Native pickers (photo/file) | `pickAttachments` |
| `types.ts` | 47 | Attachment vocabulary | `PendingAttachment`, `RecordedClip`, `AttachmentKind` |
| `index.ts` | 41 | Barrel | — |

## 3. The one voice journey (WhatsApp benchmark)

One gesture model, three entry points, two modes (`VoiceDictationMode`):

| Gesture | Mode | Behavior |
|---|---|---|
| **Tap** mic | `note` | Record → `VoiceRecordBar` with slide-to-cancel → stop **auto-sends** the voice note (no second tap) |
| **Long-press** mic | `dictation` | Record → transcribe (`api/voice.ts`) → text lands in the **draft** (never auto-sent) |
| ＋ → **"Nota de voz"** | `note` | Same as tap: record bar, "Detener y enviar" auto-sends |

Voice notes are real recorded files sent through `attachmentsApi` (multipart)
and transcribed server-side (`_whisper_stt`); dictation transcribes into the
composer. Design reference: `design/yachaq-voice-journey.html`.

## 4. Flows

- **Send:** composer → `chat-store` pending message → `sendMessage` or
  `sendMessageWithAttachments` → snapshot/socket reconcile (`state.md` §3.2).
  Failures surface the calm error sentence (R2) with retry.
- **Render:** log items → `RenderKind` → bubble / work step / note. Agent
  prose via `Markdown` verbatim (R4). Work card visibility follows
  `ui-preferences-store.detail` (default hidden — simple mode).
- **Attachments:** always **real files** (`types.ts` header) — recorder output
  or picked files, cached via `useCachedAttachment` / `api/chat-media.ts`.
- **Previews:** `useHistoryPreviews(ids)` returns the human text of the last
  real message per chat — for Home rows, the list, and the chat sheet.

## 5. Contracts

- `PendingAttachment` (composer) → `MessageAttachment` (render) via
  `attachmentFromPending` — one model across the send/render boundary.
- `parseSendWithAttachments` validates the multipart response (defensive
  boundary, `api.md` §4).
- `VoiceRecorderStatus` (`idle | starting | recording | stopping`) is the only
  recorder vocabulary; the record bar UI derives from it.

## 6. Invariants

- R1: attachments/voice notes are real files end-to-end — no placeholder
  media, no simulated transcripts.
- R2: transcription/send failures show one localized sentence; raw payloads
  go to logs.
- R4: agent text verbatim; previews are extracted human text, never invented
  summaries.
- Auto-send applies to voice-note mode only; dictation always lands in draft.

## 7. Tests

`api/voice.test.ts` covers the transcription wire contract this feature
consumes. The journey itself is device-E2E (tracker: "Device E2E" row).
`media-model.ts` and `historyPreviews.ts` are pure — unit-testable in the
optimization pass.

## 8. Known gaps

- ~~`ChatScreen.tsx` over the 650 rule~~ — **split done**: `chat-bubbles.tsx` +
  `chat-sheets.tsx` + `chat-blocks.ts`; `ChatScreen.tsx` is the 458-line screen.
- `ConversationsScreen.tsx` (626) is under but near the threshold.
