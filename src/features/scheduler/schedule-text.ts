import type { SchedulerTask, SchedulerTaskSchedule } from '@/api/scheduler';

/**
 * Human text for real scheduler values. Every string is derived from the task's
 * actual cron fields or actual timestamps — nothing is invented. Unparseable
 * values fall back to the raw server value so the user still sees the truth.
 *
 * Inline Spanish strings (to extract into `src/i18n/messages.ts`):
 * 'Bajo demanda', 'Plan', 'pendiente(s)', 'Cada día', 'Semanal', 'Mensual',
 * 'día', 'Cron', 'en', 'hace', 'menos de 1 min', 'h', 'min', 'd',
 * 'Domingo'…'Sábado', 'sin fecha'.
 */

const WEEKDAYS: Record<string, string> = {
  sun: 'Domingo',
  mon: 'Lunes',
  tue: 'Martes',
  wed: 'Miércoles',
  thu: 'Jueves',
  fri: 'Viernes',
  sat: 'Sábado',
};

/** Standard cron DOW: 0/7 = Sunday … 6 = Saturday (names also accepted). */
const WEEKDAY_NUMBERS: Record<string, string> = {
  '0': 'sun',
  '1': 'mon',
  '2': 'tue',
  '3': 'wed',
  '4': 'thu',
  '5': 'fri',
  '6': 'sat',
  '7': 'sun',
};

function isCronNumber(value: string): boolean {
  return /^\d+$/.test(value);
}

function pad2(value: string): string {
  return value.length === 1 ? `0${value}` : value;
}

/** `weekdayName('mon')` → 'Lunes'; `weekdayName('5')` → 'Viernes'; else null. */
function weekdayName(weekday: string): string | null {
  const key = weekday.trim().toLowerCase();
  const canonical = WEEKDAY_NUMBERS[key] ?? key;
  return WEEKDAYS[canonical] ?? null;
}

function cronTime(schedule: SchedulerTaskSchedule): string | null {
  if (isCronNumber(schedule.hour) && isCronNumber(schedule.minute)) {
    return `${pad2(schedule.hour)}:${pad2(schedule.minute)}`;
  }
  return null;
}

function cronRaw(schedule: SchedulerTaskSchedule): string {
  return `${schedule.minute} ${schedule.hour} ${schedule.day} ${schedule.month} ${schedule.weekday}`;
}

/**
 * Spanish description of a real cron schedule, e.g. `Cada día · 08:00`,
 * `Semanal · Lunes 02:00`. Anything more complex falls back to the raw crontab
 * so no schedule is ever misdescribed.
 */
export function describeSchedule(task: SchedulerTask): string {
  if (task.type === 'adhoc') return 'Bajo demanda';
  if (task.type === 'planned') {
    const pending = task.plan?.todo.length ?? 0;
    return `Plan · ${pending} pendiente${pending === 1 ? '' : 's'}`;
  }

  const schedule = task.schedule;
  if (schedule === null) return 'Cron · —';

  const time = cronTime(schedule);
  const day = weekdayName(schedule.weekday);
  const dayAndMonthFree = schedule.day === '*' && schedule.month === '*';

  if (dayAndMonthFree && schedule.weekday === '*') {
    if (time !== null) return `Cada día · ${time}`;
  } else if (dayAndMonthFree && day !== null) {
    return `Semanal · ${day}${time === null ? '' : ` ${time}`}`;
  } else if (schedule.month === '*' && schedule.weekday === '*' && isCronNumber(schedule.day)) {
    return `Mensual · día ${Number(schedule.day)}${time === null ? '' : ` ${time}`}`;
  }
  return `Cron · ${cronRaw(schedule)}`;
}

/** `2026-12-16T14:30:00-05:00` → `16 dic, 14:30`; null / invalid → null. */
export function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('es-EC', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

/**
 * Relative Spanish time from a real timestamp — `en 2 h 5 min` / `hace 3 d`.
 * Returns null when there is no valid timestamp to measure from.
 */
export function relativeTime(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return null;

  const diff = time - now;
  const future = diff > 0;
  const minutes = Math.round(Math.abs(diff) / 60000);

  let text: string;
  if (minutes < 1) text = 'menos de 1 min';
  else if (minutes < 60) text = `${minutes} min`;
  else if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    text = rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  } else {
    text = `${Math.floor(minutes / (24 * 60))} d`;
  }
  return future ? `en ${text}` : `hace ${text}`;
}

/** The row's one-line metadata: real schedule + real next/last run. */
export function describeTaskLine(task: SchedulerTask, now: number): string {
  const parts = [describeSchedule(task)];
  const enabled = task.state !== 'disabled';
  const next = relativeTime(task.nextRun, now);
  const last = relativeTime(task.lastRun, now);
  if (enabled && next !== null) parts.push(`próxima ${next}`);
  else if (last !== null) parts.push(`última ${last}`);
  return parts.join(' · ');
}
