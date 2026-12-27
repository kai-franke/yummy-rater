import React, { useEffect, useEffectEvent } from 'react';
import { AppState, View } from 'react-native';
import { Action, Label, c, common as s } from './ui';
import { switchDevice, synchronize } from './sync.mjs';

export function useDeviceSync(data, active, write) {
  const { sync } = data;
  const waiting = sync.conflict && sync.conflict.version === data.trial?.server.version;
  const enabled = !!(active && data.trial && !sync.paused && !waiting);
  const run = useEffectEvent(() => {
    if (enabled) write(() => synchronize(data));
  });
  useEffect(() => {
    if (!enabled) return;
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, [enabled, sync.sequence, sync.device]);
}

export function DeviceSettings({ data, write, online, home, t }) {
  const { sync, trial } = data;
  const count = sync.queue.length;
  const other = trial.other.sync.device;
  const pause = () => write(() => ({ ...data, sync: { ...sync, paused: !sync.paused } }));
  return (
    <View style={s.panel}>
      <Label strong size={19} accessibilityRole="header">
        {t('Testgerät ', 'Test device ') + sync.device}
      </Label>
      <Label>
        {t(
          'Beide Geräte liegen auf diesem Telefon oder im selben Browser. Der Abgleich läuft bei Verbindung im Regal.',
          'Both devices are simulated on this phone or in this browser. Sync runs on the shelf when online.',
        )}
      </Label>
      <Label strong color={c.green} accessibilityLiveRegion="polite">
        {sync.conflict
          ? t('Auswahl erforderlich', 'Choice needed')
          : count
            ? t('Ausstehende Vorgänge · ', 'Pending changes · ') + count
            : sync.version === trial.server.version
              ? t('Synchronisiert', 'Synced')
              : t('Neuer Stand verfügbar', 'Updates available')}
      </Label>
      <Action style={{ backgroundColor: c.white }} onPress={pause}>
        {sync.paused
          ? t('Abgleich fortsetzen', 'Resume sync')
          : t('Abgleich pausieren', 'Pause sync')}
      </Action>
      {sync.paused && online && !!count && !sync.conflict && (
        <Action onPress={() => write(() => synchronize(data, true))}>
          {t('Bestätigung ausfallen lassen', 'Simulate lost reply')}
        </Action>
      )}
      <Action
        primary
        onPress={() => {
          if (write(() => switchDevice(data))) home();
        }}
      >
        {t('Zu Testgerät ', 'Switch to test device ') + other}
      </Action>
    </View>
  );
}

export function SyncNotice({ data, t, review, write, online }) {
  const { sync } = data;
  if (sync.conflict)
    return (
      <View style={s.panel}>
        <Label strong>
          {sync.conflict.merge
            ? t(
                'Eine Packung hat sich geändert. Bitte erneut vergleichen.',
                'A pack changed. Compare again.',
              )
            : t('Zwei Änderungen am selben Feld', 'Two edits to the same field')}
        </Label>
        {online ? (
          <Action primary onPress={review}>
            {t('Änderungen vergleichen', 'Compare edits')}
          </Action>
        ) : (
          <Label>{t('Zum Vergleichen wieder verbinden.', 'Reconnect to compare changes.')}</Label>
        )}
      </View>
    );
  if (sync.skipped)
    return (
      <View style={s.panel}>
        <Label>
          {t(
            'Ein Eintrag wurde inzwischen gelöscht oder verknüpft. Ältere Änderungen daran wurden verworfen.',
            'An entry was deleted or linked. Older edits to it were discarded.',
          )}
        </Label>
        <Action onPress={() => write(() => ({ ...data, sync: { ...sync, skipped: false } }))}>
          {t('Verstanden', 'Got it')}
        </Action>
      </View>
    );
  if (!data.trial || (!sync.paused && sync.device === 1 && !sync.queue.length)) return null;
  return (
    <Label color={c.subtle} size={14} accessibilityLiveRegion="polite">
      {t('Testgerät ', 'Test device ') + sync.device}
      {sync.paused && t(' · Abgleich pausiert', ' · Sync paused')}
      {!!sync.queue.length && t(' · Ausstehend ', ' · Pending ') + sync.queue.length}
    </Label>
  );
}
