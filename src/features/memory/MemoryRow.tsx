import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import type { MemoryRecord } from '@/api/memory';
import { useT } from '@/i18n';
import type { Translate } from '@/i18n/messages';
import { parseServerDateTime } from '@/state/conversations-store';
import { useTheme } from '@/theme';
import { Button, Card, Field, Icon, Pill, YachaqText } from '@/ui';

/**
 * One real memory row: the agent's own `content_full` preview (expandable to
 * the full text), its real `area` / `timestamp` / `tags` / `source_file`, and
 * the per-memory actions (edit via `update`, delete via `delete`). Every value
 * rendered here comes from the `memory_dashboard` row — nothing is invented.
 */

export interface MemoryRowProps {
  memory: MemoryRecord;
  expanded: boolean;
  onToggleExpanded: () => void;
  selectMode: boolean;
  selected: boolean;
  onToggleSelected: () => void;
  editing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (content: string) => void;
  onDelete: () => void;
  /** True while any write is in flight (disables the row's actions). */
  busy: boolean;
}

export function MemoryRow({
  memory,
  expanded,
  onToggleExpanded,
  selectMode,
  selected,
  onToggleSelected,
  editing,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  busy,
}: MemoryRowProps) {
  const theme = useTheme();
  const t = useT();
  const [draft, setDraft] = useState(memory.content);

  return (
    <Card style={{ gap: theme.rem * 0.55 }}>
      <Pressable
        onPress={selectMode ? onToggleSelected : onToggleExpanded}
        accessibilityRole="button"
        accessibilityLabel={previewLabel(memory.content, t)}
        style={({ pressed }) => ({
          gap: theme.rem * 0.5,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.55 }}>
          {selectMode ? <SelectDot selected={selected} /> : null}
          <Pill label={memory.area} variant="outline" />
          <YachaqText role="code" muted size={theme.rem * 0.68} numberOfLines={1} style={{ flex: 1 }}>
            {formatMemoryTimestamp(memory.timestamp, t)}
          </YachaqText>
        </View>

        {editing ? (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            autoFocus
            accessibilityLabel={t('memory.row.content_label')}
            style={{
              minHeight: theme.rem * 6,
              textAlignVertical: 'top',
              color: theme.colors.text,
              fontSize: theme.rem * 0.92,
              lineHeight: theme.rem * 1.35,
              backgroundColor: theme.colors.input,
              borderWidth: theme.space.hairline,
              borderColor: theme.colors.brandLine,
              borderRadius: theme.rem * 0.7,
              padding: theme.rem * 0.8,
            }}
          />
        ) : (
          <YachaqText role="body" size={theme.rem * 0.92} numberOfLines={expanded ? undefined : 3}>
            {memory.content}
          </YachaqText>
        )}

        {memory.tags.length > 0 && !editing ? (
          <YachaqText role="code" muted size={theme.rem * 0.7}>
            {memory.tags.map((tag) => `#${tag}`).join('  ')}
          </YachaqText>
        ) : null}

        {memory.sourceFile !== '' && !editing ? (
          <YachaqText role="code" muted size={theme.rem * 0.7} numberOfLines={1}>
            {memory.fileType === ''
              ? memory.sourceFile
              : `${memory.sourceFile} · ${memory.fileType.toUpperCase()}`}
          </YachaqText>
        ) : null}
      </Pressable>

      {editing ? (
        <View style={{ flexDirection: 'row', gap: theme.rem * 0.6 }}>
          <Button
            label={t('memory.save_changes')}
            variant="primary"
            busy={busy}
            disabled={busy || draft.trim() === ''}
            onPress={() => onSaveEdit(draft)}
            style={{ flex: 1 }}
          />
          <Button
            label={t('common.cancel')}
            variant="ghost"
            disabled={busy}
            onPress={() => {
              setDraft(memory.content);
              onCancelEdit();
            }}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      {expanded && !editing && !selectMode ? (
        <View style={{ gap: theme.rem * 0.15 }}>
          {memory.sourceFile !== '' ? <Field label={t('memory.field.source')} value={memory.sourceFile} mono /> : null}
          <Field label={t('memory.field.area')} value={memory.area} />
          <View style={{ flexDirection: 'row', gap: theme.rem * 0.6, marginTop: theme.rem * 0.55 }}>
            <Button
              label={t('memory.edit')}
              variant="ghost"
              disabled={busy}
              onPress={() => {
                setDraft(memory.content);
                onStartEdit();
              }}
              style={{ flex: 1 }}
            />
            <Button
              label={t('memory.delete')}
              variant="ghost"
              disabled={busy}
              onPress={onDelete}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/** The checkbox shown while multi-select is active. */
function SelectDot({ selected }: { selected: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: selected ? theme.colors.brand : theme.colors.border,
        backgroundColor: selected ? theme.colors.brand : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {selected ? <Icon name="check" size={14} color={theme.colors.onBrand} /> : null}
    </View>
  );
}

/** Accessible label from the real content (first words only). */
function previewLabel(content: string, t: Translate): string {
  const head = content.slice(0, 60).replace(/\s+/g, ' ').trim();
  return head === '' ? t('memory.row.label') : t('memory.row.label_text').replace('{text}', head);
}

/** i18n keys for the month abbreviations in the real timestamp line. */
const MONTH_KEYS = [
  'common.month.jan',
  'common.month.feb',
  'common.month.mar',
  'common.month.apr',
  'common.month.may',
  'common.month.jun',
  'common.month.jul',
  'common.month.aug',
  'common.month.sep',
  'common.month.oct',
  'common.month.nov',
  'common.month.dec',
] as const;

/**
 * Parse the real serialized `timestamp` into epoch ms. A value with an explicit
 * zone (`…Z` / `±hh:mm`) is an absolute instant; a naive value is the agent's
 * local serialization. Unparseable values return `null` — the raw real value is
 * shown instead of a guessed date.
 */
function parseMemoryTimestamp(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return parseServerDateTime(trimmed);
}

/**
 * Human Spanish timestamp for a real memory `timestamp`: `Hoy · 21:37`,
 * `Ayer · 08:05` or `12 dic · 21:37`. Falls back to the raw real value when it
 * is not a parseable timestamp.
 */
function formatMemoryTimestamp(value: string, t: Translate): string {
  const epoch = parseMemoryTimestamp(value);
  if (epoch === null) return value;
  const date = new Date(epoch);
  const now = new Date();
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (date.toDateString() === now.toDateString()) return `${t('conversations.today')} · ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `${t('conversations.yesterday')} · ${time}`;
  const stamp = `${date.getDate()} ${t(MONTH_KEYS[date.getMonth()])}${
    date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`
  }`;
  return `${stamp} · ${time}`;
}
