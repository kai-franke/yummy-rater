import React, { useState } from 'react';
import { providerName } from './SignIn';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Check, CloudDownload } from 'lucide-react-native';
import { c, common as s, Hit, Action, Label, LanguageButton, row, grow } from './ui';

export default function Preferences({
  setting,
  firstUse,
  t,
  lang,
  onLanguage,
  account,
  onLogout,
  checkAccess,
  online,
  devices,
}) {
  const [confirm, ask] = useState(false);
  const [failed, fail] = useState(false);
  const [probe, setProbe] = useState(null);
  return (
    <View style={{ gap: 20 }}>
      {firstUse ? (
        <View style={s.spread}>
          <Image
            source={require('./assets/yummy_rater_logo_dark.svg')}
            contentFit="contain"
            style={{ width: 126, height: 25 }}
            accessibilityLabel="Yummy Rater"
          />
          <LanguageButton {...{ t, lang, onLanguage }} />
        </View>
      ) : (
        <Label strong size={28} accessibilityRole="header">
          {t('Persönliche Einstellungen', 'Personal settings')}
        </Label>
      )}
      <View style={s.section}>
        {firstUse && (
          <View
            style={{
              alignSelf: 'flex-start',
              padding: 14,
              backgroundColor: c.sun,
              borderRadius: 18,
            }}
          >
            <CloudDownload aria-hidden size={30} color={c.ink} />
          </View>
        )}
        <Label strong size={firstUse ? 27 : 21} accessibilityRole="header">
          {t('Produktdaten automatisch laden?', 'Download product details automatically?')}
        </Label>
        <Label>
          {t(
            'Open Food Facts kann beim Öffnen eines Produkts fehlende Angaben und Bilder ergänzen. Beim Öffnen offline vorgemerkte Abrufe werden später nachgeholt. Dies erlaubt keine Abrufe für ungeöffnete Regalprodukte. Deine Eingaben haben Vorrang.',
            'Open Food Facts can fill in missing details and images when you open a product. Lookups queued while offline resume later. This does not allow lookups for unopened shelf products. Your entries take priority.',
          )}
        </Label>
        <Label color={c.subtle} size={15}>
          {t(
            'Bei einer Abfrage erhält Open Food Facts den Barcode und deine IP-Adresse. Bewertungen und Notizen gehen nicht an Open Food Facts.',
            'For each lookup, Open Food Facts receives the barcode and your IP address. Open Food Facts receives no ratings or notes.',
          )}
        </Label>
      </View>
      <ConsentButtons choice={setting.enabled} toggle={setting.toggle} firstUse={firstUse}
        yes={t('Detailabrufe erlauben', 'Allow product detail lookups')}
        no={t('Keine Detailabrufe', 'No product detail lookups')} />
      {!firstUse && <ShelfImageChoice setting={setting} t={t} />}
      <Label color={c.subtle} size={14}>
        {firstUse
          ? t(
              'Du kannst deine Wahl jederzeit über das Zahnrad im Regal ändern.',
              'You can change your choice anytime using the gear on your shelf.',
            )
          : t(
              'Deine Wahl gilt sofort. Gespeicherte Daten und Bilder bleiben erhalten.',
              'Changes take effect immediately. Saved images and details are kept.',
            )}
      </Label>
      {devices}
      <View style={s.panel}>
        {account.methods && (
          <>
            <Label>
              {t('Bestätigte Anmeldewege: ', 'Verified sign-in methods: ')}
              {(probe?.methods ?? account.methods).map(method => providerName(method, t)).join(', ')}
            </Label>
            <Label color={c.subtle}>
              {t('Hinzufügen und Entfernen sind in diesem Teststand gesperrt. Dein letzter Zugang bleibt erhalten.',
                'Adding and removing methods is disabled in this test build. Your last sign-in method is kept.')}
            </Label>
            {checkAccess && (
              <Action disabled={!online || probe?.pending} onPress={async () => {
                setProbe({ pending: true });
                try { setProbe({ methods: await checkAccess() }); }
                catch { setProbe({ failed: true }); }
              }}>
                {t('Zugang online prüfen', 'Check sign-in online')}
              </Action>
            )}
            {probe?.methods && <Label accessibilityLiveRegion="polite">
              {t('Zugang zu diesem Regal bestätigt. Kein Anmeldeweg wurde geändert.',
                'Access to this shelf confirmed. No sign-in method was changed.')}
            </Label>}
            {probe?.failed && <Label accessibilityRole="alert">
              {t('Zugang nicht bestätigt. Bitte erneut anmelden. Dein Regal bleibt unverändert.',
                'Access could not be confirmed. Please sign in again. Your shelf is unchanged.')}
            </Label>}
          </>
        )}
        <Label strong>
          {(account.name ? t('Testkonto ', 'Test account ') + account.name + ' · ' : '') +
            providerName(account.provider, t)}
        </Label>
        {confirm ? (
          <>
            <Label>
              {t(
                'Noch nicht übertragene Änderungen bleiben auf diesem Gerät. Nach der Abmeldung brauchst du zum Öffnen wieder Internet.',
                'Pending changes stay on this device. After signing out you’ll need internet to open your collection again.',
              )}
            </Label>
            {failed && (
              <Label accessibilityRole="alert" color={c.red}>
                {t(
                  'Abmelden fehlgeschlagen. Bitte erneut versuchen.',
                  'Could not sign out. Please try again.',
                )}
              </Label>
            )}
            <Action
              destructive
              style={{ backgroundColor: c.rose }}
              onPress={() => {
                try {
                  onLogout(lang);
                } catch {
                  fail(true);
                }
              }}
            >
              {t('Jetzt abmelden', 'Sign out now')}
            </Action>
            <Action
              onPress={() => {
                ask(false);
                fail(false);
              }}
            >
              {t('Abbrechen', 'Cancel')}
            </Action>
          </>
        ) : (
          <Action style={{ backgroundColor: c.white }} onPress={() => ask(true)}>
            {t('Konto wechseln oder abmelden', 'Switch account or sign out')}
          </Action>
        )}
      </View>
    </View>
  );
}

