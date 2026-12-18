import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { listAgentProfiles, resolveAgentProfileId } from '@/api/agent-config';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useConnectionStore, type ConnectionStatus } from '@/state/connection-store';
import { useTheme } from '@/theme';
import { YachaqMark, Card, IconBtn, IconTile, ListRow, Screen, YachaqText } from '@/ui';
import type { IconName } from '@/ui';

/* ---------------------------------------------------------------- mock atoms */

/** Mono section label (mock `.sect-lbl`). */
function SectLabel({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.15} color={theme.colors.subtle} style={style}>
      {children}
    </YachaqText>
  );
}

/** Dot + mono label on a translucent brand pill (mock `.pill.brand`). */
function DotPill({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.45,
        paddingHorizontal: theme.rem * 0.8,
        paddingVertical: theme.rem * 0.37,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.brandSoft,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.brandLine,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="pill" color={theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Hairline list group (mock `.list`). */
function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.card,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** The real live socket state, in human words. */
function connectionText(status: ConnectionStatus, t: ReturnType<typeof useT>): string {
  switch (status) {
    case 'connected':
      return t('chat.status.connected');
    case 'connecting':
      return t('chat.status.connecting');
    case 'disconnected':
      return t('chat.status.disconnected');
    default:
      return t('chat.status.idle');
  }
}

/** One real destination row of the agent's actions list. */
interface Entry {
  icon: IconName;
  title: string;
  subtitle: string;
  href: '/memory' | '/settings/agent' | '/chats' | '/files' | '/knowledge' | '/agenda' | '/voice';
}

/**
 * Agente tab — name and status only, plus the clean actions list (design
 * gallery 5.1, simplified for everyday use). The heavy configuration editors
 * (system prompt, tool policy, unusable-response budget) moved to the
 * "Configuración del agente" screen; this tab just routes there and to the
 * agent's day-to-day surfaces. Every value rendered is real persisted config
 * or the real live connection state — nothing is mocked.
 */
export function AgentScreen() {
  const theme = useTheme();
  const t = useT();
  const connectionStatus = useConnectionStore((state) => state.status);

  /**
   * The connected agent's real display name, from the server's own profile
   * (`resolveAgentProfileId()` + the `agent_editor` catalog's real metadata
   * title). `null` while loading. Nothing here is invented or device-local:
   * when the server publishes no profile the label is the honest generic
   * "Agente", never a fabricated name.
   */
  const [agentName, setAgentName] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const resolved = await resolveAgentProfileId();
        if (cancelled) return;
        if (!resolved.ok) {
          setAgentName(translate(useLocaleStore.getState().locale, 'settings.agent.name.fallback'));
          return;
        }
        const catalog = await listAgentProfiles();
        if (cancelled) return;
        const row = catalog.ok
          ? catalog.value.find((entry) => entry.id === resolved.value)
          : undefined;
        const title = row === undefined ? '' : row.title.trim();
        // Real profile metadata title; the real profile id is the honest
        // fallback when the catalog publishes no title.
        setAgentName(title !== '' ? title : resolved.value);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const entries: Entry[] = [
    {
      icon: 'data',
      title: t('settings.nav.memory'),
      subtitle: t('settings.nav.memory.sub'),
      href: '/memory',
    },
    {
      icon: 'agent',
      title: t('settings.agent.title'),
      subtitle: t('settings.nav.agent.sub'),
      href: '/settings/agent',
    },
    {
      icon: 'chat',
      title: t('chat.chats.title'),
      subtitle: t('chat.chats.subtitle'),
      href: '/chats',
    },
    {
      icon: 'files',
      title: t('tabs.files'),
      subtitle: t('files.eyebrow'),
      href: '/files',
    },
    {
      icon: 'knowledge',
      title: t('settings.nav.knowledge'),
      subtitle: t('settings.nav.knowledge.sub'),
      href: '/knowledge',
    },
    {
      icon: 'scheduler',
      title: t('agenda.eyebrow'),
      subtitle: t('agenda.lead'),
      href: '/agenda',
    },
    {
      icon: 'speech',
      title: t('voice.eyebrow'),
      subtitle: t('voice.lead'),
      href: '/voice',
    },
  ];

  return (
    <Screen bottomInset={false}>
      {/* Top bar (mock `.topbar`): back + screen title. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.8,
          paddingHorizontal: theme.rem * 0.95,
          paddingTop: theme.rem * 0.8,
          paddingBottom: theme.rem * 0.8,
        }}
      >
        <IconBtn
          name="back"
          onPress={() => router.back()}
          accessibilityLabel={t('common.back')}
          style={{ width: 36, height: 36, borderRadius: theme.radius.card }}
        />
        <YachaqText role="body" weight={700} size={theme.rem * 1.25}>
          {t('settings.agent.eyebrow')}
        </YachaqText>
      </View>

      <View style={{ paddingHorizontal: theme.rem * 1.05, gap: theme.rem * 1.1 }}>
        {/* Hero (mock `.hero`): glyph, serif agent name, real live status. */}
        <Card plan style={{ alignItems: 'center', gap: theme.rem * 0.35, padding: theme.rem * 1.3 }}>
          <IconTile name="agent" size={62} solid>
            <YachaqMark size={34} onBrandGround />
          </IconTile>
          <YachaqText role="display" size={theme.rem * 1.55} numberOfLines={1} style={{ marginTop: theme.rem * 0.45 }}>
            {agentName ?? t('common.loading')}
          </YachaqText>
          <YachaqText role="body" muted size={theme.rem * 0.85}>
            {t('settings.agent.assistant')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.5, justifyContent: 'center', marginTop: theme.rem * 0.55 }}>
            <DotPill label={connectionText(connectionStatus, t)} />
          </View>
        </Card>

        {/* Actions — every row is a real route into a real surface. */}
        <SectLabel>{t('home.quick')}</SectLabel>
        <ListGroup>
          {entries.map((entry, index) => (
            <ListRow
              key={entry.href}
              icon={entry.icon}
              title={entry.title}
              subtitle={entry.subtitle}
              divider={index < entries.length - 1}
              onPress={() => router.push(entry.href)}
            />
          ))}
        </ListGroup>
      </View>
    </Screen>
  );
}
