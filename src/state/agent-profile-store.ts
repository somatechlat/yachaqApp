import { create } from 'zustand';

import { deleteSecureItem, getSecureItem, setSecureItem } from '@/auth/secure-storage';

/**
 * Agent profile configuration (mockup: Yachaq-App-Design/settings-agent.html).
 *
 * Non-secret, device-local preferences for the active agent profile: the
 * display name, the system-prompt body, and behaviour flags. The system prompt
 * is user-authored instructions (not a credential) and is stored under secure
 * storage like every other persisted setting, for consistency.
 */

export interface AgentProfile {
  name: string;
  systemPrompt: string;
  autoContinue: boolean;
  toolPolicy: 'strict' | 'scoped' | 'open';
  maxUnusable: number;
}

export const AGENT_PROFILE_DEFAULTS: AgentProfile = {
  name: 'agent0',
  systemPrompt:
    '## Identity\nYou are agent0, a precise engineering assistant.\n\n## Priorities\n1. Correctness\n2. Minimal diffs\n3. Clear reasoning',
  autoContinue: true,
  toolPolicy: 'scoped',
  maxUnusable: 3,
};

const STORAGE_KEY = 'yachaq.agent_profile';

interface AgentProfileState {
  profile: AgentProfile;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  update: (delta: Partial<AgentProfile>) => Promise<void>;
}

function sanitize(stored: string | null): AgentProfile {
  if (!stored) return AGENT_PROFILE_DEFAULTS;
  try {
    const parsed = JSON.parse(stored) as Partial<AgentProfile>;
    return { ...AGENT_PROFILE_DEFAULTS, ...parsed };
  } catch {
    return AGENT_PROFILE_DEFAULTS;
  }
}

export const useAgentProfileStore = create<AgentProfileState>((set, get) => ({
  profile: AGENT_PROFILE_DEFAULTS,
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    set({ profile: sanitize(await getSecureItem(STORAGE_KEY)), hydrated: true });
  },
  update: async (delta) => {
    const profile = { ...get().profile, ...delta };
    set({ profile });
    await setSecureItem(STORAGE_KEY, JSON.stringify(profile));
    if ((await getSecureItem(STORAGE_KEY)) === null) {
      await deleteSecureItem(STORAGE_KEY);
    }
  },
}));
