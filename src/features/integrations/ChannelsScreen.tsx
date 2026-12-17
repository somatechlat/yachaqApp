import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import type { ApiFailure } from '@/api/errors';
import {
  EMAIL_PLUGIN,
  fetchPluginConfig,
  fetchPluginToggleStatus,
  parseEmailConfig,
  parseTelegramConfig,
  parseWhatsappConfig,
  TELEGRAM_PLUGIN,
  WHATSAPP_PLUGIN,
  type EmailChannelConfig,
  type JsonObject,
  type PluginToggleState,
  type TelegramChannelConfig,
  type WhatsappChannelConfig,
} from '@/api/integrations';
import { useT } from '@/i18n';
import { useSessionStore } from '@/state/session-store';
import { useTheme } from '@/theme';
import { Button, Card, Eyebrow, HeroText, IndentBlock, Screen, YachaqText } from '@/ui';

import { EmailCard } from './EmailCard';
import { FailureView, LoadingBlock } from './parts';
import { TelegramCard } from './TelegramCard';
import { WhatsappCard } from './WhatsappCard';

/**
 * Canales — connect WhatsApp, Telegram and Email to the paired agent.
 *
 * The screen is a real settings surface for the agent's channel plugins: the
 * plugin configs come from `POST /api/plugins { action: 'get_config' }`, saves
 * go back through `save_config`, and enable/disable uses `toggle_plugin`.
 * Statuses come from the plugins' real connection endpoints. There are no
 * decorative "connected" states anywhere — an unverified channel says
 * "Configurado" or "Sin datos", never "Conectado".
 */

type ChannelState<T> =
  | { status: 'loading' }
  | { status: 'error'; failure: ApiFailure }
  | { status: 'ready'; config: T; toggle: PluginToggleState };

async function loadChannel<T>(
  pluginName: string,
  parse: (settings: JsonObject) => T,
): Promise<ChannelState<T>> {
  const [configRes, toggleRes] = await Promise.all([
    fetchPluginConfig(pluginName),
    fetchPluginToggleStatus(pluginName),
  ]);
  if (!configRes.ok) return { status: 'error', failure: configRes.failure };
  if (!toggleRes.ok) return { status: 'error', failure: toggleRes.failure };
  return { status: 'ready', config: parse(configRes.value.settings), toggle: toggleRes.value };
}

export function ChannelsScreen() {
  const theme = useTheme();
  const t = useT();
  const sessionStatus = useSessionStore((state) => state.status);
  const paired = sessionStatus === 'paired';

  const [whatsapp, setWhatsapp] = useState<ChannelState<WhatsappChannelConfig>>({ status: 'loading' });
  const [telegram, setTelegram] = useState<ChannelState<TelegramChannelConfig>>({ status: 'loading' });
  const [email, setEmail] = useState<ChannelState<EmailChannelConfig>>({ status: 'loading' });

  const reload = useCallback(async () => {
    const [wa, tg, em] = await Promise.all([
      loadChannel(WHATSAPP_PLUGIN, parseWhatsappConfig),
      loadChannel(TELEGRAM_PLUGIN, parseTelegramConfig),
      loadChannel(EMAIL_PLUGIN, parseEmailConfig),
    ]);
    setWhatsapp(wa);
    setTelegram(tg);
    setEmail(em);
  }, []);

  /** Retry from an error card: show the loading state, then refetch. */
  const startReload = useCallback(() => {
    setWhatsapp({ status: 'loading' });
    setTelegram({ status: 'loading' });
    setEmail({ status: 'loading' });
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!paired) return;
    let cancelled = false;
    void (async () => {
      await reload();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [paired, reload]);

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <Eyebrow label={'Canales'} />
        <HeroText>{'Conecta tus cuentas'}</HeroText>
        <IndentBlock>
          <YachaqText role="lead">
            {'Habla con tu agente por WhatsApp, Telegram o correo.'}
          </YachaqText>
        </IndentBlock>
      </View>

      <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
        {!paired ? (
          <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="card">{t('chat.not_paired.title')}</YachaqText>
            <YachaqText muted>{t('chat.not_paired.lead')}</YachaqText>
            <Button label={t('welcome.cta')} onPress={() => router.push('/pair/welcome')} />
          </Card>
        ) : (
          <>
            <ChannelBlock state={whatsapp} onRetry={startReload}>
              {(config, toggle) => <WhatsappCard config={config} toggle={toggle} />}
            </ChannelBlock>
            <ChannelBlock state={telegram} onRetry={startReload}>
              {(config, toggle) => <TelegramCard config={config} toggle={toggle} />}
            </ChannelBlock>
            <ChannelBlock state={email} onRetry={startReload}>
              {(config, toggle) => <EmailCard config={config} toggle={toggle} />}
            </ChannelBlock>

            <Card inset style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="body" muted size={theme.rem * 0.82}>
                {
                  'Los tokens y contraseñas viajan solo hacia tu agente y viven en su configuración. Esta app no los guarda ni los registra.'
                }
              </YachaqText>
            </Card>
          </>
        )}
      </View>
    </Screen>
  );
}

/** Per-channel load state: spinner → honest error → the real config card. */
function ChannelBlock<T>({
  state,
  onRetry,
  children,
}: {
  state: ChannelState<T>;
  onRetry: () => void;
  children: (config: T, toggle: PluginToggleState) => ReactNode;
}) {
  const theme = useTheme();
  const t = useT();
  if (state.status === 'loading') return <LoadingBlock />;
  if (state.status === 'error') {
    return (
      <Card style={{ gap: theme.rem * 0.7 }}>
        <FailureView failure={state.failure} />
        <Button label={t('common.retry')} variant="primary" onPress={onRetry} />
      </Card>
    );
  }
  return <>{children(state.config, state.toggle)}</>;
}
