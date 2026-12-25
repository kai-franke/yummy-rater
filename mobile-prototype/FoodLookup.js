import React, { useEffect, useEffectEvent, useState } from 'react';
import { AppState, Linking, Switch, View } from 'react-native';
import { fetch } from 'expo/fetch';
import { c, common as s, grow, Action, Label, Hit } from './ui';
import { foodClient, needsLookup, needsImage } from './food.mjs';
import { lookupEnabled, setLookupEnabled } from './store';

const client = foodClient(fetch);

export function useFoodSetting() {
  const [enabled, set] = useState(() => {
    try {
      return lookupEnabled();
    } catch {
      return false;
    }
  });
  const [failed, fail] = useState(false);
  function toggle(value) {
    if (!value) client.disable();
    try {
      setLookupEnabled(value);
      fail(false);
    } catch {
      fail(true);
    }
    set(value);
  }
  return { enabled, toggle, failed };
}

export function FoodSetting({ setting, t }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={s.spread}>
        <Label strong style={grow}>
          Open Food Facts
        </Label>
        <Switch
          accessibilityLabel="Open Food Facts"
          value={setting.enabled}
          onValueChange={setting.toggle}
          trackColor={{ true: c.green }}
        />
      </View>
      <Label size={14} color={c.subtle}>
        {t(
          'Fehlende Angaben und Bilder beim Öffnen automatisch laden. Open Food Facts erhält Barcode und IP-Adresse. Bewertungen und Notizen bleiben auf dem Gerät.',
          'Automatically load missing details and images when opening a product. Open Food Facts receives the barcode and IP address. Ratings and notes stay on this device.',
        )}
      </Label>
      {setting.failed && (
        <Label color={c.red}>
          {t(
            'Einstellung nur für diese Sitzung geändert.',
            'Setting changed for this session only.',
          )}
        </Label>
      )}
    </View>
  );
}

export function useFoodLookup(item, lang, enabled, receive) {
  const [status, set] = useState('');
  const [attempt, retry] = useState(0);
  const accept = useEffectEvent(receive);
  const start = useEffectEvent((respond) => {
    if (!enabled || !needsLookup(item)) {
      set('');
      return;
    }
    set('loading');
    client.lookup(item.code, lang, needsImage(item)).then(respond);
  });
  useEffect(() => {
    let current = true;
    start((result) => {
      if (!current) return;
      set(result.status);
      if (result.fields) accept(result);
    });
    return () => {
      current = false;
    };
  }, [enabled, item.id, lang, attempt]);

  useEffect(() => {
    if (status !== 'unavailable') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry((n) => n + 1);
    });
    return () => sub.remove();
  }, [status]);
  return { status, retry: () => retry((n) => n + 1) };
}

export function FoodStatus({ p, status, retry, t }) {
  const message = {
    loading: t('Open Food Facts wird abgefragt …', 'Checking Open Food Facts…'),
    unknown: t(
      'Bei Open Food Facts unbekannt. Du kannst selbst ergänzen.',
      'Unknown to Open Food Facts. Enter details manually.',
    ),
    unavailable: t(
      'Open Food Facts nicht erreichbar. Speichern geht auch offline.',
      'Open Food Facts unavailable. You can save offline.',
    ),
    limited: t(
      'Abfragelimit erreicht. Versuche es später erneut.',
      'Request limit reached. Try again later.',
    ),
    partial: t(
      'Open Food Facts hat nur einzelne Angaben geliefert.',
      'Only partial details from Open Food Facts.',
    ),
  }[status || p.off?.status];
  if (!message && !p.off) return null;
  return (
    <View style={{ gap: 4 }}>
      {!!message && (
        <Label accessibilityLiveRegion="polite" size={14} color={c.subtle}>
          {message}
        </Label>
      )}
      {status === 'unavailable' && (
        <Action onPress={retry}>{t('Erneut versuchen', 'Retry')}</Action>
      )}
      {!!p.off && (
        <Hit
          accessibilityRole="link"
          style={{ alignItems: 'flex-start' }}
          onPress={() =>
            Linking.openURL('https://world.openfoodfacts.org/product/' + p.code).catch(() => {})
          }
        >
          <Label size={13} color={c.green}>
            {t('Quelle', 'Source')} · © Open Food Facts contributors
          </Label>
          <Label size={13} color={c.subtle}>
            {t('Daten', 'Data')} ODbL 1.0 · {t('Bilder', 'Images')} CC BY-SA 3.0
          </Label>
        </Hit>
      )}
    </View>
  );
}
