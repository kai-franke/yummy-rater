import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { fetch } from 'expo/fetch';
import { c, common as s, Action, Label, Hit } from './ui';
import { results } from './catalog.mjs';
import { foodClient, needsLookup, needsImageLookup, shelfLookupKey, collectShelfLookups, applyShelfLookups } from './food.mjs';

const client = foodClient(fetch);

export function useFoodSetting({ lookupPreference, setLookupEnabled }) {
  useEffect(() => () => client.disable(), []);
  const [enabled, set] = useState(() => {
    try {
      const value = lookupPreference();
      return value === 'yes' ? true : value === 'no' ? false : null;
    } catch {
      return null;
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

export function useShelfLookups(data, active, commit) {
  const stopped = useRef(false);
  const [attempt, retry] = useState(0);
  const device = data.sync.device;
  // Use the shelf ordering for the first thumbnails and re-run when new rows
  // arrive from sync, even if the collection has never been left.
  const ordered = React.useMemo(() => results(data, '', {}), [data.rows, data.sort, data.lang]);
  const key = shelfLookupKey(ordered);
  const pending = useEffectEvent(() => ordered);
  const apply = useEffectEvent((answers, sourceDevice) => {
    if (!active || device !== sourceDevice || !answers.size) return;
    const rows = applyShelfLookups(data.rows, answers);
    if (rows !== data.rows && !commit({ ...data, rows })) stopped.current = true;
  });
  useEffect(() => {
    stopped.current = false;
    if (!active) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        stopped.current = false;
        retry(n => n + 1);
      }
    });
    return () => sub.remove();
  }, [active, data.lang, device]);
  useEffect(() => {
    if (!active || stopped.current || key === '[]') return;
    let current = true;
    let timer;
    collectShelfLookups(pending(), data.lang, client, () => current).then(({ answers, retryAt, stopped: pause }) => {
      if (!current) return;
      stopped.current = pause;
      apply(answers, device);
      // Normally the next batch is triggered by the changed candidate key.
      // Resume at the end of our local budget window, without a busy loop.
      if (retryAt !== null && !stopped.current) {
        timer = setTimeout(() => retry(n => n + 1), Math.max(100, retryAt - Date.now() + 50));
      }
    }).catch(() => {
      if (current) stopped.current = true;
    });
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [active, data.lang, device, key, attempt]);
}

export function useFoodLookup(item, lang, enabled, online, receive) {
  const [status, set] = useState('');
  const [attempt, retry] = useState(0);
  const accept = useEffectEvent(receive);
  const start = useEffectEvent((respond) => {
    if (!enabled || !needsLookup(item)) {
      set('');
      return;
    }
    if (!online) {
      set('offline');
      return;
    }
    set('loading');
    client.lookup(item.code, lang, needsImageLookup(item)).then(respond);
  });
  useEffect(() => {
    let current = true;
    start((result) => {
      if (!current) return;
      set(result.status);
      if (result.fields || (item.pendingLookup && result.status === 'unknown')) accept(result);
    });
    return () => {
      current = false;
    };
  }, [enabled, online, item.id, lang, attempt]);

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
    offline: t(
      'Offline. Fehlende Angaben werden nach dem Speichern bei Verbindung ergänzt.',
      'Offline. Save now to fill in missing details when you reconnect.',
    ),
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
