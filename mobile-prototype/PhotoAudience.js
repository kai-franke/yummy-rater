import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Label, c } from './ui';

// An online device does not imply a fresh grant snapshot; even an explicit
// read is only a point-in-time view. The server decides at synchronization.
export function PhotoAudience({ recipients, online, t, review }) {
  return (
    <View style={{gap:8}}>
      <Label strong>{t('Zuletzt bekannte Fotoempfänger: ', 'Last known photo recipients: ') +
        (recipients || t('Keine auf diesem Gerät bekannt.', 'None known on this device.'))}</Label>
      <Label>{online ?
        t('Auch online können beim Abgleich andere Kontakte das Foto sehen.',
          'Even online, different contacts may see this photo when it syncs.') :
        t('Offline: Beim nächsten Abgleich können andere Kontakte das Foto sehen.',
          'Offline: different contacts may see this photo at the next sync.')}</Label>
      <Action onPress={review}>{t('Fotofreigaben prüfen oder ändern','Review or change photo sharing')}</Action>
    </View>
  );
}

export function PhotoSharingPanel({ render, t, back, busy, onBusy }) {
  return (
    <View style={{gap:12}}>
      <Label strong size={22} accessibilityRole="header">{t('Fotofreigaben','Photo sharing')}</Label>
      <Label>{t('Dein Fotoentwurf bleibt ungespeichert. Nur ausdrücklich bestätigte Freigabeänderungen werden übernommen.',
        'Your photo draft is not saved. Only sharing changes you explicitly confirm will be applied.')}</Label>
      <Action onPress={back} disabled={busy}>{t('Zurück zum Fotoentwurf','Back to photo draft')}</Action>
      {render(onBusy)}
    </View>
  );
}

export function PhotoSharingModal({render,t,back}) {
  const [busy,onBusy] = useState(false);
  return (
    <Modal visible animationType="none" onRequestClose={() => {if (!busy) back();}}>
      <SafeAreaView style={{flex:1,backgroundColor:c.paper}}>
        <ScrollView contentContainerStyle={{padding:20}}>
          <PhotoSharingPanel {...{render,t,back,busy,onBusy}} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
