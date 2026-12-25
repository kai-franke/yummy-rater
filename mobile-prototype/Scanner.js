import React, { useEffect, useState } from 'react';
import { AppState, Keyboard, Platform, View } from 'react-native';
import { FoodSetting } from './FoodLookup';
import BarcodeCamera from './BarcodeCamera';
import { scanSession } from './scan.mjs';
import { ArrowRight, Barcode, ScanBarcode } from 'lucide-react-native';
import { c, common as s, row, grow, Field, Action, Label, Hit, Pack } from './ui';
import { seed, title } from './catalog.mjs';

export default function Scanner({ setting, onCode, t, lang }) {
  const [digits, set] = useState('');
  const [error, setError] = useState(false);
  const [session] = useState(() => scanSession(onCode));
  const [camera, showCamera] = useState(Platform.OS !== 'web');
  const [active, setActive] = useState(
    () => !AppState.currentState || AppState.currentState === 'active',
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') session.pause();
      else if (camera) session.resume();
      setActive(state === 'active');
    });
    if (camera && active) session.resume();
    return () => {
      session.pause();
      subscription.remove();
    };
  }, [session, camera, active]);

  function enterManually() {
    session.pause();
    showCamera(false);
  }

  function accept(value) {
    if (session.submit(value) === false) setError(true);
  }
  return (
    <View style={{ gap: 20 }}>
      <Label strong size={28} accessibilityRole="header">
        {t('Produkt scannen', 'Scan product')}
      </Label>
      {camera && active ? (
        <BarcodeCamera session={session} t={t} />
      ) : (
        <Action
          icon={ScanBarcode}
          onPress={() => {
            Keyboard.dismiss();
            setError(false);
            showCamera(true);
          }}
        >
          {t('Kamera starten', 'Start camera')}
        </Action>
      )}
      <View style={row}>
        <Field
          label={t('Code eingeben', 'Enter barcode')}
          value={digits}
          onFocus={enterManually}
          onChangeText={(v) => {
            set(v);
            setError(false);
          }}
          keyboardType="number-pad"
          onSubmitEditing={() => accept(digits)}
          style={grow}
        />
        <Action primary onPress={() => accept(digits)}>
          {t('Öffnen', 'Open')}
        </Action>
      </View>
      {error && (
        <Label accessibilityRole="alert" color={c.red}>
          {t('Prüfe Länge und Prüfziffer des Barcodes.', 'Check barcode length and check digit.')}
        </Label>
      )}
      <FoodSetting setting={setting} t={t} />
      <Label strong size={20}>
        {t('Beispielscans', 'Sample scans')}
      </Label>
      {[seed[0], seed[7], null].map((p) => {
        const code = p?.code || '2000000000091';
        const name = p ? title(p, lang) : t('Unbekannter Code', 'Unknown code');
        return (
          <Hit
            key={code}
            onPress={() => accept(code)}
            style={[s.spread, s.rule, { paddingBottom: 12, borderRadius: 0 }]}
          >
            {p ? <Pack item={p} size={56} /> : <Barcode color={c.ink} size={56} />}
            <View style={grow}>
              <Label strong>{name}</Label>
              <Label size={14} color={c.subtle}>
                {code}
              </Label>
            </View>
            <ArrowRight color={c.ink} size={20} />
          </Hit>
        );
      })}
    </View>
  );
}
