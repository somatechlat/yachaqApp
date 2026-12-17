import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Image } from 'expo-image';

import type { ApiFailure } from '@/api/errors';
import {
  disconnectWhatsapp,
  fetchPluginDefaultConfig,
  fetchWhatsappQr,
  parseWhatsappConfig,
  savePluginConfig,
  testWhatsappConnection,
  togglePlugin,
  whatsappSettings,
  WHATSAPP_PLUGIN,
  type ConnectionTestResult,
  type PluginToggleState,
  type WhatsappChannelConfig,
  type WhatsappQrState,
} from '@/api/integrations';
import { useLocaleStore, useT } from '@/i18n';
import { translate } from '@/i18n/messages';
import { useTheme } from '@/theme';
import { Button, Card, IconTile, Segment, Toggle, YachaqText } from '@/ui';

import {
  ActionNote,
  ChannelCardHeader,
  CommaListInput,
  FailureView,
  TestResultView,
  type StatusTone,
} from './parts';

/**
 * WhatsApp — the flagship pairing flow.
 *
 * Every state on this card is real: the status pill comes from the bridge's
 * own health endpoint, "Vincular con QR" fetches the real pairing QR from the
 * Baileys bridge (`qr_code`) and polls until the bridge reports `connected`,
 * and Desconectar really stops the bridge and deletes its session. Nothing is
 * faked: when the agent cannot be reached the card says so.
 */
