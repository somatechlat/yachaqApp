import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import type { SchedulerTaskCreateInput } from '@/api/scheduler';
import { useT } from '@/i18n';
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
const WEEKDAYS: { token: string; short: string }[] = [
  { token: 'sun', short: 'Dom' },
  { token: 'mon', short: 'Lun' },
  { token: 'tue', short: 'Mar' },
  { token: 'wed', short: 'Mié' },
  { token: 'thu', short: 'Jue' },
  { token: 'fri', short: 'Vie' },
  { token: 'sat', short: 'Sáb' },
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
          Nombre de la tarea
        </YachaqText>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nombre"
          placeholderTextColor={theme.colors.subtle}
          style={inputStyle}
          editable={!busy}
        />
      </View>

      <View style={{ gap: theme.rem * 0.3 }}>
        <YachaqText role="label" muted>
          Instrucción para el agente
        </YachaqText>
        <TextInput
          value={prompt}
          onChangeText={setPrompt}
          placeholder="¿Qué debe ejecutar el agente?"
          placeholderTextColor={theme.colors.subtle}
          multiline
          numberOfLines={3}
          style={[inputStyle, { minHeight: theme.rem * 3.2, textAlignVertical: 'top' }]}
          editable={!busy}
        />
      </View>

      <Segment
        options={[
          { value: 'daily', label: 'Diaria' },
          { value: 'weekly', label: 'Semanal' },
        ]}
        value={frequency}
        onChange={setFrequency}
        accessibilityLabel="Frecuencia"
      />

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.7 }}>
        <View style={{ flex: 1, gap: theme.rem * 0.3 }}>
          <YachaqText role="label" muted>
            Hora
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
            Minuto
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
            Día de la semana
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
                  accessibilityLabel={day.short}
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
                    {day.short}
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
            ? 'Hora inválida: usa 0–23 para la hora y 0–59 para los minutos.'
            : 'Escribe un nombre y una instrucción para crear la tarea.'}
        </YachaqText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: theme.rem * 0.5 }}>
        <Button label={t('common.cancel')} variant="ghost" disabled={busy} onPress={onCancel} />
        <Button
          label="Crear tarea"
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
