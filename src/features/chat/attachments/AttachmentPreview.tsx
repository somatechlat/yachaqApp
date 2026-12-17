import { Image } from 'expo-image';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Icon, YachaqText } from '@/ui';

import type { PendingAttachment } from './types';

/**
 * Pending-attachment presentation for the composer tray: a real thumbnail for
 * images, a semantic glyph for documents and voice notes, the real filename and
 * size, and a remove control. No stock art — thumbnails are the picked file.
 */

/** Human-readable size from real byte counts. */
export function formatBytes(size: number | null): string {
  if (size === null || !Number.isFinite(size) || size < 0) return '';
  if (size < 1024) return `${size} B`;
  const kb = size / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export interface AttachmentPreviewProps {
  attachment: PendingAttachment;
  onRemove?: (attachment: PendingAttachment) => void;
  style?: StyleProp<ViewStyle>;
}

export function AttachmentPreview({ attachment, onRemove, style }: AttachmentPreviewProps) {
  const theme = useTheme();
  const t = useT();
  const isImage =
    attachment.kind === 'photo' ||
    attachment.kind === 'screenshot' ||
    attachment.mimeType.startsWith('image/');

  const sizeLabel = formatBytes(attachment.size);

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.6,
          padding: theme.rem * 0.5,
          paddingRight: theme.rem * 0.55,
          borderRadius: theme.rem * 0.8,
          backgroundColor: theme.colors.surfaceAlt,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          maxWidth: theme.rem * 15,
        },
        style,
      ]}
    >
      {isImage ? (
        <Image
          source={{ uri: attachment.uri }}
          style={{ width: theme.rem * 2.2, height: theme.rem * 2.2, borderRadius: theme.rem * 0.45 }}
          contentFit="cover"
          accessibilityLabel={attachment.name}
        />
      ) : (
        <View
          style={{
            width: theme.rem * 2.2,
            height: theme.rem * 2.2,
            borderRadius: theme.rem * 0.45,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.brandSoft,
          }}
        >
          <Icon
            name={attachment.kind === 'voice' ? 'speech' : 'files'}
            size={theme.rem * 1.1}
            color={theme.colors.strong}
          />
        </View>
      )}

      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 0.78} numberOfLines={1}>
          {attachment.name}
        </YachaqText>
        {sizeLabel !== '' ? (
          <YachaqText role="code" muted size={theme.rem * 0.66} numberOfLines={1}>
            {sizeLabel}
          </YachaqText>
        ) : null}
      </View>

      {onRemove ? (
        <Pressable
          onPress={() => onRemove(attachment)}
          accessibilityRole="button"
          accessibilityLabel={t('attach.remove').replace('{name}', attachment.name)}
          hitSlop={8}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1, padding: theme.rem * 0.15 })}
        >
          <Icon name="close" size={theme.rem * 1.05} color={theme.colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface AttachmentTrayProps {
  attachments: PendingAttachment[];
  onRemove?: (attachment: PendingAttachment) => void;
  style?: StyleProp<ViewStyle>;
}

/** Horizontal tray of staged attachments shown above the composer input. */
export function AttachmentTray({ attachments, onRemove, style }: AttachmentTrayProps) {
  const theme = useTheme();
  if (attachments.length === 0) return null;

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.rem * 0.45,
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.rem * 0.55,
        },
        style,
      ]}
    >
      {attachments.map((attachment) => (
        <AttachmentPreview key={attachment.id} attachment={attachment} onRemove={onRemove} />
      ))}
    </View>
  );
}
