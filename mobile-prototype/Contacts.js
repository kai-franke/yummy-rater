import React, { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import { Camera, CameraView } from 'expo-camera';
import Svg, { Path } from 'react-native-svg';
import qr from 'qrcode-generator';
import { Action, Field, Label, Pack, common as s, c, repeatLabel } from './ui';
import { installSocial, invitePrefix, inviteToken, photoGrant } from './social.mjs';
import { readShelfRevision } from './remote.mjs';
import { title } from './catalog.mjs';

function Invitation({ link, t }) {
  const code = qr(0, 'M');
  code.addData(link);
  code.make();
  const length = code.getModuleCount();
  let path = '';
  for (let y = 0; y < length; y++)
    for (let x = 0; x < length; x++)
      if (code.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
  return (
    <View style={s.section}>
      <Label>
        {t(
          'Einmalig, 24 Stunden gültig. Nur direkt an die gewünschte Person schicken.',
          'Single use, valid for 24 hours. Send only to the intended person.',
        )}
      </Label>
      <Svg
        width={224}
        height={224}
        viewBox={'0 0 ' + (length + 8) + ' ' + (length + 8)}
        style={{ alignSelf: 'center', backgroundColor: 'white' }}
        accessibilityLabel={t('Einladungs-QR', 'Invitation QR')}
      >
        <Path d={path} fill="black" />
      </Svg>
      <Label selectable size={14}>
        {link}
      </Label>
      <Action primary onPress={() => Share.share({ message: link }).catch(() => {})}>
        {t('Link teilen', 'Share link')}
      </Action>
    </View>
  );
}

function PhotoPermission({ data, contact, photoItem, read, busy, online, t, run, close }) {
  const grant = contact.items.find(i => i.id === photoItem);
  const old = !!grant?.photo;
  const [enabled, set] = useState(old);
  const [acceptCurrent, confirmCurrent] = useState(false);
  const [preview, review] = useState(false);
  let args;
  try { args = photoGrant(data, read, contact, photoItem, !old); } catch {}
  return <View style={s.section}>
    <Action disabled={busy} onPress={close}>{t('Alle Kontakte', 'All contacts')}</Action>
    <Label strong>{contact.name}</Label>
    {preview
      ? <Label>{enabled ? t('Das bereits gespeicherte Foto kann sofort sichtbar werden, sobald du die Freigabe speicherst – auch wenn du den Fotoentwurf verwirfst. Die Freigabe gilt auch für künftig gespeicherte Fotos.',
          'Saving this permission can immediately reveal the current saved photo, even if you discard your draft. Future saved photos will also be shared.') :
          t('Dieser Kontakt darf das Foto nach dem Abgleich nicht mehr sehen.',
          'This contact will no longer see the photo after sync.')}</Label>
      : <Action active={enabled} disabled={busy || !online || !args} onPress={() => { confirmCurrent(false); set(!enabled); }}>
          {(enabled ? '✓ ' : '') + t('Foto teilen','Share photo')}
        </Action>}
    {preview && enabled && !contact.all && !grant && <Label>{t(
      'Damit gibst du auch deine Bewertung und Wiederkaufentscheidung frei, nicht deine Notiz.',
      'This also shares your rating and buy-again choice, not your note.')}</Label>}
    {!args && <Label>{t('Freigaben aktualisieren. Neue Fotofreigaben brauchen eine abgeglichene Bewertung.',
      'Refresh sharing. New photo access requires a synced rating.')}</Label>}
    {preview && enabled && <Action active={acceptCurrent} aria-pressed={acceptCurrent}
      disabled={busy || !online || !args} onPress={() => confirmCurrent(!acceptCurrent)}>
      {(acceptCurrent ? '✓ ' : '') + t('Aktuelles Foto ausdrücklich mitfreigeben', 'Also allow access to the current photo')}
    </Action>}
    {preview && <Action primary disabled={busy || !online || !args || enabled === old || (enabled && !acceptCurrent)}
      onPress={() => run('grant', args, close)}>{t('Freigabe speichern','Save sharing')}</Action>}
    <Action disabled={busy || !online || !args || enabled === old} onPress={() => { confirmCurrent(false); review(!preview); }}>
      {preview ? t('Zurück zur Auswahl','Edit selection') : t('Freigabe prüfen','Preview sharing')}
    </Action>
  </View>;
}

function Permissions({ contact, data, t, online, busy, run, close, allowRemove = true }) {
  const [all, setAll] = useState(contact.all);
  const [items, set] = useState(contact.items);
  const [removing, remove] = useState(false);
  const [preview, review] = useState(false);
  const products = data.rows.filter((p) => p.rating);
  const incoming = data.sync.social.incoming.filter((p) => p.owner === contact.peer);
  const blocked = busy || !online || !!data.sync.queue.length;
  const change = (id, field) => {
    const current = items.find((i) => i.id === id);
    const rest = items.filter((i) => i.id !== id);
    if (!field && current) return set(rest);
    const entry = current ?? { id, note: false, photo: false };
    set([...rest, field ? { ...entry, [field]: !entry[field] } : entry]);
  };
  return (
    <View style={s.section}>
      <Action disabled={busy} onPress={close}>
        {t('Alle Kontakte', 'All contacts')}
      </Action>
      <Label strong size={23} accessibilityRole="header">
        {contact.name} · {contact.peer.slice(-6)}
      </Label>
      <Label>
        {t(
          'Änderungen gelten nach dem Speichern. Offline-Kopien verschwinden beim nächsten Abgleich.',
          'Save to apply changes. Offline copies disappear on the next sync.',
        )}
      </Label>
      <Label strong size={20}>
        {preview ? t('Vorschau der Freigabe', 'Sharing preview') : t('Ich teile', 'I share')}
      </Label>
      {preview ? (
        <Label>
          {all
            ? t('Alle, auch künftige Bewertungen', 'All ratings including future ones')
            : t('Nur Auswahl', 'Selection only')}
        </Label>
      ) : (
        <View style={s.wrap}>
          <Action active={!all} onPress={() => setAll(false)}>
            {t('Auswahl', 'Selection')}
          </Action>
          <Action active={all} onPress={() => setAll(true)}>
            {t('Alle, auch künftige', 'All, including future')}
          </Action>
          <Action
            onPress={() => {
              setAll(false);
              set([]);
            }}
          >
            {t('Nichts teilen', 'Share nothing')}
          </Action>
        </View>
      )}
      {products.map((p) => {
        const item = items.find((i) => i.id === p.id);
        if (preview && !all && !item) return null;
        const name = [p.brand, title(p, data.lang), p.rating + '/5', repeatLabel(p.again, t)]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={p.id} style={s.panel}>
            {preview || all ? (
              <Label strong>{name}</Label>
            ) : (
              <Action active={!!item} onPress={() => change(p.id)}>
                {name}
              </Action>
            )}
            {!!p.code && <Label>{[p.code, ...(p.aliases ?? [])].join(' · ')}</Label>}
            {(all || !!item) &&
              (preview ? (
                <>
                  <Label>{item?.note ? p.note : ''}</Label>
                  {item?.photo && p.ownPhoto && <Pack item={p} size={100} />}
                  {item?.note && !p.note && (
                    <Label>{t('Auch künftige Notizen sichtbar', 'Future notes visible')}</Label>
                  )}
                  {item?.photo && !p.ownPhoto && (
                    <Label>{t('Auch künftige Fotos sichtbar', 'Future photos visible')}</Label>
                  )}
                </>
              ) : (
                <View style={s.wrap}>
                  {['note', 'photo'].map((key) => (
                    <Action key={key} active={!!item?.[key]} onPress={() => change(p.id, key)}>
                      {(item?.[key] ? '✓ ' : '') +
                        (key === 'note'
                          ? t('Notiz teilen', 'Share note')
                          : t('Foto teilen', 'Share photo'))}
                    </Action>
                  ))}
                </View>
              ))}
          </View>
        );
      })}
      {preview && (
        <Label>
          {t(
            'Freigegebene Felder bleiben auch bei Änderungen sichtbar. Beschreibung und private Entwürfe bleiben verborgen.',
            'Allowed fields include future edits. Descriptions and private drafts remain hidden.',
          )}
        </Label>
      )}
      {!!data.sync.queue.length && (
        <Label>{t('Zuerst im Regal abgleichen.', 'Sync from the shelf first.')}</Label>
      )}
      {preview && (
        <Action
          primary
          disabled={blocked}
          onPress={() =>
            run(
              'grant',
              {
                peer: contact.peer,
                stamp: contact.stamp,
                revision: data.sync.version,
                all,
                items: items.filter((i) => !all || i.note || i.photo),
              },
              close,
            )
          }
        >
          {t('Freigabe speichern', 'Save sharing')}
        </Action>
      )}
      <Action disabled={busy} onPress={() => review(!preview)}>
        {preview
          ? t('Zurück zur Auswahl', 'Edit selection')
          : t('Freigabe prüfen', 'Preview sharing')}
      </Action>
      <Label strong size={20}>
        {t('Mit mir geteilt', 'Shared with me')}
      </Label>
      {!incoming.length && <Label>{t('Noch keine Bewertungen', 'No ratings yet')}</Label>}
      {incoming.map((p) => (
        <Label key={p.item}>
          {p.product || p.code} · {p.rating}/5
        </Label>
      ))}
      {allowRemove && <>
      {removing && <Action onPress={() => remove(false)}>{t('Abbrechen', 'Cancel')}</Action>}
      <Action
        destructive
        disabled={busy || !online}
        onPress={() => (removing ? run('remove', { peer: contact.peer }, close) : remove(true))}
      >
        {removing
          ? t('Kontakt und beide Freigaben entfernen', 'Remove contact and both grants')
          : t('Kontakt entfernen', 'Remove contact')}
      </Action>
      </>}
    </View>
  );
}

export default function Contacts({ data, session, online, t, write, initial, reviewOnly = false, photoItem, onBusy }) {
  const social = data.sync.social;
  const [name, rename] = useState(social?.name ?? '');
  const [link, set] = useState('');
  const [input, enter] = useState(initial || '');
  const [scanning, scan] = useState(false);
  const [error, warn] = useState('');
  const [selectedPeer, select] = useState(null);
  const selected = social?.contacts.find(c => c.peer === selectedPeer);
  const [busy, wait] = useState(false);
  const inFlight = useRef(false);
  const [reviewRead, markRead] = useState(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (initial) enter(initial);
  }, [initial]);
  async function run(op, args = {}, done) {
    if (inFlight.current || !online) return;
    inFlight.current = true;
    warn('');
    wait(true); onBusy?.(true);
    try {
      const reply = await session.remote.social(op, args);
      if (!alive.current) return;
      if (!write(current => installSocial(current, reply))) throw Error();
      // Install revocations even when the subsequent shelf revision read
      // fails. Reviewing never flushes the outbox or uploads draft photos.
      if (reviewOnly) {
        const version = op === 'grant' ? args.revision : await readShelfRevision(data, session.remote);
        if (!alive.current) return;
        markRead({etag:reply.etag, version});
      }
      if (op === 'invite') set(invitePrefix + reply.token);
      if (op === 'cancel') set('');
      if (op === 'accept') enter('');
      rename(reply.name ?? '');
      done?.();
    } catch {
      markRead(null);
      warn(
        op === 'accept'
          ? t(
              'Einladung ungültig, verbraucht oder abgelaufen.',
              'Invalid, used or expired invitation.',
            )
          : t(
              'Änderung nicht bestätigt. Bitte im Regal erneut abgleichen.',
              'Change unconfirmed. Sync from the shelf again.',
            ),
      );
    } finally {
      inFlight.current = false;
      wait(false);
      if (alive.current) onBusy?.(false);
    }
  }
  // A product can remain open while another installation changes grants.
  // Refresh only on explicit entry into the review panel, never on photo save.
  useEffect(() => {
    if (reviewOnly) {
      markRead(null);
      if (online) run('read');
    }
  }, [reviewOnly, online]);
  const disabled = busy || !online;
  const contactButtons = (social?.contacts ?? []).map((contact) => (
                <Action key={contact.peer} disabled={busy || (reviewOnly && online && reviewRead?.etag !== social.etag)} onPress={() => select(contact.peer)}>
                  {contact.name +
                    ' · ' +
                    contact.peer.slice(-6) +
                    ' · ' +
                    (contact.all ? t('Alle', 'All') : contact.items.length)}
                </Action>
              ));
  return (
    <View style={s.section}>
      <Label strong accessibilityRole="header" size={26}>
        {t('Kontakte', 'Contacts')}
      </Label>
      {!online && (
        <Label>
          {t('Offline · Änderungen brauchen Internet.', 'Offline · Reconnect to make changes.')}
        </Label>
      )}
      {busy && (
        <Label accessibilityLiveRegion="polite">{t('Bitte warten …', 'Please wait…')}</Label>
      )}
      {!!error && (
        <Label accessibilityRole="alert" color={c.red}>
          {error}
        </Label>
      )}
      {selected && reviewOnly ? (
        <PhotoPermission key={selected.peer + selected.stamp} contact={selected} read={reviewRead}
          {...{data,photoItem,busy,online,t,run}} close={() => select(null)} />
      ) : selected ? (
        <Permissions key={selected.peer + selected.stamp}
          allowRemove={!reviewOnly}
          contact={selected}
          {...{ data, t, online, busy, run }}
          close={() => select(null)}
        />
      ) : reviewOnly ? (
        <>
          <Action disabled={disabled} onPress={() => run('read')}>{t('Freigaben aktualisieren','Refresh sharing')}</Action>
          <Label>{t('Öffne einen Kontakt, um seine Freigaben zu prüfen.','Open a contact to review their sharing settings.')}</Label>
          {contactButtons}
          {!contactButtons.length && <Label>{t('Keine Kontakte im letzten bekannten Stand.','No contacts in the last known snapshot.')}</Label>}
        </>
      ) : (
        <>
          <Field
            label={t('Dein Anzeigename', 'Your display name')}
            maxLength={48}
            value={name}
            onChangeText={rename}
          />
          <Action
            disabled={disabled || !name.trim()}
            onPress={() => run('profile', { name: name.trim() })}
          >
            {t('Anzeigenamen speichern', 'Save display name')}
          </Action>
          {!social?.name ? (
            <Label>
              {t(
                'Speichere zuerst deinen Namen für Kontakte.',
                'First save a name for your contacts.',
              )}
            </Label>
          ) : (
            <>
              <Label>
                {t(
                  'Eine Einladung teilt nur deinen Anzeigenamen. Beide wählen ihre Freigaben selbst.',
                  'An invitation shares only your display name. Each person chooses what to share.',
                )}
              </Label>
              {contactButtons}
              <Action disabled={disabled} onPress={() => run('read')}>
                {t('Aktualisieren', 'Refresh')}
              </Action>
              <Action primary disabled={disabled} onPress={() => run('invite')}>
                {social.invited
                  ? t('Einladung ersetzen', 'Replace invitation')
                  : t('Link und QR erstellen', 'Create link and QR')}
              </Action>
              {!!link && <Invitation {...{ link, t }} />}
              {social.invited && (
                <Action disabled={disabled} onPress={() => run('cancel')}>
                  {t('Einladung widerrufen', 'Revoke invitation')}
                </Action>
              )}
              <Field
                label={t('Einladungslink einfügen', 'Paste invitation link')}
                autoCapitalize="none"
                autoCorrect={false}
                value={input}
                onChangeText={enter}
              />
              {scanning && (
                <CameraView
                  style={{ height: 245 }}
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={({ data }) => {
                    scan(false);
                    enter(data);
                  }}
                />
              )}
              <Action
                disabled={disabled}
                onPress={async () => {
                  if (scanning) return scan(false);
                  try {
                    if ((await Camera.requestCameraPermissionsAsync()).granted) return scan(true);
                  } catch {}
                  warn(
                    t('Kamera gesperrt. Bitte Link einfügen.', 'Camera unavailable. Paste a link.'),
                  );
                }}
              >
                {scanning ? t('Abbrechen', 'Cancel') : t('QR-Code scannen', 'Scan QR code')}
              </Action>
              {!!input && !inviteToken(input) && (
                <Label>{t('Kein Einladungslink', 'Invalid invitation link')}</Label>
              )}
              <Action
                primary
                disabled={disabled || !inviteToken(input)}
                onPress={() => run('accept', { token: inviteToken(input) })}
              >
                {t('Einladung annehmen', 'Accept invitation')}
              </Action>
            </>
          )}
        </>
      )}
    </View>
  );
}
