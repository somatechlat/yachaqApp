/**
 * Chat message media — public surface for the chat bubbles.
 *
 * `MessageMedia` renders everything a message can carry: `AttachmentImage`
 * previews (tap → `ImageViewer`), `VoiceNotePlayer` pills with the transcript
 * below, and file chips. `media-model` derives the real kinds from real
 * filenames; `useCachedAttachment` resolves real bytes from the agent's upload
 * store (cached, so scrolling is instant).
 */
export { AttachmentImage, type AttachmentImageProps } from './AttachmentImage';
export { ImageViewer, type ImageViewerProps } from './ImageViewer';
export { MessageMedia, type MessageMediaProps } from './MessageMedia';
export {
  attachmentFromPending,
  attachmentKind,
  attachmentsFromItem,
  isVoiceMessage,
  type MessageAttachment,
  type MessageAttachmentKind,
} from './media-model';
export { useCachedAttachment, type CachedAttachmentState } from './useCachedAttachment';
export { VoiceNotePlayer, type VoiceNotePlayerProps } from './VoiceNotePlayer';
