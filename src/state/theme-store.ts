import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'yachaq.theme_preference';

interface ThemePreferenceState {
  /** Manual override; `system` follows the OS colour scheme. */
  preference: ThemePreference;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setPreference: (preference: ThemePreference) => Promise<void>;
}

export const useThemePreferenceStore = create<ThemePreferenceState>((set, get) => ({
  preference: 'system',
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const stored = await getSecureItem(STORAGE_KEY);
    const preference =
      stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
    set({ preference, hydrated: true });
  },
  setPreference: async (preference) => {
    set({ preference });
    await setSecureItem(STORAGE_KEY, preference);
    // Never leave a stale value behind if persistence ever fails.
    if ((await getSecureItem(STORAGE_KEY)) !== preference) {
      await deleteSecureItem(STORAGE_KEY);
    }
  },
}));
