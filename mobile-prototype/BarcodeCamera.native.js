import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { Camera, CameraView } from 'expo-camera';
import { cameraAccess } from './scan.mjs';
import { Action, Label, common as s } from './ui';

const settings = { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'itf14'] };

export default function BarcodeCamera({ session, t }) {
  const [status, setStatus] = useState('loading');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    cameraAccess(Camera, attempt > 0)
      .then((result) => {
        if (current) setStatus(result);
      })
      .catch(() => {
        if (current) setStatus('failed');
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  if (status === 'loading') return <Label>{t('Kamera wird vorbereitet …', 'Opening camera…')}</Label>;
  if (status !== 'ready') {
    return (
      <View style={s.section}>
        <Label accessibilityRole="alert">
          {t(
            'Kein Kamerazugriff. Du kannst den Code unten eingeben.',
            'Camera unavailable. Enter the code below.',
          )}
        </Label>
        {status === 'settings' ? (
          <Action onPress={() => Linking.openSettings().catch(() => setStatus('failed'))}>
            {t('Einstellungen öffnen', 'Open settings')}
          </Action>
        ) : (
          <Action onPress={() => retry((n) => n + 1)}>{t('Erneut versuchen', 'Try again')}</Action>
        )}
      </View>
    );
  }
  return (
    <View style={{ borderRadius: 18, overflow: 'hidden' }}>
      <CameraView
        style={{ height: 210 }}
        facing="back"
        barcodeScannerSettings={settings}
        onMountError={() => setStatus('failed')}
        onBarcodeScanned={(event) => session.scan(event.data)}
      />
    </View>
  );
}
