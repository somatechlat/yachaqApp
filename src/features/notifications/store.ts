import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';

/**
 * Local inbox state for the Notifications screen: the ids of the real server
 * banners (`POST /api/banners`) the user has dismissed. Dismissal is a local
 * UI decision (mirroring the web UI's welcome-strip dismissal), so it is
 * persisted on-device like every other preference — never invented server
 * state. Banner contents themselves always come from the agent.
 */

const STORAGE_KEY = 'yachaq.dismissed_banners';

interface BannersState {
  /** Real banner ids the user dismissed on this device. */
  dismissedIds: string[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
}

function parseIds(stored: string | null): string[] {
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string' && value !== '');
  } catch {
    return [];
  }
}

export const useDismissedBannersStore = create<BannersState>((set, get) => ({
  dismissedIds: [],
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    set({ dismissedIds: parseIds(await getSecureItem(STORAGE_KEY)), hydrated: true });
  },
  dismiss: async (id) => {
    if (id === '' || get().dismissedIds.includes(id)) return;
    const dismissedIds = [...get().dismissedIds, id];
    set({ dismissedIds });
    await setSecureItem(STORAGE_KEY, JSON.stringify(dismissedIds));
    if ((await getSecureItem(STORAGE_KEY)) === null) {
      await deleteSecureItem(STORAGE_KEY);
    }
  },
}));
