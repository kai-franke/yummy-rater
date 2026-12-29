import React, { useState } from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Action, Label, Hit, Pack, c, common as s, row, grow, repeatLabel } from './ui';
import { codes, opinions, title } from './catalog.mjs';
import { differences } from './packs.mjs';

function value(p, key, lang, t) {
  if (key === 'rating')
    return p.rating
      ? p.rating + '/5'
      : p.wish
        ? t('Möchte ich probieren', 'Want to try')
        : t('Unbewertet', 'Unrated');
  if (key === 'again') return repeatLabel(p.again, t);
  if (key === 'name') return p.name || p[lang];
  if (key === 'ownPhoto') return p.ownPhoto && t('Eigenes Foto', 'My photo');
  if (key === 'preview') return (p.preview || p.photo != null) && t('Produktbild', 'Product image');
  return p[key];
}

function Summary({ p, t, lang, label }) {
  return (
    <View style={row}>
      <Pack item={p} size={66} />
      <View style={grow}>
        <Label color={c.green} strong>
          {label}
        </Label>
        <Label strong>{title(p, lang)}</Label>
        <Label size={14}>{codes(p).join(' · ')}</Label>
        <Label>
          {[value(p, 'rating', lang, t), repeatLabel(p.again, t), p.note]
            .filter(Boolean)
            .join(' · ')}
        </Label>
        {opinions(p).map(({ code, shared }) => (
          <Label key={(shared.owner??'')+code+shared.item} size={14}>
            {shared.name} · {shared.rating}/5
          </Label>
        ))}
      </View>
    </View>
  );
}

export function Compare({ left, right, keys, merge, t, lang, cancel, confirm }) {
  const [picked, pick] = useState({});
  const [missing, warn] = useState(false);
  const names = {
    deletion: t('Eintrag inzwischen geändert', 'Entry has changed'),
    rating: t('Bewertung', 'Rating'),
    again: t('Wieder kaufen?', 'Buy again?'),
    note: t('Notiz', 'Note'),
    brand: t('Marke', 'Brand'),
    name: t('Produktname', 'Product name'),
    description: t('Beschreibung', 'Description'),
    preview: t('Produktbild', 'Product image'),
    ownPhoto: t('Eigenes Foto', 'My photo'),
  };
  const labels = merge
    ? [t('Packung 1', 'Pack 1'), t('Packung 2', 'Pack 2')]
    : [t('Dieses Gerät', 'This device'), t('Anderes Gerät', 'Other device')];
  const pair = [left, right];
  return (
    <View style={s.section}>
      <Label accessibilityRole="header" size={23} strong>
        {merge
          ? t('Packungen verbinden', 'Link packs')
          : t('Änderungen vergleichen', 'Compare edits')}
      </Label>
      {pair.map((p, i) => (
        <Summary key={i} {...{ p, t, lang }} label={labels[i]} />
      ))}
      {merge && (
        <Label>
          {t(
            'Alle Codes öffnen danach denselben Eintrag. Einzelfreigaben entfallen. Kontakte mit „Alle“ sehen das neue Urteil.',
            'All codes will open the same entry. Individual grants end. Contacts with “All” see the new rating.',
          )}
        </Label>
      )}
      {!!keys.length && (
        <Label strong>{t('Was möchtest du behalten?', 'What would you like to keep?')}</Label>
      )}
      {keys.map((key) => (
        <View key={key} style={s.panel}>
          <Label strong>{names[key]}</Label>
          {pair.map((p, i) => {
            const selected = picked[key] === i;
            const text = key === 'deletion'
              ? (i ? t('Neue Fassung behalten', 'Keep newer version') : t('Trotzdem löschen', 'Delete anyway'))
              : value(p, key, lang, t) || t('Keine Angabe', 'Not set');
            const image = key === 'preview' ? { ...p, ownPhoto: null } : p;
            return (
              <Hit
                key={i}
                label={[names[key], labels[i], text].join(' · ')}
                active={selected}
                aria-pressed={selected}
                style={[row, { padding: 10, backgroundColor: selected ? c.mint : c.white }]}
                onPress={() => {
                  pick({ ...picked, [key]: i });
                  warn(false);
                }}
              >
                {(key === 'preview' || (key === 'ownPhoto' && p.ownPhoto)) && (
                  <Pack item={image} size={62} />
                )}
                <View style={grow}>
                  <Label size={13} color={c.subtle}>
                    {labels[i]}
                  </Label>
                  <Label strong>{text}</Label>
                </View>
                {selected && <Check color={c.green} aria-hidden />}
              </Hit>
            );
          })}
        </View>
      ))}
      {missing && (
        <Label accessibilityRole="alert" color={c.red}>
          {t(
            'Bitte wähle für jeden Unterschied einen Wert.',
            'Choose a value for each difference.',
          )}
        </Label>
      )}
      <Action
        primary
        onPress={() => {
          if (keys.some((key) => picked[key] === undefined)) warn(true);
          else confirm(picked);
        }}
      >
        {merge
          ? t('Verbindung bestätigen', 'Confirm link')
          : t('Auswahl übernehmen', 'Apply choices')}
      </Action>
      <Action onPress={cancel}>{t('Abbrechen', 'Cancel')}</Action>
    </View>
  );
}

export function LinkPacks({ left, rows, t, lang, cancel, confirm }) {
  const [right, choose] = useState(null);
  if (right)
    return (
      <Compare
        {...{ left, right, t, lang, cancel }}
        merge
        keys={differences(left, right)}
        confirm={(choices) => confirm(right, choices)}
      />
    );
  return (
    <View style={s.section}>
      <Label accessibilityRole="header" strong size={23}>
        {t('Zweite Packung wählen', 'Choose another pack')}
      </Label>
      <Summary p={left} {...{ t, lang }} label={t('Packung 1', 'Pack 1')} />
      {rows
        .filter((p) => p.saved && p.code && p.id !== left.id)
        .map((p) => (
          <Hit
            key={p.id}
            style={[row, s.rule, { paddingVertical: 8 }]}
            onPress={() => choose(p)}
            label={[title(p, lang), p.code].join(' · ')}
          >
            <Pack item={p} size={58} />
            <View style={grow}>
              <Label strong>{title(p, lang)}</Label>
              <Label color={c.subtle}>{codes(p).join(' · ')}</Label>
            </View>
          </Hit>
        ))}
      <Action onPress={cancel}>{t('Abbrechen', 'Cancel')}</Action>
    </View>
  );
}
