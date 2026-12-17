import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Card, Icon, YachaqText, type IconName } from '@/ui';

import {
  captureScreenAttachment,
  pickFileAttachment,
  pickPhotoAttachment,
} from './pickAttachments';
import type { PendingAttachment } from './types';
import { VoiceNoteRecorder } from './VoiceNoteRecorder';

/**
 * The chat composer's "+" attachment menu (mocks' `.composer .plus`).
 *
 * Four real sources, matching the approved mock's composer language and the
 * design system rows: **Archivo** (system document picker), **Foto** (system
 * photo picker), **Captura** (a real screenshot of the current screen) and
 * **Nota de voz** (the inline real WAV recorder). Each selection resolves to a
 * real file handed back through `onAttach`; cancelling yields nothing.
 *
 * The semantic `Icon` set has no glyph for photos/screenshots yet, so those two
 * rows use MaterialIcons directly (same glyph family the design system wraps).
 */

export interface AttachmentsMenuProps {
  visible: boolean;
  onClose: () => void;
  /** A real file is ready to be staged into the composer. */
  onAttach: (attachment: PendingAttachment) => void;
  /** Real picker/recorder failures (permission, platform, native). */
  onError?: (error: Error) => void;
}

type MenuGlyph =
  | { icon: IconName }
  | { material: keyof typeof MaterialIcons.glyphMap };

const ROWS: readonly { key: 'file' | 'photo' | 'screenshot' | 'voice'; glyph: MenuGlyph }[] = [
  { key: 'file', glyph: { icon: 'files' } },
  { key: 'photo', glyph: { material: 'photo-library' } },
  { key: 'screenshot', glyph: { material: 'screenshot' } },
  { key: 'voice', glyph: { icon: 'speech' } },
];

function RowGlyph({ glyph, size, color }: { glyph: MenuGlyph; size: number; color: string }) {
  if ('icon' in glyph) return <Icon name={glyph.icon} size={size} color={color} />;
  return <MaterialIcons name={glyph.material} size={size} color={color} />;
}

function MenuRow({
  glyph,
  label,
  onPress,
}: {
  glyph: MenuGlyph;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1.05,
        paddingHorizontal: theme.rem * 1.15,
        borderRadius: theme.rem * 0.9,
        backgroundColor: pressed ? theme.colors.brandSoft : 'transparent',
      })}
    >
      <View
        style={{
          width: theme.rem * 2.35,
          height: theme.rem * 2.35,
          borderRadius: theme.radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.brandSoft,
        }}
      >
        <RowGlyph glyph={glyph} size={theme.rem * 1.15} color={theme.colors.strong} />
      </View>
      <YachaqText role="body" weight={600} style={{ flex: 1 }}>
        {label}
      </YachaqText>
      <Icon name="chevron" size={theme.rem * 1.1} color={theme.colors.muted} />
    </Pressable>
  );
}

export function AttachmentsMenu({ visible, onClose, onAttach, onError }: AttachmentsMenuProps) {
  const theme = useTheme();
  const t = useT();
  const [mode, setMode] = useState<'menu' | 'voice'>('menu');
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (err: unknown) => {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e.message);
      onError?.(e);
    },
    [onError],
  );

  /** Pickers must run outside the modal; the screenshot needs a clean screen. */
  const runAfterClose = useCallback(
    async (action: () => Promise<void>) => {
      setMode('menu');
      onClose();
      // Let the sheet dismissal finish so the screenshot/picker is not blocked
      // by the overlay (the system picker needs a settled window on Android).
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        await action();
      } catch (err) {
        fail(err);
      }
    },
    [fail, onClose],
  );

  const handleRow = useCallback(
    (key: (typeof ROWS)[number]['key']) => {
      if (key === 'voice') {
        setError(null);
        setMode('voice');
        return;
      }
      setError(null);
      void runAfterClose(async () => {
        const attachment =
          key === 'file'
            ? await pickFileAttachment()
            : key === 'photo'
              ? await pickPhotoAttachment()
              : await captureScreenAttachment();
        if (attachment !== null) onAttach(attachment);
      });
    },
    [onAttach, runAfterClose],
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <Pressable
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('chat.close')}
        />
        <Card
          style={{
            margin: theme.rem * 0.7,
            padding: theme.rem * 0.6,
            gap: theme.rem * 0.35,
          }}
        >
          {mode === 'menu' ? (
            <>
              <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginHorizontal: theme.rem * 1.15 }}>
                {t('attach.add')}
              </YachaqText>
              {ROWS.map((row) => (
                <MenuRow
                  key={row.key}
                  glyph={row.glyph}
                  label={
                    row.key === 'file'
                      ? t('attach.file')
                      : row.key === 'photo'
                        ? t('attach.photo')
                        : row.key === 'screenshot'
                          ? t('attach.screenshot')
                          : t('attach.voice')
                  }
                  onPress={() => handleRow(row.key)}
                />
              ))}
            </>
          ) : (
            <VoiceNoteRecorder
              onRecorded={(attachment) => {
                setMode('menu');
                onClose();
                onAttach(attachment);
              }}
              trailing={
                <Button label={t('chat.close')} variant="ghost" onPress={() => setMode('menu')} />
              }
            />
          )}

          {error !== null ? (
            <View style={{ paddingHorizontal: theme.rem * 1.15, gap: 2 }}>
              {/* Human headline; the real underlying error is kept as the
                  small secondary detail instead of shown raw as the headline. */}
              <YachaqText role="body" accent size={theme.rem * 0.82}>
                No se pudo adjuntar el archivo.
              </YachaqText>
              <YachaqText role="code" muted size={theme.rem * 0.68}>
                {error}
              </YachaqText>
            </View>
          ) : null}
        </Card>
      </View>
    </Modal>
  );
}
