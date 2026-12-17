import type { SchedulerTask, SchedulerTaskSchedule } from '@/api/scheduler';
import { useLocaleStore } from '@/i18n';
import { translate, type MessageKey } from '@/i18n/messages';

/**
 * Human text for real scheduler values. Every string is derived from the task's
 * actual cron fields or actual timestamps — nothing is invented. Unparseable
 * values fall back to the raw server value so the user still sees the truth.
 * All visible text is localized through `agenda.*` i18n keys.
 */

const WEEKDAYS: Record<string, MessageKey> = {
  sun: 'agenda.weekday.sun',
  mon: 'agenda.weekday.mon',
  tue: 'agenda.weekday.tue',
  wed: 'agenda.weekday.wed',
  thu: 'agenda.weekday.thu',
  fri: 'agenda.weekday.fri',
  sat: 'agenda.weekday.sat',
};

/** Localized lookup for this plain (non-hook) helper — `models-store` precedent. */
function tr(key: MessageKey): string {
  return translate(useLocaleStore.getState().locale, key);
}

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
  const messageKey = WEEKDAYS[canonical];
  return messageKey === undefined ? null : tr(messageKey);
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
  if (task.type === 'adhoc') return tr('agenda.text.on_demand');
  if (task.type === 'planned') {
    const pending = task.plan?.todo.length ?? 0;
    return tr(pending === 1 ? 'agenda.text.plan_one' : 'agenda.text.plan_other').replace(
      '{count}',
      String(pending),
    );
  }

  const schedule = task.schedule;
  if (schedule === null) return tr('agenda.text.cron_empty');

  const time = cronTime(schedule);
  const day = weekdayName(schedule.weekday);
  const dayAndMonthFree = schedule.day === '*' && schedule.month === '*';

  if (dayAndMonthFree && schedule.weekday === '*') {
    if (time !== null) return tr('agenda.text.daily').replace('{time}', time);
  } else if (dayAndMonthFree && day !== null) {
    return time === null
      ? tr('agenda.text.weekly').replace('{day}', day)
      : tr('agenda.text.weekly_at').replace('{day}', day).replace('{time}', time);
  } else if (schedule.month === '*' && schedule.weekday === '*' && isCronNumber(schedule.day)) {
    const dayOfMonth = String(Number(schedule.day));
    return time === null
      ? tr('agenda.text.monthly').replace('{day}', dayOfMonth)
      : tr('agenda.text.monthly_at').replace('{day}', dayOfMonth).replace('{time}', time);
  }
  return tr('agenda.text.cron').replace('{spec}', cronRaw(schedule));
}

/** `2026-12-16T14:30:00-05:00` → `16 dic, 14:30`; null / invalid → null. */
export function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    // Locale-aware formatting: month/day names follow the app language
    // (Spanish first — es-EC — English second) instead of leaking one language.
    const locale = useLocaleStore.getState().locale;
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'es-EC', {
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
  if (minutes < 1) text = tr('agenda.time.under_min');
  else if (minutes < 60) text = tr('agenda.time.minutes').replace('{count}', String(minutes));
  else if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    text =
      rest === 0
        ? tr('agenda.time.hours').replace('{count}', String(hours))
        : tr('agenda.time.hours_minutes')
            .replace('{hours}', String(hours))
            .replace('{minutes}', String(rest));
  } else {
    text = tr('agenda.time.days').replace('{count}', String(Math.floor(minutes / (24 * 60))));
  }
  return future
    ? tr('agenda.time.in').replace('{text}', text)
    : tr('agenda.time.ago').replace('{text}', text);
}

/** The row's one-line metadata: real schedule + real next/last run. */
export function describeTaskLine(task: SchedulerTask, now: number): string {
  const parts = [describeSchedule(task)];
  const enabled = task.state !== 'disabled';
  const next = relativeTime(task.nextRun, now);
  const last = relativeTime(task.lastRun, now);
  if (enabled && next !== null) parts.push(tr('agenda.text.next').replace('{time}', next));
  else if (last !== null) parts.push(tr('agenda.text.last').replace('{time}', last));
  return parts.join(' · ');
}
