import { create } from 'zustand';

import {
  fetchAgentEditorState,
  fetchAgentPrompts,
  resolveAgentProfileId,
  saveAgentPatch,
  setProfileModelPreset,
  MASTER_PROMPT_FILE,
  type AgentEditorState,
  type ToolPolicyPatch,
} from '@/api/agent-config';
import { fetchModelConfig, type ModelConfigSnapshot } from '@/api/model-config';
import { describeApiFailure, type ApiFailure } from '@/api/errors';

/**
 * Agent configuration state — backed entirely by the paired agent's real
 * `_agent_editor` + `_model_config` plugin APIs. The system prompt, tool policy
 * and model preset shown here are the agent's own persisted profile values;
 * there is no device-local copy and no mock data. Every save writes through the
 * same endpoints the web "Agente" editor uses, and screens render real values or
 * an honest loading/error/empty state.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';
export type SavePhase = 'idle' | 'saving' | 'saved' | 'error';

export interface SectionSave {
  phase: SavePhase;
  failure: ApiFailure | null;
}

const IDLE_SAVE: SectionSave = { phase: 'idle', failure: null };

interface AgentConfigState {
  /** The connected agent's real profile id (server `settings.agent_profile`). */
  profileId: string | null;
  /** Real editor state (`agent_editor { action: 'load' }`); `null` until loaded. */
  editor: AgentEditorState | null;
  /** Real model configuration (`model_config_get`) for the same profile. */
  model: ModelConfigSnapshot | null;
  status: LoadStatus;
  failure: ApiFailure | null;
  /** The model section can fail independently of the editor state. */
  modelFailure: ApiFailure | null;
  promptSave: SectionSave;
  toolSave: SectionSave;
  modelSave: SectionSave;

  load: () => Promise<void>;
  reload: () => Promise<void>;
  retryModel: () => Promise<void>;
  /** Save the master prompt text through `patch.prompts.set`. */
  savePrompt: (text: string) => Promise<boolean>;
  /** Drop the profile's prompt override (`patch.prompts.reset`). */
  resetPrompt: () => Promise<boolean>;
  /** Save the real tool policy (`patch.tool_policy`). */
  saveToolPolicy: (patch: ToolPolicyPatch) => Promise<boolean>;
  /** Point the profile at a model preset via `model_config_set`. */
  selectModelPreset: (name: string) => Promise<boolean>;
  dismissSave: (section: 'prompt' | 'tool' | 'model') => void;
}

function logFailure(failure: ApiFailure): void {
  console.warn(`[agent-config] ${describeApiFailure(failure)}`);
}