function ConsentButtons({ choice, toggle, yes, no, firstUse }) {
  return (
      <View style={s.section}>
        {[true, false].map((value) => {
          const selected = choice === value;
          const label = value ? yes : no;
          return (
            <Hit
              key={String(value)}
              label={label}
              active={firstUse ? undefined : selected}
              aria-pressed={firstUse ? undefined : selected}
              onPress={() => toggle(value)}
              style={[
                row,
                {
                  padding: 15,
                  borderRadius: 16,
                  borderWidth: 1,
                  backgroundColor: selected ? c.mint : c.white,
                  borderColor: selected ? c.green : c.field,
                },
              ]}
            >
              <Label strong style={grow} color={selected ? c.green : c.ink}>
                {label}
              </Label>
              {selected && <Check aria-hidden size={22} color={c.green} />}
            </Hit>
          );
        })}
      </View>
  );
}

export function ShelfImageChoice({ setting, t }) {
  return (
    <View style={s.section}>
      <Label strong size={21} accessibilityRole="header">
        {t('Fehlende Regalbilder automatisch laden?', 'Automatically download missing shelf images?')}
      </Label>
      <Label>{t(
        'Für eigene gespeicherte Produkte ohne Bild erhält Open Food Facts bei Verbindung den Barcode und deine IP-Adresse – auch für importierte Produkte, die du nie geöffnet hast. Bewertungen, Notizen und eigene Fotos werden nicht gesendet.',
        'When online, Open Food Facts receives the barcode and your IP address for saved products missing images, including imported products you have never opened. No ratings, notes or personal photos are sent.',
      )}</Label>
      <ConsentButtons choice={setting.shelf} toggle={value => setting.toggle(value, 'shelf')}
        yes={t('Regalbilder erlauben', 'Allow shelf images')}
        no={t('Keine Regalbilder abrufen', 'Do not fetch shelf images')} />
    </View>
  );
}
