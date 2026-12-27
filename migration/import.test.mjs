import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { fixture } from './fixture.mjs';
import { collection, prepare, importSnapshot } from './import.mjs';
import { rehearse } from './rehearse.mjs';

function database(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  prepare(db);
  return db;
}

test('A13: both runs and the restored SQLite copy agree, report excludes private fields', async () => {
  const report = await rehearse();
  assert.deepEqual(
    report.runs.map((r) => r.inserted),
    [10, 0],
  );
  assert.deepEqual(report.totals, {
    accounts: 3,
    locked: 1,
    entries: 7,
    ratings: 3,
    notes: 4,
    externalImages: 1,
    originals: 1,
    previews: 1,
  });
  assert.equal(report.checks.restored, true);
  assert.equal(report.productionApproved, false);
  assert.deepEqual(
    report.entries.flatMap((e) => e.issues),
    ['possible-leading-zero', 'missing-file', 'invalid-code', 'invalid-rating'],
  );
  assert.doesNotMatch(JSON.stringify(report), /@|Privat|Kaffee|https:|Testdrink|42|77/);
});

test('same subject, email, product ID and code still give different accounts and photos', (t) => {
  const db = database(t);
  const source = fixture();
  importSnapshot(db, source);
  const [a, juice, external, missing] = collection(db, 'google', '42');
  const [b, invalid] = collection(db, 'github', '42');
  assert.equal(a.rating, 5);
  assert.equal(b.rating, 2);
  assert.equal(b.note, 'Zu süß');
  assert.equal(b.preview, null);
  assert.equal(a.again, null);
  assert.equal(a.updatedAt, source.users[0].products[0].updatedAt);
  assert.deepEqual(Buffer.from(a.preview), source.media[0].preview);
  assert.deepEqual(external.picture, {
    kind: 'external',
    image: source.media[2].image,
    source: 'Open Food Facts',
    license: 'CC BY-SA 3.0',
  });
  assert.equal(missing.picture, null);
  assert.equal(juice.rating, null);
  assert.equal(juice.note, 'Kühl lagern');
  assert.equal(juice.code, null);
  assert.equal(invalid.rating, null);
  assert.equal(invalid.code, null);
  assert.equal(collection(db, 'google', '77'), null);
  assert.equal(collection(db, 'github', '77'), null);
  assert.equal(collection(db, 'apple', '42'), null);
  assert.equal(collection(db, 'email', 'gleich@example.invalid'), null);
  for (const user of source.users) {
    const { products, ...profile } = user;
    const row = db.prepare('SELECT * FROM accounts WHERE legacy = ?').get(user._id);
    assert.deepEqual(JSON.parse(row.profile), profile);
    const saved = db.prepare('SELECT raw FROM entries WHERE owner = ? ORDER BY id').all(row.id);
    assert.deepEqual(
      saved.map((entry) => JSON.parse(entry.raw)),
      products,
    );
  }
});

test('a disputed login locks both accounts, a mismatched proof unlocks neither', (t) => {
  const db = database(t);
  const source = fixture();
  source.proofs[1].provider = 'google';
  source.proofs.push({ user: 'C', provider: 'github', subject: '999' });
  const result = importSnapshot(db, source);
  assert.deepEqual(
    result.accounts.map((a) => a.issue),
    ['conflicting-account', 'conflicting-account', 'unverified-account'],
  );
  assert.equal(collection(db, 'google', '42'), null);
  assert.equal(collection(db, 'github', '999'), null);
  assert.equal(result.entries.length, 7);
});

test('preserve confirmed zeroes, quarantine both equivalent codes only for the affected owner', (t) => {
  const db = database(t);
  const source = fixture();
  source.users[0].products.push({ _id: 'p5', ean: '02000000000008', name: 'Testdrink' });
  source.users[1].products.push({ _id: 'p5', ean: '036000291452' });
  const result = importSnapshot(db, source);
  assert.equal(result.entries.filter((p) => p.issues.includes('duplicate-code')).length, 2);
  const google = collection(db, 'google', '42');
  assert.equal(google[0].code, null);
  assert.equal(google[4].code, null);
  const github = collection(db, 'github', '42');
  assert.equal(github[0].code, '2000000000008');
  assert.equal(github[2].code, '036000291452');
});

test('an image URL or a file assigned to another owner does not authorize an image copy', (t) => {
  const db = database(t);
  const source = fixture();
  source.media[0].user = 'B';
  delete source.media[2].license;
  const report = importSnapshot(db, source);
  assert.equal(report.entries.filter((p) => p.issues.includes('unverified-image')).length, 2);
  assert.ok(collection(db, 'google', '42').every((p) => !p.picture && !p.preview));
});

test('reordering accounts and products keeps the original mapping', (t) => {
  const db = database(t);
  const source = fixture();
  const first = importSnapshot(db, source);
  source.users.reverse().forEach((user) => user.products.reverse());
  const next = importSnapshot(db, source);
  assert.equal(next.inserted, 0);
  assert.deepEqual(next.accounts.reverse(), first.accounts);
  assert.deepEqual(next.entries.reverse(), first.entries);
});

test('a missing or duplicate source key rolls back the entire import', (t) => {
  const db = database(t);
  const source = fixture();
  const entry = source.users[1].products[1];
  for (const id of [undefined, 'p1']) {
    entry._id = id;
    assert.throws(() => importSnapshot(db, source), /Quell-ID/);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM accounts').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM entries').get().n, 0);
  }
});

test('a changed note, removed record, swapped content or corrupt original stops the comparison', (t) => {
  const db = database(t);
  importSnapshot(db, fixture());
  const changed = fixture();
  changed.users[0].products[0].user_note = 'Geändert';
  assert.throws(() => importSnapshot(db, changed), /Inhaltsvergleich/);
  assert.equal(collection(db, 'google', '42')[0].note, 'Für den Kaffee');
  const smaller = fixture();
  smaller.users.pop();
  assert.throws(() => importSnapshot(db, smaller), /Quellobjekt/);
  db.exec('UPDATE entries SET item = (SELECT item FROM entries WHERE id = 5) WHERE id = 1');
  assert.throws(() => importSnapshot(db, fixture()), /Inhaltsvergleich: item/);
  const damaged = database(t);
  importSnapshot(damaged, fixture());
  damaged.exec("UPDATE entries SET original = x'00' WHERE id = 1");
  assert.throws(() => importSnapshot(damaged, fixture()), /Inhaltsvergleich: original/);
});

test('a later snapshot cannot silently add entries or recreate a missing target', (t) => {
  const db = database(t);
  importSnapshot(db, fixture());
  const bigger = fixture();
  bigger.users[0].products.push({ _id: 'p5', name: 'Apfel' });
  assert.throws(() => importSnapshot(db, bigger), /Zusätzliches Quellobjekt/);
  assert.equal(collection(db, 'google', '42').length, 4);
  db.exec('DELETE FROM entries WHERE id = 1');
  assert.throws(() => importSnapshot(db, fixture()), /fehlender Zieldatensatz/);
  assert.equal(collection(db, 'google', '42').length, 3);
});
