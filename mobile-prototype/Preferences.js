import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Check, CloudDownload } from 'lucide-react-native';
import { c, common as s, Hit, Label, LanguageButton, row, grow } from './ui';

export default function Preferences({ setting, firstUse, t, lang, onLanguage }) {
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
            'Beim Öffnen eines Produkts kann Open Food Facts fehlende Angaben und Bilder ergänzen. Deine Eingaben haben Vorrang.',
            'When you open a product, Yummy Rater can fill in missing details and images from Open Food Facts. Your own entries take priority.',
          )}
        </Label>
        <Label color={c.subtle} size={15}>
          {t(
            'Bei einer Abfrage erhält Open Food Facts den Barcode und deine IP-Adresse. Bewertungen und Notizen bleiben auf deinem Gerät.',
            'For each lookup, Open Food Facts receives the barcode and your IP address. Ratings and notes stay on your device.',
          )}
        </Label>
      </View>
      <View style={s.section}>
        {[true, false].map((value) => {
          const selected = setting.enabled === value;
          const label = value
            ? t('Automatisch laden', 'Download automatically')
            : t('Ohne Abruf nutzen', 'Use without downloads');
          return (
            <Hit
              key={String(value)}
              label={label}
              active={firstUse ? undefined : selected}
              aria-pressed={firstUse ? undefined : selected}
              onPress={() => setting.toggle(value)}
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
    </View>
  );
}
