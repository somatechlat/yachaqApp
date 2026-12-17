import type { MessageKey } from '@/i18n/messages';
import type { IconName } from '@/ui';

/**
 * Human grouping of the real `scopes` the server issued at pairing
 * (`PairExchangeResponse.issued_scopes`), for the "Qué puede hacer este
 * dispositivo" cards (mock: design/yachaq-settings-ux.html frame 3).
 *
 * Known tokens map to friendly cards; anything the app has no name for is
 * rendered honestly as its raw token — never renamed or hidden.
 */

export interface ScopeGroup {
  /** The real server tokens behind this card, in server order. */
  tokens: string[];
  icon: IconName;
  /** Friendly title key; `null` when the app has no name for the token. */
  titleKey: MessageKey | null;
  /** One-line human meaning of exactly these tokens. */
  descKey: MessageKey;
}

/** Tokens the app understands today (`DEFAULT_SCOPES` in `@/api/types`). */
export function groupScopes(scopes: string[]): ScopeGroup[] {
  const seen = new Set<string>();
  const unique = scopes.filter((scope) => {
    if (scope === '' || seen.has(scope)) return false;
    seen.add(scope);
    return true;
  });

  const chat = unique.filter((scope) => scope === 'chat');
  const files = unique.filter((scope) => scope.startsWith('files:'));
  const notifications = unique.filter((scope) => scope === 'notifications');
  const known = new Set([...chat, ...files, ...notifications]);
  const unknown = unique.filter((scope) => !known.has(scope));

  const groups: ScopeGroup[] = [];
  if (chat.length > 0) {
    groups.push({
      tokens: chat,
      icon: 'chat',
      titleKey: 'device.scope.chat.title',
      descKey: 'device.scope.chat.desc',
    });
  }
  if (files.length > 0) {
    const canRead = files.includes('files:read');
    const canWrite = files.includes('files:write');
    groups.push({
      tokens: files,
      icon: 'files',
      titleKey: 'device.scope.files.title',
      descKey:
        canRead && canWrite
          ? 'device.scope.files.desc'
          : canRead
            ? 'device.scope.files.desc_read'
            : 'device.scope.files.desc_write',
    });
  }
  if (notifications.length > 0) {
    groups.push({
      tokens: notifications,
      icon: 'notifications',
      titleKey: 'device.scope.notifications.title',
      descKey: 'device.scope.notifications.desc',
    });
  }
  for (const token of unknown) {
    groups.push({
      tokens: [token],
      icon: 'key',
      titleKey: null,
      descKey: 'device.scope.unknown.desc',
    });
  }
  return groups;
}
