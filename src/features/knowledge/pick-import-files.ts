import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import type { ImportFileInput } from '@/api/knowledge';

/**
 * Pick real documents for `import_knowledge` and read their **exact** bytes.
 *
 * The bytes matter: the proof-of-possession signature covers `sha256` of the
 * raw multipart body (design doc §4.3), so the file content is read as an
 * `ArrayBuffer` and appended unchanged — no string round-trip that could
 * corrupt binary content such as PDFs.
 *
 * Returns `null` when the user cancels; throws when a picked file cannot be
 * read (the caller reports that honestly).
 */
export async function pickImportFiles(): Promise<ImportFileInput[] | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: true,
    type: '*/*',
  });
  if (picked.canceled) return null;

  const files: ImportFileInput[] = [];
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
