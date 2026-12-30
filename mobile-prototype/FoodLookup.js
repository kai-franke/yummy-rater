import React, { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { fetch } from 'expo/fetch';
import { c, common as s, Action, Label, Hit } from './ui';
import { results } from './catalog.mjs';
import { offClock } from './offClock';
import { foodClient, needsLookup, needsImageLookup, shelfLookupKey, nextShelfWake, collectShelfLookups, applyShelfLookups } from './food.mjs';

const foreground = () => AppState.currentState === 'active';
const client = foodClient(fetch, Date.now, foreground, offClock);

export function useFoodSetting({ lookupPreference, setLookupEnabled }) {
  const [active, setActive] = useState(foreground);
  useLayoutEffect(() => {
    const changed = state => {
      if (state !== 'active') client.disable();
      setActive(state === 'active');
    };
    const sub = AppState.addEventListener('change', changed);
    changed(AppState.currentState);
    return () => { sub?.remove(); client.disable(); };
  }, []);
  function read(scope) {
    try {
      const value = lookupPreference(scope);
      return value === 'yes' ? true : value === 'no' ? false : null;
    } catch { return null; }
  }
  const [enabled, setDetail] = useState(() => read('detail'));
  const [shelf, setShelf] = useState(() => read('shelf'));
  const [failed, fail] = useState(false);
  function toggle(value, scope = 'detail') {
    if (!value) client.disable();
    try { setLookupEnabled(value, scope); fail(false); } catch { fail(true); }
    (scope === 'shelf' ? setShelf : setDetail)(value);
  }
  return { active, enabled, shelf, toggle, failed };
}

export function useShelfLookups(data, active, consent, commit) {
  const [attempt, retry] = useState(0);
  const pause = useRef({ until: 0, after: null });
  const { device, account } = data.sync, { lang } = data;
  const { detail, shelf } = consent;
  const ordered = React.useMemo(() => results(data, '', {}), [data.rows, data.sort, lang]);
  const now = Date.now();
  const key = shelfLookupKey(ordered, consent, now);
  const nextWake = nextShelfWake(ordered, consent, now);
  const stillOnShelf = useEffectEvent(source =>
    active && foreground() && device === source.device && account === source.account &&
    lang === source.lang && detail === source.detail && shelf === source.shelf && key === source.key);
  const apply = useEffectEvent(answers => {
    if (!answers.size) return true;
    const rows = applyShelfLookups(data.rows, answers, consent);
    return rows === data.rows || commit({ ...data, rows });
  });
  const orderedAfter = useEffectEvent(id => {
    const n = ordered.findIndex(p => p.id === id);
    return n === -1 ? ordered : [...ordered.slice(n + 1), ...ordered.slice(0, n + 1)];
  });
  useEffect(() => {
    if (!active || !(detail || shelf)) return;
    let live = true, running = false, timer;
    const source = { device, account, lang, detail, shelf, key };
    const current = () => live && stillOnShelf(source);
    function wake(at) {
      // Large Retry-After deadlines exceed JS timer range: check tomorrow,
      // never send early. Backgrounding or leaving the shelf cancels the timer.
      if (at != null) timer = setTimeout(() => retry(n => n + 1),
        Math.max(50, Math.min(86400000, at - Date.now() + 10)));
    }
    if (key === '[]') wake(nextWake);
    else if (Date.now() < pause.current.until) wake(pause.current.until);
    else {
      running = true;
      collectShelfLookups(orderedAfter(pause.current.after), lang, client, current, { detail, shelf }).then(result => {
        running = false;
        if (!current()) return;
        pause.current = { until: result.retryAt || 0, after: result.resumeAfter };
        if (apply(result.answers)) wake(result.retryAt);
      }).catch(() => { running = false; });
    }
    return () => {
      live = false; clearTimeout(timer);
      if (running) client.disable();
    };
  }, [active, lang, device, account, detail, shelf, key, nextWake, attempt]);
}

export function useFoodLookup(item, lang, enabled, online, receive) {
  const [status, set] = useState('');
  const [attempt, retry] = useState(0);
  const accept = useEffectEvent(receive);
  const start = useEffectEvent((current, respond) => {
    if (!enabled || !foreground() || !needsLookup(item)) { set(''); return false; }
    if (!online) { set('offline'); return false; }
    set('loading');
    client.lookup(item.code, lang, needsImageLookup(item), 'detail', current).then(respond);
    return true;
  });
  useEffect(() => {
    let live = true, running = false;
    const current = () => live && foreground();
    running = start(current, result => {
      running = false;
      if (!current() || result.status === 'skipped') return;
      set(result.status);
      if (result.fields || result.status === 'unknown') accept(result);
    });
    return () => { live = false; if (running) client.disable(); };
  }, [enabled, online, item.id, item.code, lang, attempt]);
  return { status, retry: () => retry(n => n + 1) };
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
