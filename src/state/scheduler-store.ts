import { create } from 'zustand';

import {
  createSchedulerTask,
  deleteSchedulerTask,
  fetchSchedulerTasks,
  runSchedulerTask,
  updateSchedulerTask,
  type SchedulerTask,
  type SchedulerTaskCreateInput,
} from '@/api/scheduler';
import type { ApiFailure } from '@/api/errors';

/**
 * Scheduled-task state — backed entirely by the paired agent's `_scheduler`
 * plugin. There is **no** hardcoded task here: names, schedules and run times
 * come from `POST /api/plugins/_scheduler/scheduler_tasks_list` and friends.
 * Screens must render these real values or an honest loading/error/empty state.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface SchedulerState {
  /** Real tasks from the agent; `null` never — empty array means none exist. */
  tasks: SchedulerTask[];
  status: LoadStatus;
  /** Load failure (localized at the view). */
  failure: ApiFailure | null;
  /** Last action failure (run / create / pause / delete), localized at the view. */
  actionFailure: ApiFailure | null;
  /** Task id whose action is in flight (row-level spinner). */
  busyTaskId: string | null;
  /** True while a create is in flight. */
  creating: boolean;

  load: () => Promise<void>;
  /** Re-fetch, ignoring the `ready` guard (pull-to-refresh / retry). */
  reload: () => Promise<void>;
  /** Start one task now on the agent, then refresh. */
  runTask: (taskId: string) => Promise<void>;
  /** Enable (`true`) or pause (`false`) one task on the agent, then refresh. */
  setTaskEnabled: (taskId: string, enabled: boolean) => Promise<void>;
  /** Delete one task on the agent, then refresh. */
  removeTask: (taskId: string) => Promise<void>;
  /** Create a scheduled task on the agent; `true` when it was created. */
  createTask: (input: SchedulerTaskCreateInput) => Promise<boolean>;
  clearActionFailure: () => void;
}

export const useSchedulerStore = create<SchedulerState>((set, get) => ({
  tasks: [],
  status: 'idle',
  failure: null,
  actionFailure: null,
  busyTaskId: null,
  creating: false,

  load: async () => {
    if (get().status === 'loading' || get().status === 'ready') return;
    await get().reload();
  },

  reload: async () => {
    set({ status: 'loading', failure: null });
    const result = await fetchSchedulerTasks();
    if (result.ok) {
      set({ tasks: result.value, status: 'ready', failure: null });
    } else {
      set({ status: 'error', failure: result.failure });
    }
  },

  runTask: async (taskId) => {
    if (get().busyTaskId !== null) return;
    set({ busyTaskId: taskId, actionFailure: null });
    const result = await runSchedulerTask(taskId);
    if (!result.ok) {
      set({ busyTaskId: null, actionFailure: result.failure });
      return;
    }
    await get().reload();
    set({ busyTaskId: null });
  },

  setTaskEnabled: async (taskId, enabled) => {
    if (get().busyTaskId !== null) return;
    set({ busyTaskId: taskId, actionFailure: null });
    const result = await updateSchedulerTask(taskId, {
      state: enabled ? 'idle' : 'disabled',
    });
    if (!result.ok) {
      set({ busyTaskId: null, actionFailure: result.failure });
      return;
    }
    await get().reload();
    set({ busyTaskId: null });
  },

  removeTask: async (taskId) => {
    if (get().busyTaskId !== null) return;
    set({ busyTaskId: taskId, actionFailure: null });
    const result = await deleteSchedulerTask(taskId);
    if (!result.ok) {
      set({ busyTaskId: null, actionFailure: result.failure });
      return;
    }
    await get().reload();
    set({ busyTaskId: null });
  },

  createTask: async (input) => {
    if (get().creating) return false;
    set({ creating: true, actionFailure: null });
    const result = await createSchedulerTask(input);
    if (!result.ok) {
      set({ creating: false, actionFailure: result.failure });
      return false;
    }
    await get().reload();
    set({ creating: false });
    return true;
  },

  clearActionFailure: () => set({ actionFailure: null }),
}));
