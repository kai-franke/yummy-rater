import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initial, lookup, removeEntry, saveEntry } from '../catalog.mjs';
import { openCollection } from '../offline.mjs';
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
      : new Response(new Uint8Array([255, 216, 255, 217]), {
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
