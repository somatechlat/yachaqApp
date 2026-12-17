/**
 * Chat composer attachments — public surface for integration.
 *
 * The composer's "+" button opens `AttachmentsMenu`; staged files render with
 * `AttachmentTray` / `AttachmentPreview`; the send path is
 * `sendMessageWithAttachments` (real multipart `POST /api/message_async`).
 * `useVoiceRecorder` is the shared real recorder (also used by the Voz screen).
 */
export { AttachmentsMenu, type AttachmentsMenuProps } from './AttachmentsMenu';
export {
  AttachmentPreview,
  AttachmentTray,
  formatBytes,
  type AttachmentPreviewProps,
  type AttachmentTrayProps,
} from './AttachmentPreview';
export {
  captureScreenAttachment,
  pickFileAttachment,
  pickPhotoAttachment,
} from './pickAttachments';
export {
  sendMessageWithAttachments,
  parseSendWithAttachments,
  type SendWithAttachmentsParams,
} from './attachmentsApi';
export {
  useVoiceRecorder,
  LEVEL_HISTORY_SIZE,
  type UseVoiceRecorder,
  type VoiceRecorderState,
  type VoiceRecorderStatus,
} from './useVoiceRecorder';
export { VoiceNoteRecorder, VoiceLevelMeter, type VoiceNoteRecorderProps } from './VoiceNoteRecorder';
export {
  newAttachmentId,
  type AttachmentKind,
  type PendingAttachment,
  type RecordedClip,
  type SendWithAttachmentsResult,
} from './types';
