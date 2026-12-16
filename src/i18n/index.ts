import { useCallback } from 'react';
import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';
import { translate, type Locale, type MessageKey, type Translate } from './messages';

const STORAGE_KEY = 'yachaq.locale';

interface LocaleState {
  /** Spanish (Ecuador) first, English second (BRANDING.md, "Voice"). */
  locale: Locale;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setLocale: (locale: Locale) => Promise<void>;
}

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: 'es',
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const stored = await getSecureItem(STORAGE_KEY);
    set({ locale: stored === 'en' ? 'en' : 'es', hydrated: true });
  },
  setLocale: async (locale) => {
    set({ locale });
    await setSecureItem(STORAGE_KEY, locale);
    if ((await getSecureItem(STORAGE_KEY)) !== locale) {
      await deleteSecureItem(STORAGE_KEY);
    }
  },
}));

/** Localized message hook — the single translation entry point for components. */
export function useT(): Translate {
  const locale = useLocaleStore((state) => state.locale);
  return useCallback((key: MessageKey) => translate(locale, key), [locale]);
}
