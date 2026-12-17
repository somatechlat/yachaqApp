import { getDocumentAsync } from 'expo-document-picker';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { File } from 'expo-file-system';
import { captureScreen } from 'react-native-view-shot';

import { newAttachmentId, type PendingAttachment } from './types';

/**
 * Real attachment pickers for the composer's "+" menu.
 *
 * Every source returns a real local file the agent will receive verbatim:
 *  - **Archivo** — the system document picker (`expo-document-picker`), copied
 *    into the app cache so it can be read and uploaded.
 *  - **Foto** — the system photo picker (`expo-image-picker`).
 *  - **Captura** — a real screenshot of the app's current screen
 *    (`react-native-view-shot`, the approach Expo's own docs recommend),
 *    written as a PNG.
 * Each picker resolves to `null` when the user cancels — nothing is invented.
 */

function mimeFromName(name: string, fallback: string): string {
  const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : '';
  const known: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    heic: 'image/heic',
    pdf: 'application/pdf',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    zip: 'application/zip',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
  };
  return known[ext] ?? fallback;
}

function localSize(uri: string): number | null {
  try {
    return new File(uri).info().size ?? null;
  } catch {
    return null;
  }
}

/** `POST` a picked file straight into the pending-attachment list. */
export async function pickFileAttachment(): Promise<PendingAttachment | null> {
  const result = await getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return {
    id: newAttachmentId(),
    kind: 'file',
    name: asset.name,
    uri: asset.uri,
    mimeType: asset.mimeType ?? mimeFromName(asset.name, 'application/octet-stream'),
    size: asset.size ?? localSize(asset.uri),
  };
}

/** Pick a real photo from the system gallery. */
export async function pickPhotoAttachment(): Promise<PendingAttachment | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const name = asset.fileName ?? `foto-${Date.now()}.jpg`;
  return {
    id: newAttachmentId(),
    kind: 'photo',
    name,
    uri: asset.uri,
    mimeType: asset.mimeType ?? mimeFromName(name, 'image/jpeg'),
    size: asset.fileSize ?? localSize(asset.uri),
  };
}

/**
 * Capture a real screenshot of the app's current screen and stage it as an
 * attachment. Call this **after** overlays (like the attachments menu) are
 * dismissed so the screenshot shows the content, not the menu.
 */
export async function captureScreenAttachment(): Promise<PendingAttachment | null> {
  const uri = await captureScreen({ format: 'png', result: 'tmpfile' });
  return {
    id: newAttachmentId(),
    kind: 'screenshot',
    name: `captura-${Date.now()}.png`,
    uri,
    mimeType: 'image/png',
    size: localSize(uri),
  };
}
