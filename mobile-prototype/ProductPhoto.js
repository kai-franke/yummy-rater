import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, Check, Image as Gallery, RotateCcw, Trash2 } from 'lucide-react-native';
import { c, Action, Label, Hit, Pack, PhotoContext } from './ui';
import PhotoCamera from './PhotoCamera';
import { PhotoAudience, PhotoSharingPanel } from './PhotoAudience';
import { changeEdit } from './photoEditing.mjs';
import { pickOnePhoto, preparePhoto, releaseTemp } from './editPhoto';

function PhotoDialog({ item, t, close, choose, recipients, online, renderPhotoSharing }) {
  const { discardPhoto, keepCapture } = React.useContext(PhotoContext);
  const { width, height } = useWindowDimensions();
  const size = Math.max(120, Math.min(400, width - 40, height - 315));
  const [camera, showCamera] = useState(false);
  const [active, setActive] = useState(true);
  const [candidate, preview] = useState(null);
  const [edit, setEdit] = useState({});
  const [reviewing,review] = useState(false), [sharingBusy,onSharingBusy] = useState(false);
  const [failed, fail] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true), raw = useRef(null), pending = useRef(null), lock = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => {
      mounted.current = false; sub.remove();
      discardPhoto(pending.current); releaseTemp(raw.current);
    };
  }, []);
  const locked = async (fn) => {
    if (lock.current || !mounted.current) return;
    lock.current = true; setBusy(true); fail(null);
    try { await fn(); } catch (e) { if (mounted.current) fail(e?.message === 'large' ? 'large' : 'image'); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  };
  async function render(uri, next) {
    const photo = await preparePhoto(uri, next);
    if (!mounted.current) return;
    const ownPhoto = keepCapture(photo);
    if (pending.current !== ownPhoto) discardPhoto(pending.current);
    pending.current = ownPhoto;
    preview({ ownPhoto, width:photo.width, height:photo.height });
    setEdit(next); showCamera(false);
  }
  async function selected(uri) {
    if (!uri) return;
    if (!mounted.current) { releaseTemp(uri); return; }
    try { await render(uri, {}); }
    finally {
      if (!mounted.current || !pending.current) releaseTemp(uri);
      else {
        if (raw.current !== uri) releaseTemp(raw.current);
        raw.current = uri;
      }
    }
  }
  function change(action) {
    const next = changeEdit(edit,action);
    if (next !== edit) locked(() => render(raw.current,next));
  }
  function restart() {
    discardPhoto(pending.current); pending.current=null; preview(null);
    releaseTemp(raw.current); raw.current=null; setEdit({}); showCamera(true); fail(null);
  }
  const editing = !!candidate;
  return (
    <Modal visible animationType="none" onRequestClose={() => { if (!reviewing) close(); else if (!sharingBusy) review(false); }}>
      <SafeAreaView style={{ flex:1, backgroundColor:c.paper }}>
        <ScrollView contentContainerStyle={{alignItems:'center',padding:20}}>
          <View style={{width:'100%',maxWidth:500,gap:12}}>
            {reviewing && renderPhotoSharing ? <PhotoSharingPanel render={renderPhotoSharing} t={t}
              back={() => review(false)} busy={sharingBusy} onBusy={onSharingBusy} /> : <>
            <Label strong size={24} accessibilityRole="header">{t('Produktfoto','Product photo')}</Label>
            {camera && !editing ? active && <PhotoCamera t={t} height={size}
              onCapture={uri => mounted.current ? locked(() => selected(uri)) : releaseTemp(uri)} /> : (
              <>
                <View style={{alignSelf:'center'}}><Pack item={candidate || item} size={size} radius={18} /></View>
                {editing ? <>
                  <Label accessibilityLiveRegion="polite">{candidate.width} × {candidate.height} px</Label>
                  <Action disabled={busy} onPress={() => change('turn')}>{t('90° nach rechts drehen','Rotate right 90°')}</Action>
                  <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                    {[
                      ['left','Links zuschneiden','Crop left'],['right','Rechts zuschneiden','Crop right'],
                      ['top','Oben zuschneiden','Crop top'],['bottom','Unten zuschneiden','Crop bottom'],
                    ].map(([key,de,en]) => <Action key={key} disabled={busy || changeEdit(edit,key) === edit}
                      onPress={() => change(key)}>{t(de,en)}</Action>)}
                  </View>
                  <Action disabled={busy} onPress={() => change('reset')}>{t('Bearbeitung zurücksetzen','Reset edits')}</Action>
                  {renderPhotoSharing && <PhotoAudience {...{recipients,online,t}} review={() => review(true)} />}
                  <Action disabled={busy} primary icon={Check} onPress={() => {pending.current=null;choose(candidate.ownPhoto);}}>
                    {t('Foto verwenden','Use photo')}
                  </Action>
                </> : null}
                <Action icon={editing ? RotateCcw : Camera} disabled={busy} onPress={restart}>
                  {editing ? t('Noch einmal','Retake') : t('Foto aufnehmen','Take photo')}
                </Action>
                {!editing && !!item.ownPhoto && <Action destructive icon={Trash2} disabled={busy}
                  onPress={() => choose(null)}>{t('Eigenes Foto entfernen','Remove my photo')}</Action>}
              </>
            )}
            {!editing && <Action icon={Gallery} disabled={busy} onPress={() => locked(async () => selected(await pickOnePhoto()))}>
              {t('Aus Galerie wählen','Choose from gallery')}
            </Action>}
            {busy && <Label accessibilityLiveRegion="polite">{t('Bild wird vorbereitet …','Preparing photo…')}</Label>}
            {!!failed && <Label accessibilityRole="alert" color={c.red}>{failed === 'large' ?
              t('Die verarbeitete Datei ist größer als 10 MiB. Bitte wähle ein anderes Bild.','The processed file exceeds 10 MiB. Choose another image.') :
              t('Bild nicht verfügbar. Prüfe, ob es lokal geladen ist und Speicherplatz frei ist. Dein bisheriges Foto bleibt erhalten.','Photo unavailable. Check that it is downloaded and storage is available. Your previous photo is unchanged.')}</Label>}
            <Action onPress={close}>{t('Abbrechen','Cancel')}</Action>
            <Label color={c.subtle} size={14}>{!renderPhotoSharing ?
              t('Dein Foto bleibt auf diesem Gerät. Änderungen gelten erst nach „Speichern“.','Your photo stays on this device. Changes take effect when you save the product.') :
              t('Nur die bearbeitete Kopie wird privat abgeglichen. Die Originaldatei bleibt unverändert.','Only the edited copy is synced privately. The original is unchanged.')}</Label>
            </>}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export default function ProductPhoto({ item, size, t, onChange, recipients, online, renderPhotoSharing }) {
  const { discardPhoto } = React.useContext(PhotoContext);
  const [open, show] = useState(false);
  useEffect(() => () => discardPhoto(item.ownPhoto), [item.ownPhoto]);
  return (
    <View>
      <Hit label={t('Produktfoto', 'Product photo')} onPress={() => show(true)}>
        <Pack item={item} size={size} radius={18} />
        <View
          style={{
            position: 'absolute',
            bottom: 3,
            right: 3,
            padding: 7,
            borderRadius: 20,
            backgroundColor: c.green,
            borderWidth: 2,
            borderColor: c.paper,
          }}
        >
          <Camera size={18} color={c.white} aria-hidden />
        </View>
      </Hit>
      {open && (
        <PhotoDialog
          item={item}
          recipients={recipients}
          renderPhotoSharing={renderPhotoSharing}
          online={online}
          t={t}
          close={() => show(false)}
          choose={(ownPhoto) => {
            onChange({ ownPhoto });
            show(false);
          }}
        />
      )}
    </View>
  );
}
