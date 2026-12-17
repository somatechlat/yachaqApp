import type { WorkDirEntry, WorkDirEntryType } from '@/api/files';
import type { IconName } from '@/ui';

/**
 * Presentation helpers for the Files screen: real values in, human text out.
 * Nothing here invents data — a missing/unknown value renders as `''`, never
 * as a made-up number or date.
 */

/**
 * Human byte size from the agent's real `size` — decimal comma (Spanish-first),
 * e.g. `890 KB`, `2,4 MB`. Folders report `size: 0` server-side and should be
 * rendered as "—" by the caller instead.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(Math.round(value)) : value.toFixed(1).replace('.', ',');
  return `${text} ${units[unit]}`;
}

export interface DayLabels {
  /** e.g. "Hoy" — reused from `conversations.today`. */
  today: string;
  /** e.g. "Ayer" — reused from `conversations.yesterday`. */
  yesterday: string;
}

/**
 * Human timestamp from the agent's ISO `modified` (or a POSIX epoch in
 * seconds): `Hoy · 09:12`, `Ayer`, or `dd/mm/yy`. Empty string when the
 * server sent nothing parseable.
 */
export function formatModified(value: string | number, labels: DayLabels): string {
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

  if (date.getTime() >= startOfToday) return `${labels.today} · ${time}`;
  if (date.getTime() >= startOfToday - 24 * 60 * 60 * 1000) return labels.yesterday;
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${String(date.getFullYear()).slice(2)}`;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** `os.stat().st_mode` → `0644`-style octal permission bits (real, from `file_info`). */
export function formatPermissions(stMode: number): string {
  if (!Number.isFinite(stMode) || stMode <= 0) return '';
  return (Math.trunc(stMode) & 0o7777).toString(8).padStart(4, '0');
}

/**
 * The agent's `FileBrowser.ALLOWED_EXTENSIONS` types → the app's semantic icon
 * set (`@/ui/Icon`). Unknown kinds fall back to the generic file glyph.
 */
export function iconForEntry(entry: Pick<WorkDirEntry, 'is_dir' | 'type'>): IconName {
  if (entry.is_dir) return 'folder';
  return iconForType(entry.type);
}

export function iconForType(type: WorkDirEntryType): IconName {
  switch (type) {
    case 'code':
      return 'terminal';
    case 'document':
      return 'align';
    case 'image':
      return 'palette';
    default:
      return 'data';
  }
}

/** Real row subtitle: `<size> · <modified>` for files, `<modified>` for folders. */
export function entrySubtitle(entry: WorkDirEntry, labels: DayLabels): string {
  const modified = formatModified(entry.modified, labels);
  if (entry.is_dir) return modified;
  return [formatBytes(entry.size), modified].filter((part) => part !== '').join(' · ');
}
