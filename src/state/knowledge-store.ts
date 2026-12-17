import { create } from 'zustand';

import { localTimeZone, pollSnapshot } from '@/api/chat';
import { apiFailure, type ApiFailure } from '@/api/errors';
import {
  SEARCH_RESULT_LIMIT,
  fetchCurrentMemorySubdir,
  fetchKnowledgePath,
  fetchMemorySubdirs,
  importKnowledgeFiles,
  reindexKnowledge,
  searchMemories,
  type ImportFileInput,
  type MemorySearchSnapshot,
} from '@/api/knowledge';
import { useLocaleStore } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useChatStore } from '@/state/chat-store';

/**
 * Knowledge screen state — backed entirely by the paired agent's live
 * `_memory` plugin. Nothing is invented: collection rows, counts, the
 * knowledge path and action results are exactly what the agent reports via
 * `memory_dashboard`, `knowledge_path_get`, `knowledge_reindex` and
 * `import_knowledge`. Loading, error and empty states are honest — there are
 * no sample collections or fabricated counts anywhere.
 *
 * The `ctxid` used by `knowledge_path_get` / `knowledge_reindex` /
 * `import_knowledge` is always a **real** agent context id: the active chat
 * context, or one the agent itself reports through `/api/poll`. Fabricated ids
 * are never sent — the agent would create a brand-new context (and knowledge
 * folder) for an unknown id.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Which write action is currently in flight (for button spinners). */
export type BusyAction = 'import' | 'reindex' | null;

interface KnowledgeState {
  /** Real memory scopes (`get_memory_subdirs`), e.g. `default`, project scopes. */
  subdirs: string[];
  /** The scope whose knowledge is listed (the context's real current scope). */
  activeSubdir: string;
  /** Real `memory_dashboard { action: 'search' }` result (rows + server counts). */
  snapshot: MemorySearchSnapshot | null;
  /** Real knowledge folder path (`knowledge_path_get`), or `null` when unknown. */
  knowledgePath: string | null;
  /** Why the path is unknown — `null` while there is simply no agent context. */
  pathFailure: ApiFailure | null;
  /** The real agent context id the knowledge calls are made against. */
  contextId: string | null;
  /** The query the agent last searched for. */
  searchQuery: string;
  status: LoadStatus;
  /** Load/search failure (localize via `localizeApiFailure` at the view). */
  failure: ApiFailure | null;
  /** True while a search is in flight (the query may have moved on meanwhile). */
  searching: boolean;
  busyAction: BusyAction;
  /** Import / re-index failure. */
  actionFailure: ApiFailure | null;
  /** Real server message after a successful import / re-index. */
  actionMessage: string | null;
  /** Real server message behind `actionMessage`, kept as a small secondary line. */
  actionDetail: string | null;

  /** Load the real knowledge state (guarded; one load at a time). */
  load: () => Promise<void>;
  /** Re-fetch everything, ignoring the `ready` guard (pull-to-refresh / retry). */
  reload: () => Promise<void>;
  /** Run a real `memory_dashboard` search for the given query. */
  search: (query: string) => Promise<void>;
  /** Switch the memory scope and re-search it. */
  selectSubdir: (subdir: string) => Promise<void>;
  /** `knowledge_reindex` — re-import the knowledge folder on the agent. */
  reindex: () => Promise<void>;
  /** `import_knowledge` — upload real files into the agent's knowledge folder. */
  importFiles: (files: ImportFileInput[]) => Promise<void>;
  /** Surface a local (client-side) action failure honestly. */
  failAction: (failure: ApiFailure) => void;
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
  knowledgePath: string | null;
  pathFailure: ApiFailure | null;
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

  const searchResult = await searchMemories({
    memorySubdir: activeSubdir,
    query: previous.searchQuery,
    limit: SEARCH_RESULT_LIMIT,
  });
  if (!searchResult.ok) {
    return {
      subdirs,
      activeSubdir,
      contextId,
      snapshot: null,
      knowledgePath: null,
      pathFailure: null,
      failure: searchResult.failure,
    };
  }

  let knowledgePath: string | null = null;
  let pathFailure: ApiFailure | null = null;
  if (contextId !== null) {
    const pathResult = await fetchKnowledgePath(contextId);
    if (pathResult.ok) {
      knowledgePath = pathResult.value;
    } else {
      pathFailure = pathResult.failure;
    }
  }

  return {
    subdirs,
    activeSubdir,
    contextId,
    snapshot: searchResult.value,
    knowledgePath,
    pathFailure,
    failure: null,
  };
}

export const useKnowledgeStore = create<KnowledgeState>((set, get) => {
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
        knowledgePath: outcome.knowledgePath,
        pathFailure: outcome.pathFailure,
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
      knowledgePath: outcome.knowledgePath,
      pathFailure: outcome.pathFailure,
    });
  };

  return {
    subdirs: [],
    activeSubdir: '',
    snapshot: null,
    knowledgePath: null,
    pathFailure: null,
    contextId: null,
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
      const result = await searchMemories({
        memorySubdir: get().activeSubdir,
        query,
        limit: SEARCH_RESULT_LIMIT,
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

    reindex: async () => {
      if (get().busyAction !== null) return;
      set({ busyAction: 'reindex', actionFailure: null, actionMessage: null, actionDetail: null });
      const contextId = await resolveContextId();
      if (contextId === null) {
        set({
          busyAction: null,
          actionFailure: apiFailure(
            'bad_request',
            'No hay una conversación activa del agente contra la que re-indexar el conocimiento',
          ),
        });
        return;
      }
      const result = await reindexKnowledge(contextId);
      if (!result.ok) {
        set({ busyAction: null, actionFailure: result.failure });
        return;
      }
      // Human headline; the agent's own message is kept verbatim as the small
      // secondary detail under it.
      set({
        busyAction: null,
        actionMessage: translate(useLocaleStore.getState().locale, 'knowledge.action.reindexed'),
        actionDetail: result.value.message,
        contextId,
      });
      await refresh(true);
    },

    importFiles: async (files) => {
      if (get().busyAction !== null) return;
      set({ busyAction: 'import', actionFailure: null, actionMessage: null, actionDetail: null });
      const contextId = await resolveContextId();
      if (contextId === null) {
        set({
          busyAction: null,
          actionFailure: apiFailure(
            'bad_request',
            'No hay una conversación activa del agente en la que importar el conocimiento',
          ),
        });
        return;
      }
      const result = await importKnowledgeFiles(contextId, files);
      if (!result.ok) {
        set({ busyAction: null, actionFailure: result.failure });
        return;
      }
      // The server reports the real message and the file names it saved
      // (`filenames` is truncated to five by the handler — all files are saved).
      const saved = result.value.filenames;
      const message =
        saved.length > 0 ? `${result.value.message} · ${saved.join(', ')}` : result.value.message;
      // Human headline; the agent's own message + the real saved file names are
      // kept verbatim as the small secondary detail under it.
      set({
        busyAction: null,
        actionMessage: translate(useLocaleStore.getState().locale, 'knowledge.action.imported'),
        actionDetail: message,
        contextId,
      });
      await refresh(true);
    },

    failAction: (failure) => {
      set({ busyAction: null, actionFailure: failure, actionMessage: null, actionDetail: null });
    },

    clearActionFeedback: () => {
      set({ actionFailure: null, actionMessage: null, actionDetail: null });
    },
  };
});
