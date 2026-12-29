import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, Check, RotateCcw, Trash2 } from 'lucide-react-native';
import { c, Action, Label, Hit, Pack, PhotoContext } from './ui';
import PhotoCamera from './PhotoCamera';
import { auth } from './auth';

function PhotoDialog({ item, t, close, choose }) {
  const { discardPhoto, keepCapture } = React.useContext(PhotoContext);
  const { width, height } = useWindowDimensions();
  const size = Math.max(120, Math.min(500, width - 40, height - 315));
  const [capture, shoot] = useState(!(item.ownPhoto || item.preview || item.photo != null));
  const [active, setActive] = useState(true);
  const [candidate, preview] = useState(null);
  const [failed, fail] = useState(false);
  const pending = useRef(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => {
      mounted.current = false;
      sub.remove();
      discardPhoto(pending.current);
    };
  }, []);

  function captured(uri) {
    if (!mounted.current || pending.current) return;
    try {
      pending.current = keepCapture(uri);
      preview(pending.current);
      fail(false);
    } catch (error) {
      fail(error.message === 'large' ? 'large' : true);
    }
  }
  function accept() {
    pending.current = null; // The product draft now owns this file.
    choose(candidate);
  }
  function retake() {
    discardPhoto(pending.current);
    pending.current = null;
    preview(null);
    shoot(true);
  }
  return (
    <Modal visible animationType="none" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }}>
        <ScrollView contentContainerStyle={{ alignItems: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 500, gap: 16 }}>
            <Label strong size={24} accessibilityRole="header">
              {t('Produktfoto', 'Product photo')}
            </Label>
            {capture && !candidate ? (
              active && <PhotoCamera t={t} height={size} onCapture={captured} />
            ) : (
              <>
                <View style={{ alignSelf: 'center' }}>
                  <Pack item={candidate ? { ownPhoto: candidate } : item} size={size} radius={18} />
                </View>
                {candidate && (
                  <Action primary icon={Check} onPress={accept}>
                    {t('Foto verwenden', 'Use photo')}
                  </Action>
                )}
                <Action icon={candidate ? RotateCcw : Camera} primary={!candidate} onPress={retake}>
                  {candidate ? t('Noch einmal', 'Retake') : t('Foto aufnehmen', 'Take photo')}
                </Action>
                {!candidate && !!item.ownPhoto && (
                  <Action destructive icon={Trash2} onPress={() => choose(null)}>
                    {t('Eigenes Foto entfernen', 'Remove my photo')}
                  </Action>
                )}
              </>
            )}
            {failed && (
              <Label accessibilityRole="alert" color={c.red}>
                {failed === 'large' ? t('Bild größer als 10 MiB. Bitte erneut aufnehmen.', 'Over 10 MiB. Please retake the photo.') : t(
                  'Foto konnte nicht gesichert werden. Prüfe den Speicherplatz.',
                  'Could not store photo. Check available storage.',
                )}
              </Label>
            )}
            <Action onPress={close}>{t('Abbrechen', 'Cancel')}</Action>
            <Label color={c.subtle} size={14}>
              {auth.demo
                ? t(
                    'Dein Foto bleibt auf diesem Gerät. Änderungen gelten erst nach „Speichern“.',
                    'Your photo stays on this device. Changes take effect when you save the product.',
                  )
                : t(
                    'Beim Abgleich wird das gespeicherte Foto privat in Supabase abgelegt.',
                    'Sync uploads the saved photo to private storage in Supabase.',
                  )}
            </Label>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export default function ProductPhoto({ item, size, t, onChange }) {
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
