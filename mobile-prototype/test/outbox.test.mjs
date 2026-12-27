import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initial, lookup, saveEntry, removeEntry, withoutBarcode } from '../catalog.mjs';
import { openCollection } from '../offline.mjs';
import { setupSync, enqueue } from '../sync.mjs';

function devices(t) {
  const dir = mkdtempSync(join(tmpdir(), 'yummy-outbox-'));
  const connections = new Set();
  t.after(() => {
    for (const db of connections) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return (name, id = randomUUID, legacy) => {
    const db = new DatabaseSync(join(dir, name + '.sqlite'));
    connections.add(db);
    const collection = openCollection({
      execSync: (sql) => db.exec(sql),
      runSync: (sql, ...args) => db.prepare(sql).run(...args),
      getAllSync: (sql, ...args) => db.prepare(sql).all(...args),
    }, legacy, id);
    return { ...collection, close() { connections.delete(db); db.close(); } };
  };
}
const empty = { ...initial, rows: [] };

// Synthetic receipt service: verifies repeat semantics only, not a production
// server, authorization, conflict handling or the complete wire contract.
function receiptModel() {
  const rows = new Map();
  const receipts = new Map();
  return {
    rows,
    apply(command) {
      if (receipts.has(command.id)) {
        assert.deepEqual(command, receipts.get(command.id));
      } else {
        assert.equal(command.kind, 'create');
        rows.set(command.entry, command.after);
        receipts.set(command.id, structuredClone(command));
      }
      return { id: command.id, status: 'applied' };
    },
    get count() { return receipts.size; },
  };
}

test('A6 preparation: a lost receipt and restart preserve the exact command; replay creates one visible entry', (t) => {
  const open = devices(t);
  let phone = open('mia-phone');
  const tablet = open('mia-tablet');
  phone.persist(empty);
  tablet.persist(empty);
  const rows = saveEntry([], { ...withoutBarcode([]), name: 'Brötchen', rating: 5 });
  phone.persist({ ...empty, rows });
  const original = phone.pendingChanges()[0];
  assert.equal(original.kind, 'create');
  const server = receiptModel();
  server.apply(original); // Receipt lost before the phone can remove the command.
  phone.close();
  phone = open('mia-phone');
  assert.deepEqual(phone.pendingChanges(), [original]);
  assert.equal(phone.load().rows[0].rating, 5);
  const receipt = server.apply(phone.pendingChanges()[0]);
  assert.equal(server.count, 1);
  assert.equal(server.rows.size, 1);
  // Project the synthetic server view on the second device without recording an edit.
  const view = [...server.rows].map(([id, value]) => ({ id, ...value, ...value.opinion, saved: true, order: 1 }));
  tablet.persist({ ...empty, rows: view }, false);
  assert.equal(tablet.load().rows.length, 1);
  assert.equal(tablet.load().rows[0].rating, 5);
  assert.deepEqual(tablet.pendingChanges(), []);
  phone.acknowledgeApplied([receipt.id]);
  phone.close();
  assert.deepEqual(open('mia-phone').pendingChanges(), []);
});

test('Only own changes enter the queue, not fixtures, shared data, local photo paths or settings', (t) => {
  const open = devices(t);
  const mia = open('mia');
  const alex = open('alex');
  mia.persist(initial);
  alex.persist(empty);
  assert.deepEqual(mia.pendingChanges(), []);
  const sharedOnly = initial.rows[7];
  mia.persist({ ...initial, lang: 'en', sort: 'name', rows: initial.rows.map(p => p === sharedOnly ? { ...p, shared: { note: 'Not mine', rating: 2 } } : p) });
  assert.deepEqual(mia.pendingChanges(), []);
  const state = mia.load();
  const rows = saveEntry(state.rows, { ...state.rows.find(p => p.id === sharedOnly.id), rating: 4, ownPhoto: 'private-local.jpg' });
  mia.persist({ ...state, rows });
  const [created] = mia.pendingChanges();
  assert.equal(created.kind, 'create');
  assert.equal(created.after.opinion.rating, 4);
  assert.doesNotMatch(JSON.stringify(created), /Not mine|private-local.jpg|shared/);
  assert.deepEqual(alex.pendingChanges(), []);
  mia.persist({ ...state, rows: removeEntry(rows, sharedOnly.id) });
  assert.equal(mia.pendingChanges()[1].kind, 'delete');
  assert.equal(mia.load().rows.find(p => p.id === sharedOnly.id).saved, false);
  assert.deepEqual(alex.pendingChanges(), []);
});

test('A save and its command are atomic; duplicate IDs roll back both', (t) => {
  const open = devices(t);
  const phone = open('mia', () => 'duplicate');
  phone.persist(empty);
  const rows = saveEntry([], { ...lookup([], '036000291452'), rating: 3 });
  phone.persist({ ...empty, rows });
  const before = phone.load();
  assert.throws(() => phone.persist({ ...before, rows: saveEntry(rows, { ...rows[0], rating: 2 }) }), /UNIQUE/);
  assert.deepEqual(phone.load(), before);
  assert.equal(phone.pendingChanges().length, 1);
});

test('Changes made while a prior receipt is outstanding stay queued in sequence', (t) => {
  const phone = devices(t)('mia');
  phone.persist(empty);
  let rows = saveEntry([], { ...withoutBarcode([]), name: 'Test', rating: 3 });
  phone.persist({ ...empty, rows });
  const [first] = phone.pendingChanges();
  rows = saveEntry(rows, { ...rows[0], rating: null, wish: true, note: 'Neu' });
  phone.persist({ ...empty, rows });
  const [, second] = phone.pendingChanges();
  assert.deepEqual(second.fields, {
    note: { before: '', after: 'Neu' },
    opinion: { before: { rating: 3, wish: false }, after: { rating: null, wish: true } },
  });
  phone.acknowledgeApplied([first.id, 'unknown']);
  assert.deepEqual(phone.pendingChanges(), [second]);
});

test('Legacy collection import does not queue historical data or change existing IDs', (t) => {
  const open = devices(t);
  const original = open('mia', undefined, () => initial);
  assert.deepEqual(original.load(), initial);
  assert.deepEqual(original.pendingChanges(), []);
  original.close();
  const updated = open('mia');
  assert.deepEqual(updated.load(), JSON.parse(JSON.stringify(initial)));
  assert.deepEqual(updated.pendingChanges(), []);
});

test('Upgrading an offline shelf queues the current state once and never echoes a remote change', (t) => {
  const open = devices(t);
  const old = open('pilot');
  old.persist(empty);
  let rows = saveEntry([], { ...lookup([], '036000291452'), rating: 3 });
  old.persist({ ...empty, rows });
  rows = saveEntry(rows, { ...rows[0], rating: 4 });
  old.persist({ ...empty, rows });
  const legacy = old.pendingChanges();
  assert.equal(legacy.length, 2);
  old.close();

  const phone = open('pilot');
  const data = setupSync(phone.load(), 'pilot', false, randomUUID);
  assert.equal(data.sync.queue.length, 1);
  assert.equal(data.sync.queue[0].changes[0].to.rating, 4);
  phone.persist(data);
  const edited = enqueue(data, { ...data, rows: saveEntry(rows, { ...rows[0], note: 'Neu' }) });
  phone.persist(edited);
  phone.close();

  const reopened = open('pilot');
  const resumed = setupSync(reopened.load(), 'pilot', false, randomUUID);
  assert.deepEqual(resumed.sync.queue, edited.sync.queue);
  assert.equal(resumed.sync.queue.length, 2);
  reopened.persist({
    ...resumed,
    sync: { ...resumed.sync, queue: [], version: 3 },
    rows: [{ ...resumed.rows[0], rating: 5 }],
  });
  assert.deepEqual(reopened.load().sync.queue, []);
  assert.deepEqual(reopened.pendingChanges(), legacy);
});
