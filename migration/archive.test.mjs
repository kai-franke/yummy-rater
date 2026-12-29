import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fixture } from './fixture.mjs';
import { stage, delta, loadDirectory, recover } from './archive.mjs';
import { prepare, importSnapshot } from './import.mjs';
import { plan, returnCopy } from './transfer.mjs';

test('A13: frozen manifest, exact media restore, corrupt bytes and existing targets', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'yr-source-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = fixture();
  const image = source.media[0];
  const folder = join(dir, 'intake');
  mkdirSync(folder);
  for (const name of ['original', 'preview']) {
    const bytes = image[name];
    writeFileSync(join(folder, name), bytes);
    image[name] = { file: name, sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  source.users[0]._id = { $oid: 'A' };
  writeFileSync(join(folder, 'snapshot.json'), JSON.stringify(source));
  const expected = loadDirectory(folder);
  const result = await stage(folder, join(dir, 'result'));
  assert.ok(result.restored);
  assert.equal(result.locked, 1);
  assert.equal(result.originalBytes, fixture().media[0].original.length);
  assert.equal(result.review, 3);
  assert.doesNotMatch(JSON.stringify(result), /Kaffee|example/);
  await assert.rejects(stage(folder, join(dir, 'result')), /EEXIST/);
  writeFileSync(join(folder, 'preview'), 'corrupt');
  assert.throws(() => loadDirectory(folder), /integrity/);
  const copy = join(dir, 'result', 'restore.sqlite');
  const output = join(dir, 'recovered');
  assert.equal(recover(copy, output).restored, true);
  assert.deepEqual(loadDirectory(output), expected);
  assert.throws(() => recover(copy, output), /EEXIST/);
  const damaged = new DatabaseSync(copy);
  try {
    damaged.exec("update source_files set name='../outside' where name='original'");
    assert.throws(() => recover(copy, join(dir, 'bad')), /unsafe/);
    damaged.exec("update source_files set name='original', bytes=x'00' where name='../outside'");
    assert.throws(() => recover(copy, join(dir, 'bad')), /damaged/);
  } finally {
    damaged.close();
  }
});

test('A13: source delta detects replaced bytes, removed rows, new products and profile changes', () => {
  const after = fixture();
  after.users[1].products.pop();
  after.users[2].products.push({ _id: 'new' });
  after.users[2].first_name = 'Test';
  after.media[0].original[1]++;
  assert.deepEqual(
    delta(fixture(), after).map((r) => r.kind),
    ['change', 'delete', 'change', 'insert'],
  );
});

test('A13: return after new writes requires known devices and deletion evidence, mobile-only fields stay separate', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  prepare(db);
  const input = fixture();
  const binding = {
    legacy: 'B',
    provider: 'github',
    subject: '42',
    account: 'pilot-example-github-b',
    device: 'device',
  };
  input.users[1].products[1] = { _id: 'p2', name: 'Keks' };
  importSnapshot(db, input);
  assert.throws(() => plan(db, { ...binding, provider: 'google' }), /locked/);
  assert.throws(
    () =>
      plan(db, { ...binding, legacy: 'A', provider: 'google', account: 'pilot-example-google-a' }),
    /review/,
  );
  const batch = plan(db, binding);
  const state = {
    rows: [{ ...batch.rows[0], rating: 4, note: 'Neu' }],
    sync: { queue: [], account: binding.account },
  };
  const proof = {
    expectedDevices: ['a', 'b'],
    confirmedDevices: ['a', 'b'],
    deleted: [batch.rows[1].id],
  };
  assert.throws(
    () => returnCopy(batch, state, { ...proof, confirmedDevices: ['b'] }),
    /unfinished/,
  );
  assert.throws(() => returnCopy(batch, state, { ...proof, deleted: [] }), /unconfirmed/);
  const restored = returnCopy(batch, state, proof);
  assert.deepEqual(restored.deleted, ['p2']);
  assert.equal(restored.copy.products[0].user_note, 'Neu');
  assert.equal(restored.copy.products[0].user_rating, 4);
  assert.equal(input.users[1].products.length, 2);
  assert.deepEqual(restored.blockers, []);
  state.rows[0].again = 'no';
  const review = returnCopy(batch, state, proof);
  assert.ok(review.blockers.includes('mobile-fields'));
  assert.equal(review.sidecar.rows[0].again, 'no');
  assert.equal(review.productionApproved, false);
});
