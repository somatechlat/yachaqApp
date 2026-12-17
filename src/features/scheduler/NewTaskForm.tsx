import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import type { SchedulerTaskCreateInput } from '@/api/scheduler';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useTheme } from '@/theme';
import { Button, Card, Segment, YachaqText } from '@/ui';

/**
 * New scheduled task form. The values typed here are sent verbatim to the real
 * `scheduler_task_create` handler — nothing is faked client-side. Inline
 * Spanish strings (to extract into `src/i18n/messages.ts`): 'Nombre de la
 * tarea', 'Instrucción para el agente', 'Frecuencia', 'Diaria', 'Semanal',
 * 'Hora', 'Minuto', 'Día de la semana', 'Crear tarea', 'Dom','Lun','Mar','Mié',
 * 'Jue','Vie','Sáb', validation messages.
 */

type Frequency = 'daily' | 'weekly';

/** Cron weekday tokens (names are unambiguous across cron implementations). */
const WEEKDAYS: { token: string; shortKey: MessageKey }[] = [
  { token: 'sun', shortKey: 'agenda.weekday_short.sun' },
  { token: 'mon', shortKey: 'agenda.weekday_short.mon' },
  { token: 'tue', shortKey: 'agenda.weekday_short.tue' },
  { token: 'wed', shortKey: 'agenda.weekday_short.wed' },
  { token: 'thu', shortKey: 'agenda.weekday_short.thu' },
  { token: 'fri', shortKey: 'agenda.weekday_short.fri' },
  { token: 'sat', shortKey: 'agenda.weekday_short.sat' },
];

export interface NewTaskFormProps {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: SchedulerTaskCreateInput) => void;
}

export function NewTaskForm({ busy, onCancel, onSubmit }: NewTaskFormProps) {
  const theme = useTheme();
  const t = useT();

  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('daily');
  const [hour, setHour] = useState('08');
  const [minute, setMinute] = useState('00');
  const [weekday, setWeekday] = useState('mon');

  const hourNumber = parseClockPart(hour, 23);
  const minuteNumber = parseClockPart(minute, 59);
  const valid =
    name.trim().length > 0 &&
    prompt.trim().length > 0 &&
    hourNumber !== null &&
    minuteNumber !== null;

  const inputStyle = {
    borderWidth: theme.space.hairline,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.card,
    backgroundColor: theme.colors.input,
    paddingHorizontal: theme.rem * 0.8,
    paddingVertical: theme.rem * 0.6,
    color: theme.colors.text,
    fontFamily: theme.fonts.body,
    fontSize: theme.rem * 0.95,
  };

  return (
    <Card style={{ gap: theme.rem * 0.75 }}>
      <YachaqText role="eyebrow" tracking={0.2} muted>
        {t('agenda.new_task')}
      </YachaqText>

      <View style={{ gap: theme.rem * 0.3 }}>
        <YachaqText role="label" muted>
          {t('agenda.form.name_label')}
        </YachaqText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('agenda.form.name_placeholder')}
          placeholderTextColor={theme.colors.subtle}
          style={inputStyle}
          editable={!busy}
        />
      </View>

      <View style={{ gap: theme.rem * 0.3 }}>
        <YachaqText role="label" muted>
          {t('agenda.instruction_label')}
        </YachaqText>
        <TextInput
          value={prompt}
          onChangeText={setPrompt}
          placeholder={t('agenda.form.prompt_placeholder')}
          placeholderTextColor={theme.colors.subtle}
          multiline
          numberOfLines={3}
          style={[inputStyle, { minHeight: theme.rem * 3.2, textAlignVertical: 'top' }]}
          editable={!busy}
        />
      </View>

      <Segment
        options={[
          { value: 'daily', label: t('agenda.form.daily') },
          { value: 'weekly', label: t('agenda.form.weekly') },
        ]}
        value={frequency}
        onChange={setFrequency}
        accessibilityLabel={t('agenda.schedule')}
      />

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.7 }}>
        <View style={{ flex: 1, gap: theme.rem * 0.3 }}>
          <YachaqText role="label" muted>
            {t('agenda.form.hour')}
          </YachaqText>
          <TextInput
            value={hour}
            onChangeText={setHour}
            keyboardType="number-pad"
            maxLength={2}
            style={inputStyle}
            editable={!busy}
          />
        </View>
        <View style={{ flex: 1, gap: theme.rem * 0.3 }}>
          <YachaqText role="label" muted>
            {t('agenda.form.minute')}
          </YachaqText>
          <TextInput
            value={minute}
            onChangeText={setMinute}
            keyboardType="number-pad"
            maxLength={2}
            style={inputStyle}
            editable={!busy}
          />
        </View>
      </View>

      {frequency === 'weekly' ? (
        <View style={{ gap: theme.rem * 0.3 }}>
          <YachaqText role="label" muted>
            {t('agenda.form.weekday_label')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.35 }}>
            {WEEKDAYS.map((day) => {
              const on = day.token === weekday;
              return (
                <Pressable
                  key={day.token}
                  onPress={() => setWeekday(day.token)}
                  disabled={busy}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t(day.shortKey)}
                  style={{
                    borderRadius: theme.radius.pill,
                    borderWidth: theme.space.hairline,
                    borderColor: on ? theme.colors.brand : theme.colors.border,
                    backgroundColor: on ? theme.colors.brand : 'transparent',
                    paddingHorizontal: theme.rem * 0.7,
                    paddingVertical: theme.rem * 0.4,
                  }}
                >
                  <YachaqText role="pill" color={on ? theme.colors.onBrand : theme.colors.muted}>
                    {t(day.shortKey)}
                  </YachaqText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!valid && (name.length > 0 || prompt.length > 0) ? (
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {hourNumber === null || minuteNumber === null
            ? t('agenda.form.invalid_time')
            : t('agenda.form.missing_fields')}
        </YachaqText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.5 }}>
        <Button label={t('common.cancel')} variant="ghost" disabled={busy} onPress={onCancel} />
        <Button
          label={t('agenda.form.submit')}
          variant="primary"
          disabled={!valid}
          busy={busy}
          onPress={() => {
            if (!valid || hourNumber === null || minuteNumber === null) return;
            onSubmit({
              name: name.trim(),
              prompt: prompt.trim(),
              schedule: {
                minute: String(minuteNumber),
                hour: String(hourNumber),
                day: '*',
                month: '*',
                weekday: frequency === 'weekly' ? weekday : '*',
              },
            });
          }}
        />
      </View>
    </Card>
  );
}

function parseClockPart(value: string, max: number): number | null {
  if (!/^\d{1,2}$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return n >= 0 && n <= max ? n : null;
}
