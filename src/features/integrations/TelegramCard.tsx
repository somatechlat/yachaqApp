import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { ApiFailure } from '@/api/errors';
import {
  defaultTelegramBot,
  fetchPluginDefaultConfig,
  parseTelegramConfig,
  savePluginConfig,
  TELEGRAM_PLUGIN,
  telegramSettings,
  testTelegramBot,
  togglePlugin,
  type ConnectionTestResult,
  type PluginToggleState,
  type TelegramBotConfig,
  type TelegramChannelConfig,
} from '@/api/integrations';
import { useTheme } from '@/theme';
import { Button, Card, EmptyState, IconTile, Segment, Toggle, YachaqText } from '@/ui';

import {
  ActionNote,
  ChannelCardHeader,
  CommaListInput,
  FailureView,
  LabeledInput,
  TestResultView,
  type StatusTone,
} from './parts';

/**
 * Telegram — real BotFather bot wiring.
 *
 * The bots listed here are exactly the ones in the agent's
 * `_telegram_integration` config. "Probar conexión" calls the plugin's real
 * `test_connection`, which validates the token against Telegram; the result is
 * shown verbatim. Nothing is claimed without that real test — an untested bot
 * says "Configurado", never "Conectado".
 */
export function TelegramCard({
  config,
  toggle,
}: {
  config: TelegramChannelConfig;
  toggle: PluginToggleState;
}) {
  const theme = useTheme();

  const [draft, setDraft] = useState<TelegramChannelConfig>(config);
  const [pluginOn, setPluginOn] = useState<PluginToggleState>(toggle);

  const [testIndex, setTestIndex] = useState<number | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [testFailure, setTestFailure] = useState<ApiFailure | null>(null);
  const [actionFailure, setActionFailure] = useState<ApiFailure | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The parent unmounts the card while reloading, so `config`/`toggle` are
  // initial state; no prop re-sync is needed.

  const replaceBot = useCallback((index: number, bot: TelegramBotConfig) => {
    setDraft((prev) => ({
      ...prev,
      bots: prev.bots.map((item, i) => (i === index ? bot : item)),
    }));
  }, []);

  const runTest = useCallback(
    async (index: number, bot: TelegramBotConfig) => {
      setTesting(true);
      setTestIndex(index);
      setTestResult(null);
      setTestFailure(null);
      const res = await testTelegramBot(bot);
      if (!mounted.current) return;
      setTesting(false);
      if (res.ok) setTestResult(res.value);
      else setTestFailure(res.failure);
    },
    [],
  );

  const runSave = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    setSaving(true);
    const saved = await savePluginConfig(TELEGRAM_PLUGIN, telegramSettings(draft));
    if (!mounted.current) return;
    setSaving(false);
    if (saved.ok) setNote('Configuración guardada');
    else setActionFailure(saved.failure);
  }, [draft]);

  const onTogglePlugin = useCallback(async (value: boolean) => {
    setNote(null);
    setActionFailure(null);
    setToggling(true);
    const res = await togglePlugin(TELEGRAM_PLUGIN, value);
    if (!mounted.current) return;
    setToggling(false);
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setPluginOn(value ? 'enabled' : 'disabled');
    setNote(value ? 'Plugin de Telegram activado' : 'Plugin de Telegram desactivado');
  }, []);

  const restoreDefaults = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    const res = await fetchPluginDefaultConfig(TELEGRAM_PLUGIN);
    if (!mounted.current) return;
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setDraft(parseTelegramConfig(res.value));
    setNote('Valores predeterminados cargados — pulsa Guardar para aplicarlos');
  }, []);

  /* Status is honest: "Verificado" only after the real token test passes. */
  const hasToken = draft.bots.some((bot) => bot.token.trim() !== '');
  const status: { tone: StatusTone; label: string } =
    testResult !== null
      ? testResult.success
        ? { tone: 'connected', label: 'Verificado' }
        : { tone: 'attention', label: 'Error de prueba' }
      : !hasToken
        ? { tone: 'off', label: 'Sin configurar' }
        : pluginOn === 'disabled'
          ? { tone: 'off', label: 'Desactivado' }
          : { tone: 'off', label: 'Configurado' };

  return (
    <Card style={{ gap: theme.rem * 0.9 }}>
      <ChannelCardHeader
        icon={<IconTile name="chat" size={38} />}
        title={'Telegram'}
        subtitle={
          draft.bots.length === 0
            ? 'Sin bots configurados'
            : `${draft.bots.length} ${draft.bots.length === 1 ? 'bot configurado' : 'bots configurados'}`
        }
        status={status}
      />

      {draft.bots.length === 0 ? (
        <EmptyState
          icon="chat"
          title={'Sin bots'}
          body={'Crea un bot con @BotFather, pega aquí su token y habla con tu agente desde Telegram.'}
          action={{ label: 'Añadir bot', onPress: () => setDraft({ ...draft, bots: [defaultTelegramBot()] }) }}
        />
      ) : (
        draft.bots.map((bot, index) => (
          <Card
            key={index}
            inset
            style={{ gap: theme.rem * 0.7 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.7 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted style={{ flex: 1 }}>
                {bot.name.trim() !== '' ? bot.name : `Bot ${index + 1}`}
              </YachaqText>
              <Toggle
                value={bot.enabled}
                onChange={(enabled) => replaceBot(index, { ...bot, enabled })}
                accessibilityLabel={`Activar ${bot.name || `bot ${index + 1}`}`}
              />
            </View>

            <LabeledInput
              label={'Nombre'}
              value={bot.name}
              onChangeText={(name) => replaceBot(index, { ...bot, name })}
              placeholder={'my_bot'}
              mono
              autoCapitalize="none"
            />
            <LabeledInput
              label={'Token del bot'}
              value={bot.token}
              onChangeText={(token) => replaceBot(index, { ...bot, token })}
              placeholder={'123456789:AA…'}
              secure
              mono
              autoCapitalize="none"
            />

            <View style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {'Entrega de mensajes'}
              </YachaqText>
              <Segment
                options={[
                  { value: 'polling', label: 'Sondeo' },
                  { value: 'webhook', label: 'Webhook' },
                ]}
                value={bot.mode}
                onChange={(mode) => replaceBot(index, { ...bot, mode })}
                accessibilityLabel={'Modo de entrega del bot'}
              />
            </View>

            {bot.mode === 'webhook' ? (
              <>
                <LabeledInput
                  label={'URL del webhook'}
                  value={bot.webhookUrl}
                  onChangeText={(webhookUrl) => replaceBot(index, { ...bot, webhookUrl })}
                  placeholder={'https://tu-servidor'}
                  mono
                  keyboardType="url"
                  autoCapitalize="none"
                />
                <LabeledInput
                  label={'Secreto del webhook'}
                  value={bot.webhookSecret}
                  onChangeText={(webhookSecret) => replaceBot(index, { ...bot, webhookSecret })}
                  secure
                  mono
                  autoCapitalize="none"
                />
              </>
            ) : null}

            <CommaListInput
              label={'Usuarios permitidos'}
              value={bot.allowedUsers}
              onChange={(allowedUsers) => replaceBot(index, { ...bot, allowedUsers })}
              placeholder={'123456789, @usuario'}
              hint={'IDs o @usuario de Telegram. Con la lista vacía, cualquiera puede usar el bot.'}
            />

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
              <Button
                label={'Probar conexión'}
                variant="ghost"
                busy={testing && testIndex === index}
                disabled={testing && testIndex !== index}
                onPress={() => void runTest(index, bot)}
              />
              <Button
                label={'Eliminar bot'}
                variant="ghost"
                onPress={() => {
                  setDraft({ ...draft, bots: draft.bots.filter((_, i) => i !== index) });
                  if (testIndex === index) {
                    setTestIndex(null);
                    setTestResult(null);
                    setTestFailure(null);
                  }
                }}
              />
            </View>

            {testIndex === index && testResult !== null ? <TestResultView result={testResult} /> : null}
            {testIndex === index && testFailure !== null ? <FailureView failure={testFailure} /> : null}
          </Card>
        ))
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
        <Button
          label={'Añadir bot'}
          variant="ghost"
          onPress={() => setDraft({ ...draft, bots: [...draft.bots, defaultTelegramBot()] })}
        />
        <Button label={'Guardar'} busy={saving} onPress={() => void runSave()} />
        <Button label={'Restaurar valores'} variant="ghost" onPress={() => void restoreDefaults()} />
      </View>

      <View
        style={{
          gap: theme.rem * 0.55,
          paddingTop: theme.rem * 0.6,
          borderTopWidth: theme.space.hairline,
          borderTopColor: theme.colors.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.7 }}>
          <YachaqText role="body" weight={600} style={{ flex: 1 }}>
            {'Plugin activo'}
          </YachaqText>
          <Toggle
            value={pluginOn === 'enabled'}
            onChange={(value) => void onTogglePlugin(value)}
            accessibilityLabel={'Activar el plugin de Telegram'}
          />
        </View>
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {'Cada bot también necesita su propio interruptor «activo» arriba. Los cambios de token o modo reinician el bot al guardar.'}
        </YachaqText>
      </View>

      {actionFailure !== null ? <FailureView failure={actionFailure} /> : null}
      {note !== null ? <ActionNote text={note} accent /> : null}
      {toggling ? <ActionNote text={'Aplicando…'} /> : null}
    </Card>
  );
}
