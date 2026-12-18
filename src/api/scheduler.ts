import { apiRequest, type ApiResult } from './client';
import { apiFailure, describeApiFailure } from './errors';

/**
 * Real scheduled-task API — the `_scheduler` plugin on the paired agent.
 *
 * Nothing here is mocked: every field is exactly what the agent returns from
 * `agent server plugins/_scheduler/api/*.py` (`serialize_task`). Shapes are
 * validated at runtime so a server contract change fails loudly rather than
 * rendering invented task names, schedules or run times.
 *
 * Endpoint map:
 *  - `POST /api/plugins/_scheduler/scheduler_tasks_list`   → `{ ok, tasks }` | `{ ok:false, error, tasks:[] }`
 *  - `POST /api/plugins/_scheduler/scheduler_task_create`  → `{ ok:true, task }` | `{ error }`
 *  - `POST /api/plugins/_scheduler/scheduler_task_run`     → `{ success:true, message, task? }` | `{ error, task? }`
 *  - `POST /api/plugins/_scheduler/scheduler_task_update`  → `{ ok:true, task }` | `{ error }`
 *  - `POST /api/plugins/_scheduler/scheduler_task_delete`  → `{ success:true, message }` | `{ error }`
 *
 * `POST /api/scheduler_tick` is deliberately not used: that handler is
 * `requires_loopback` (helpers/api.py) and rejects remote clients, so the
 * phone cannot call it. The list handler above is the real remote source.
 */

/* ------------------------------------------------------------------ guards */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/* ------------------------------------------------------------------- types */

/** `helpers/task_scheduler.py` `TaskState`. */
export type SchedulerTaskState = 'idle' | 'running' | 'disabled' | 'error';

/** `helpers/task_scheduler.py` `TaskType` (serialized values). */
export type SchedulerTaskType = 'scheduled' | 'adhoc' | 'planned';

/** `TaskSchedule` serialized by `serialize_task_schedule` — cron fields. */
export interface SchedulerTaskSchedule {
  minute: string;
  hour: string;
  day: string;
  month: string;
  weekday: string;
  timezone: string;
}

/** `TaskPlan` serialized by `serialize_task_plan` (planned tasks only). */
export interface SchedulerTaskPlan {
  /** Upcoming planned launch times (ISO). */
  todo: string[];
  /** Launch currently in progress (ISO), if any. */
  inProgress: string | null;
  /** Completed planned launches (ISO), most recent first. */
  done: string[];
}

/** A task exactly as serialized by `serialize_task` (snake_case → camelCase). */
export interface SchedulerTask {
  uuid: string;
  name: string;
  state: SchedulerTaskState;
  type: SchedulerTaskType;
  prompt: string;
  systemPrompt: string;
  createdAt: string | null;
  updatedAt: string | null;
  lastRun: string | null;
  nextRun: string | null;
  /** The agent's own recorded result of the last run, if any. */
  lastResult: string | null;
  schedule: SchedulerTaskSchedule | null;
  plan: SchedulerTaskPlan | null;
}

/** Input for creating a real scheduled task. */
export interface SchedulerTaskCreateInput {
  name: string;
  prompt: string;
  systemPrompt?: string;
  /** Cron fields; `day` / `month` / `weekday` default to `*`. */
  schedule: {
    minute: string;
    hour: string;
    day?: string;
    month?: string;
    weekday?: string;
  };
}

/** Fields `scheduler_task_update` accepts. */
export interface SchedulerTaskUpdateInput {
  name?: string;
  state?: SchedulerTaskState;
  /** Only sent when present — the handler updates the schedule only then. */
  schedule?: {
    minute: string;
    hour: string;
    day?: string;
    month?: string;
    weekday?: string;
  };
}

/* ------------------------------------------------------------------ parse */

function parseTaskState(value: unknown): SchedulerTaskState | null {
  return value === 'idle' || value === 'running' || value === 'disabled' || value === 'error'
    ? value
    : null;
}

function parseTaskType(value: unknown): SchedulerTaskType | null {
  return value === 'scheduled' || value === 'adhoc' || value === 'planned' ? value : null;
}