export const useAgentConfigStore = create<AgentConfigState>((set, get) => {
  async function refreshModel(profileId: string): Promise<void> {
    const res = await fetchModelConfig({ agentProfile: profileId });
    if (res.ok) {
      set({ model: res.value, modelFailure: null });
    } else {
      logFailure(res.failure);
      set({ model: null, modelFailure: res.failure });
    }
  }

  async function refreshEditor(profileId: string): Promise<void> {
    const res = await fetchAgentEditorState(profileId);
    if (!res.ok) throw res.failure;
    set({ editor: res.value });
  }

  return {
    profileId: null,
    editor: null,
    model: null,
    status: 'idle',
    failure: null,
    modelFailure: null,
    promptSave: IDLE_SAVE,
    toolSave: IDLE_SAVE,
    modelSave: IDLE_SAVE,

    load: async () => {
      const { status } = get();
      if (status === 'loading' || status === 'ready') return;
      await get().reload();
    },

    reload: async () => {
      set({
        status: 'loading',
        failure: null,
        modelFailure: null,
        promptSave: IDLE_SAVE,
        toolSave: IDLE_SAVE,
        modelSave: IDLE_SAVE,
      });

      const resolved = await resolveAgentProfileId();
      if (!resolved.ok) {
        logFailure(resolved.failure);
        set({ status: 'error', failure: resolved.failure, editor: null, model: null });
        return;
      }
      const profileId = resolved.value;

      const editor = await fetchAgentEditorState(profileId);
      if (!editor.ok) {
        logFailure(editor.failure);
        set({
          profileId,
          status: 'error',
          failure: editor.failure,
          editor: null,
          model: null,
        });
        return;
      }

      set({ profileId, editor: editor.value, status: 'ready', failure: null });
      await refreshModel(profileId);
    },

    retryModel: async () => {
      const { profileId, modelSave } = get();
      if (profileId === null || modelSave.phase === 'saving') return;
      await refreshModel(profileId);
    },

    savePrompt: async (text) => {
      const { profileId, promptSave } = get();
      if (profileId === null || promptSave.phase === 'saving') return false;
      set({ promptSave: { phase: 'saving', failure: null } });

      const res = await saveAgentPatch(profileId, {
        prompts: { set: { [MASTER_PROMPT_FILE]: text }, reset: [] },
      });
      if (!res.ok) {
        logFailure(res.failure);
        set({ promptSave: { phase: 'error', failure: res.failure } });
        return false;
      }

      const prompts = await fetchAgentPrompts(profileId);
      if (prompts.ok) {
        const editor = get().editor;
        if (editor !== null) {
          set({ editor: { ...editor, prompts: prompts.value } });
        }
      }
      set({ promptSave: { phase: 'saved', failure: null } });
      return true;
    },

    resetPrompt: async () => {
      const { profileId, promptSave } = get();
      if (profileId === null || promptSave.phase === 'saving') return false;
      set({ promptSave: { phase: 'saving', failure: null } });

      const res = await saveAgentPatch(profileId, {
        prompts: { set: {}, reset: [MASTER_PROMPT_FILE] },
      });
      if (!res.ok) {
        logFailure(res.failure);
        set({ promptSave: { phase: 'error', failure: res.failure } });
        return false;
      }

      const prompts = await fetchAgentPrompts(profileId);
      if (prompts.ok) {
        const editor = get().editor;
        if (editor !== null) {
          set({ editor: { ...editor, prompts: prompts.value } });
        }
      }
      set({ promptSave: { phase: 'saved', failure: null } });
      return true;
    },

    saveToolPolicy: async (patch) => {
      const { profileId, toolSave } = get();
      if (profileId === null || toolSave.phase === 'saving') return false;
      set({ toolSave: { phase: 'saving', failure: null } });

      const res = await saveAgentPatch(profileId, { toolPolicy: patch });
      if (!res.ok) {
        logFailure(res.failure);
        set({ toolSave: { phase: 'error', failure: res.failure } });
        return false;
      }

      // The save receipt carries only touched paths; re-read the real editor
      // state so the effective policy and catalog shown stay truthful.
      try {
        await refreshEditor(profileId);
      } catch (failure) {
        const apiFailure = failure as ApiFailure;
        logFailure(apiFailure);
        set({ toolSave: { phase: 'error', failure: apiFailure } });
        return false;
      }
      set({ toolSave: { phase: 'saved', failure: null } });
      return true;
    },

    selectModelPreset: async (name) => {
      const { profileId, modelSave } = get();
      if (profileId === null || modelSave.phase === 'saving') return false;
      set({ modelSave: { phase: 'saving', failure: null } });

      const res = await setProfileModelPreset(profileId, name);
      if (!res.ok) {
        logFailure(res.failure);
        set({ modelSave: { phase: 'error', failure: res.failure } });
        return false;
      }

      await refreshModel(profileId);
      set({ modelSave: { phase: 'saved', failure: null } });
      return true;
    },

    dismissSave: (section) => {
      if (section === 'prompt') set({ promptSave: IDLE_SAVE });
      else if (section === 'tool') set({ toolSave: IDLE_SAVE });
      else set({ modelSave: IDLE_SAVE });
    },
  };
});
