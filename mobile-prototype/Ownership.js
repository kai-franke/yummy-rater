import React, { useState } from 'react';
import { View } from 'react-native';
import { Action, Field, Label, c, common as s } from './ui';
import { shareArchive } from './export';
import { backup, erase } from './ownership.mjs';

export default function Ownership({ data, session, t, online, consent, destroy, busy, lock }) {
  const [confirm, ask] = useState(false);
  const [input, enter] = useState('');
  const [message, notify] = useState('');
  const word = t('LÖSCHEN', 'DELETE');
  async function perform(deleting) {
    if (busy) return;
    lock(true);
    notify('');
    try {
      if (deleting) {
        await erase(session.remote, data.sync.ticket);
        destroy();
      } else {
        await shareArchive(backup(data, session.account, consent), session.store.photos);
      }
    } catch {
      notify(
        deleting
          ? t(
              'Löschung nicht bestätigt. Bitte im Regal verbinden und erneut versuchen.',
              'Deletion unconfirmed. Reconnect from the shelf and retry.',
            )
          : t(
              'Export fehlgeschlagen. Speicher und Fotos prüfen.',
              'Export failed. Check storage and photos.',
            ),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <View style={s.section}>
      <Label strong size={22} accessibilityRole="header">
        {t('Meine Daten', 'My data')}
      </Label>
      <Label>
        {t(
          'Der Export enthält den Stand dieses Geräts mit eigenen Notizen und Fotos. Das ZIP ist unverschlüsselt. Sicher ablegen.',
          'This device’s export includes private notes and photos. Store the unencrypted ZIP securely.',
        )}
      </Label>
      {data.rows.some(p => p.saved && p.ownPhoto) && (
        <Label>{t(
          'Bereits vor diesem Update gespeicherte Fotos können im ZIP noch Standort- oder EXIF-Daten enthalten. Vor einer Weitergabe die Fotos in einer separaten Kopie prüfen, bereinigen oder weglassen. Das Originalarchiv privat aufbewahren.',
          'Photos already on this device before the update may still contain location or EXIF data in the ZIP. Before sharing it, inspect, clean or omit the photos in a separate copy. Keep the original archive private.',
        )}</Label>
      )}
      {(!online || !!data.sync.queue.length || !!data.sync.conflict) && (
        <Label>
          {t(
            'Für einen vollständigen Stand zuerst alle Geräte abgleichen.',
            'Sync every device first for a complete copy.',
          )}
        </Label>
      )}
      <Action disabled={busy} onPress={() => perform(false)}>
        {t('CSV, JSON und Fotos exportieren', 'Export CSV, JSON and photos')}
      </Action>
      {confirm ? (
        <View style={s.panel}>
          <Label strong>
            {t(
              'Alle eigenen Einträge, Fotos, Kontakte, Freigaben und offenen Änderungen unwiderruflich löschen? Bei Abbruch der Verbindung Löschung fortsetzen. Offline-Geräte bereinigen sich nach dem Verbinden.',
              'Permanently delete all your items, photos, contacts, sharing and pending edits? Resume deletion if interrupted. Offline devices catch up after reconnecting.',
            )}
          </Label>
          <Label>{t('Zur Bestätigung tippen', 'Type to confirm') + ' · ' + word}</Label>
          <Field
            label={word}
            autoCorrect={false}
            value={input}
            onChangeText={enter}
            editable={!busy}
          />
          <Action
            destructive
            disabled={busy || !online || input !== word}
            onPress={() => perform(true)}
          >
            {t('Konto endgültig löschen', 'Permanently delete account')}
          </Action>
          <Action
            disabled={busy}
            onPress={() => {
              ask(false);
              enter('');
            }}
          >
            {t('Abbrechen', 'Cancel')}
          </Action>
        </View>
      ) : (
        <Action
          destructive
          disabled={busy || !online || !data.sync.ticket}
          onPress={() => ask(true)}
        >
          {t('Konto löschen', 'Delete account')}
        </Action>
      )}
      {(!online || !data.sync.ticket) && (
        <Label>{t('Zum Löschen im Regal verbinden.', 'Connect from the shelf to delete.')}</Label>
      )}
      {busy && (
        <Label accessibilityLiveRegion="polite">{t('Bitte warten …', 'Please wait…')}</Label>
      )}
      {!!message && (
        <Label accessibilityRole="alert" color={c.red}>
          {message}
        </Label>
      )}
    </View>
  );
}
