import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Camera } from 'lucide-react-native';
import { Action, Label, c, common as s } from './ui';

export default function PhotoCamera({ t, onCapture, height }) {
  const video = useRef(null);
  const [attempt, retry] = useState(0);
  const [status, set] = useState('loading');

  useEffect(() => {
    let closed = false;
    const player = video.current;
    let stream;
    function stop() {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    }
    async function start() {
      set('loading');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (closed) return stop();
      player.srcObject = stream;
      await player.play();
      if (!closed) set('ready');
    }
    start().catch(() => {
      if (!closed) set('failed');
      stop();
    });
    return stop;
  }, [attempt]);

  function take() {
    const player = video.current;
    const frame = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(player.videoWidth, player.videoHeight));
    frame.width = Math.round(player.videoWidth * scale);
    frame.height = Math.round(player.videoHeight * scale);
    try {
      frame.getContext('2d').drawImage(player, 0, 0, frame.width, frame.height);
      onCapture(frame.toDataURL('image/jpeg', 0.82));
    } catch {
      set('failed');
    }
  }

  return (
    <View style={s.section}>
      <video
        muted
        playsInline
        ref={video}
        aria-label={t('Kameravorschau', 'Camera preview')}
        style={{
          width: '100%',
          height,
          borderRadius: 18,
          objectFit: 'contain',
          backgroundColor: c.ink,
          display: status === 'failed' ? 'none' : 'block',
        }}
      />
      {status === 'failed' ? (
        <>
          <Label accessibilityRole="alert">
            {t(
              'Kamera nicht verfügbar. Du kannst ohne Foto speichern.',
              'Camera unavailable. You can save without a photo.',
            )}
          </Label>
          <Action onPress={() => retry((n) => n + 1)}>{t('Erneut versuchen', 'Try again')}</Action>
        </>
      ) : (
        <Action primary icon={Camera} disabled={status !== 'ready'} onPress={take}>
          {status === 'ready'
            ? t('Auslösen', 'Take picture')
            : t('Kamera wird vorbereitet …', 'Opening camera…')}
        </Action>
      )}
    </View>
  );
}
