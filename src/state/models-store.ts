import { create } from 'zustand';

import {
  fetchApiKeys,
  fetchModelConfig,
  selectModelPreset,
  setProviderApiKey,
  type ModelConfigSnapshot,
} from '@/api/model-config';
import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useLocaleStore } from '@/i18n';

/**
 * Model configuration state — backed entirely by the paired agent's live
 * `_model_config` plugin. There is **no** hardcoded model list here: the active
 * model, presets, and provider key status all come from
 * `POST /api/plugins/_model_config/*`. Screens must render these real values or
 * an honest empty/error state.
 *
 * SECURITY: provider API keys are never held or displayed by the app. The agent
 * reports only a boolean "has key" per provider; setting a key writes it to the
 * agent's `.env` and the app forgets the plaintext immediately.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ModelsState {
  /** Real model configuration from the agent; `null` until loaded. */
  snapshot: ModelConfigSnapshot | null;
  status: LoadStatus;
  /** Real time (ms) the last successful load landed — for "Actualizado hace …". */
  loadedAt: number | null;
  /** Localized-ready failure (localize via `describeApiFailure` at the view). */
  failure: ApiFailure | null;
  /** True while a select/save action is in flight (for button spinners). */
  busy: boolean;

  /** Load the real configuration (and provider key status) from the agent. */
  load: () => Promise<void>;
  /** Re-fetch, ignoring the `ready` guard (used by pull-to-refresh / retry). */
  reload: () => Promise<void>;
  /** Select a preset on the agent, then refresh. */
  selectPreset: (name: string) => Promise<void>;
  /** Write a provider API key to the agent, then refresh key status. */
  setKey: (provider: string, secret: string) => Promise<void>;
}

async function loadSnapshot(): Promise<
  { snapshot: ModelConfigSnapshot } | { failure: ApiFailure }
> {
  const config = await fetchModelConfig();
  if (!config.ok) return { failure: config.failure };

  // Merge the authoritative per-provider key status from `api_keys`, which is
  // the surface the web UI reads. If it fails we still show config (keys fall
  // back to `config.apiKeyStatus`), so the screen degrades gracefully.
  const keys = await fetchApiKeys();
  const snapshot: ModelConfigSnapshot = {
    ...config.value,
    apiKeyStatus: keys.ok ? { ...config.value.apiKeyStatus, ...keys.value.hasKey } : config.value.apiKeyStatus,
    chatProviders:
      config.value.chatProviders.length > 0
        ? config.value.chatProviders
        : keys.ok
          ? Object.entries(keys.value.labels).map(([value, label]) => ({ value, label }))
          : [],
  };
  return { snapshot };
}

export const useModelsStore = create<ModelsState>((set, get) => ({
  snapshot: null,
  status: 'idle',
  loadedAt: null,
  failure: null,
  busy: false,

  load: async () => {
    if (get().status === 'loading' || get().status === 'ready') return;
    await get().reload();
  },

  reload: async () => {
    set({ status: 'loading', failure: null });
    const result = await loadSnapshot();
    if ('snapshot' in result) {
      set({ snapshot: result.snapshot, status: 'ready', failure: null, loadedAt: Date.now() });
    } else {
      set({ snapshot: null, status: 'error', failure: result.failure });
    }
  },

  selectPreset: async (name) => {
    if (get().busy) return;
    set({ busy: true });
    const res = await selectModelPreset(name);
    if (!res.ok) {
      set({ busy: false, failure: res.failure });
      return;
    }
    await get().reload();
    set({ busy: false });
  },

  setKey: async (provider, secret) => {
    if (get().busy) return;
    set({ busy: true });
    const res = await setProviderApiKey(provider, secret);
    if (!res.ok) {
      set({ busy: false, failure: res.failure });
      return;
    }
    await get().reload();
    set({ busy: false });
  },
}));

/** Localized, human failure text for views — never the raw log detail. */
export function modelsErrorText(failure: ApiFailure | null, fallback: string): string {
  return failure ? localizeApiFailure(failure, useLocaleStore.getState().locale) : fallback;
}
