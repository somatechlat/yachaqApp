import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';

import { useT } from '@/i18n';
import { usePairingStore } from '@/state/pairing-store';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  Eyebrow,
  HeroText,
  IndentBlock,
  Screen,
  YachaqText,
} from '@/ui';

/** Pause after a rejected QR so the camera does not flood the message. */
const RESCAN_DELAY_MS = 2500;

/**
 * Step 1 of pairing (design doc §4.1 payload): read the QR the Yachaq.ai web
 * UI shows. Only a JSON payload of `{ url, pair, t }` pointing at an http(s)
 * server is accepted — anything else keeps the camera open with a message.
 */
export function ScanScreen() {
  const theme = useTheme();
  const t = useT();
  const { height } = useWindowDimensions();
  // RESPONSIVE: the viewfinder adapts to the viewport instead of a fixed
  // height — 42% of the screen, capped at the 380dp design value and never
  // squeezed below 240dp on very short devices.
  const cameraHeight = Math.min(380, Math.max(240, height * 0.42));
  const [permission, requestPermission] = useCameraPermissions();
  const machine = usePairingStore((state) => state.machine);
  const handleScannedQr = usePairingStore((state) => state.handleScannedQr);
  const startScanning = usePairingStore((state) => state.startScanning);

  const [accepting, setAccepting] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  // Every time this screen takes focus the machine starts a fresh scan: the
  // camera re-arms and any leftover state from a finished attempt is cleared.
  useFocusEffect(
    useCallback(() => {
      startScanning();
      setAccepting(true);
    }, [startScanning]),
  );

  const onBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (!accepting) return;
      setAccepting(false);
      const accepted = handleScannedQr(result.data);
      if (accepted) {
        router.push('/pair/confirm');
        return;
      }
      timer.current = setTimeout(() => setAccepting(true), RESCAN_DELAY_MS);
    },
    [accepting, handleScannedQr],
  );

  const showPermissionPanel = permission !== null && !permission.granted;
  const showCamera = permission !== null && permission.granted;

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
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
          <Eyebrow label={t('scan.eyebrow')} tracking={0.2} />
        </View>

        <HeroText>{t('scan.hero')}</HeroText>

        <IndentBlock>
          <YachaqText role="lead">{t('scan.instructions')}</YachaqText>
        </IndentBlock>
      </View>

      {showPermissionPanel && (
        <View style={{ padding: theme.space.gutter }}>
          <Card inset style={{ gap: theme.space.gutter * 0.75 }}>
            <YachaqText role="card">{t('scan.permission.title')}</YachaqText>
            <YachaqText muted>
              {permission.canAskAgain ? t('scan.permission.body') : t('scan.permission.denied')}
            </YachaqText>
            {permission.canAskAgain ? (
              <Button label={t('scan.permission.cta')} onPress={() => void requestPermission()} />
            ) : (
              <Button
                label={t('scan.permission.settings')}
                variant="ghost"
                onPress={() => void Linking.openSettings()}
              />
            )}
          </Card>
        </View>
      )}

      {showCamera && (
        <View
          style={{
            marginHorizontal: theme.space.gutter,
            height: cameraHeight,
            borderRadius: theme.radius.card,
            overflow: 'hidden',
            backgroundColor: theme.raw.ink,
          }}
        >
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={accepting ? onBarcodeScanned : undefined}
          />
          {/* Overlay sits as a sibling ABOVE the camera, never as its child —
              expo-camera warns that CameraView children can misbehave. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: 220,
                height: 220,
                borderRadius: theme.radius.card,
                borderWidth: 2,
                borderColor: 'rgba(255,255,255,0.9)',
              }}
            />
          </View>
        </View>
      )}

      {machine.failure !== null && machine.failure.code === 'bad_payload' && (
        <View style={{ padding: theme.space.gutter, gap: theme.space.gutter * 0.5 }}>
          <YachaqText accent>{t('scan.invalid')}</YachaqText>
        </View>
      )}
    </Screen>
  );
}
