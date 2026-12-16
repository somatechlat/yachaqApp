import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';

/**
 * Model configuration & provider API keys (mockup:
 * Yachaq-App-Design/settings-models.html).
 *
 * SECURITY (design doc §"Secrets", SECRETS.md): an API key is written to secure
 * hardware storage exactly once and never read back for display. The store keeps
 * only non-secret metadata — a masked hint (last 4), a `keyPresent` flag, and
 * the model/config values. `getSecureItem` is used solely to confirm presence
 * when hydrating; the plaintext is never surfaced to the UI or the log.
 */

export type ProviderId = 'openai' | 'anthropic' | 'openrouter';

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  /** Non-secret display hint: "sk-········4f2a" — derived at write time. */
  hint: string | null;
  keyPresent: boolean;
}

export interface ModelConfig {
  provider: ProviderId;
  model: string;
  temperature: number;
  contextWindow: string;
  tools: number;
}

interface ModelsState {
  /** Active chat/agent model configuration. */
  config: ModelConfig;
  providers: ProviderMeta[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /** Write-only: stores the secret in hardware, records a masked hint. */
  setKey: (id: ProviderId, secret: string) => Promise<void>;
  removeKey: (id: ProviderId) => Promise<void>;
  setConfig: (delta: Partial<ModelConfig>) => void;
}

const PROVIDERS: ProviderMeta[] = [
  { id: 'openai', label: 'OpenAI', hint: null, keyPresent: false },
  { id: 'anthropic', label: 'Anthropic', hint: null, keyPresent: false },
  { id: 'openrouter', label: 'OpenRouter', hint: null, keyPresent: false },
];

const metaKey = (id: ProviderId) => `yachaq.key_meta.${id}`;
const secretKey = (id: ProviderId) => `yachaq.secret.${id}`;

/** Masked hint like "sk-········4f2a" — never reveals the secret body. */
function maskHint(secret: string): string {
  const last4 = secret.slice(-4);
  const prefix = secret.slice(0, 3);
  return `${prefix}${'·'.repeat(8)}${last4}`;
}

export const useModelsStore = create<ModelsState>((set, get) => ({
  config: {
    provider: 'openai',
    model: 'gpt-5',
    temperature: 0.2,
    contextWindow: '128k',
    tools: 4,
  },
  providers: PROVIDERS,
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const providers = await Promise.all(
      PROVIDERS.map(async (provider): Promise<ProviderMeta> => {
        const rawMeta = await getSecureItem(metaKey(provider.id));
        const present = (await getSecureItem(secretKey(provider.id))) !== null;
        let hint: string | null = null;
        try {
          hint = rawMeta ? ((JSON.parse(rawMeta) as { hint?: string }).hint ?? null) : null;
        } catch {
          hint = null;
        }
        return { ...provider, hint, keyPresent: present };
      }),
    );
    set({ providers, hydrated: true });
  },
  setKey: async (id, secret) => {
    await setSecureItem(secretKey(id), secret);
    const hint = maskHint(secret);
    await setSecureItem(metaKey(id), JSON.stringify({ hint }));
    set({
      providers: get().providers.map((provider) =>
        provider.id === id ? { ...provider, hint, keyPresent: true } : provider,
      ),
    });
  },
  removeKey: async (id) => {
    await deleteSecureItem(secretKey(id));
    await deleteSecureItem(metaKey(id));
    set({
      providers: get().providers.map((provider) =>
        provider.id === id ? { ...provider, hint: null, keyPresent: false } : provider,
      ),
    });
  },
  setConfig: (delta) => set({ config: { ...get().config, ...delta } }),
}));
