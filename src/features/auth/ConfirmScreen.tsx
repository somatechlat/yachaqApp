import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { formatFingerprintBlocks } from '@/auth/trust';
import { useT } from '@/i18n';
import { usePairingStore } from '@/state/pairing-store';
import { useTheme } from '@/theme';
import {
  AppBar,
  Button,
  Card,
  CodeBoxes,
  Eyebrow,
  IconBtn,
  IconTile,
  IndentBlock,
  Screen,
  YachaqText,
} from '@/ui';

/**
 * Step 2 of pairing (design doc §4.2; mockup `confirm.html`): type the 6-digit
 * code the Yachaq.ai web UI shows, then confirm the server's SHA-256 fingerprint
 * before it is pinned (trust on first use, §3). A fingerprint that differs from
 * an already pinned one is a hard block (§8) — only the user can accept the new
 * one. The code-entry view matches the mockup; every security transition below
 * is preserved verbatim.
 */
export function ConfirmScreen() {
  const theme = useTheme();
  const t = useT();
  const machine = usePairingStore((state) => state.machine);
  const submitCode = usePairingStore((state) => state.submitCode);
  const confirmFingerprint = usePairingStore((state) => state.confirmFingerprint);
  const rejectFingerprint = usePairingStore((state) => state.rejectFingerprint);
  const retry = usePairingStore((state) => state.retry);

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (machine.status === 'paired') {
      router.replace('/chat');
    }
  }, [machine.status]);

  const onSubmitCode = async (): Promise<void> => {
    setSubmitting(true);
    try {
      await submitCode(code);
    } finally {
      setSubmitting(false);
    }
  };

  const busy = machine.status === 'exchanging' && machine.exchange === null;
  const showCodeEntry = machine.status === 'confirming';

  return (
    <Screen>
      <AppBar
        left={
          <IconBtn
            name="back"
            onPress={() => router.back()}
            accessibilityLabel={t('common.back')}
          />
        }
        title={t('confirm.title')}
        right={<View style={{ width: 38 }} />}
      />

      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.5 }}>
        {/* ------------------------------------------ heading (centered) */}
        <View style={{ alignItems: 'center', gap: theme.rem * 0.9 }}>
          <Eyebrow label={t('confirm.eyebrow')} tracking={0.2} style={{ alignSelf: 'center' }} />
          <YachaqText
            role="section"
            size={theme.rem * 2.35}
            letterSpacing={-0.02 * theme.rem * 2.35}
            style={{ textAlign: 'center', lineHeight: theme.rem * 2.35 * 0.98 }}
          >
            {t('confirm.hero')}
          </YachaqText>
          <YachaqText
            role="body"
            muted
            size={theme.rem * 0.98}
            style={{ textAlign: 'center', lineHeight: theme.rem * 1.5, paddingHorizontal: theme.rem }}
          >
            {t('confirm.lead.a')}{' '}
            <YachaqText role="code" accent weight={700} size={theme.rem * 0.92}>
              {t('confirm.lead.accent')}
            </YachaqText>{' '}
            {t('confirm.lead.b')}
          </YachaqText>
        </View>

        {/* ------------------------------------------------- code entry */}
        {showCodeEntry && machine.challenge !== null && (
          <>
            <View style={{ marginTop: theme.rem * 0.4 }}>
              <CodeBoxes value={code} onChange={setCode} length={6} />
            </View>

            {/* device-key card */}
            <Card style={{ padding: theme.rem * 1.15 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 1.05 }}>
                <IconTile name="key" size={38} />
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <YachaqText role="body" weight={600} size={theme.rem * 0.9}>
                    {t('confirm.keycard.title')}
                  </YachaqText>
                  <YachaqText role="code" muted size={theme.rem * 0.72} numberOfLines={1}>
                    {t('confirm.keycard.sub')}
                  </YachaqText>
                </View>
              </View>
            </Card>

            {machine.failure !== null && machine.failure.code === 'incomplete' && (
              <YachaqText accent style={{ textAlign: 'center' }}>
                {t(machine.failure.messageKey)}
              </YachaqText>
            )}

            <View style={{ gap: theme.rem * 0.85, marginTop: theme.rem * 0.3 }}>
              <Button
                label={t('confirm.submit')}
                disabled={code.length !== 6}
                busy={submitting}
                onPress={() => void onSubmitCode()}
                style={{ alignSelf: 'stretch' }}
              />
              <Button
                label={t('confirm.cta.resend')}
                variant="ghost"
                onPress={() => setCode('')}
                style={{ alignSelf: 'stretch' }}
              />
            </View>

            <YachaqText
              role="code"
              muted
              size={theme.rem * 0.68}
              style={{
                textAlign: 'center',
                textTransform: 'uppercase',
                letterSpacing: 0.12 * theme.rem * 0.68,
                marginTop: theme.rem * 0.3,
              }}
            >
              {t('confirm.caption')}
            </YachaqText>
          </>
        )}

        {/* ------------------------------------------------------- busy */}
        {busy && (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2}>
              {t('confirm.exchanging')}
            </YachaqText>
          </View>
        )}

        {/* --------------------------------------------- cert hard block (§8) */}
        {machine.status === 'exchanging' &&
          machine.exchange !== null &&
          machine.certMismatch !== null && (
            <View style={{ gap: theme.rem * 1.1 }}>
              <YachaqText role="card">{t('confirm.mismatch.title')}</YachaqText>
              <IndentBlock color={theme.colors.brand}>
                <YachaqText role="lead">{t('confirm.mismatch.lead')}</YachaqText>
              </IndentBlock>

              <Card inset style={{ gap: theme.rem * 0.3 }}>
                <Eyebrow label={t('confirm.mismatch.pinned')} tracking={0.2} />
                <YachaqText role="code">{formatFingerprintBlocks(machine.certMismatch.pinned)}</YachaqText>
                <View style={{ marginTop: theme.rem * 0.5 }}>
                  <Eyebrow label={t('confirm.mismatch.presented')} tracking={0.2} />
                </View>
                <YachaqText role="code" accent>
                  {formatFingerprintBlocks(machine.certMismatch.presented)}
                </YachaqText>
              </Card>

              <Button label={t('confirm.mismatch.reset')} onPress={() => void confirmFingerprint()} />
              <Button label={t('confirm.fingerprint.reject')} variant="ghost" onPress={rejectFingerprint} />
            </View>
          )}

        {/* -------------------------------------------- fingerprint confirm */}
        {machine.status === 'exchanging' &&
          machine.exchange !== null &&
          machine.certMismatch === null && (
            <View style={{ gap: theme.rem * 1.1 }}>
              <YachaqText role="card">{t('confirm.fingerprint.title')}</YachaqText>
              <IndentBlock>
                <YachaqText role="lead">{t('confirm.fingerprint.lead')}</YachaqText>
              </IndentBlock>

              <Card inset>
                {machine.exchange.serverCertSha256 !== null ? (
                  <YachaqText role="code">
                    {formatFingerprintBlocks(machine.exchange.serverCertSha256)}
                  </YachaqText>
                ) : (
                  <YachaqText role="body">{t('confirm.fingerprint.none')}</YachaqText>
                )}
              </Card>

              <Button label={t('confirm.fingerprint.pin')} onPress={() => void confirmFingerprint()} />
              <Button label={t('confirm.fingerprint.reject')} variant="ghost" onPress={rejectFingerprint} />
            </View>
          )}

        {/* ------------------------------------------------------- failure */}
        {machine.status === 'failed' && machine.failure !== null && (
          <View style={{ gap: theme.rem * 1.1 }}>
            <YachaqText role="card">{t('confirm.failed.title')}</YachaqText>
            <IndentBlock color={theme.colors.brand}>
              <YachaqText role="lead">{t(machine.failure.messageKey)}</YachaqText>
            </IndentBlock>
            <Button label={t('common.retry')} onPress={retry} />
            <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
          </View>
        )}

        {/* ------------------------------------- no active challenge (§4.2) */}
        {machine.challenge === null && machine.status !== 'failed' && (
          <View style={{ gap: theme.rem * 1.1 }}>
            <YachaqText role="card">{t('confirm.no_challenge.title')}</YachaqText>
            <IndentBlock>
              <YachaqText role="lead">{t('confirm.no_challenge.lead')}</YachaqText>
            </IndentBlock>
            <Button label={t('confirm.no_challenge.cta')} onPress={() => router.replace('/pair/scan')} />
          </View>
        )}
      </View>
    </Screen>
  );
}
