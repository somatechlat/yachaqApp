import { create } from 'zustand';

import { localTimeZone, pollSnapshot } from '@/api/chat';
import type { ApiFailure } from '@/api/errors';
import { useLocaleStore } from '@/i18n';
import { translate, type MessageKey } from '@/i18n/messages';
import {
  MEMORY_SEARCH_LIMIT,
  bulkDeleteMemoryRecords,
  createMemoryRecord,
  deleteMemoryRecord,
  fetchCurrentMemorySubdir,
  fetchMemorySubdirs,
  searchMemoryRecords,
  updateMemoryRecord,
  type MemoryRecord,
  type MemorySearchSnapshot,
} from '@/api/memory';
import { useChatStore } from '@/state/chat-store';

/** Localized UI text in a plain module (the `modelsErrorText` precedent). */
function tr(key: MessageKey): string {
  return translate(useLocaleStore.getState().locale, key);
}

/**
 * Memory-manager state — backed entirely by the paired agent's live
 * `_memory` plugin. Nothing is invented: rows, counts and scopes are exactly
 * what `memory_dashboard` reports, and every mutation's visible result is the
 * agent's own answer (its echoed row / its own message) followed by a re-read
 * of the agent's state. Loading, error and empty states are honest — there are
 * no sample memories or fabricated counts anywhere.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Which write action is currently in flight (for button spinners). */
export type BusyAction = 'save' | 'delete' | 'bulk_delete' | null;

/** A write failure plus the Spanish context line the view shows above it. */
export interface ActionFailure {
  failure: ApiFailure;
  /** Localized "what failed" line (view copy, not server text). */
  label: string;
}

interface MemoryState {
  /** Real memory scopes (`get_memory_subdirs`), e.g. `default`, project scopes. */
  subdirs: string[];
  /** The scope whose memories are listed (the context's real current scope). */
  activeSubdir: string;
  /** The real agent context id the scope resolution is made against. */
  contextId: string | null;
  /** Real `memory_dashboard { action: 'search' }` result (rows + server counts). */
  snapshot: MemorySearchSnapshot | null;
  /** The query the agent last searched for. */
  searchQuery: string;
  status: LoadStatus;
  /** Load/search failure (localize via `localizeApiFailure` at the view). */
  failure: ApiFailure | null;
  /** True while a search is in flight (the query may have moved on meanwhile). */
  searching: boolean;
  busyAction: BusyAction;
  /** Write failure with its Spanish context line. */
  actionFailure: ActionFailure | null;
  /** Real server message (or a local confirmation) after a successful write. */
  actionMessage: string | null;
  /** Real server message behind `actionMessage`, kept as a small secondary line. */
  actionDetail: string | null;

  /** Load the real memory state (guarded; one load at a time). */
  load: () => Promise<void>;
  /** Re-fetch everything, ignoring the `ready` guard (pull-to-refresh / retry). */
  reload: () => Promise<void>;
  /** Run a real `memory_dashboard` search for the given query. */
  search: (query: string) => Promise<void>;
  /** Switch the memory scope and re-search it. */
  selectSubdir: (subdir: string) => Promise<void>;
  /** `update` upsert with a fresh id — creates a memory on the agent. */
  createMemory: (content: string) => Promise<boolean>;
  /** `update` upsert under the row's own id — edits a memory on the agent. */
  saveMemory: (memory: MemoryRecord, content: string) => Promise<boolean>;
  /** `delete` — remove one memory by its real id. */
  deleteMemory: (memoryId: string) => Promise<boolean>;
  /** `bulk_delete` — remove many memories by their real ids. */
  bulkDelete: (memoryIds: string[]) => Promise<boolean>;
  /** Surface a local (client-side) write failure honestly. */
  failAction: (failure: ApiFailure, label: string) => void;
  clearActionFeedback: () => void;
}

/**
 * Resolve a real agent context id: the active chat context first, otherwise
 * one the agent reports. `/api/poll` is a read — no context is ever created.
 */
async function resolveContextId(): Promise<string | null> {
  const chat = useChatStore.getState();
  if (chat.contextId !== null && chat.contextId !== '') return chat.contextId;
  const result = await pollSnapshot({
    context: null,
    logFrom: 0,
    timezone: localTimeZone(),
  });
  if (result.ok) {
    if (result.value.context !== '') return result.value.context;
    const contexts = result.value.contexts ?? [];
    if (contexts.length > 0) return contexts[0].id;
  }
  return null;
}

interface LoadOutcome {
  subdirs: string[];
  activeSubdir: string;
  contextId: string | null;
  snapshot: MemorySearchSnapshot | null;
  /** Core (search) failure — auxiliary failures degrade instead of failing. */
  failure: ApiFailure | null;
}

async function loadAll(previous: {
  activeSubdir: string;
  searchQuery: string;
}): Promise<LoadOutcome> {
  const contextId = await resolveContextId();

  const subdirsResult = await fetchMemorySubdirs();
  const subdirs = subdirsResult.ok ? subdirsResult.value : [];

  // The scope shown is the context's real current scope; a scope the user
  // picked by hand is kept while the agent still reports it.
  const currentResult = await fetchCurrentMemorySubdir(contextId ?? '');
  const currentSubdir =
    currentResult.ok && currentResult.value !== '' ? currentResult.value : 'default';
  const activeSubdir =
    previous.activeSubdir !== '' &&
    (subdirs.length === 0 || subdirs.includes(previous.activeSubdir))
      ? previous.activeSubdir
      : currentSubdir;

  const searchResult = await searchMemoryRecords({
    memorySubdir: activeSubdir,
    query: previous.searchQuery,
    limit: MEMORY_SEARCH_LIMIT,
  });
  if (!searchResult.ok) {
    return {
      subdirs,
      activeSubdir,
      contextId,
      snapshot: null,
      failure: searchResult.failure,
    };
  }

  return {
    subdirs,
    activeSubdir,
    contextId,
    snapshot: searchResult.value,
    failure: null,
  };
}

