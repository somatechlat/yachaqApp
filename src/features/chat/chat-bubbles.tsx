/**
 * Chat transcript renderers — bubbles, the grouped "work" card and notes.
 *
 * Every renderer draws real `AgentLogItem` data (`chat-blocks.ts` groups the
 * stream; this file draws it): user/agent prose with real attachments via
 * `MessageMedia`, the optimistic `PendingBubble` for a real payload in flight
 * (honest send lifecycle: real progress text, real failure + retry), the
 * collapsible work card (detail-governed, tool args opt-in) and note rows.
 * Agent words render verbatim (docs/code/api.md R4). Split out of
 * `ChatScreen.tsx` (`docs/code/features-chat.md` §2).
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { AgentLogItem } from '@/api/chat';
import { localizeApiFailure } from '@/api/errors';
import { useT, useLocaleStore } from '@/i18n';
import type { PendingMessage } from '@/state/chat-store';
import type { DetailLevel } from '@/state/ui-preferences-store';
import { useTheme } from '@/theme';
import { rem } from '@/theme/tokens';
import { Icon, YachaqMark, YachaqText } from '@/ui';
import { KVPS_KEYS, LOG_TYPE_KEYS } from './chat-blocks';
import {
  attachmentFromPending,
  attachmentsFromItem,
  MessageMedia,
  type MessageAttachment,
} from './media';

/** AI avatar — the brand mark on a tile (mock `.av.ai`). */
function AiAvatar() {
  const theme = useTheme();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: theme.colors.card,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqMark size={20} />
    </View>
  );
}

/** Human avatar — brand fill with the "TÚ" mark (mock `.av.me`). */
function UserAvatar() {
  const theme = useTheme();
  const t = useT();
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.brand,
      }}
    >
      <YachaqText role="pill" size={rem * 0.62} color={theme.colors.onUser}>
        {t('chat.avatar.you')}
      </YachaqText>
    </View>
  );
}

/** Optimistic bubble for a real payload in flight (see `chat-store` docs). */
export function PendingBubble({
  pending,
  onOpenImage,
  onRetry,
}: {
  pending: PendingMessage;
  onOpenImage: (attachment: MessageAttachment) => void;
  onRetry: (key: string) => void;
}) {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const attachments = pending.attachments.map(attachmentFromPending);

  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <View
        style={{
          maxWidth: '82%',
          backgroundColor: theme.colors.brand,
          borderColor: theme.colors.brand,
          borderWidth: 1,
          borderRadius: 15,
          borderBottomRightRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
          gap: rem * 0.45,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={pending.text}
          tone="user"
          transcribePhase={pending.voice?.status === 'running' ? pending.voice.phase : null}
          onOpenImage={onOpenImage}
        />

        {/* Honest send lifecycle: real progress text, real failure + retry. */}
        {pending.sendState === 'sending' ? (
          <YachaqText role="code" size={rem * 0.66} color={theme.colors.onUser}>
            {t('chat.sending')}
          </YachaqText>
        ) : null}
        {pending.sendState === 'failed' && pending.error !== null ? (
          <View style={{ gap: rem * 0.25 }}>
            <YachaqText role="body" size={rem * 0.78} color={theme.colors.onUser}>
              {localizeApiFailure(pending.error, locale)}
            </YachaqText>
            <Pressable
              onPress={() => onRetry(pending.key)}
              accessibilityRole="button"
              accessibilityLabel={t('common.retry')}
              hitSlop={8}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <YachaqText role="body" weight={700} size={rem * 0.82} color={theme.colors.onUser}>
                {t('common.retry')}
              </YachaqText>
            </Pressable>
          </View>
        ) : null}
      </View>
      <UserAvatar />
    </View>
  );
}

export function UserBubble({
  item,
  onOpenImage,
}: {
  item: AgentLogItem;
  onOpenImage: (attachment: MessageAttachment) => void;
}) {
  const theme = useTheme();
  const attachments = attachmentsFromItem(item);
  if (attachments.length === 0 && item.content === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <View
        style={{
          maxWidth: '82%',
          backgroundColor: theme.colors.brand,
          borderColor: theme.colors.brand,
          borderWidth: 1,
          borderRadius: 15,
          borderBottomRightRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={item.content}
          tone="user"
          onOpenImage={onOpenImage}
        />
      </View>
      <UserAvatar />
    </View>
  );
}

export function AgentBubble({
  item,
  onOpenImage,
}: {
  item: AgentLogItem;
  onOpenImage: (attachment: MessageAttachment) => void;
}) {
  const theme = useTheme();
  const attachments = attachmentsFromItem(item);
  return (
    <View style={{ flexDirection: 'row', gap: rem * 0.65, marginTop: rem * 0.9 }}>
      <AiAvatar />
      <View
        style={{
          maxWidth: '84%',
          backgroundColor: theme.colors.messageBg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          borderRadius: 15,
          borderBottomLeftRadius: 5,
          paddingHorizontal: rem * 0.88,
          paddingVertical: rem * 0.73,
        }}
      >
        <MessageMedia
          attachments={attachments}
          text={item.content}
          tone="agent"
          onOpenImage={onOpenImage}
        />
      </View>
    </View>
  );
}

function StepDetail({ item, showArgs }: { item: AgentLogItem; showArgs: boolean }) {
  const theme = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const args =
    showArgs && item.kvps !== null
      ? Object.entries(item.kvps)
          .filter(([key]) => key === 'tool_name' || key === 'tool_args' || key === 'args')
          .map(([key, value]) => {
            const labelKey = KVPS_KEYS[key];
            return `${labelKey !== undefined ? t(labelKey) : key}: ${String(value)}`;
          })
          .join('\n')
      : '';
  const body = [args, item.content].filter((text) => text !== '').join('\n');

  return (
    <Pressable
      onPress={() => setOpen((value) => !value)}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: rem * 0.55,
        paddingHorizontal: rem * 0.85,
        paddingVertical: rem * 0.58,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: theme.colors.brand,
          marginTop: rem * 0.38,
          flexShrink: 0,
        }}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} muted size={rem * 0.78} numberOfLines={open ? undefined : 1}>
          {item.heading || t(LOG_TYPE_KEYS[item.type]) || item.type}
        </YachaqText>
        {open && body !== '' ? (
          <YachaqText role="code" muted size={rem * 0.68} style={{ marginTop: rem * 0.3 }}>
            {body}
          </YachaqText>
        ) : null}
      </View>
      <Icon name="chevron" size={13} color={theme.colors.subtle} />
    </Pressable>
  );
}

