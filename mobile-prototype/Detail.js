import React, { useState } from 'react';
import { View } from 'react-native';
import { Check, Star, Trash2, PencilLine } from 'lucide-react-native';
import {
  c,
  common as s,
  row,
  grow,
  Action,
  Label,
  Hit,
  Pack,
  Stars,
  Field,
  repeatLabel,
  Verdict,
} from './ui';
import ProductPhoto from './ProductPhoto';
import { enrich } from './food.mjs';
import { FoodStatus, useFoodLookup } from './FoodLookup';
import { title } from './catalog.mjs';

export default function Detail({
  lookupEnabled,
  updateProduct,
  item,
  t,
  lang,
  save,
  remove,
  width,
  temporary,
}) {
  const [p, set] = useState(item);
  const [editing, edit] = useState(!p.name && !p.de);
  const [confirm, ask] = useState(false);
  const [saved, mark] = useState(false);
  const [error, warn] = useState(false);
  const lookup = useFoodLookup(item, lang, lookupEnabled, (result) => {
    // Update the draft and the last saved entry independently. A pending
    // edit must never be saved as a side effect of a network response.
    set((current) => enrich(current, result));
    if (item.saved) updateProduct(enrich(item, result));
  });
  const change = (fields) => {
    set((current) => ({ ...current, ...fields }));
    mark(false);
    warn(false);
    ask(false);
  };
  function editField(key, value) {
    change({ [key]: value, manual: { ...p.manual, [key]: true } });
  }
  function store() {
    if (!p.code && !p.name?.trim()) return warn(true);
    const next = { ...p, name: p.name?.trim(), saved: true };
    if (save(next)) {
      set(next);
      mark(true);
      edit(false);
      ask(false);
    }
  }
  const compact = width < 345;
  return (
    <View style={{ gap: 18 }}>
      <View style={[row, { gap: 16 }]}>
        {temporary ? (
          <Pack item={p} size={compact ? 90 : 116} radius={18} />
        ) : (
          <ProductPhoto item={p} size={compact ? 90 : 116} t={t} onChange={change} />
        )}
        <View style={[grow, { gap: 4 }]}>
          {!!p.brand && <Label color={c.subtle}>{p.brand}</Label>}
          <Label strong size={compact ? 19 : 23} accessibilityRole="header">
            {title(p, lang) || t('Neues Produkt', 'New product')}
          </Label>
          {!!p.code && title(p, lang) !== p.code && (
            <Label size={13} color={c.subtle}>
              {p.code}
            </Label>
          )}
        </View>
      </View>
      {p.ownPhoto !== item.ownPhoto && (
        <Label color={c.green} accessibilityLiveRegion="polite">
          {p.ownPhoto
            ? t('Foto ausgewählt. Bitte noch speichern.', 'Photo selected. Save to keep it.')
            : t(
                'Das Foto wird beim Speichern entfernt.',
                'The photo will be removed when you save.',
              )}
        </Label>
      )}
      <FoodStatus {...lookup} p={p} t={t} />
      {!editing && !!p.description && <Label color={c.subtle}>{p.description}</Label>}
      {editing && (
        <View style={s.section}>
          <Field
            value={p.name ?? p[lang] ?? ''}
            label={t('Produktname', 'Product name')}
            onChangeText={(name) => editField('name', name)}
          />
          <Field
            value={p.brand}
            label={t('Marke (optional)', 'Brand (optional)')}
            onChangeText={(brand) => editField('brand', brand)}
          />
          <Field
            value={p.description ?? ''}
            label={t('Beschreibung (optional)', 'Description (optional)')}
            onChangeText={(value) => editField('description', value)}
          />
          {!!p.preview && !p.ownPhoto && (
            <Action onPress={() => editField('preview', null)}>
              {t('Produktbild entfernen', 'Remove product image')}
            </Action>
          )}
          {error && (
            <Label color={c.red}>{t('Bitte gib einen Namen ein.', 'Please enter a name.')}</Label>
          )}
        </View>
      )}
      <View style={s.panel}>
        <View style={s.spread}>
          <Label strong size={18}>
            {t('Deine Bewertung', 'Your rating')}
          </Label>
          {!!p.rating && <Label strong>{p.rating}/5</Label>}
        </View>
        {!p.saved && !p.rating && (
          <Label size={14}>{t('Nicht in deiner Sammlung', 'Not in your collection')}</Label>
        )}
        <View style={[row, { gap: 0, justifyContent: 'space-between', maxWidth: 350 }]}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Hit
              key={i}
              style={grow}
              active={p.rating === i}
              label={t(i + ' von 5 Sternen', i + ' out of 5 stars')}
              onPress={() => change({ rating: p.rating === i ? null : i, wish: false })}
            >
              <Star
                aria-hidden
                size={compact ? 30 : 37}
                strokeWidth={1.6}
                color={p.rating >= i ? c.amber : c.subtle}
                fill={p.rating >= i ? c.sun : 'transparent'}
              />
            </Hit>
          ))}
        </View>
        <Label strong>{t('Wieder kaufen?', 'Buy again?')}</Label>
        <View style={[row, { gap: 6 }]}>
          {['yes', 'maybe', 'no'].map((key) => (
            <Action
              key={key}
              style={{
                flex: key === 'maybe' ? 1.5 : 1,
                paddingHorizontal: 1,
                backgroundColor: p.again === key ? c.green : c.white,
              }}
              active={p.again === key}
              onPress={() => change({ again: p.again === key ? null : key })}
            >
              {repeatLabel(key, t)}
            </Action>
          ))}
        </View>
        {!p.rating && (
          <Action
            active={!!p.wish}
            onPress={() => change({ wish: !p.wish })}
            icon={p.wish ? Check : undefined}
            style={!p.wish && { backgroundColor: c.white }}
          >
            {t('Möchte ich probieren', 'Want to try')}
          </Action>
        )}
        <Field
          label={t('Deine Notiz (optional)', 'Your note (optional)')}
          value={p.note}
          multiline
          onChangeText={(note) => change({ note })}
        />
        <Action primary icon={Check} onPress={store}>
          {t('Speichern', 'Save')}
        </Action>
        {saved && (
          <Label size={14} strong color={c.green} accessibilityLiveRegion="polite">
            {temporary
              ? t('Für diese Sitzung übernommen', 'Saved for this session')
              : t('Auf diesem Gerät gespeichert', 'Saved on this device')}
          </Label>
        )}
      </View>
      {p.shared && (
        <View style={s.section}>
          <Label strong size={18}>
            {t('Mit mir geteilt', 'Shared with me')}
          </Label>
          <View style={s.wrap}>
            <Label strong>{p.shared.name}</Label>
            <Stars value={p.shared.rating} />
            <Verdict p={p.shared} t={t} />
          </View>
          {!!p.shared.note && <Label>{p.shared.note}</Label>}
        </View>
      )}
      {!editing && (
        <Action icon={PencilLine} onPress={() => edit(true)}>
          {t('Produkt bearbeiten', 'Edit product')}
        </Action>
      )}
      {p.saved &&
        (confirm ? (
          <View style={s.section}>
            <Label>
              {t('Eigenen Eintrag auf diesem Gerät löschen?', 'Delete your entry on this device?')}
            </Label>
            <View style={s.wrap}>
              <Action onPress={() => ask(false)}>{t('Abbrechen', 'Cancel')}</Action>
              <Action destructive onPress={() => remove(p.id)}>
                {t('Löschen', 'Delete')}
              </Action>
            </View>
          </View>
        ) : (
          <Action icon={Trash2} destructive onPress={() => ask(true)}>
            {t('Eintrag löschen', 'Delete entry')}
          </Action>
        ))}
    </View>
  );
}
