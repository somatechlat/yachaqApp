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
    if (saved.ok) setNote('Configuración guardada');
    else setActionFailure(saved.failure);
  }, [draft]);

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
    setNote(value ? 'Plugin de correo activado' : 'Plugin de correo desactivado');
  }, []);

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
    setNote('Valores predeterminados cargados — pulsa Guardar para aplicarlos');
  }, []);

  /* Honest status: "Verificado" only after the real transport test passes. */
  const hasAccount = draft.handlers.some(
    (handler) => handler.username.trim() !== '' || handler.imapServer.trim() !== '',
  );
  const status: { tone: StatusTone; label: string } =
    testResult !== null
      ? testResult.success
        ? { tone: 'connected', label: 'Verificado' }
        : { tone: 'attention', label: 'Error de prueba' }
      : !hasAccount
        ? { tone: 'off', label: 'Sin configurar' }
        : pluginOn === 'disabled'
          ? { tone: 'off', label: 'Desactivado' }
          : { tone: 'off', label: 'Configurado' };

  return (
    <Card style={{ gap: theme.rem * 0.9 }}>
      <ChannelCardHeader
        icon={<IconTile name="send" size={38} />}
        title={'Correo'}
        subtitle={
          draft.handlers.length === 0
            ? 'Sin cuentas configuradas'
            : `${draft.handlers.length} ${draft.handlers.length === 1 ? 'cuenta configurada' : 'cuentas configuradas'}`
        }
        status={status}
      />

      {draft.handlers.length === 0 ? (
        <EmptyState
          icon="send"
          title={'Sin cuentas'}
          body={'Conecta una bandeja IMAP o Exchange para que tu agente lea y responda correos.'}
          action={{
            label: 'Añadir cuenta',
            onPress: () => setDraft({ ...draft, handlers: [defaultEmailHandler()] }),
          }}
        />
      ) : (
        draft.handlers.map((handler, index) => (
          <Card key={index} inset style={{ gap: theme.rem * 0.7 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.7 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted style={{ flex: 1 }}>
                {handler.name.trim() !== '' ? handler.name : handler.username.trim() !== '' ? handler.username : `Cuenta ${index + 1}`}
              </YachaqText>
              <Toggle
                value={handler.enabled}
                onChange={(enabled) => replaceHandler(index, { ...handler, enabled })}
                accessibilityLabel={`Activar ${handler.name || `cuenta ${index + 1}`}`}
              />
            </View>

            <View style={{ gap: theme.rem * 0.35 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {'Proveedor'}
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
                {'Tipo de cuenta'}
              </YachaqText>
              <Segment
                options={[
                  { value: 'imap', label: 'IMAP' },
                  { value: 'exchange', label: 'Exchange' },
                ]}
                value={handler.accountType}
                onChange={(accountType) => replaceHandler(index, { ...handler, accountType })}
                accessibilityLabel={'Tipo de cuenta de correo'}
              />
            </View>

            <LabeledInput
              label={'Nombre'}
              value={handler.name}
              onChangeText={(name) => replaceHandler(index, { ...handler, name })}
              placeholder={'soporte'}
              mono
              autoCapitalize="none"
            />
            <LabeledInput
              label={'Usuario'}
              value={handler.username}
              onChangeText={(username) => replaceHandler(index, { ...handler, username })}
              placeholder={'tu@correo.com'}
              mono
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <LabeledInput
              label={'Contraseña'}
              value={handler.password}
              onChangeText={(password) => replaceHandler(index, { ...handler, password })}
              secure
              mono
              autoCapitalize="none"
            />

            <View style={{ flexDirection: 'row', gap: theme.rem * 0.55 }}>
              <LabeledInput
                label={'Servidor IMAP'}
                value={handler.imapServer}
                onChangeText={(imapServer) => replaceHandler(index, { ...handler, imapServer })}
                placeholder={'imap.gmail.com'}
                mono
                autoCapitalize="none"
                style={{ flex: 3 }}
              />
              <LabeledInput
                label={'Puerto'}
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
                label={'Servidor SMTP'}
                value={handler.smtpServer}
                onChangeText={(smtpServer) => replaceHandler(index, { ...handler, smtpServer })}
                placeholder={'smtp.gmail.com'}
                mono
                autoCapitalize="none"
                style={{ flex: 3 }}
              />
              <LabeledInput
                label={'Puerto'}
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
                label={'Probar conexión'}
                variant="ghost"
                busy={testing && testIndex === index}
                disabled={testing && testIndex !== index}
                onPress={() => void runTest(index, handler)}
              />
              <Button
                label={'Eliminar cuenta'}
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
              {'Si las pruebas pasan, el agente envía un correo de prueba real a esta bandeja.'}
            </YachaqText>

            {testIndex === index && testResult !== null ? <TestResultView result={testResult} /> : null}
            {testIndex === index && testFailure !== null ? <FailureView failure={testFailure} /> : null}
          </Card>
        ))
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
        <Button
          label={'Añadir cuenta'}
          variant="ghost"
          onPress={() => setDraft({ ...draft, handlers: [...draft.handlers, defaultEmailHandler()] })}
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
            accessibilityLabel={'Activar el plugin de correo'}
          />
        </View>
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {'Cada cuenta también necesita su propio interruptor «activa» arriba.'}
        </YachaqText>
      </View>

      {actionFailure !== null ? <FailureView failure={actionFailure} /> : null}
      {note !== null ? <ActionNote text={note} accent /> : null}
      {toggling ? <ActionNote text={'Aplicando…'} /> : null}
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