export function WhatsappCard({
  config,
  toggle,
}: {
  config: WhatsappChannelConfig;
  toggle: PluginToggleState;
}) {
  const theme = useTheme();
  const t = useT();

  const [draft, setDraft] = useState<WhatsappChannelConfig>(config);
  const [pluginOn, setPluginOn] = useState<PluginToggleState>(toggle);

  /* Real bridge health (read-only `test_connection`). */
  const [health, setHealth] = useState<ConnectionTestResult | null>(null);
  const [healthFailure, setHealthFailure] = useState<ApiFailure | null>(null);

  /* Real QR pairing state. */
  const [pairing, setPairing] = useState(false);
  const [qrState, setQrState] = useState<WhatsappQrState | null>(null);
  const [qrFailure, setQrFailure] = useState<ApiFailure | null>(null);

  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [testFailure, setTestFailure] = useState<ApiFailure | null>(null);
  const [actionFailure, setActionFailure] = useState<ApiFailure | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The parent unmounts the card while reloading, so `config`/`toggle` are
  // initial state; no prop re-sync is needed.

  const refreshHealth = useCallback(async () => {
    const res = await testWhatsappConnection(config.bridgePort);
    if (!mounted.current) return;
    if (res.ok) {
      setHealth(res.value);
      setHealthFailure(null);
    } else {
      setHealth(null);
      setHealthFailure(res.failure);
    }
  }, [config.bridgePort]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await refreshHealth();
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshHealth]);

  /* QR polling — sequential, cancellable (mirrors the web pairing store). */
  useEffect(() => {
    if (!pairing) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      const res = await fetchWhatsappQr();
      if (cancelled || !mounted.current) return;
      if (!res.ok) {
        setQrFailure(res.failure);
        return;
      }
      setQrFailure(null);
      setQrState(res.value);
      if (res.value.status === 'connected') {
        setPairing(false);
        void refreshHealth();
        return;
      }
      if (res.value.status !== 'error') {
        timer = setTimeout(() => void poll(), 3000);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [pairing, refreshHealth]);

  /* ------------------------------------------------------------ actions */

  /**
   * Start pairing. Mirrors the web wizard: showing the QR code enables the
   * configuration — here it is persisted (config `enabled` + plugin toggle)
   * because the mobile screen is the settings surface, and message handling
   * needs both (`helpers/handler.py` checks both).
   */
  const startPairing = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    setQrFailure(null);
    setQrState(null);
    const enabledDraft: WhatsappChannelConfig = { ...draft, enabled: true };
    setDraft(enabledDraft);
    setSaving(true);
    const saved = await savePluginConfig(WHATSAPP_PLUGIN, whatsappSettings(enabledDraft));
    if (!mounted.current) return;
    if (!saved.ok) {
      setSaving(false);
      setActionFailure(saved.failure);
      return;
    }
    const toggled = await togglePlugin(WHATSAPP_PLUGIN, true);
    if (!mounted.current) return;
    setSaving(false);
    if (!toggled.ok) {
      setActionFailure(toggled.failure);
      return;
    }
    setPluginOn('enabled');
    setPairing(true);
  }, [draft]);

  const onToggleActive = useCallback(
    async (value: boolean) => {
      setNote(null);
      setActionFailure(null);
      const enabledDraft: WhatsappChannelConfig = { ...draft, enabled: value };
      setDraft(enabledDraft);
      setToggling(true);
      const saved = await savePluginConfig(WHATSAPP_PLUGIN, whatsappSettings(enabledDraft));
      if (!mounted.current) return;
      if (!saved.ok) {
        setToggling(false);
        setActionFailure(saved.failure);
        return;
      }
      const toggled = await togglePlugin(WHATSAPP_PLUGIN, value);
      if (!mounted.current) return;
      setToggling(false);
      if (!toggled.ok) {
        setActionFailure(toggled.failure);
        return;
      }
      setPluginOn(value ? 'enabled' : 'disabled');
      setNote(value ? t('integrations.whatsapp.on') : t('integrations.whatsapp.off'));
      void refreshHealth();
    },
    [draft, refreshHealth, t],
  );

  const runTest = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    setTestFailure(null);
    const res = await testWhatsappConnection(draft.bridgePort);
    if (!mounted.current) return;
    setTesting(false);
    if (res.ok) {
      setTestResult(res.value);
      setHealth(res.value);
    } else {
      setTestFailure(res.failure);
    }
  }, [draft.bridgePort]);

  const runSave = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    setSaving(true);
    const saved = await savePluginConfig(WHATSAPP_PLUGIN, whatsappSettings(draft));
    if (!mounted.current) return;
    setSaving(false);
    if (saved.ok) setNote(t('integrations.saved'));
    else setActionFailure(saved.failure);
  }, [draft, t]);

  const restoreDefaults = useCallback(async () => {
    setNote(null);
    setActionFailure(null);
    const res = await fetchPluginDefaultConfig(WHATSAPP_PLUGIN);
    if (!mounted.current) return;
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setDraft(parseWhatsappConfig(res.value));
    setNote(t('integrations.defaultsLoaded'));
  }, [t]);

  const runDisconnect = useCallback(async () => {
    setDisconnecting(true);
    setPairing(false);
    setQrState(null);
    const res = await disconnectWhatsapp();
    if (!mounted.current) return;
    setDisconnecting(false);
    if (!res.ok) {
      setActionFailure(res.failure);
      return;
    }
    setNote(res.value.message !== '' ? res.value.message : t('integrations.whatsapp.disconnectedFallback'));
    void refreshHealth();
  }, [refreshHealth, t]);

  const confirmDisconnect = useCallback(() => {
    Alert.alert(
      t('integrations.whatsapp.disconnect.title'),
      t('integrations.whatsapp.disconnect.body'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('integrations.whatsapp.disconnect.action'), style: 'destructive', onPress: () => void runDisconnect() },
      ],
    );
  }, [runDisconnect, t]);

  /* ------------------------------------------------------------- status */

  const status: { tone: StatusTone; label: string } =
    qrState?.status === 'connected' || health?.success
      ? { tone: 'connected', label: t('integrations.status.connected') }
      : health !== null
        ? { tone: 'off', label: t('integrations.status.offline') }
        : { tone: 'attention', label: t('integrations.status.noData') };

  const showQrPanel = pairing || qrState !== null;

  return (
    <Card style={{ gap: theme.rem * 0.9 }}>
      <ChannelCardHeader
        icon={<IconTile name="link" size={38} />}
        title={'WhatsApp'}
        subtitle={
          draft.mode === 'self-chat'
            ? t('integrations.whatsapp.mode.selfchat.sub')
            : t('integrations.whatsapp.mode.dedicated.sub')
        }
        status={status}
      />

      {/* Live pairing panel — the real QR from the bridge. */}
      {showQrPanel ? (
        <Card inset style={{ gap: theme.rem * 0.7, alignItems: 'stretch' }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('integrations.whatsapp.pair')}
          </YachaqText>
          <YachaqText role="body">
            {qrState === null
              ? t('integrations.whatsapp.qr.generating')
              : qrStatusLabel(qrState.status)}
          </YachaqText>
          {qrState !== null && qrState.message !== '' ? (
            <YachaqText role="code" muted size={theme.rem * 0.72}>
              {qrState.message}
            </YachaqText>
          ) : null}
          {qrState?.qr != null ? <QrImage dataUrl={qrState.qr} /> : null}
          {qrState?.status === 'waiting_scan' ? (
            <YachaqText role="body" muted size={theme.rem * 0.84}>
              {t('integrations.whatsapp.qr.instructions')}
            </YachaqText>
          ) : null}
          {qrState?.status === 'connected' ? (
            <YachaqText role="body" accent>
              {t('integrations.whatsapp.qr.done')}
            </YachaqText>
          ) : null}
          {qrFailure !== null ? <FailureView failure={qrFailure} /> : null}
          {pairing ? (
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setPairing(false)} />
          ) : null}
        </Card>
      ) : null}

      {/* Actions */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
        <Button
          label={t('integrations.whatsapp.pair')}
          busy={saving}
          disabled={toggling || disconnecting}
          onPress={() => void startPairing()}
        />
        <Button
          label={t('integrations.test.run')}
          variant="ghost"
          busy={testing}
          onPress={() => void runTest()}
        />
        {health?.success || qrState?.status === 'connected' ? (
          <Button
            label={t('integrations.whatsapp.disconnect.action')}
            variant="ghost"
            busy={disconnecting}
            onPress={confirmDisconnect}
          />
        ) : null}
      </View>

      {testResult !== null ? <TestResultView result={testResult} /> : null}
      {testFailure !== null ? <FailureView failure={testFailure} /> : null}
      {healthFailure !== null && health === null ? <FailureView failure={healthFailure} /> : null}
      {actionFailure !== null ? <FailureView failure={actionFailure} /> : null}
      {note !== null ? <ActionNote text={note} accent /> : null}
      {health !== null && !health.success && !showQrPanel ? (
        <ActionNote text={t('integrations.whatsapp.noSession')} />
      ) : null}

      {/* Configuration */}
      <View
        style={{
          gap: theme.rem * 0.8,
          paddingTop: theme.rem * 0.6,
          borderTopWidth: theme.space.hairline,
          borderTopColor: theme.colors.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.7 }}>
          <YachaqText role="body" weight={600} style={{ flex: 1 }}>
            {t('integrations.whatsapp.active')}
          </YachaqText>
          <Toggle
            value={draft.enabled && pluginOn === 'enabled'}
            onChange={(value) => void onToggleActive(value)}
            accessibilityLabel={t('integrations.whatsapp.enable')}
          />
        </View>
        <YachaqText role="code" muted size={theme.rem * 0.72}>
          {t('integrations.whatsapp.active.hint')}
        </YachaqText>

        <View style={{ gap: theme.rem * 0.35 }}>
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('integrations.whatsapp.mode')}
          </YachaqText>
          <Segment
            options={[
              { value: 'self-chat', label: t('integrations.whatsapp.mode.selfchat') },
              { value: 'dedicated', label: t('integrations.whatsapp.mode.dedicated') },
            ]}
            value={draft.mode}
            onChange={(mode) => setDraft({ ...draft, mode })}
            accessibilityLabel={t('integrations.whatsapp.mode.label')}
          />
        </View>

        <CommaListInput
          label={t('integrations.whatsapp.allowedNumbers')}
          value={draft.allowedNumbers}
          onChange={(allowedNumbers) => setDraft({ ...draft, allowedNumbers })}
          placeholder={t('integrations.whatsapp.allowedNumbers.placeholder')}
          hint={t('integrations.whatsapp.allowedNumbers.hint')}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55 }}>
          <Button label={t('common.save')} busy={saving} onPress={() => void runSave()} />
          <Button label={t('integrations.restoreDefaults')} variant="ghost" onPress={() => void restoreDefaults()} />
        </View>
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------- QR image */

