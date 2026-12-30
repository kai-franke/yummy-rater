import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Check, Star, Trash2, PencilLine, ChevronDown, ChevronUp } from 'lucide-react-native';
import {
  c,
  common as s,
  row,
  grow,
  Action,
  Label,
  Pack,
  Hit,
  Stars,
  Field,
  repeatLabel,
  Verdict,
} from './ui';
import ProductPhoto from './ProductPhoto';
import { PhotoAudience, PhotoSharingModal } from './PhotoAudience';
import { sharedFile } from './social.mjs';
import { enrich, queueLookup } from './food.mjs';
import { FoodStatus, useFoodLookup } from './FoodLookup';
import { codes, opinions, title, entryState, ratingFields } from './catalog.mjs';

export default function Detail({
  contacts = [],
  pendingPhotos,
  renderPhotoSharing,
  lookupEnabled,
  online,
  updateProduct,
  item,
  t,
  lang,
  save,
  remove,
  link,
  width,
}) {
  const [edits, setEdits] = useState({});
  const p = { ...item, ...edits };
  const [reviewPhoto, setReviewPhoto] = useState(false);
  const [editing, edit] = useState(!p.name && !p.de);
  const nameField = useRef(null);
  const [more, expand] = useState(!!(p.code || p.brand || p.description));
  const [confirm, ask] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, mark] = useState(false);
  const [error, warn] = useState(false);
  const lookup = useFoodLookup(item, lang, lookupEnabled, online, (result) => {
    // Update the draft and the last saved entry independently. A pending
    // edit must never be saved as a side effect of a network response.
    if (item.saved) updateProduct(enrich(item, result));
    else setEdits(current => {
      const before = { ...item, ...current };
      const after = enrich(before, result);
      const changes = { ...current };
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
        if (after[key] !== before[key]) changes[key] = after[key];
      return changes;
    });
  });
  const change = (fields) => {
    setEdits((current) => ({ ...current, ...fields }));
    setDirty(true);
    mark(false);
    if (fields.name?.trim()) warn(false);
    ask(false);
  };
  function editField(key, value) {
    change({ [key]: value, manual: { ...p.manual, [key]: true } });
  }
  function store() {
    if (!p.code && !p.name?.trim()) {
      warn(true);
      nameField.current?.focus();
      return;
    }
    const next = queueLookup({ ...p, name: p.name?.trim(), saved: true }, lookupEnabled, !online);
    if (save(next)) {
      setEdits({});
      setDirty(false);
      mark(true);
      edit(false);
      ask(false);
    }
  }
  const sharing = contacts.filter((c) => c.all || c.items.some((i) => i.id === p.id));
  const viewers = (field) =>
    sharing
      .filter((c) => c.items.some((i) => i.id === p.id && i[field]))
      .map((c) => c.name)
      .join(', ');
  const compact = width < 345;
  return (
    <View style={{ gap: 18 }}>
      <View style={[row, { gap: 16 }]}>
        <ProductPhoto renderPhotoSharing={renderPhotoSharing} online={online} recipients={viewers('photo')} item={p} size={compact ? 90 : 116} t={t} onChange={change} />
        <View style={[grow, { gap: 4 }]}>
          {!p.code && (
            <Label size={14} color={c.subtle}>
              {t('Ohne Barcode', 'No barcode')}
            </Label>
          )}
          {!!p.brand && <Label color={c.subtle}>{p.brand}</Label>}
          <Label strong size={compact ? 19 : 23} accessibilityRole="header">
            {title(p, lang) || t('Neues Produkt', 'New product')}
          </Label>
          {!!p.code && (p.aliases || title(p, lang) !== p.code) && (
            <Label size={13} color={c.subtle}>
              {codes(p).join(' · ')}
            </Label>
          )}
        </View>
      </View>
      {p.ownPhoto && pendingPhotos?.own?.includes(p.ownPhoto) && (
        <Label>{t('Foto ausstehend · im Regal erneut abgleichen.','Photo pending · retry sync from the shelf.')}</Label>
      )}
      {!!sharing.length && (
        <Label color={c.green}>
          {t('Bewertungen zuletzt freigegeben für: ', 'Ratings last shared with: ') +
            sharing.map((c) => c.name).join(', ')}
        </Label>
      )}
      {!!viewers('photo') && (
        <Label>{t('Foto zuletzt freigegeben für: ', 'Photo last shared with: ') + viewers('photo')}</Label>
      )}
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
      {renderPhotoSharing && !!p.ownPhoto && p.ownPhoto !== item.ownPhoto && (
        <PhotoAudience recipients={viewers('photo')} {...{online,t}} review={() => setReviewPhoto(true)} />
      )}
      {reviewPhoto && renderPhotoSharing && (
        <PhotoSharingModal render={renderPhotoSharing} t={t} back={() => setReviewPhoto(false)} />
      )}
      <FoodStatus {...lookup} p={p} t={t} />
      {!editing && !!p.description && <Label color={c.subtle}>{p.description}</Label>}
      {editing && (
        <View style={s.section}>
          <Field
            ref={nameField}
            value={p.name ?? p[lang] ?? ''}
            label={t('Produktname', 'Product name')}
            aria-invalid={error}
            onChangeText={(name) => editField('name', name)}
          />
          {error && (
            <Label accessibilityRole="alert" color={c.red}>
              {t('Bitte gib einen Namen ein.', 'Please enter a name.')}
            </Label>
          )}
          {!p.code && (
            <Hit
              style={[row, { alignSelf: 'flex-start' }]}
              accessibilityState={{ expanded: more }}
              onPress={() => expand(!more)}
            >
              {more ? (
                <ChevronUp size={18} color={c.green} />
              ) : (
                <ChevronDown size={18} color={c.green} />
              )}
              <Label strong color={c.green} size={15}>
                {t('Marke und Beschreibung', 'Brand and description')}
              </Label>
            </Hit>
          )}
          {more && (
            <>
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
            </>
          )}
          {!!p.preview && !p.ownPhoto && (
            <Action onPress={() => editField('preview', null)}>
              {t('Produktbild entfernen', 'Remove product image')}
            </Action>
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
              onPress={() => change(ratingFields(p.rating === i ? 'unrated' : i))}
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
        <View style={s.wrap}>
          {[
            ['unrated', t('Unbewertet', 'Unrated')],
            ['wish', t('Möchte ich probieren', 'Want to try')],
          ].map(([choice, label]) => {
            const selected = entryState(p) === choice;
            return (
              <Hit
                key={choice}
                label={label}
                active={selected}
                aria-pressed={selected}
                style={[
                  row,
                  {
                    gap: 5,
                    flexGrow: 1,
                    flexBasis: compact ? '100%' : 'auto',
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    backgroundColor: selected ? c.green : c.white,
                  },
                ]}
                onPress={() => {
                  if (!selected) change(ratingFields(choice));
                }}
              >
                {selected && <Check aria-hidden size={17} color={c.white} />}
                <Label
                  strong
                  size={14}
                  color={selected ? c.white : c.ink}
                  style={{ flexShrink: 1 }}
                >
                  {label}
                </Label>
              </Hit>
            );
          })}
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
        {!!viewers('note') && (
          <Label>{t('Notiz sichtbar für ', 'Note visible to ') + viewers('note')}</Label>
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
            {t('Auf diesem Gerät gespeichert', 'Saved on this device')}
          </Label>
        )}
      </View>
      {opinions(p).map(({ code, shared }) => (
        <View key={(shared.owner ?? '') + code + shared.item} style={s.section}>
          <Label strong size={18}>
            {t('Mit mir geteilt', 'Shared with me')}
          </Label>
          <View style={s.wrap}>
            {!!p.aliases && <Label size={14}>{code}</Label>}
            <Label strong>{shared.name}</Label>
            <Stars value={shared.rating} />
            <Verdict p={shared} t={t} />
          </View>
          {!!shared.product && (
            <Label>{[shared.brand, shared.product].filter(Boolean).join(' · ')}</Label>
          )}
          {!!shared.photo && <Pack item={{ shared }} size={128} />}
          {shared.owner && shared.photo && pendingPhotos?.shared?.includes(sharedFile(shared)) && (
            <Label>{t('Geteiltes Foto ausstehend.', 'Shared photo pending.')}</Label>
          )}
          {!!shared.note && <Label>{shared.note}</Label>}
        </View>
      ))}
      {link && !dirty && <Action onPress={link}>{t('Packungen verbinden', 'Link packs')}</Action>}
      {!editing && (
        <Action icon={PencilLine} onPress={() => edit(true)}>
          {t('Produkt bearbeiten', 'Edit product')}
        </Action>
      )}
      {p.saved &&
        (confirm ? (
          <View style={s.section}>
            <Label>
              {t(
                'Eigenen Eintrag löschen? Das gilt auch für verbundene Packungen und beim nächsten Abgleich.',
                'Delete your entry? This includes linked packs and takes effect on other devices at the next sync.',
              )}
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
