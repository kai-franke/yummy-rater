import test from 'node:test';
import { syntheticJpeg } from './fixtures/synthetic-jpeg.mjs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  initial,
  lookup,
  removeEntry,
  saveEntry,
  withoutBarcode,
  ratingFields,
  entryState,
  opinions,
  results,
} from '../catalog.mjs';
import { openCollection } from '../offline.mjs';
import { setupSync, enqueue, switchDevice, synchronize, resolve, deliver, apply } from '../sync.mjs';
import { differences, linkPacks } from '../packs.mjs';
import { photoLibrary } from '../photoLibrary.mjs';

// A2, A3, A4: exercise the same SQL as the phone, across real file closes.
function localDevice(t) {
  const dir = mkdtempSync(join(tmpdir(), 'yummy-pilot-'));
  let connection;
  t.after(() => {
    connection?.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return function start(legacy) {
    connection?.close();
    connection = new DatabaseSync(join(dir, 'collection.sqlite'));
    const db = connection;
    return openCollection(
      {
        execSync: (sql) => db.exec(sql),
        runSync: (sql, ...args) => db.prepare(sql).run(...args),
        getAllSync: (sql, ...args) => db.prepare(sql).all(...args),
      },
      legacy,
    );
  };
}

test('An unknown offline UPC, rating and sort order survive a restart and an EAN scan', (t) => {
  const start = localDevice(t);
  const device = start();
  const unknown = lookup(initial.rows, '036000291452');
  const draft = { ...unknown, name: 'Testprodukt', rating: 5, again: 'no', note: 'Kühl lagern' };
  device.persist({ rows: saveEntry(initial.rows, draft), lang: 'en', sort: 'name' });
  const result = start().load();
  const entry = lookup(result.rows, '0036000291452');
  assert.equal(entry.code, '036000291452');
  assert.equal(entry.rating, 5);
  assert.equal(entry.again, 'no');
  assert.equal(entry.note, 'Kühl lagern');
  assert.equal(result.lang, 'en');
  assert.equal(result.sort, 'name');
});

test('A conflicting barcode aborts the whole operation, including changes to earlier entries', (t) => {
  const start = localDevice(t);
  const device = start();
  device.persist(initial);
  const conflict = [
    { ...initial.rows[0], note: 'Must not be committed' },
    { ...initial.rows[1], code: '02000000000008' },
  ];
  assert.throws(() => device.persist({ rows: conflict, lang: 'en', sort: 'name' }));
  const previous = start().load();
  assert.equal(previous.lang, 'de');
  assert.equal(previous.rows.length, 9);
  assert.equal(lookup(previous.rows, '2000000000008').note, 'Perfekt für Cappuccino.');
});

test('The previous demo is imported just once, even when the last product is deleted', (t) => {
  const start = localDevice(t);
  const previous = { ...initial, lang: 'en' };
  const first = start(() => previous);
  assert.equal(first.load().lang, 'en');
  first.persist({ ...previous, rows: [] });
  const restored = start(() => previous).load();
  assert.deepEqual(restored.rows, []);
  assert.equal(restored.lang, 'en');
});

test('0.1.0 collection and subsequent enrichment survive reopening without reordering or duplicate entries', async (t) => {
  const { foodClient, enrich, needsLookup } = await import('../food.mjs');
  const start = localDevice(t);
  const code = '036000291452';
  const original = { ...lookup([], code), name: 'Mein Saft', note: 'Mild', rating: 4, again: 'no' };
  const previous = { lang: 'en', sort: 'stars', rows: saveEntry(initial.rows, original) };
  start().persist(previous);
  const db = start();
  const restored = db.load();
  assert.deepEqual(restored, JSON.parse(JSON.stringify(previous)));
  const result = await foodClient(async (url) =>
    url.includes('/api/')
      ? Response.json({
          status: 1,
          product: {
            code,
            brands: 'Fruit',
            product_name: 'Juice',
            image_front_small_url:
              'https://images.openfoodfacts.org/images/products/036/000/291/452/front_en.1.200.jpg',
          },
        })
      : new Response(syntheticJpeg, {
          headers: { 'content-type': 'image/jpeg' },
        }),
  ).lookup(code, 'en');
  db.persist({ ...restored, rows: restored.rows.map((row) => enrich(row, result)) });
  const after = start().load();
  const entry = lookup(after.rows, '0036000291452');
  assert.equal(needsLookup(entry), false);
  assert.match(entry.preview, /^data:image\/jpeg;base64,/);
  assert.equal(entry.brand, 'Fruit');
  const { preview, off, ...personal } = entry;
  assert.deepEqual(personal, { ...previous.rows[0], brand: 'Fruit' });
  assert.deepEqual(
    after.rows.filter((p) => p.id !== entry.id),
    restored.rows.slice(1),
  );
  assert.equal(after.rows.length, 10);
});

test('Photo replacement, cancellation and deletion follow the committed SQLite entry', (t) => {
  const start = localDevice(t);
  const dir = mkdtempSync(join(tmpdir(), 'yummy-photos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const photo = (name) => join(dir, name);
  const files = {
    list: () => readdirSync(dir),
    exists: (name) => existsSync(photo(name)),
    remove: (name) => unlinkSync(photo(name)),
  };
  const photos = photoLibrary(files);
  const db = start();
  const original = {
    ...lookup([], '036000291452'),
    ownPhoto: 'a.jpg',
    name: 'Test',
    note: 'Privat',
    rating: 4,
  };
  const save = (entry) =>
    photos.persist({ ...initial, rows: saveEntry(initial.rows, entry) }, db.persist);
  copyFileSync('assets/no_product_image.jpg', photo('a.jpg'));
  save(original);
  assert.throws(() => save({ ...original, ownPhoto: 'missing.jpg' }));
  copyFileSync(photo('a.jpg'), photo('b.jpg'));
  const replacement = { ...original, ownPhoto: 'b.jpg', rating: 2 };
  assert.throws(() => save({ ...replacement, code: initial.rows[0].code }));
  assert.equal(lookup(db.load().rows, original.code).ownPhoto, 'a.jpg');
  assert.equal(files.exists('a.jpg'), true);
  assert.equal(files.exists('b.jpg'), true);
  photos.discard('b.jpg');
  assert.equal(files.exists('b.jpg'), false);
  copyFileSync(photo('a.jpg'), photo('c.jpg'));
  save({ ...replacement, ownPhoto: 'c.jpg' });
  assert.equal(files.exists('a.jpg'), false);
  photos.discard('c.jpg');
  assert.equal(files.exists('c.jpg'), true);
  const reopened = start();
  const state = reopened.load();
  copyFileSync(photo('c.jpg'), photo('interrupted.jpg'));
  const fresh = photoLibrary(files);
  fresh.restore(state.rows);
  assert.deepEqual(files.list(), ['c.jpg']);
  const p = lookup(state.rows, '0036000291452');
  assert.equal(p.ownPhoto, 'c.jpg');
  assert.equal(p.note, 'Privat');
  assert.equal(p.rating, 2);
  fresh.persist({ ...state, rows: removeEntry(state.rows, p.id) }, reopened.persist);
  assert.deepEqual(files.list(), []);
});

test('A private photo is never carried over when only the shared product remains', (t) => {
  const start = localDevice(t);
  const db = start();
  const shared = initial.rows[7];
  const entry = { ...shared, ownPhoto: 'test.jpg', note: 'Private note', rating: 2 };
  db.persist({ ...initial, rows: saveEntry(initial.rows, entry) });
  const rows = removeEntry(db.load().rows, entry.id);
  db.persist({ ...initial, rows });
  const restored = lookup(start().load().rows, entry.code);
  assert.deepEqual(restored.shared, shared.shared);
  assert.equal(restored.ownPhoto, undefined);
  assert.equal(restored.note, '');
  assert.equal(restored.rating, null);
});

test('A5: a named product retains its ID, state, photo and note after each offline restart', (t) => {
  const start = localDevice(t);
  const draft = {
    ...withoutBarcode([]),
    name: 'Brötchen',
    note: 'Mohn',
    ownPhoto: 'pack-test.jpg',
  };
  let data = { ...initial, rows: [] };
  for (const choice of ['wish', 'unrated', 5, 'wish']) {
    const row = { ...(data.rows[0] ?? draft), ...ratingFields(choice) };
    start().persist({ ...data, rows: saveEntry(data.rows, row) });
    data = start().load();
    assert.equal(data.rows.length, 1);
    const [saved] = data.rows;
    assert.equal(saved.id, draft.id);
    assert.equal(saved.code, '');
    assert.equal(saved.name, draft.name);
    assert.equal(saved.note, draft.note);
    assert.equal(saved.ownPhoto, draft.ownPhoto);
    assert.equal(entryState(saved), choice === 5 ? 'rated' : choice);
  }
});

test('A4: offline lookup survives a SQLite restart and a failed attempt, then completes once', async (t) => {
  const { queueLookup, collectShelfLookups, applyShelfLookups, foodClient } = await import('../food.mjs');
  const start = localDevice(t);
  const code = '036000291452';
  const draft = {
    ...lookup([], code),
    saved: true,
    name: 'Mein Glas',
    ownPhoto: 'glas.jpg',
    note: 'Privat',
  };
  const rows = saveEntry(initial.rows, queueLookup(draft, true, true));
  start().persist({ ...initial, rows });
  let calls = 0, time = Date.now();
  const client = foodClient(async () => {
    if (++calls === 1) return new Response(null, { status: 503 });
    return Response.json({ status: 1, product: { code, brands: 'Testmarke' } });
  }, () => time);
  for (const expected of [0, 1, 0]) {
    const db = start();
    const data = db.load();
    const consent = { detail: true, shelf: false };
    const { answers } = await collectShelfLookups(data.rows, data.lang, client, () => true, consent);
    assert.equal(answers.size, expected);
    time += 60000;
    db.persist({ ...data, rows: applyShelfLookups(data.rows, answers, consent) });
  }
  assert.equal(calls, 2);
  const result = start().load();
  const entry = lookup(result.rows, '0036000291452');
  assert.equal(result.rows.length, rows.length);
  assert.equal(entry.pendingLookup, undefined);
  assert.equal(entry.brand, 'Testmarke');
  assert.equal(entry.name, draft.name);
  assert.equal(entry.note, draft.note);
  assert.equal(entry.ownPhoto, draft.ownPhoto);
  assert.equal(entry.order, rows[0].order);
});

const mia = () => setupSync(initial, 'demo-mia', true);
const edit = (data, p) => enqueue(data, { ...data, rows: saveEntry(data.rows, p) });
const erase = (data, id) => enqueue(data, { ...data, rows: removeEntry(data.rows, id) });
const oat = (data) => lookup(data.rows, initial.rows[0].code);

test('A4: lose a receipt, restart SQLite, read the other replica and resend exactly once', (t) => {
  const start = localDevice(t);
  const draft = { ...lookup([], '036000291452'), name: 'Glas', note: 'Privat', ownPhoto: 'a.jpg' };
  const saved = edit(mia(), draft);
  start().persist(saved);
  const reopened = start().load();
  const [command] = reopened.sync.queue;
  assert.equal(command.id, saved.sync.queue[0].id);
  assert.doesNotMatch(JSON.stringify(command), /shared|Lisa|Ben/);
  const lost = synchronize(reopened, true);
  start().persist(lost);
  const other = synchronize(switchDevice(start().load()));
  const glass = lookup(other.rows, draft.code);
  assert.equal(glass.ownPhoto, 'a.jpg');
  assert.equal(glass.note, 'Privat');
  const current = synchronize(edit(other, { ...glass, rating: 4 }));
  const server = current.trial.server;
  assert.throws(() => deliver(server, { ...command, changes: [] }), /Reused/);
  assert.throws(() => deliver(server, { ...command, account: 'demo-alex' }), /scope/);
  const retried = synchronize(switchDevice(current));
  assert.equal(retried.sync.queue.length, 0);
  assert.equal(retried.sync.version, 2);
  assert.equal(lookup(retried.rows, draft.code).rating, 4);
  assert.equal(synchronize(switchDevice(retried)).rows.filter((p) => p.name === 'Glas').length, 1);
  assert.equal(synchronize(retried), retried);
});

test('A10: disjoint edits converge, a conflict survives restart and needs a fresh choice', (t) => {
  const start = localDevice(t);
  const a = edit(mia(), { ...initial.rows[0], note: 'Fein' });
  const b = switchDevice(synchronize(a));
  const both = synchronize(edit(b, { ...oat(b), rating: 2 }));
  assert.equal(oat(both).note, 'Fein');
  const first = synchronize(switchDevice(both));
  assert.equal(oat(first).rating, 2);
  const second = switchDevice(synchronize(edit(first, { ...oat(first), rating: 3 })));
  const waiting = synchronize(edit(second, { ...oat(second), rating: 4, again: 'no' }));
  start().persist(waiting);
  const after = start().load();
  assert.deepEqual(after.sync.conflict.keys, ['rating']);
  assert.equal(oat({ rows: after.trial.server.rows }).again, 'yes');
  assert.throws(() => resolve(after, {}), /choice/);
  const changed = switchDevice(after);
  const stale = switchDevice(synchronize(edit(changed, { ...oat(changed), rating: 1 })));
  const again = resolve(stale, { rating: 0 });
  assert.equal(again.sync.conflict.right.rating, 1);
  for (const choice of [0, 1]) {
    const chosen = resolve(again, { rating: choice });
    assert.equal(oat(chosen).again, 'no');
    assert.equal(oat(chosen).rating, choice ? 1 : 4);
    assert.deepEqual(oat(synchronize(switchDevice(chosen))), oat(chosen));
  }
});

test('A18: concurrent automatic thumbnails do not create an edit conflict; a manual blank and private photo remain authoritative', () => {
  const base = { ...lookup([], '036000291452'), saved: true, name: 'Glas', order: 1 };
  const local = { ...base, preview: 'data:image/jpeg;base64,AAAA', off: { imageUntil: 100, status: 'found' } };
  const command = { device: 'a', version: 1, changes: [{ id: base.id, from: base, to: local }] };
  const remote = { ...base, rating: 5, preview: 'data:image/jpeg;base64,BBBB', off: { until: 200, status: 'found' }, ownPhoto: 'pack-b.jpg' };
  const incoming = { rows: [remote], deleted: {}, version: 2 };
  const result = apply(incoming, command);
  assert.equal(result.conflict, undefined);
  assert.equal(result.server.rows[0].preview, remote.preview);
  assert.equal(result.server.rows[0].rating, 5);
  assert.equal(result.server.rows[0].ownPhoto, remote.ownPhoto);
  assert.deepEqual(result.server.rows[0].off, { until: 200, imageUntil: 100, status: 'found' });
  const cleared = { ...remote, preview: null, manual: { preview: true } };
  const manual = apply({ ...incoming, rows: [cleared] }, command);
  assert.equal(manual.conflict, undefined);
  assert.equal(manual.server.rows[0].preview, null);
  assert.equal(manual.server.rows[0].manual.preview, true);
});

test('A11: offline deletion, lost receipt and stale edits never restore a personal record', (t) => {
  const start = localDevice(t);
  const old = switchDevice(mia());
  const dirty = edit(old, { ...oat(old), note: 'Alt', rating: 4 });
  const removed = erase(switchDevice(dirty), 0);
  start().persist(removed);
  const lost = synchronize(start().load(), true);
  start().persist(lost);
  const deleted = synchronize(start().load());
  const caughtUp = synchronize(switchDevice(deleted));
  assert.equal(caughtUp.sync.skipped, true);
  assert.equal(oat(caughtUp).saved, false);
  assert.equal(oat(caughtUp).shared.name, 'Lisa');
  assert.equal(oat(caughtUp).note, '');
  assert.equal(caughtUp.trial.server.version, 1);
  const fresh = synchronize(edit(caughtUp, { ...oat(caughtUp), rating: 1 }));
  assert.equal(oat(synchronize(switchDevice(fresh))).rating, 1);
});

test('A6: both scans, search and permissions follow the selected combination after restart', (t) => {
  const start = localDevice(t);
  const data = mia();
  const [a, b] = data.rows;
  const keys = differences(a, b);
  assert.throws(() => linkPacks(data.rows, a, b, {}), /choice/);
  assert.equal(lookup(data.rows, b.code), b);
  const picks = Object.fromEntries(keys.map((k) => [k, Number(k === 'note')]));
  const rows = linkPacks(data.rows, a, b, picks);
  const saved = enqueue(data, { ...data, rows });
  assert.equal(saved.sync.queue[0].changes.length, 2);
  assert.doesNotMatch(JSON.stringify(saved.sync.queue), /shared|Lisa|Ben/);
  start().persist(saved);
  const restored = start().load();
  const other = synchronize(switchDevice(synchronize(restored)));
  for (const shelf of [restored, other]) {
    const p = lookup(shelf.rows, '0' + b.code);
    assert.equal(p, oat(shelf));
    assert.equal(p.rating, a.rating);
    assert.equal(p.note, b.note);
    assert.deepEqual(
      opinions(p).map((s) => s.shared.name),
      ['Lisa', 'Ben'],
    );
    assert.deepEqual(results(shelf, b.code, { contact: 'Ben', stars: 5 }), [p]);
    assert.deepEqual(results(shelf, b.code, { contact: 'Lisa', stars: 5 }), []);
    const removed = erase(shelf, p.id);
    assert.equal(lookup(removed.rows, b.code).shared.name, 'Ben');
    assert.equal(oat(removed).shared.name, 'Lisa');
  }
  const bad = edit(restored, b);
  assert.throws(() => start().persist(bad), /duplicate/);
  assert.deepEqual(start().load(), restored);
});

test('A6: changes to a merge source force a new comparison before either entry changes', () => {
  const data = mia();
  const [a, b] = data.rows;
  const choices = Object.fromEntries(differences(a, b).map((k) => [k, 0]));
  const rows = linkPacks(data.rows, a, b, choices);
  const other = switchDevice(enqueue(data, { ...data, rows }));
  const updated = synchronize(edit(other, { ...b, note: 'Neu' }));
  const review = synchronize(switchDevice(updated));
  assert.equal(review.sync.conflict.merge, true);
  assert.equal(review.sync.conflict.right.note, 'Neu');
  assert.equal(review.trial.server.rows.length, 7);
  const merged = resolve(review, { ...choices, note: 1 });
  assert.equal(merged.trial.server.rows.length, 6);
  assert.equal(oat(merged).note, 'Neu');
});

test('A11: intentional offline re-add by the deleting device survives an older device', () => {
  const deleted = erase(mia(), 0);
  const added = edit(deleted, { ...oat(deleted), rating: 1 });
  const newer = synchronize(added);
  assert.equal(oat(newer).rating, 1);
  const stale = switchDevice(newer);
  const retried = synchronize(edit(stale, { ...oat(stale), note: 'Alt' }));
  assert.equal(oat(retried).rating, 1);
  assert.equal(oat(retried).note, '');
  assert.equal(retried.sync.skipped, true);
});

test('A4: file cleanup waits for pending changes and the other replica to release a photo', () => {
  const files = new Set(['a.jpg', 'b.jpg']);
  const library = photoLibrary({
    exists: (name) => files.has(name),
    remove: (name) => files.delete(name),
    list: () => [...files],
  });
  const first = synchronize(edit(mia(), { ...initial.rows[0], ownPhoto: 'a.jpg' }));
  const second = synchronize(switchDevice(first));
  const pending = edit(second, { ...oat(second), ownPhoto: 'b.jpg' });
  library.restore(pending);
  const confirmed = synchronize(pending);
  library.persist(confirmed, () => {});
  assert.deepEqual([...files], ['a.jpg', 'b.jpg']);
  library.persist(synchronize(switchDevice(confirmed)), () => {});
  assert.deepEqual([...files], ['b.jpg']);
});

test('A10: offline entries with identical timestamps and names remain distinct across devices', () => {
  const add = (data) =>
    edit(data, { ...withoutBarcode(data.rows, 30, data.sync.device), name: 'Brot' });
  const a = add(mia());
  const b = synchronize(add(switchDevice(a)));
  const both = synchronize(switchDevice(b));
  assert.equal(both.rows.filter((p) => p.name === 'Brot').length, 2);
});

test('A4: an automatic field cannot replace a manual blank, in either delivery order', () => {
  const code = '036000291452';
  const base = synchronize(edit(mia(), { ...lookup([], code), name: 'Mein Glas' }));
  const device = synchronize(switchDevice(base));
  const row = lookup(device.rows, code);
  const auto = { ...row, brand: 'Vorschlag', off: { status: 'found' } };
  const blank = { ...row, brand: '', manual: { brand: true } };
  for (const [a, b] of [
    [auto, blank],
    [blank, auto],
  ]) {
    const second = switchDevice(synchronize(edit(device, a)));
    const done = synchronize(edit(second, b));
    assert.equal(done.sync.conflict, null);
    assert.equal(lookup(done.rows, code).brand, '');
    assert.equal(lookup(done.rows, code).manual.brand, true);
  }
});

test('Upgrading an existing shelf isolates the outbox, hidden fields and a revoked contact', (t) => {
  const start = localDevice(t);
  start().persist(initial);
  const data = setupSync(start().load(), 'demo-mia', true);
  const pending = edit(data, { ...oat(data), note: 'Privat' });
  start().persist(pending);
  const restored = start().load();
  assert.throws(() => setupSync(restored, 'demo-alex', true), /account/);
  assert.throws(() => setupSync(restored, 'demo-mia', false), /account/);
  const other = switchDevice(synchronize(restored, true));
  const revoked = other.rows.map((p) => (p.id === 0 ? { ...p, shared: null } : p));
  const current = synchronize({ ...other, rows: revoked });
  assert.equal(oat(current).shared, undefined);
  assert.equal(oat(current).note, 'Privat');
  assert.equal(oat(synchronize(switchDevice(current))).shared.note, undefined);
  assert.doesNotMatch(JSON.stringify(current.trial.server), /Lisa|Ben|Zum Frühstück/);
  const separate = setupSync({ ...initial, rows: [] }, 'demo-alex', true);
  assert.deepEqual(separate.sync.queue, []);
  assert.deepEqual(switchDevice(separate).rows, []);
});

test('Two saved pack links compose without dropping codes or reapplying a lost merge', () => {
  const data = mia();
  const link = (shelf, a, b) => {
    const choices = Object.fromEntries(differences(a, b).map((field) => [field, 0]));
    return enqueue(shelf, { ...shelf, rows: linkPacks(shelf.rows, a, b, choices) });
  };
  const [a, b, c] = data.rows;
  const first = link(data, a, b);
  const second = link(first, lookup(first.rows, c.code), oat(first));
  const retried = synchronize(synchronize(second, true));
  const other = synchronize(switchDevice(retried));
  assert.equal(other.sync.version, 2);
  assert.equal(other.rows.length, initial.rows.length - 2);
  for (const pack of [a, b, c]) assert.equal(lookup(other.rows, pack.code).id, c.id);
  assert.deepEqual(
    opinions(oat(other)).map((s) => s.shared.name),
    ['Lisa', 'Ben'],
  );
});

test('A10: an independent deletion decision keeps another queued edit; it is not a pack link', (t) => {
  const store = localDevice(t);
  const a = mia();
  const [gone, keep] = a.rows;
  const rows = removeEntry(saveEntry(a.rows, { ...keep, note: 'Geschwistereintrag' }), gone.id);
  const other = switchDevice(enqueue(a, { ...a, rows }));
  const changed = synchronize(edit(other, { ...gone, note: 'Neuer Stand' }));
  const waiting = synchronize(switchDevice(changed));
  store().persist(waiting);
  const reopened = store().load();
  assert.equal(reopened.sync.conflict.deleting, true);
  // A legacy stored comparison for the same queue mistook delete/edit for a
  // link. Re-open the intended deletion decision instead of acting on stale UI.
  const left = lookup(reopened.trial.server.rows, keep.code);
  const right = lookup(reopened.trial.server.rows, gone.code);
  const keys = differences(left, right);
  const legacy = { ...reopened, sync: { ...reopened.sync,
    conflict: { version: reopened.sync.conflict.version, merge: true, left, right, keys } } };
  const stillWaiting = resolve(legacy, Object.fromEntries(keys.map((key) => [key, 0])));
  assert.equal(stillWaiting.sync.conflict?.deleting, true);
  const done = resolve(stillWaiting, { deletion: 1 });
  const replica = synchronize(switchDevice(done));
  assert.equal(lookup(replica.rows, gone.code).note, 'Neuer Stand');
  assert.equal(lookup(replica.rows, keep.code).note, 'Geschwistereintrag');
});

test('A6/A11: reclaiming a deleted barcode never revives one half of an older pack link', () => {
  const local = mia();
  const [left, right] = local.rows;
  const choices = Object.fromEntries(differences(left, right).map((field) => [field, 0]));
  const linked = enqueue(local, { ...local, rows: linkPacks(local.rows, left, right, choices) });
  const deleted = synchronize(erase(switchDevice(linked), right.id));
  const recreated = synchronize(edit(deleted, { ...right, note: 'Andere Packung' }));
  const again = synchronize(switchDevice(recreated));
  assert.equal(again.sync.skipped, true);
  assert.deepEqual(again.sync.queue, []);
  assert.equal(lookup(again.rows, left.code).id, left.id);
  assert.equal(lookup(again.rows, right.code).id, right.id);
  assert.equal(lookup(again.rows, right.code).note, 'Andere Packung');
});