function parseSchedule(value: unknown): SchedulerTaskSchedule | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const { minute, hour, day, month, weekday } = rec;
  if (
    typeof minute !== 'string' ||
    typeof hour !== 'string' ||
    typeof day !== 'string' ||
    typeof month !== 'string' ||
    typeof weekday !== 'string'
  ) {
    return null;
  }
  return { minute, hour, day, month, weekday, timezone: asString(rec.timezone) };
}

function parsePlan(value: unknown): SchedulerTaskPlan | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const todo = parseIsoList(rec.todo);
  const done = parseIsoList(rec.done);
  if (todo === null || done === null) return null;
  const inProgress = rec.in_progress;
  if (inProgress !== null && inProgress !== undefined && typeof inProgress !== 'string') return null;
  return {
    todo,
    inProgress: typeof inProgress === 'string' ? inProgress : null,
    done,
  };
}

function parseIsoList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') return null;
    out.push(entry);
  }
  return out;
}

/** Runtime validator for one serialized task (`serialize_task`). */
export function parseTask(value: unknown): SchedulerTask | null {
  const rec = asRecord(value);
  if (rec === null) return null;

  const uuid = asString(rec.uuid);
  const state = parseTaskState(rec.state);
  const type = parseTaskType(rec.type);
  if (!uuid || state === null || type === null) return null;

  const schedule = rec.schedule === undefined || rec.schedule === null ? null : parseSchedule(rec.schedule);
  if (rec.schedule !== undefined && rec.schedule !== null && schedule === null) return null;

  const plan = rec.plan === undefined || rec.plan === null ? null : parsePlan(rec.plan);
  if (rec.plan !== undefined && rec.plan !== null && plan === null) return null;

  return {
    uuid,
    name: asString(rec.name),
    state,
    type,
    prompt: asString(rec.prompt),
    systemPrompt: asString(rec.system_prompt),
    createdAt: asNullableString(rec.created_at),
    updatedAt: asNullableString(rec.updated_at),
    lastRun: asNullableString(rec.last_run),
    nextRun: asNullableString(rec.next_run),
    lastResult: asNullableString(rec.last_result),
    schedule,
    plan,
  };
}

/** Payload of `scheduler_tasks_list` (both the ok and the ok=false shape). */
interface SchedulerTasksPayload {
  ok: boolean;
  error: string | null;
  tasks: SchedulerTask[];
}

function parseTasksPayload(value: unknown): SchedulerTasksPayload | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.ok !== 'boolean') return null;
  const rawTasks = rec.tasks;
  if (!Array.isArray(rawTasks)) return null;
  const tasks: SchedulerTask[] = [];
  for (const raw of rawTasks) {
    const task = parseTask(raw);
    if (task === null) return null;
    tasks.push(task);
  }
  return { ok: rec.ok, error: asNullableString(rec.error), tasks };
}

/**
 * Payload of the four mutating handlers. Success is `ok: true` (create/update)
 * or `success: true` (run/delete); failure is an `error` string. The optional
 * `task` echoes the task after the action.
 */
type SchedulerMutation =
  | { ok: true; task: SchedulerTask | null }
  | { ok: false; error: string };

function parseMutation(value: unknown): SchedulerMutation | null {
  const rec = asRecord(value);
  if (rec === null) return null;

  const error = asNullableString(rec.error);
  if (error !== null) return { ok: false, error };

  if (rec.ok !== true && rec.success !== true) return null;

  const rawTask = rec.task;
  if (rawTask === undefined || rawTask === null) return { ok: true, task: null };
  const task = parseTask(rawTask);
  if (task === null) return null;
  return { ok: true, task };
}

/* ------------------------------------------------------------------- calls */

/**
 * The device's IANA timezone (so the agent serializes/creates in the user's
 * wall clock). `undefined` when the runtime cannot tell — then the agent keeps
 * its own configured timezone instead of receiving a wrong one.
 */
function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function mutationFailure(mutation: { ok: false; error: string }): ApiResult<never> {
  const failure = apiFailure('server_error', mutation.error);
  // Log-only: the raw plugin message is never rendered (§8).
  console.warn(describeApiFailure(failure));
  return { ok: false, failure };
}

