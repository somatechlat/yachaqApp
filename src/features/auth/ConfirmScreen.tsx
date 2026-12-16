import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';

import { formatFingerprintBlocks } from '@/auth/trust';
import { useT } from '@/i18n';
import { usePairingStore } from '@/state/pairing-store';
import { codeStyle, useTheme } from '@/theme';
import {
  Button,
  Card,
  Eyebrow,
  Field,
  HeroText,
  IndentBlock,
  Screen,
  YachaqText,
} from '@/ui';

/**
 * Step 2 of pairing (design doc §4.2): type the 6-digit code the Yachaq.ai web
 * UI shows, then confirm the server's SHA-256 fingerprint before it is pinned
 * (trust on first use, §3). A fingerprint that differs from an already pinned
 * one is a hard block (§8) — only the user can accept the new one.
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
    if (machine.status !== 'exchanging') {
      setSubmitting(false);
    }
  }, [machine.status]);

  const onSubmitCode = async (): Promise<void> => {
    setSubmitting(true);
    await submitCode(code);
    setSubmitting(false);
  };

  const busy = machine.status === 'exchanging' && machine.exchange === null;
  const showCodeEntry = machine.status === 'confirming';

  return (
    <Screen>
      <View
        style={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter,
          gap: theme.space.gutter * 0.75,
        }}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
          <Eyebrow label={t('confirm.eyebrow')} tracking={0.2} />
        </View>

        <HeroText>{t('confirm.hero')}</HeroText>

        {machine.challenge !== null && (
          <Field label={t('confirm.server')} value={machine.challenge.serverUrl} mono />
        )}
      </View>

      {/* ------------------------------------------------------ code entry */}
      {showCodeEntry && machine.challenge !== null && (
        <View
          style={{
            padding: theme.space.gutter,
            gap: theme.space.gutter,
          }}
        >
          <IndentBlock>
            <YachaqText role="lead">{t('confirm.lead')}</YachaqText>
          </IndentBlock>

          <View>
            <YachaqText role="eyebrow" tracking={0.2} muted style={{ marginBottom: theme.space.gutter * 0.5 }}>
              {t('confirm.code_label')}
            </YachaqText>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={6}
              placeholder={t('confirm.code_hint')}
              placeholderTextColor={theme.colors.muted}
              accessibilityLabel={t('confirm.code_label')}
              style={[
                codeStyle(1.75 * theme.rem, 700),
                {
                  color: theme.colors.text,
                  backgroundColor: theme.colors.card,
                  borderWidth: theme.space.hairline,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radius.card,
                  paddingVertical: theme.space.gutter * 0.75,
                  paddingHorizontal: theme.space.gutter,
                  textAlign: 'center',
                  letterSpacing: 0.35 * theme.rem,
                },
              ]}
            />
          </View>

          {machine.failure !== null && machine.failure.code === 'incomplete' && (
            <YachaqText accent>{t(machine.failure.messageKey)}</YachaqText>
          )}

          <Button
            label={t('confirm.submit')}
            disabled={code.length !== 6}
            busy={submitting}
            onPress={() => void onSubmitCode()}
          />
        </View>
      )}

      {/* ---------------------------------------------------------- busy */}
      {busy && (
        <View
          style={{
            padding: theme.space.sectionY,
            alignItems: 'center',
            gap: theme.space.gutter,
          }}
        >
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
          <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
            <YachaqText role="card">{t('confirm.mismatch.title')}</YachaqText>
            <IndentBlock color={theme.colors.brand}>
              <YachaqText role="lead">{t('confirm.mismatch.lead')}</YachaqText>
            </IndentBlock>

            <Card inset style={{ gap: theme.space.gutter * 0.25 }}>
              <YachaqText role="eyebrow" tracking={0.2} muted>
                {t('confirm.mismatch.pinned')}
              </YachaqText>
              <YachaqText role="code">{formatFingerprintBlocks(machine.certMismatch.pinned)}</YachaqText>
              <YachaqText
                role="eyebrow"
                tracking={0.2}
                muted
                style={{ marginTop: theme.space.gutter * 0.5 }}
              >
                {t('confirm.mismatch.presented')}
              </YachaqText>
              <YachaqText role="code" accent>
                {formatFingerprintBlocks(machine.certMismatch.presented)}
              </YachaqText>
            </Card>

            <Button
              label={t('confirm.mismatch.reset')}
              onPress={() => void confirmFingerprint()}
            />
            <Button label={t('confirm.fingerprint.reject')} variant="ghost" onPress={rejectFingerprint} />
          </View>
        )}

      {/* -------------------------------------------- fingerprint confirm */}
      {machine.status === 'exchanging' &&
        machine.exchange !== null &&
        machine.certMismatch === null && (
          <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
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

            <Button
              label={t('confirm.fingerprint.pin')}
              onPress={() => void confirmFingerprint()}
            />
            <Button
              label={t('confirm.fingerprint.reject')}
              variant="ghost"
              onPress={rejectFingerprint}
            />
          </View>
        )}

      {/* ------------------------------------------------------- failure */}
      {machine.status === 'failed' && machine.failure !== null && (
        <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
          <YachaqText role="card">{t('confirm.failed.title')}</YachaqText>
          <IndentBlock color={theme.colors.brand}>
            <YachaqText role="lead">{t(machine.failure.messageKey)}</YachaqText>
          </IndentBlock>
          <Button label={t('common.retry')} onPress={retry} />
          <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
        </View>
      )}

      {/* ------------------------------------- no active challenge (§4.2) */}
      {/* A store reset (dev reload, expired QR) lands here without a scanned
          challenge — show a clear path back to scanning instead of a blank body. */}
      {machine.challenge === null && machine.status !== 'failed' && (
        <View style={{ padding: theme.space.gutter, gap: theme.space.gutter }}>
          <YachaqText role="card">{t('confirm.no_challenge.title')}</YachaqText>
          <IndentBlock>
            <YachaqText role="lead">{t('confirm.no_challenge.lead')}</YachaqText>
          </IndentBlock>
          <Button
            label={t('confirm.no_challenge.cta')}
            onPress={() => router.replace('/pair/scan')}
          />
        </View>
      )}
    </Screen>
  );
}
