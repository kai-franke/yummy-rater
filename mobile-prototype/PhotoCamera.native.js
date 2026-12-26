import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraView } from 'expo-camera';
import { Linking, View } from 'react-native';
import { Camera as CameraIcon } from 'lucide-react-native';
import { cameraAccess } from './scan.mjs';
import { Action, Label, common as s } from './ui';

export default function PhotoCamera({ t, onCapture, height }) {
  const camera = useRef(null);
  const [attempt, retry] = useState(0);
  const [status, set] = useState('loading');
  useEffect(() => {
    let current = true;
    set('loading');
    cameraAccess(Camera, attempt > 0)
      .then((result) => {
        if (current) set(result);
      })
      .catch(() => {
        if (current) set('failed');
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  async function take() {
    if (status !== 'readyToShoot' || !camera.current) return;
    set('busy');
    try {
      const result = await camera.current.takePictureAsync({ quality: 0.85, exif: false });
      onCapture(result.uri);
    } catch {
      set('failed');
    }
  }

  if (status === 'loading')
    return <Label>{t('Kamera wird vorbereitet …', 'Opening camera…')}</Label>;
  if (['failed', 'retry', 'settings'].includes(status))
    return (
      <View style={s.section}>
        <Label accessibilityRole="alert">
          {t(
            'Kamera nicht verfügbar. Du kannst ohne Foto speichern.',
            'Camera unavailable. You can save without a photo.',
          )}
        </Label>
        {status === 'settings' ? (
          <Action onPress={() => Linking.openSettings().catch(() => set('failed'))}>
            {t('Einstellungen öffnen', 'Open settings')}
          </Action>
        ) : (
          <Action onPress={() => retry((n) => n + 1)}>{t('Erneut versuchen', 'Try again')}</Action>
        )}
      </View>
    );
  return (
    <View style={s.section}>
      <View style={{ borderRadius: 18, overflow: 'hidden' }}>
        <CameraView
          ref={camera}
          style={{ height }}
          facing="back"
          mode="picture"
          onCameraReady={() => set('readyToShoot')}
          onMountError={() => set('failed')}
        />
      </View>
      <Action primary icon={CameraIcon} disabled={status !== 'readyToShoot'} onPress={take}>
        {status === 'busy' ? t('Aufnahme läuft …', 'Capturing…') : t('Auslösen', 'Take picture')}
      </Action>
    </View>
  );
}
