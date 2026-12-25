import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Asset } from 'expo-asset';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { Action, Label, common as s } from './ui';

const reader = Asset.fromModule(require('zxing-wasm/reader/zxing_reader.wasm'));
const options = { formats: ['EAN13', 'EAN8', 'UPCA', 'ITF14'], maxNumberOfSymbols: 1 };
// Override the default CDN path. The standalone build embeds the same module as a data URL.
prepareZXingModule({ overrides: { locateFile: () => reader.uri } });

export default function BarcodeCamera({ session, t }) {
  const video = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let closed = false;
    let stream;
    let timer;
    const player = video.current;
    const frame = document.createElement('canvas');
    const context = frame.getContext('2d', { willReadFrequently: true });

    function stop() {
      closed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      player.srcObject = null;
    }
    function fail() {
      if (!closed) setFailed(true);
      stop();
    }
    async function read() {
      if (closed) return;
      if (player.readyState >= 2 && player.videoWidth) {
        const scale = Math.min(1, 1280 / player.videoWidth);
        frame.width = Math.round(player.videoWidth * scale);
        frame.height = Math.round(player.videoHeight * scale);
        context.drawImage(player, 0, 0, frame.width, frame.height);
        const hits = await readBarcodes(context.getImageData(0, 0, frame.width, frame.height), options);
        if (closed) return;
        if (hits.some((hit) => session.scan(hit.text))) return stop();
      }
      timer = setTimeout(() => read().catch(fail), 160);
    }
    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
      });
      if (closed) return stop();
      player.srcObject = stream;
      await player.play();
      await read();
    }
    start().catch(fail);
    return stop;
  }, [session, attempt]);

  return (
    <View style={s.section}>
      <video
        ref={video}
        muted
        playsInline
        aria-label={t('Kameravorschau', 'Camera preview')}
        style={{
          display: failed ? 'none' : 'block',
          width: '100%',
          height: 210,
          borderRadius: 18,
          objectFit: 'cover',
          background: '#1c2823',
        }}
      />
      {failed ? (
        <>
          <Label accessibilityRole="alert">
            {t(
              'Kamera nicht verfügbar. Prüfe den Kamerazugriff oder gib den Code ein.',
              'Camera unavailable. Check camera access or enter the code.',
            )}
          </Label>
          <Action
            onPress={() => {
              setFailed(false);
              retry((n) => n + 1);
            }}
          >
            {t('Erneut versuchen', 'Try again')}
          </Action>
        </>
      ) : (
        <Label size={14}>
          {t('Halte den Barcode mittig ins Bild.', 'Center the barcode in the frame.')}
        </Label>
      )}
    </View>
  );
}
