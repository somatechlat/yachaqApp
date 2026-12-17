import { apiRequest, type ApiResult } from './client';

/**
 * Notifications — real agent notifications (`helpers/notification.py`
 * `NotificationItem.output()`), served by `api/notifications_history.py`.
 *
 *  - `POST /api/notifications_history {}` → `{ notifications[], guid, count }`
 *  - `POST /api/notifications_mark_read { notification_ids[] | mark_all }` → `{ success }`
 *  - `POST /api/notifications_clear {}` → `{ success }`
 *
 * Wire shapes come from the handler source — never invented. `display_time` is
 * the only snake_case field and is mapped to `displayTime`.
 */

export type NotificationKind = 'info' | 'success' | 'warning' | 'error' | 'progress';

export interface AgentNotification {
  no: number;
  id: string;
  type: NotificationKind;
  priority: number;
  title: string;
  message: string;
  detail: string;
  timestamp: string;
  displayTime: number;
  read: boolean;
  group: string;
}

export interface NotificationsSnapshot {
  notifications: AgentNotification[];
  guid: string;
  count: number;
}

const KINDS: ReadonlySet<string> = new Set(['info', 'success', 'warning', 'error', 'progress']);

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseNotification(value: unknown): AgentNotification | null {
  if (value === null || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const type = str(raw.type);
  return {
    no: typeof raw.no === 'number' ? raw.no : 0,
    id: str(raw.id),
    type: (KINDS.has(type) ? type : 'info') as NotificationKind,
    priority: typeof raw.priority === 'number' ? raw.priority : 10,
    title: str(raw.title),
    message: str(raw.message),
    detail: str(raw.detail),
    timestamp: str(raw.timestamp),
    displayTime: typeof raw.display_time === 'number' ? raw.display_time : 3,
    read: raw.read === true,
    group: str(raw.group),
  };
}

function parseSnapshot(value: unknown): NotificationsSnapshot | null {
  if (value === null || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.notifications)) return null;
  const notifications: AgentNotification[] = [];
  for (const item of raw.notifications) {
    const parsed = parseNotification(item);
    if (parsed !== null) notifications.push(parsed);
  }
  return {
    notifications,
    guid: str(raw.guid),
    count: typeof raw.count === 'number' ? raw.count : notifications.length,
  };
}

/** Load the full notification history — `POST /api/notifications_history`. */
export function fetchNotifications(): Promise<ApiResult<NotificationsSnapshot>> {
  return apiRequest<NotificationsSnapshot>('POST', '/api/notifications_history', {
    body: {},
    parse: parseSnapshot,
  });
}

/**
 * Mark notifications read — `POST /api/notifications_mark_read`. Pass `ids` to
 * mark specific ones, or `all: true` to mark everything read.
 */
export function markNotificationsRead(
  ids: string[] | { all: true },
): Promise<ApiResult<{ success: boolean; markedCount: number }>> {
  const body = Array.isArray(ids)
    ? { notification_ids: ids, mark_all: false }
    : { notification_ids: [], mark_all: true };
  return apiRequest<{ success: boolean; markedCount: number }>(
    'POST',
    '/api/notifications_mark_read',
    {
      body,
      parse: (value) => {
        if (value === null || typeof value !== 'object') return null;
        const raw = value as Record<string, unknown>;
        return {
          success: raw.success === true,
          markedCount: typeof raw.marked_count === 'number' ? raw.marked_count : 0,
        };
      },
    },
  );
}

/** Clear all notifications — `POST /api/notifications_clear`. */
export function clearNotifications(): Promise<ApiResult<{ success: boolean }>> {
  return apiRequest<{ success: boolean }>('POST', '/api/notifications_clear', {
    body: {},
    parse: (value) => {
      if (value === null || typeof value !== 'object') return null;
      return { success: (value as Record<string, unknown>).success === true };
    },
  });
}