/** `scheduler_tasks_list` — every task the agent actually has scheduled. */
export async function fetchSchedulerTasks(): Promise<ApiResult<SchedulerTask[]>> {
  const timezone = deviceTimeZone();
  const res = await apiRequest<SchedulerTasksPayload>(
    'POST',
    '/api/plugins/_scheduler/scheduler_tasks_list',
    {
      body: timezone === undefined ? {} : { timezone },
      parse: parseTasksPayload,
    },
  );
  if (!res.ok) return res;
  if (!res.value.ok) {
    return mutationFailure({ ok: false, error: res.value.error ?? 'scheduler_tasks_list reported ok=false' });
  }
  return { ok: true, value: res.value.tasks };
}

/**
 * `scheduler_task_create` — creates a real scheduled task (name + prompt +
 * cron schedule) and returns the task as stored by the agent.
 */
export async function createSchedulerTask(
  input: SchedulerTaskCreateInput,
): Promise<ApiResult<SchedulerTask>> {
  const timezone = deviceTimeZone();
  const res = await apiRequest<SchedulerMutation>(
    'POST',
    '/api/plugins/_scheduler/scheduler_task_create',
    {
      body: {
        name: input.name,
        prompt: input.prompt,
        system_prompt: input.systemPrompt ?? '',
        state: 'idle',
        attachments: [],
        schedule: {
          minute: input.schedule.minute,
          hour: input.schedule.hour,
          day: input.schedule.day ?? '*',
          month: input.schedule.month ?? '*',
          weekday: input.schedule.weekday ?? '*',
          ...(timezone === undefined ? null : { timezone }),
        },
        ...(timezone === undefined ? null : { timezone }),
      },
      parse: parseMutation,
    },
  );
  if (!res.ok) return res;
  if (!res.value.ok) return mutationFailure(res.value);
  if (res.value.task === null) {
    return { ok: false, failure: apiFailure('invalid_response', 'Created task missing from response') };
  }
  return { ok: true, value: res.value.task };
}

/** `scheduler_task_run` — starts one task now on the agent. */
export async function runSchedulerTask(taskId: string): Promise<ApiResult<SchedulerTask | null>> {
  const timezone = deviceTimeZone();
  const res = await apiRequest<SchedulerMutation>(
    'POST',
    '/api/plugins/_scheduler/scheduler_task_run',
    {
      body: { task_id: taskId, ...(timezone === undefined ? null : { timezone }) },
      parse: parseMutation,
    },
  );
  if (!res.ok) return res;
  if (!res.value.ok) return mutationFailure(res.value);
  return { ok: true, value: res.value.task };
}

/** `scheduler_task_update` — e.g. enable (`state: 'idle'`) / pause (`'disabled'`). */
export async function updateSchedulerTask(
  taskId: string,
  input: SchedulerTaskUpdateInput,
): Promise<ApiResult<SchedulerTask | null>> {
  const timezone = deviceTimeZone();
  const res = await apiRequest<SchedulerMutation>(
    'POST',
    '/api/plugins/_scheduler/scheduler_task_update',
    {
      body: {
        task_id: taskId,
        ...(input.name === undefined ? null : { name: input.name }),
        ...(input.state === undefined ? null : { state: input.state }),
        ...(input.schedule === undefined
          ? null
          : {
              schedule: {
                minute: input.schedule.minute,
                hour: input.schedule.hour,
                day: input.schedule.day ?? '*',
                month: input.schedule.month ?? '*',
                weekday: input.schedule.weekday ?? '*',
                ...(timezone === undefined ? null : { timezone }),
              },
            }),
        ...(timezone === undefined ? null : { timezone }),
      },
      parse: parseMutation,
    },
  );
  if (!res.ok) return res;
  if (!res.value.ok) return mutationFailure(res.value);
  return { ok: true, value: res.value.task };
}

/** `scheduler_task_delete` — removes the task (and its dedicated context). */
export async function deleteSchedulerTask(taskId: string): Promise<ApiResult<void>> {
  const timezone = deviceTimeZone();
  const res = await apiRequest<SchedulerMutation>(
    'POST',
    '/api/plugins/_scheduler/scheduler_task_delete',
    {
      body: { task_id: taskId, ...(timezone === undefined ? null : { timezone }) },
      parse: parseMutation,
    },
  );
  if (!res.ok) return res;
  if (!res.value.ok) return mutationFailure(res.value);
  return { ok: true, value: undefined };
}
