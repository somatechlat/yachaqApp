import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { connectAgentSocket } from '@/api/socket';
import { useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useConnectionStore, type ConnectionStatus } from '@/state/connection-store';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  Eyebrow,
  HeroText,
  IndentBlock,
  Pill,
  Screen,
  YachaqText,
} from '@/ui';

const STATUS_KEYS: Record<ConnectionStatus, MessageKey> = {
  idle: 'chat.status.idle',
  connecting: 'chat.status.connecting',
  connected: 'chat.status.connected',
  disconnected: 'chat.status.disconnected',
};

/**
 * Chat tab — the live session view (design doc §5, §6). The conversation itself
 * lives on the Yachaq.ai server (the message pipeline ships with the chat
 * slice); this screen owns what a companion client must own: the real Socket.IO
 * connection to the paired server and its event stream.
 */
export function ChatScreen() {
  const theme = useTheme();
  const t = useT();
  const sessionStatus = useSessionStore((state) => state.status);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const status = useConnectionStore((state) => state.status);
  const events = useConnectionStore((state) => state.events);

  useFocusEffect(
    useCallback(() => {
      if (sessionStatus === 'paired' && serverUrl !== null) {
        void connectAgentSocket(serverUrl).catch((error: unknown) => {
          useConnectionStore
            .getState()
            .pushEvent('error', error instanceof Error ? error.message : String(error));
        });
      }
    }, [sessionStatus, serverUrl]),
  );

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <Eyebrow label={t('chat.eyebrow')} />
        <HeroText>{t('chat.hero')}</HeroText>
        <IndentBlock>
          <YachaqText role="lead">
            {sessionStatus === 'paired' ? t('chat.lead') : t('chat.not_paired.lead')}
          </YachaqText>
        </IndentBlock>
      </View>

      {sessionStatus !== 'paired' ? (
        <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
          <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
            <YachaqText muted>{t('welcome.note')}</YachaqText>
            <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
          </Card>
        </View>
      ) : (
        <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
          <Card style={{ gap: theme.space.gutter * 0.5 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {t('chat.status.title')}
              </YachaqText>
              <Pill
                label={t(STATUS_KEYS[status])}
                variant={status === 'connected' ? 'brand' : 'outline'}
              />
            </View>
            <YachaqText role="code">{serverUrl ?? t('device.none')}</YachaqText>
          </Card>

          <Card inset style={{ gap: theme.space.gutter * 0.5 }}>
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('chat.events.title')}
            </YachaqText>
            {events.length === 0 ? (
              <YachaqText muted>{t('chat.events.empty')}</YachaqText>
            ) : (
              events.map((event) => (
                <View
                  key={event.id}
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    gap: theme.space.gutter * 0.5,
                  }}
                >
                  <YachaqText role="eyebrow" tracking={0.2} accent>
                    {event.kind}
                  </YachaqText>
                  <YachaqText role="code" muted style={{ flexShrink: 1 }}>
                    {event.detail}
                  </YachaqText>
                  <YachaqText role="code" muted>
                    {formatClock(event.at)}
                  </YachaqText>
                </View>
              ))
            )}
          </Card>
        </View>
      )}
    </Screen>
  );
}

function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