/**
 * The bridge returns the pairing QR as a PNG data URL (`QRCode.toDataURL`) —
 * rendered as a real image. If the agent ever returns raw QR text instead, it
 * is shown verbatim as an honest fallback (no QR encoder is bundled in the app).
 */
function QrImage({ dataUrl }: { dataUrl: string }) {
  const theme = useTheme();
  const t = useT();
  if (dataUrl.startsWith('data:image/')) {
    return (
      <View
        style={{
          alignSelf: 'center',
          backgroundColor: '#FFFFFF',
          padding: theme.rem * 0.6,
          borderRadius: theme.radius.card,
        }}
      >
        <Image
          source={{ uri: dataUrl }}
          style={{ width: theme.rem * 12, height: theme.rem * 12 }}
          contentFit="contain"
          accessibilityLabel={t('integrations.whatsapp.qr.imageLabel')}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: theme.rem * 0.35 }}>
      <YachaqText role="body" muted size={theme.rem * 0.82}>
        {t('integrations.whatsapp.qr.textFallback')}
      </YachaqText>
      <YachaqText role="code" style={{ flexWrap: 'wrap' }}>
        {dataUrl}
      </YachaqText>
    </View>
  );
}

function qrStatusLabel(status: WhatsappQrState['status']): string {
  const locale = useLocaleStore.getState().locale;
  switch (status) {
    case 'waiting_qr':
      return translate(locale, 'integrations.whatsapp.qr.generating');
    case 'waiting_scan':
      return translate(locale, 'integrations.whatsapp.qr.waitingScan');
    case 'connected':
      return translate(locale, 'integrations.status.connected');
    case 'error':
      return translate(locale, 'integrations.whatsapp.qr.error');
  }
}
