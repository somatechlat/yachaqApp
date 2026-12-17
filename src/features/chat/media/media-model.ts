import type { AgentLogItem } from '@/api/chat';
import type { PendingAttachment } from '@/features/chat/attachments/types';

/**
 * Message-media model shared by the chat bubbles.
 *
 * An attachment is always a **real** file: either a real local file staged in
 * the composer (`localUri` — the optimistic render right after send) or a real
 * basename the agent logged in `kvps.attachments` for the turn (fetched from
 * the agent's own upload store through `@/api/chat-media`). Nothing here
 * invents names, kinds or sizes — the kind is derived from the real filename
 * extension and unknown values stay unknown.
 */

export type MessageAttachmentKind = 'image' | 'audio' | 'file';

export interface MessageAttachment {
  /** Real filename: the agent-logged basename, or the pending file's real name. */
  name: string;
  kind: MessageAttachmentKind;
  /** Real local file (pending send) — the server copy is fetched otherwise. */
  localUri?: string | null;
  /** Real size in bytes when known (pending pick / file info). */
  sizeBytes?: number | null;
  /** Real recorded duration for pending voice clips (measured from PCM). */
  durationMs?: number | null;
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|heic|heif|bmp|avif|tiff?)$/i;
const AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|opus|flac|webm|amr)$/i;

/** Real media kind of a real filename (extension-based, honest fallback). */
export function attachmentKind(name: string): MessageAttachmentKind {
  if (IMAGE_EXT.test(name)) return 'image';
  if (AUDIO_EXT.test(name)) return 'audio';
  return 'file';
}

/**
 * The real attachments the agent logged for one message (`kvps.attachments`
 * basenames — `helpers/message_queue.py::log_user_message`). Empty when the
 * message carried none.
 */
export function attachmentsFromItem(item: AgentLogItem): MessageAttachment[] {
  const raw = item.kvps === null ? undefined : item.kvps.attachments;
  if (!Array.isArray(raw)) return [];
  const out: MessageAttachment[] = [];
  for (const row of raw) {
    if (typeof row !== 'string') continue;
    const name = row.trim();
    if (name === '') continue;
    out.push({ name, kind: attachmentKind(name) });
  }
  return out;
}

/**
 * True when the message is a voice note: audio only. Its text is then rendered
 * as the note's transcript below the player (muted) instead of as a caption.
 */
export function isVoiceMessage(attachments: MessageAttachment[]): boolean {
  return attachments.length > 0 && attachments.every((item) => item.kind === 'audio');
}

/**
 * Map a real staged attachment to the message-media model. The optimistic
 * bubble renders the very local file being uploaded (`localUri`), with the
 * real picked size and the recorder's real measured duration.
 */
export function attachmentFromPending(attachment: PendingAttachment): MessageAttachment {
  const byName = attachmentKind(attachment.name);
  const kind: MessageAttachmentKind =
    attachment.kind === 'voice' ||
    attachment.mimeType.startsWith('audio/') ||
    byName === 'audio'
      ? 'audio'
      : attachment.kind === 'photo' ||
          attachment.kind === 'screenshot' ||
          attachment.mimeType.startsWith('image/') ||
          byName === 'image'
        ? 'image'
        : 'file';
  return {
    name: attachment.name,
    kind,
    localUri: attachment.uri,
    sizeBytes: attachment.size,
    durationMs: attachment.durationMs ?? null,
  };
}
