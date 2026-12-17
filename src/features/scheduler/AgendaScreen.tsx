import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { localizeApiFailure } from '@/api/errors';
import type { SchedulerTask } from '@/api/scheduler';
import { useLocaleStore, useT } from '@/i18n';
import { useSchedulerStore } from '@/state/scheduler-store';
import { useTheme } from '@/theme';
import {
  AppBar,
  YachaqMark,
  Button,
  Card,
  EmptyState,
  Field,
  IconBtn,
  MetricTile,
  Screen,
  Segment,
  YachaqText,
} from '@/ui';
import { NewTaskForm } from './NewTaskForm';
import { TaskRow } from './TaskRow';
import { formatDateTime, relativeTime } from './schedule-text';

/**
 * Agenda — the agent's real scheduled tasks (design gallery screen "9.1
 * Agenda"), backed by the paired agent's `_scheduler` plugin.
 *
 * Nothing here is invented: task names, cron schedules and run times all come
 * from `scheduler_tasks_list`; Run now / create / enable-pause / delete call the
 * matching handler and then re-read the agent's state. Loading, error and empty
 * states are honest — no sample tasks, no fake "Resumen semanal" numbers.
 */

type FilterValue = 'active' | 'completed' | 'all';

export function AgendaScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const {
    tasks,
    status,
    failure,
    actionFailure,
    busyTaskId,
    creating,
    reload,
    runTask,
    setTaskEnabled,
    removeTask,
    createTask,
    clearActionFailure,
  } = useSchedulerStore();

  const [filter, setFilter] = useState<FilterValue>('active');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Relative run times ("próxima en 2 h") track real clock time.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const visibleTasks = useMemo(() => {
    if (filter === 'active') return tasks.filter((task) => task.state !== 'disabled');
    if (filter === 'completed') return tasks.filter((task) => task.lastRun !== null);
    return tasks;
  }, [tasks, filter]);

  return (
    <Screen scroll={false}>
      <AppBar
        left={
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              borderWidth: theme.space.hairline,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.card,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <YachaqMark size={22} />
          </View>
        }
        title={t('agenda.tasks')}
        right={
          <IconBtn
            name="add"
            accessibilityLabel={t('agenda.new_task')}
            color={theme.colors.onBrand}
            onPress={() => setFormOpen(true)}
            style={{ backgroundColor: theme.colors.brand, borderColor: theme.colors.brand }}
          />
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.space.gutter,
          gap: theme.rem * 1.1,
          paddingBottom: theme.rem * 2.2,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
            tintColor={theme.colors.brand}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        {status === 'loading' && tasks.length === 0 ? (
          <View style={{ paddingVertical: theme.space.gutter * 3, alignItems: 'center' }}>
            <ActivityIndicator color={theme.colors.brand} />
            <YachaqText role="body" muted style={{ marginTop: theme.space.gutter }}>
              {t('common.loading')}
            </YachaqText>
          </View>
        ) : null}

        {status === 'error' && failure !== null ? (
          <Card style={{ marginTop: theme.space.gutter, gap: theme.space.gutter * 0.7 }}>
            <YachaqText role="card" weight={700}>
              {t('agenda.load_error')}
            </YachaqText>
            <YachaqText role="body" muted>
              {localizeApiFailure(failure, locale)}
            </YachaqText>
            <Button label={t('common.retry')} variant="primary" onPress={() => void reload()} />
          </Card>
        ) : null}

        {status === 'ready' ? (
          <>
            <Segment
              options={[
                { value: 'active', label: t('agenda.filter.active') },
                { value: 'completed', label: t('agenda.filter.completed') },
                { value: 'all', label: t('agenda.filter.all') },
              ]}
              value={filter}
              onChange={setFilter}
              accessibilityLabel={t('agenda.filter.label')}
            />

            {filter === 'completed' ? (
              <YachaqText role="code" muted size={theme.rem * 0.72}>
                {t('agenda.filter.completed_note')}
              </YachaqText>
            ) : null}

            {actionFailure !== null ? (
              <Card inset style={{ gap: theme.rem * 0.6 }}>
                <YachaqText role="body" muted>
                  {t('agenda.action_error')} {localizeApiFailure(actionFailure, locale)}
                </YachaqText>
                <Button label={t('common.close')} variant="ghost" onPress={clearActionFailure} />
              </Card>
            ) : null}

            {visibleTasks.length === 0 ? (
              tasks.length === 0 ? (
                <EmptyState
                  icon="scheduler"
                  title={t('agenda.empty.title')}
                  body={t('agenda.empty.body')}
                  action={{ label: t('agenda.new_task'), onPress: () => setFormOpen(true) }}
                />
              ) : (
                <EmptyState
                  icon="scheduler"
                  title={t('agenda.filtered_empty.title')}
                  body={t('agenda.filtered_empty.body')}
                />
              )
            ) : (
              <View
                style={{
                  borderWidth: theme.space.hairline,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.card,
                  backgroundColor: theme.colors.card,
                  overflow: 'hidden',
                }}
              >
                {visibleTasks.map((task, index) => (
                  <TaskRow
                    key={task.uuid}
                    task={task}
                    expanded={expandedId === task.uuid}
                    busy={busyTaskId === task.uuid}
                    now={now}
                    divider={index < visibleTasks.length - 1}
                    onToggleExpand={() =>
                      setExpandedId((current) => (current === task.uuid ? null : task.uuid))
                    }
                    onToggleEnabled={(enabled) => void setTaskEnabled(task.uuid, enabled)}
                    onRun={() => void runTask(task.uuid)}
                    onDelete={() => {
                      setExpandedId(null);
                      void removeTask(task.uuid);
                    }}
                  />
                ))}
              </View>
            )}

            {formOpen ? (
              <NewTaskForm
                busy={creating}
                onCancel={() => setFormOpen(false)}
                onSubmit={(input) => {
                  void createTask(input).then((created) => {
                    if (created) setFormOpen(false);
                  });
                }}
              />
            ) : (
              <Button
                label={t('agenda.new_task')}
                variant="primary"
                onPress={() => setFormOpen(true)}
                style={{ alignSelf: 'stretch' }}
              />
            )}

            <WeeklySummary tasks={tasks} now={now} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/* --------------------------------------------------------------- summary */

/**
 * "Resumen semanal" — only real values derived from the agent's task list:
 * how many tasks are active/paused, and the actual latest / upcoming run.
 * With no data it says so instead of inventing numbers.
 */
function WeeklySummary({ tasks, now }: { tasks: SchedulerTask[]; now: number }) {
  const theme = useTheme();
  const t = useT();

  const activeCount = tasks.filter((task) => task.state !== 'disabled').length;
  const pausedCount = tasks.length - activeCount;

  const latestRun = extremeRun(tasks, 'lastRun', 'latest');
  const nextRun = extremeRun(tasks, 'nextRun', 'earliest');

  return (
    <View style={{ gap: theme.rem * 0.7, marginTop: theme.rem * 0.4 }}>
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {t('agenda.summary')}
      </YachaqText>

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
        <MetricTile icon="check" label={t('agenda.filter.active')} value={String(activeCount)} />
        <MetricTile icon="sync" label={t('agenda.paused')} value={String(pausedCount)} />
      </View>

      <Card style={{ gap: 2 }}>
        <Field
          label={t('agenda.last_run')}
          value={runLabel(latestRun, now, t('agenda.no_runs'))}
        />
        <Field
          label={t('agenda.next_run')}
          value={runLabel(nextRun, now, t('agenda.no_schedule'))}
        />
      </Card>
    </View>
  );
}

function runLabel(iso: string | null, now: number, fallback: string): string {
  const absolute = formatDateTime(iso);
  if (absolute === null) return fallback;
  const relative = relativeTime(iso, now);
  return relative === null ? absolute : `${absolute} · ${relative}`;
}

/** Earliest / latest real timestamp among the tasks for one run field. */
function extremeRun(
  tasks: SchedulerTask[],
  field: 'lastRun' | 'nextRun',
  pick: 'earliest' | 'latest',
): string | null {
  let best: { iso: string; ms: number } | null = null;
  for (const task of tasks) {
    const iso = task[field];
    if (!iso) continue;
    const ms = new Date(iso).getTime();
    if (!Number.isFinite(ms)) continue;
    if (best === null || (pick === 'latest' ? ms > best.ms : ms < best.ms)) {
      best = { iso, ms };
    }
  }
  return best === null ? null : best.iso;
}
