import { inspect } from './ownership.mjs';
import { rememberMethods } from './accounts.mjs';
import { syncShelfPass } from './cloudPass.mjs';
import React, { useEffect, useRef, useState, useEffectEvent } from 'react';
import { AppState, View } from 'react-native';
import { Action, Label, c, common as s } from './ui';

export function useCloudSync(session, data, active, write, destroy) {
  const [status, set] = useState('');
  const [attempt, retry] = useState(0);
  const [slice, advance] = useState(0);
  const failedShared = React.useMemo(() => new Set(), [attempt, active, data.sync.social?.etag]);
  const { remote, store } = session;
  const failures = useRef(0);
  const running = useRef(Promise.resolve());
  const accept = useEffectEvent((before, after) =>
    before === data && write(() => rememberMethods(after, remote.currentAccount?.())));
  const again = () => retry((n) => n + 1);
  useEffect(() => {
    if (!remote || !active) return;
    failures.current = 0;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') again();
    });
    return () => sub.remove();
  }, [remote, active]);
  useEffect(() => {
    if (!remote || !active) return;
    let timer;
    let current = true;
    // Serialize foreground, reconnect and save events. Never install a response
    // over a newer local edit, a product draft or another account.
    running.current = running.current.then(async () => {
      if (!current) return;
      set('busy');
      try {
        let next = await inspect(data, remote, () => current);
        if (!current) return;
        if (next !== data) {
          if (!accept(data, next)) set('error');
          return;
        }
        const pass = await syncShelfPass(data, remote, store.photos, () => current, failedShared);
        if (!current) return;
        next = pass.data;
        // A failed file may leave the durable list unchanged. Keep going
        // through unattempted files without retrying this failure immediately.
        if (next === data && pass.more) {
          advance(n => n + 1);
          return;
        }
        if (next === data && Object.values(data.sync.pendingPhotos ?? {}).some(names => names.length))
          throw Error('media');
        if (!current) return;
        if (!accept(data, next)) return set('error');
        failures.current = 0;
        set('done');
      } catch (error) {
        if (current && error.message === 'erased') {
          try {
            destroy();
          } catch {
            set('error');
          }
          return;
        }
        if (current && error.message === 'closing') return set('closing');
        if (current && error.message !== 'reauth' && failures.current < 3)
          timer = setTimeout(again, [3000, 15000, 60000][failures.current++]);
        if (current) set(error.message === 'reauth' ? 'reauth' : error.message === 'media' ? 'media' : 'error');
      }
    });
    return () => {
      clearTimeout(timer);
      current = false;
    };
  }, [active, data, remote, store, attempt, failedShared, slice]);
  return { status, again };
}

export function CloudStatus({ cloud, data, online, t, signOut }) {
  const count = data.sync.queue.length;
  const media = Object.values(data.sync.pendingPhotos ?? {}).reduce((n,names) => n + names.length, 0);
  const expired = cloud.status === 'reauth';
  const failed = cloud.status === 'error';
  const message = !online
    ? t('Offline', 'Offline')
    : cloud.status === 'closing'
      ? t('Löschung über Einstellungen fortsetzen.', 'Resume deletion in settings.')
      : expired
        ? t('Zum Abgleichen erneut anmelden.', 'Sign in again to sync.')
        : cloud.status === 'media'
          ? t('Fotos noch nicht verfügbar.', 'Photos not yet available.')
        : failed
          ? t(
              'Abgleich fehlgeschlagen. Lokale Daten bleiben erhalten.',
              'Sync failed. Local data is safe.',
            )
          : data.sync.conflict
            ? t('Auswahl erforderlich', 'Choice needed')
            : cloud.status === 'done' && !count && !media
              ? t('Synchronisiert', 'Synced')
              : t('Abgleich läuft …', 'Syncing…');
  return (
    <View style={s.section}>
      <Label
        accessibilityLiveRegion="polite"
        size={14}
        color={failed || expired ? c.red : c.subtle}
      >
        {message}
        {!!media && t(' · Ausstehende Fotos ', ' · Pending photos ') + media}
        {!!count && t(' · Ausstehend ', ' · Pending ') + count}
      </Label>
      {online && expired && (
        <Action onPress={signOut}>{t('Erneut anmelden', 'Sign in again')}</Action>
      )}
      {online && (failed || cloud.status === 'media') && (
        <Action onPress={cloud.again}>{t('Abgleich wiederholen', 'Retry sync')}</Action>
      )}
    </View>
  );
}
