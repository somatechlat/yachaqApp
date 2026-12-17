import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from '@/ui';

import type { MessageAttachment } from './media-model';
import { useCachedAttachment } from './useCachedAttachment';

/**
 * In-bubble image preview — real image bytes from the agent's upload store
 * (or the real local file at send time), cover-cropped in a fixed rounded
 * frame so there is no layout jump while loading. Tap opens the full-screen
 * viewer. Loading is an honest spinner in the exact final frame; failure is
 * honest text with a real retry — never a placeholder image.
 */

export interface AttachmentImageProps {
  attachment: MessageAttachment;
  width: number;
  height: number;
  onOpen: (attachment: MessageAttachment) => void;
}

export function AttachmentImage({ attachment, width, height, onOpen }: AttachmentImageProps) {
  const theme = useTheme();
  const t = useT();
  const cached = useCachedAttachment(attachment);
  const [decoded, setDecoded] = useState(false);
  const [decodeFailed, setDecodeFailed] = useState(false);

  const failed = cached.status === 'error' || decodeFailed;

  const onRetry = useCallback(() => {
    setDecodeFailed(false);
    setDecoded(false);
    cached.retry();
  }, [cached]);

  return (
    <Pressable
      onPress={() => {
        if (!failed) onOpen(attachment);
      }}
      disabled={failed}
      accessibilityRole="button"
      accessibilityLabel={t('chat.media.view_image').replace('{name}', attachment.name)}
      style={{
        width,
        height,
        borderRadius: 15,
        overflow: 'hidden',
        backgroundColor: theme.colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {failed ? (
        <View style={{ alignItems: 'center', gap: theme.rem * 0.35, paddingHorizontal: theme.rem * 0.7 }}>
          <YachaqText
            role="body"
            accent
            size={theme.rem * 0.78}
            style={{ textAlign: 'center' }}
          >
            {t('chat.media.image_error')}
          </YachaqText>
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            hitSlop={10}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.rem * 0.5 }}
          >
            <YachaqText role="body" weight={600} color={theme.colors.brand} size={theme.rem * 0.8}>
              {t('common.retry')}
            </YachaqText>
          </Pressable>
        </View>
      ) : (
        <>
          {cached.uri !== null ? (
            <Image
              source={{ uri: cached.uri }}
              style={{ width, height }}
              contentFit="cover"
              transition={120}
              onLoad={() => setDecoded(true)}
              onError={() => setDecodeFailed(true)}
              accessibilityLabel={attachment.name}
            />
          ) : null}
          {!decoded ? (
            <View
              style={{
                position: 'absolute',
                width,
                height,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.surfaceAlt,
              }}
            >
              <ActivityIndicator color={theme.colors.brand} />
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
}