/** The grouped agent "work" card (mock `.tool`) — collapsible, detail-governed. */
export function ProcessCard({ items, detail, showArgs }: { items: AgentLogItem[]; detail: DetailLevel; showArgs: boolean }) {
  const theme = useTheme();
  const t = useT();
  const [open, setOpen] = useState(detail === 'all');

  const visible = items;

  return (
    <View
      style={{
        marginTop: rem * 0.85,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((value) => !value)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: rem * 0.5, paddingHorizontal: rem * 0.85, paddingVertical: rem * 0.7 }}
      >
        <Icon name="settings" size={15} color={theme.colors.brand} />
        <YachaqText role="pill" color={theme.colors.brand}>
          {t('chat.work.title')}
        </YachaqText>
        <View
          style={{
            marginLeft: 'auto',
            backgroundColor: theme.colors.chip,
            borderRadius: 999,
            paddingHorizontal: rem * 0.5,
            paddingVertical: rem * 0.12,
          }}
        >
          <YachaqText role="pill" size={rem * 0.58} color={theme.colors.brand}>
            {(items.length === 1 ? t('chat.work.steps_one') : t('chat.work.steps_many')).replace(
              '{count}',
              String(items.length),
            )}
          </YachaqText>
        </View>
        <Icon name="chevron" size={14} color={theme.colors.subtle} />
      </Pressable>
      {open
        ? visible.map((item) => <StepDetail key={item.no} item={item} showArgs={showArgs} />)
        : null}
    </View>
  );
}

export function NoteRow({ item }: { item: AgentLogItem }) {
  const theme = useTheme();
  const accent = item.type === 'error' || item.type === 'warning';
  return (
    <View style={{ flexDirection: 'row', gap: rem * 0.6, marginTop: rem * 0.6, marginLeft: 30 + rem * 0.6 }}>
      <Icon name="info" size={13} color={accent ? theme.colors.brand : theme.colors.muted} />
      <YachaqText role="code" muted={!accent} accent={accent} size={rem * 0.7} style={{ flex: 1 }}>
        {item.heading || item.content}
      </YachaqText>
    </View>
  );
}
