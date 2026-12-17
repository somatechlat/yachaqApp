import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';

import type { WorkDirUploadFile } from '@/api/files';

/**
 * Pick real files to upload into the agent's work dir and read their exact
 * bytes. The bytes matter: the proof-of-possession signature covers `sha256`
 * of the raw multipart body, so content is read as an `ArrayBuffer` and
 * appended unchanged (no string round-trip that could corrupt PDFs, zips…).
 *
 * Returns `null` when the user cancels; throws when a picked file cannot be
 * read (the caller reports that honestly).
 */
export async function pickWorkDirUploadFiles(): Promise<WorkDirUploadFile[] | null> {
  const picked = await getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: true,
    type: '*/*',
  });
  if (picked.canceled) return null;

  const files: WorkDirUploadFile[] = [];
  for (const asset of picked.assets) {
    const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
    files.push({
      name: asset.name,
      mimeType: asset.mimeType ?? 'application/octet-stream',
      bytes,
    });
  }
  return files;
}