export const useMemoryStore = create<MemoryState>((set, get) => {
  /** Re-read the agent's state. `quiet` skips the full-screen loading flash. */
  const refresh = async (quiet: boolean): Promise<void> => {
    if (!quiet) set({ status: 'loading', failure: null, searching: false });
    const outcome = await loadAll(get());
    if (outcome.failure !== null) {
      // A quiet refresh keeps the current (real) view instead of blanking it.
      if (quiet) return;
      set({
        status: 'error',
        failure: outcome.failure,
        snapshot: null,
        searching: false,
        subdirs: outcome.subdirs,
        activeSubdir: outcome.activeSubdir,
        contextId: outcome.contextId,
      });
      return;
    }
    set({
      status: 'ready',
      failure: null,
      searching: false,
      subdirs: outcome.subdirs,
      activeSubdir: outcome.activeSubdir,
      contextId: outcome.contextId,
      snapshot: outcome.snapshot,
    });
  };

  return {
    subdirs: [],
    activeSubdir: '',
    contextId: null,
    snapshot: null,
    searchQuery: '',
    status: 'idle',
    failure: null,
    searching: false,
    busyAction: null,
    actionFailure: null,
    actionMessage: null,
    actionDetail: null,

    load: async () => {
      if (get().status === 'loading' || get().status === 'ready') return;
      await refresh(false);
    },

    reload: async () => {
      await refresh(false);
    },

    search: async (query) => {
      set({ searchQuery: query, searching: true });
      const result = await searchMemoryRecords({
        memorySubdir: get().activeSubdir,
        query,
        limit: MEMORY_SEARCH_LIMIT,
      });
      // A slower earlier query must never overwrite a newer one's results.
      if (get().searchQuery !== query) return;
      if (result.ok) {
        set({ snapshot: result.value, searching: false, status: 'ready', failure: null });
      } else {
        set({
          searching: false,
          status: 'error',
          failure: result.failure,
          snapshot: null,
        });
      }
    },

    selectSubdir: async (subdir) => {
      if (subdir === '' || subdir === get().activeSubdir) return;
      set({ activeSubdir: subdir });
      await get().search(get().searchQuery);
    },

    createMemory: async (content) => {
      if (get().busyAction !== null) return false;
      const text = content.trim();
      if (text === '') return false;
      set({ busyAction: 'save', actionFailure: null, actionMessage: null, actionDetail: null });
      const result = await createMemoryRecord({
        memorySubdir: get().activeSubdir,
        content: text,
      });
      if (!result.ok) {
        set({
          busyAction: null,
          actionFailure: { failure: result.failure, label: tr('memory.action.created_error') },
        });
        return false;
      }
      set({ busyAction: null, actionMessage: tr('memory.action.created') });
      await refresh(true);
      return true;
    },

    saveMemory: async (memory, content) => {
      if (get().busyAction !== null) return false;
      const text = content.trim();
      if (text === '') return false;
      // Nothing changed — close the editor without a pointless write.
      if (text === memory.content) return true;
      set({ busyAction: 'save', actionFailure: null, actionMessage: null, actionDetail: null });
      const result = await updateMemoryRecord({
        memorySubdir: get().activeSubdir,
        memory,
        content: text,
      });
      if (!result.ok) {
        set({
          busyAction: null,
          actionFailure: { failure: result.failure, label: tr('memory.action.save_error') },
        });
        return false;
      }
      set({ busyAction: null, actionMessage: tr('memory.action.updated') });
      await refresh(true);
      return true;
    },

    deleteMemory: async (memoryId) => {
      if (get().busyAction !== null) return false;
      set({ busyAction: 'delete', actionFailure: null, actionMessage: null, actionDetail: null });
      const result = await deleteMemoryRecord(get().activeSubdir, memoryId);
      if (!result.ok) {
        set({
          busyAction: null,
          actionFailure: { failure: result.failure, label: tr('memory.action.delete_error') },
        });
        return false;
      }
      // Human headline; the agent's own message (it names the deleted id) is
      // kept verbatim as the small secondary detail — real data, never a label.
      set({
        busyAction: null,
        actionMessage: tr('memory.action.deleted'),
        actionDetail: result.value,
      });
      await refresh(true);
      return true;
    },

    bulkDelete: async (memoryIds) => {
      if (get().busyAction !== null || memoryIds.length === 0) return false;
      set({ busyAction: 'bulk_delete', actionFailure: null, actionMessage: null, actionDetail: null });
      const result = await bulkDeleteMemoryRecords(get().activeSubdir, memoryIds);
      if (!result.ok) {
        set({
          busyAction: null,
          actionFailure: {
            failure: result.failure,
            label: tr('memory.action.bulk_delete_error'),
          },
        });
        return false;
      }
      // Human headline; the agent's own message (it carries the real deleted /
      // failed counts) is kept verbatim as the small secondary detail.
      set({
        busyAction: null,
        actionMessage: tr('memory.action.bulk_deleted'),
        actionDetail: result.value,
      });
      await refresh(true);
      return true;
    },

    failAction: (failure, label) => {
      set({ busyAction: null, actionFailure: { failure, label }, actionMessage: null, actionDetail: null });
    },

    clearActionFeedback: () => {
      set({ actionFailure: null, actionMessage: null, actionDetail: null });
    },
  };
});
