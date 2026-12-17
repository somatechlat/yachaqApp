import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';

/**
 * `ui_preferences` — the app half of the web ↔ app appearance sync (design doc
 * §"ui_preferences"). Field names match the server `ui_preferences` settings key
 * 1:1 so the value serializes straight into a merge delta via
 * `POST /api/ui_preferences_set` (which merges, never replaces).
 *
 * The store is the local source of truth for rendering; the network push is
 * driven by the API layer (connector refactor) whenever a value changes.
 */

export type ThemeSetting = 'dark' | 'light' | 'auto';
export type ChatWidth = 'min' | 'wide' | '2x' | 'full';
export type DetailLevel = 'no' | 'list' | 'step' | 'all';

/** Per-surface control visibility: mobile and desktop each have a switch. */
export interface ControlVisibility {
  projectSelector: { mobile: boolean; desktop: boolean };
  time: { mobile: boolean; desktop: boolean };
  connectionStatus: { mobile: boolean; desktop: boolean };
  contextWindow: { mobile: boolean; desktop: boolean };
  rightRail: { mobile: boolean; desktop: boolean };
}

export interface UiPreferences {
  theme: ThemeSetting;
  chatWidth: ChatWidth;
  /**
   * How much of the agent's work (thinking / tool steps) the chat shows.
   * `'no'` is the simple-mode default: only the human turn and the agent's
   * prose render — the work card is opt-in ("Mostrar trabajo del agente").
   */
  detail: DetailLevel;
  speech: boolean;
  utilityMessages: boolean;
  toolArguments: boolean;
  controlVisibility: ControlVisibility;
}

export const UI_PREFERENCES_DEFAULTS: UiPreferences = {
  theme: 'dark',
  chatWidth: 'wide',
  // Simple-mode default (Gemini/ChatGPT-style): the work card is hidden until
  // the user opts in. Setting `detail` to any other level reveals it.
  detail: 'no',
  speech: false,
  utilityMessages: false,
  toolArguments: true,
  controlVisibility: {
    projectSelector: { mobile: true, desktop: true },
    time: { mobile: false, desktop: true },
    connectionStatus: { mobile: true, desktop: true },
    contextWindow: { mobile: true, desktop: true },
    rightRail: { mobile: true, desktop: true },
  },
};

const STORAGE_KEY = 'yachaq.ui_preferences';

interface UiPreferencesState {
  preferences: UiPreferences;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /** Force a re-read from storage (the appbar's refresh control). */
  refresh: () => Promise<void>;
  /** Shallow-merge a partial update (matches the server's merge-delta semantics). */
  update: (delta: Partial<UiPreferences>) => Promise<void>;
  setControl: (
    key: keyof ControlVisibility,
    surface: 'mobile' | 'desktop',
    value: boolean,
  ) => Promise<void>;
}

function sanitize(stored: string | null): UiPreferences {
  if (!stored) return UI_PREFERENCES_DEFAULTS;
  try {
    const parsed = JSON.parse(stored) as Partial<UiPreferences>;
    return {
      ...UI_PREFERENCES_DEFAULTS,
      ...parsed,
      controlVisibility: {
        ...UI_PREFERENCES_DEFAULTS.controlVisibility,
        ...(parsed.controlVisibility ?? {}),
      },
    };
  } catch {
    return UI_PREFERENCES_DEFAULTS;
  }
}

async function persist(preferences: UiPreferences): Promise<void> {
  await setSecureItem(STORAGE_KEY, JSON.stringify(preferences));
  // Never leave a stale value behind if persistence ever fails.
  if ((await getSecureItem(STORAGE_KEY)) === null) {
    await deleteSecureItem(STORAGE_KEY);
  }
}

export const useUiPreferencesStore = create<UiPreferencesState>((set, get) => ({
  preferences: UI_PREFERENCES_DEFAULTS,
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const preferences = sanitize(await getSecureItem(STORAGE_KEY));
    set({ preferences, hydrated: true });
  },
  refresh: async () => {
    const preferences = sanitize(await getSecureItem(STORAGE_KEY));
    set({ preferences, hydrated: true });
  },
  update: async (delta) => {
    const preferences = { ...get().preferences, ...delta };
    set({ preferences });
    await persist(preferences);
  },
  setControl: async (key, surface, value) => {
    const current = get().preferences;
    const preferences: UiPreferences = {
      ...current,
      controlVisibility: {
        ...current.controlVisibility,
        [key]: { ...current.controlVisibility[key], [surface]: value },
      },
    };
    set({ preferences });
    await persist(preferences);
  },
}));
