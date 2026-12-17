import { Alert, Pressable, View } from 'react-native';

import type { SchedulerTask } from '@/api/scheduler';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Field, IconTile, Toggle, YachaqText } from '@/ui';
import { formatDateTime, describeSchedule, describeTaskLine } from './schedule-text';

export interface TaskRowProps {
  task: SchedulerTask;
  /** True when this row's detail block is open. */
  expanded: boolean;
  /** True while this task's action is in flight. */
  busy: boolean;
  now: number;
  onToggleExpand: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onRun: () => void;
  onDelete: () => void;
  divider: boolean;
}

/**
 * One real scheduled task (mockups' `.row`): 35px icon tile, the task's real
 * name over a clear human subtitle — the task's own real instruction (what it
 * actually does) and the real schedule line — with a trailing enable/pause
 * toggle. Tapping the row opens the real last/next run values and the
 * Run now / delete actions. The real name is never renamed or invented.
 */
export function TaskRow({
  task,
  expanded,
  busy,
  now,
  onToggleExpand,
  onToggleEnabled,
  onRun,
  onDelete,
  divider,
}: TaskRowProps) {
  const theme = useTheme();
  const t = useT();
  const enabled = task.state !== 'disabled';

  return (
    <View
      style={{
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.8 }}>
        <Pressable
          onPress={onToggleExpand}
          accessibilityRole="button"
          accessibilityLabel={task.name}
          accessibilityState={{ expanded }}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.rem * 0.8,
            paddingVertical: theme.rem * 0.9,
            paddingLeft: theme.rem * 1.15,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <IconTile name="scheduler" size={35} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 1.02} numberOfLines={1}>
              {task.name}
            </YachaqText>
            {/* What the task really does — the task's own real instruction. */}
            {task.prompt.trim() !== '' ? (
              <YachaqText
                role="body"
                muted
                size={theme.rem * 0.82}
                numberOfLines={1}
                style={{ marginTop: 1 }}
              >
                {task.prompt.trim()}
              </YachaqText>
            ) : null}
            <YachaqText
              role="body"
              muted
              size={theme.rem * 0.78}
              numberOfLines={1}
              style={{ marginTop: 1 }}
            >
              {describeTaskLine(task, now)}
            </YachaqText>
          </View>
        </Pressable>
        <View style={{ paddingRight: theme.rem * 1.15 }}>
          <Toggle
            value={enabled}
            onChange={onToggleEnabled}
            accessibilityLabel={`${task.name}: ${enabled ? t('agenda.enabled') : t('agenda.paused')}`}
          />
        </View>
      </View>

      {expanded ? (
        <View
          style={{
            paddingHorizontal: theme.rem * 1.15,
            paddingBottom: theme.rem * 1.1,
            gap: theme.rem * 0.35,
          }}
        >
          <Field label={t('agenda.schedule')} value={describeSchedule(task)} />
          {task.prompt.trim() !== '' ? (
            <Field label={t('agenda.instruction_label')} value={task.prompt} />
          ) : null}
          <Field
            label={t('agenda.last_run')}
            value={formatDateTime(task.lastRun) ?? t('agenda.no_runs')}
          />
          <Field label={t('agenda.next_run')} value={formatDateTime(task.nextRun) ?? '—'} />
          {task.lastResult ? (
            <YachaqText role="code" muted size={theme.rem * 0.72} numberOfLines={4}>
              {task.lastResult}
            </YachaqText>
          ) : null}
          <View
            style={{
              flexDirection: 'row',
              gap: theme.rem * 0.5,
              marginTop: theme.rem * 0.4,
              flexWrap: 'wrap',
            }}
          >
            <Button
              label={t('agenda.run')}
              variant="primary"
              disabled={busy}
              busy={busy}
              onPress={onRun}
            />
            <Button
              label={t('agenda.delete')}
              variant="ghost"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  t('agenda.delete.title'),
                  t('agenda.delete.message').replace('{name}', task.name),
                  [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('agenda.delete'), style: 'destructive', onPress: onDelete },
                  ],
                )
              }
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
