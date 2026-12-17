import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { ApiFailure } from '@/api/errors';
import {
  defaultEmailHandler,
  EMAIL_PROVIDER_PRESETS,
  emailSettings,
  fetchPluginDefaultConfig,
  parseEmailConfig,
  savePluginConfig,
  EMAIL_PLUGIN,
  testEmailHandler,
  togglePlugin,
  type ConnectionTestResult,
  type EmailHandlerConfig,
  type EmailChannelConfig,
  type PluginToggleState,
} from '@/api/integrations';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Card, EmptyState, IconTile, Segment, Toggle, YachaqText } from '@/ui';

import {
  ActionNote,
  ChannelCardHeader,
  FailureView,
  LabeledInput,
  TestResultView,
  type StatusTone,
} from './parts';

/**
 * Email — real IMAP/Exchange + SMTP account wiring.
 *
 * Accounts listed here are exactly the `handlers[]` of the agent's
 * `_email_integration` config. "Probar conexión" calls the plugin's real
 * `test_connection` (incoming + outgoing checks; when every check passes the
 * agent sends a real test email to the inbox). Passwords are real credentials:
 * they travel only to the agent's config and are never logged.
 */
export function EmailCard({
  config,
  toggle,
}: {
  config: EmailChannelConfig;
  toggle: PluginToggleState;
}) {
  const theme = useTheme();
  const t = useT();

  const [draft, setDraft] = useState<EmailChannelConfig>(config);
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

  const replaceHandler = useCallback((index: number, handler: EmailHandlerConfig) => {
    setDraft((prev) => ({
      ...prev,
      handlers: prev.handlers.map((item, i) => (i === index ? handler : item)),
    }));
  }, []);

  const runTest = useCallback(async (index: number, handler: EmailHandlerConfig) => {
    setTesting(true);
    setTestIndex(index);
    setTestResult(null);
    setTestFailure(null);
    const res = await testEmailHandler(handler);
    if (!mounted.current) return;
    setTesting(false);
    if (res.ok) setTestResult(res.value);
    else setTestFailure(res.failure);
  }, []);

  const runSave = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    setSaving(true);
    const saved = await savePluginConfig(EMAIL_PLUGIN, emailSettings(draft));
    if (!mounted.current) return;
    setSaving(false);
    if (saved.ok) setNote(t('integrations.saved'));
    else setActionFailure(saved.failure);
  }, [draft, t]);

  const onTogglePlugin = useCallback(async (value: boolean) => {
    setNote(null);
    setActionFailure(null);
    setToggling(true);
    const res = await togglePlugin(EMAIL_PLUGIN, value);
    if (!mounted.current) return;
    setToggling(false);
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setPluginOn(value ? 'enabled' : 'disabled');
    setNote(value ? t('integrations.email.plugin.on') : t('integrations.email.plugin.off'));
  }, [t]);

  const restoreDefaults = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    const res = await fetchPluginDefaultConfig(EMAIL_PLUGIN);
    if (!mounted.current) return;
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setDraft(parseEmailConfig(res.value));
    setNote(t('integrations.defaultsLoaded'));
  }, [t]);

  /* Honest status: "Verificado" only after the real transport test passes. */
  const hasAccount = draft.handlers.some(
    (handler) => handler.username.trim() !== '' || handler.imapServer.trim() !== '',
  );
  const status: { tone: StatusTone; label: string } =
    testResult !== null
      ? testResult.success
        ? { tone: 'connected', label: t('integrations.status.verified') }
        : { tone: 'attention', label: t('integrations.status.testError') }
      : !hasAccount
        ? { tone: 'off', label: t('integrations.status.notConfigured') }
        : pluginOn === 'disabled'
          ? { tone: 'off', label: t('integrations.status.disabled') }
          : { tone: 'off', label: t('integrations.status.configured') };

  return (
    <Card style={{ gap: theme.rem * 0.9 }}>
      <ChannelCardHeader
        icon={<IconTile name="send" size={38} />}
        title={t('integrations.email.title')}
        subtitle={
          draft.handlers.length === 0
            ? t('integrations.email.noAccounts')
            : t(draft.handlers.length === 1 ? 'integrations.email.accounts.one' : 'integrations.email.accounts.many').replace(
                '{count}',
                String(draft.handlers.length),
              )
        }
        status={status}
      />

      {draft.handlers.length === 0 ? (
        <EmptyState
          icon="send"
          title={t('integrations.email.empty.title')}
          body={t('integrations.email.empty.body')}
          action={{
            label: t('integrations.email.addAccount'),
            onPress: () => setDraft({ ...draft, handlers: [defaultEmailHandler()] }),
          }}
        />
      ) : (
        draft.handlers.map((handler, index) => (
          <Card key={index} inset style={{ gap: theme.rem * 0.7 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.7 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted style={{ flex: 1 }}>
                {handler.name.trim() !== '' ? handler.name : handler.username.trim() !== '' ? handler.username : t('integrations.email.accountName').replace('{n}', String(index + 1))}
              </YachaqText>
              <Toggle
                value={handler.enabled}
                onChange={(enabled) => replaceHandler(index, { ...handler, enabled })}
                accessibilityLabel={t('integrations.email.toggleAccount').replace(
                  '{name}',
                  handler.name || t('integrations.email.accountNameLower').replace('{n}', String(index + 1)),
                )}
              />
            </View>

            <View style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {t('integrations.email.provider')}
              </YachaqText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.45 }}>
                {Object.entries(EMAIL_PROVIDER_PRESETS).map(([id, preset]) => (
                  <Button
                    key={id}
                    label={preset.label}
                    variant={handler.provider === id ? 'primary' : 'ghost'}
                    onPress={() => replaceHandler(index, applyProviderPreset(handler, id))}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {t('integrations.email.accountType')}
              </YachaqText>
              <Segment
                options={[
                  { value: 'imap', label: t('integrations.email.type.imap') },
                  { value: 'exchange', label: t('integrations.email.type.exchange') },
                ]}
                value={handler.accountType}
                onChange={(accountType) => replaceHandler(index, { ...handler, accountType })}
                accessibilityLabel={t('integrations.email.accountType.label')}
              />
            </View>

            <LabeledInput
              label={t('integrations.field.name')}
              value={handler.name}
              onChangeText={(name) => replaceHandler(index, { ...handler, name })}
              placeholder={t('integrations.email.name.placeholder')}
              mono
              autoCapitalize="none"
            />
            <LabeledInput
              label={t('integrations.field.user')}
              value={handler.username}
              onChangeText={(username) => replaceHandler(index, { ...handler, username })}
              placeholder={t('integrations.email.user.placeholder')}
              mono
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <LabeledInput
              label={t('integrations.field.password')}
              value={handler.password}
              onChangeText={(password) => replaceHandler(index, { ...handler, password })}
              secure
              mono
              autoCapitalize="none"
            />

            <View style={{ flexDirection: 'row', gap: theme.rem * 0.55 }}>
              <LabeledInput
                label={t('integrations.field.imapServer')}
                value={handler.imapServer}
                onChangeText={(imapServer) => replaceHandler(index, { ...handler, imapServer })}
                placeholder={'imap.gmail.com'}
                mono
                autoCapitalize="none"
                style={{ flex: 3 }}
              />
              <LabeledInput
                label={t('integrations.field.port')}
                value={String(handler.imapPort)}
                onChangeText={(text) =>
                  replaceHandler(index, {
                    ...handler,
                    imapPort: Number.parseInt(text.replace(/\D/g, ''), 10) || handler.imapPort,
                  })
                }
                keyboardType="number-pad"
                mono
                style={{ flex: 1 }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: theme.rem * 0.55 }}>
              <LabeledInput
                label={t('integrations.field.smtpServer')}
                value={handler.smtpServer}
                onChangeText={(smtpServer) => replaceHandler(index, { ...handler, smtpServer })}
                placeholder={'smtp.gmail.com'}
                mono
                autoCapitalize="none"
                style={{ flex: 3 }}
              />
              <LabeledInput
                label={t('integrations.field.port')}
                value={String(handler.smtpPort)}
                onChangeText={(text) =>
                  replaceHandler(index, {
                    ...handler,
                    smtpPort: Number.parseInt(text.replace(/\D/g, ''), 10) || handler.smtpPort,
                  })
                }
                keyboardType="number-pad"
                mono
                style={{ flex: 1 }}
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
              <Button
                label={t('integrations.test.run')}
                variant="ghost"
                busy={testing && testIndex === index}
                disabled={testing && testIndex !== index}
                onPress={() => void runTest(index, handler)}
              />
              <Button
                label={t('integrations.email.removeAccount')}
                variant="ghost"
                onPress={() => {
                  setDraft({ ...draft, handlers: draft.handlers.filter((_, i) => i !== index) });
                  if (testIndex === index) {
                    setTestIndex(null);
                    setTestResult(null);
                    setTestFailure(null);
                  }
                }}
              />
            </View>
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {t('integrations.email.testNote')}
            </YachaqText>

            {testIndex === index && testResult !== null ? <TestResultView result={testResult} /> : null}
            {testIndex === index && testFailure !== null ? <FailureView failure={testFailure} /> : null}
          </Card>
        ))
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
        <Button
          label={t('integrations.email.addAccount')}
          variant="ghost"
          onPress={() => setDraft({ ...draft, handlers: [...draft.handlers, defaultEmailHandler()] })}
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
            accessibilityLabel={t('integrations.email.plugin.toggle')}
          />
        </View>
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {t('integrations.email.plugin.hint')}
        </YachaqText>
      </View>

      {actionFailure !== null ? <FailureView failure={actionFailure} /> : null}
      {note !== null ? <ActionNote text={note} accent /> : null}
      {toggling ? <ActionNote text={t('integrations.applying')} /> : null}
    </Card>
  );
}

/** Fill servers/ports/account-type from the provider's real preset. */
function applyProviderPreset(handler: EmailHandlerConfig, providerId: string): EmailHandlerConfig {
  const preset = EMAIL_PROVIDER_PRESETS[providerId];
  if (preset === undefined) return handler;
  return {
    ...handler,
    provider: providerId,
    accountType: preset.accountType,
    imapServer: preset.imapServer,
    imapPort: preset.imapPort,
    smtpServer: preset.smtpServer,
    smtpPort: preset.smtpPort,
  };
}
