/**
 * Shared types for the chat composer's attachment feature.
 *
 * An attachment is always a **real local file** (recorder output, picked
 * document, picked photo, or a real captured screen image) — there are no
 * placeholder or simulated attachments anywhere in this feature.
 */

export type AttachmentKind = 'file' | 'photo' | 'screenshot' | 'voice';

/** A real file staged for sending with the next message. */
export interface PendingAttachment {
  /** Stable local id (React keys, remove callbacks). */
  id: string;
  kind: AttachmentKind;
  /** Display + upload filename. */
  name: string;
  /** Local file URI (file:// or content://) — read as raw bytes at send time. */
  uri: string;
  mimeType: string;
  /** File size in bytes when known. */
  size: number | null;
  /** Real recorded duration for voice clips (measured from captured PCM). */
  durationMs?: number | null;
}

/** A finished voice recording (a real WAV file written by the native recorder). */
export interface RecordedClip {
  uri: string;
  /** Real duration measured from captured audio buffers. */
  durationMs: number;
  sizeBytes: number | null;
  mimeType: 'audio/wav';
}

/** Server answer for `POST /api/message_async` with attachments. */
export interface SendWithAttachmentsResult {
  message: string;
  context: string;
  /** Real server state: the agent has no model configured. */
  modelNotConfigured: boolean;
}

/** Generate a stable local attachment id. */
export function newAttachmentId(): string {
  return `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
