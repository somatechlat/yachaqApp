import { Image } from 'expo-image';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Icon, YachaqText } from '@/ui';

import type { MessageAttachment } from './media-model';
import { useCachedAttachment } from './useCachedAttachment';

/**
 * Full-screen image viewer — an in-screen `Modal` (never a new route) with a
 * near-black backdrop, `contain` fit, a 44px close button and the real
 * filename at the bottom. The bytes shown are the same real ones the bubble
 * preview resolved (cached), so opening is instant.
 */

interface ViewerContentProps {
  attachment: MessageAttachment;
  onClose: () => void;
}

function ViewerContent({ attachment, onClose }: ViewerContentProps) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const cached = useCachedAttachment(attachment);

  return (
    <View style={{ flex: 1, backgroundColor: '#0b0b0c' }}>
      {cached.status === 'ready' && cached.uri !== null ? (
        <Image
          source={{ uri: cached.uri }}
          style={{ flex: 1 }}
          contentFit="contain"
          accessibilityLabel={attachment.name}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.rem * 0.6 }}>
          {cached.status === 'loading' ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <YachaqText role="body" color="#ffffff" size={theme.rem * 0.92}>
                {t('chat.media.image_error')}
              </YachaqText>
              <Pressable
                onPress={cached.retry}
                accessibilityRole="button"
                accessibilityLabel={t('common.retry')}
                hitSlop={10}
                style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.rem * 0.6 }}
              >
                <YachaqText role="body" weight={600} color="#ff7a33" size={theme.rem * 0.9}>
                  {t('common.retry')}
                </YachaqText>
              </Pressable>
            </>
          )}
        </View>
      )}

      {/* 44px close control, clear of the notch / status bar. */}
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        style={{
          position: 'absolute',
          top: Math.max(insets.top, 12) + 4,
          left: 12,
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <Icon name="close" size={22} color="#ffffff" />
      </Pressable>

      {/* Real filename, small and quiet, above the home indicator. */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: Math.max(insets.bottom, 12) + 8,
          alignItems: 'center',
          paddingHorizontal: theme.rem * 1.2,
        }}
      >
        <YachaqText role="code" color="rgba(255,255,255,0.72)" size={theme.rem * 0.72} numberOfLines={1}>
          {attachment.name}
        </YachaqText>
      </View>
    </View>
  );
}

export interface ImageViewerProps {
  /** The real attachment to show full-screen (`null` = closed). */
  attachment: MessageAttachment | null;
  onClose: () => void;
}

export function ImageViewer({ attachment, onClose }: ImageViewerProps) {
  return (
    <Modal
      visible={attachment !== null}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {attachment !== null ? <ViewerContent attachment={attachment} onClose={onClose} /> : null}
    </Modal>
  );
}
