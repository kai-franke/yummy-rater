import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initial, lookup, saveEntry } from '../catalog.mjs';
import { openCollection } from '../offline.mjs';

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
