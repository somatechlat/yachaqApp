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
import { useT } from '@/i18n';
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
  const t = useT();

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
    if (saved.ok) setNote(t('integrations.saved'));
    else setActionFailure(saved.failure);
  }, [draft, t]);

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
    setNote(value ? t('integrations.telegram.plugin.on') : t('integrations.telegram.plugin.off'));
  }, [t]);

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
    setNote(t('integrations.defaultsLoaded'));
  }, [t]);

  /* Status is honest: "Verificado" only after the real token test passes. */
  const hasToken = draft.bots.some((bot) => bot.token.trim() !== '');
  const status: { tone: StatusTone; label: string } =
    testResult !== null
      ? testResult.success
        ? { tone: 'connected', label: t('integrations.status.verified') }
        : { tone: 'attention', label: t('integrations.status.testError') }
      : !hasToken
        ? { tone: 'off', label: t('integrations.status.notConfigured') }
        : pluginOn === 'disabled'
          ? { tone: 'off', label: t('integrations.status.disabled') }
          : { tone: 'off', label: t('integrations.status.configured') };

  return (
    <Card style={{ gap: theme.rem * 0.9 }}>
      <ChannelCardHeader
        icon={<IconTile name="chat" size={38} />}
        title={'Telegram'}
        subtitle={
          draft.bots.length === 0
            ? t('integrations.telegram.noBots')
            : t(draft.bots.length === 1 ? 'integrations.telegram.bots.one' : 'integrations.telegram.bots.many').replace(
                '{count}',
                String(draft.bots.length),
              )
        }
        status={status}
      />

      {draft.bots.length === 0 ? (
        <EmptyState
          icon="chat"
          title={t('integrations.telegram.empty.title')}
          body={t('integrations.telegram.empty.body')}
          action={{ label: t('integrations.telegram.addBot'), onPress: () => setDraft({ ...draft, bots: [defaultTelegramBot()] }) }}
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
                {bot.name.trim() !== '' ? bot.name : t('integrations.telegram.botName').replace('{n}', String(index + 1))}
              </YachaqText>
              <Toggle
                value={bot.enabled}
                onChange={(enabled) => replaceBot(index, { ...bot, enabled })}
                accessibilityLabel={t('integrations.telegram.toggleBot').replace(
                  '{name}',
                  bot.name || t('integrations.telegram.botNameLower').replace('{n}', String(index + 1)),
                )}
              />
            </View>

            <LabeledInput
              label={t('integrations.field.name')}
              value={bot.name}
              onChangeText={(name) => replaceBot(index, { ...bot, name })}
              placeholder={t('integrations.telegram.name.placeholder')}
              mono
              autoCapitalize="none"
            />
            <LabeledInput
              label={t('integrations.telegram.botToken')}
              value={bot.token}
              onChangeText={(token) => replaceBot(index, { ...bot, token })}
              placeholder={t('integrations.telegram.token.placeholder')}
              secure
              mono
              autoCapitalize="none"
            />

            <View style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {t('integrations.telegram.delivery')}
              </YachaqText>
              <Segment
                options={[
                  { value: 'polling', label: t('integrations.telegram.mode.polling') },
                  { value: 'webhook', label: t('integrations.telegram.mode.webhook') },
                ]}
                value={bot.mode}
                onChange={(mode) => replaceBot(index, { ...bot, mode })}
                accessibilityLabel={t('integrations.telegram.mode.label')}
              />
            </View>

            {bot.mode === 'webhook' ? (
              <>
                <LabeledInput
                  label={t('integrations.telegram.webhookUrl')}
                  value={bot.webhookUrl}
                  onChangeText={(webhookUrl) => replaceBot(index, { ...bot, webhookUrl })}
                  placeholder={t('integrations.telegram.webhookUrl.placeholder')}
                  mono
                  keyboardType="url"
                  autoCapitalize="none"
                />
                <LabeledInput
                  label={t('integrations.telegram.webhookSecret')}
                  value={bot.webhookSecret}
                  onChangeText={(webhookSecret) => replaceBot(index, { ...bot, webhookSecret })}
                  secure
                  mono
                  autoCapitalize="none"
                />
              </>
            ) : null}

            <CommaListInput
              label={t('integrations.telegram.allowedUsers')}
              value={bot.allowedUsers}
              onChange={(allowedUsers) => replaceBot(index, { ...bot, allowedUsers })}
              placeholder={t('integrations.telegram.allowedUsers.placeholder')}
              hint={t('integrations.telegram.allowedUsers.hint')}
            />

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
              <Button
                label={t('integrations.test.run')}
                variant="ghost"
                busy={testing && testIndex === index}
                disabled={testing && testIndex !== index}
                onPress={() => void runTest(index, bot)}
              />
              <Button
                label={t('integrations.telegram.removeBot')}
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
          label={t('integrations.telegram.addBot')}
          variant="ghost"
          onPress={() => setDraft({ ...draft, bots: [...draft.bots, defaultTelegramBot()] })}
        />
        <Button label={t('common.save')} busy={saving} onPress={() => void runSave()} />
        <Button label={t('integrations.restoreDefaults')} variant="ghost" onPress={() => void restoreDefaults()} />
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
            {t('integrations.plugin.active')}
          </YachaqText>
          <Toggle
            value={pluginOn === 'enabled'}
            onChange={(value) => void onTogglePlugin(value)}
            accessibilityLabel={t('integrations.telegram.plugin.toggle')}
          />
        </View>
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {t('integrations.telegram.plugin.hint')}
        </YachaqText>
      </View>

      {actionFailure !== null ? <FailureView failure={actionFailure} /> : null}
      {note !== null ? <ActionNote text={note} accent /> : null}
      {toggling ? <ActionNote text={t('integrations.applying')} /> : null}
    </Card>
  );
}
