import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Card, YachaqText } from '@/ui';

/**
 * Rename dialog for one real entry (`POST /api/rename_work_dir_file`). The new
 * name is validated locally only for what the agent itself rejects (empty,
 * path separators); every other failure comes back from the agent and is
 * shown localized.
 */
export interface RenameDialogProps {
  /** The entry's real current name (prefilled). */
  currentName: string;
  busy: boolean;
  /** Localized text of the last failed attempt, or `null`. */
  error: string | null;
  onCancel: () => void;
  onConfirm: (newName: string) => void;
}

export function RenameDialog({ currentName, busy, error, onCancel, onConfirm }: RenameDialogProps) {
  const theme = useTheme();
  const t = useT();
  const [draft, setDraft] = useState(currentName);
  const trimmed = draft.trim();
  const valid = trimmed !== '' && !trimmed.includes('/') && !trimmed.includes('\\');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      onPress={onCancel}
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: theme.rem * 1.2,
        zIndex: 10,
      }}
    >
      <Pressable onPress={() => undefined} style={{ width: '100%', maxWidth: theme.rem * 22 }}>
        <Card style={{ gap: theme.rem * 0.85 }}>
          <YachaqText role="card">{t('files.rename.title')}</YachaqText>
          <View style={{ gap: theme.rem * 0.35 }}>
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('files.rename.newName')}
            </YachaqText>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              placeholder={currentName}
              placeholderTextColor={theme.colors.muted}
              style={{
                height: theme.rem * 2.6,
                paddingHorizontal: theme.rem * 0.85,
                borderRadius: theme.radius.card,
                backgroundColor: theme.colors.input,
                borderWidth: theme.space.hairline,
                borderColor: theme.colors.border,
                color: theme.colors.text,
                fontSize: theme.rem * 0.95,
              }}
            />
          </View>
          {error !== null ? (
            <YachaqText role="body" accent size={theme.rem * 0.88}>
              {error}
            </YachaqText>
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.rem * 0.7, marginTop: theme.rem * 0.2 }}>
            <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} disabled={busy} />
            <Button
              label={t('common.save')}
              onPress={() => onConfirm(trimmed)}
              disabled={!valid}
              busy={busy}
            />
          </View>
        </Card>
      </Pressable>
    </Pressable>
  );
}
