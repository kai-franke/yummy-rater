import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, seed, lookup, gtin, saveEntry, removeEntry, results } from '../catalog.mjs';

test('Each sample scan resolves exactly and fake scans leave the collection alone', () => {
  seed.forEach((p) => assert.equal(lookup(seed, p.code), p));
  const unknown = lookup(seed, '2000000000091');
  assert.equal(unknown.rating, null);
  assert.ok(!seed.includes(unknown));
  assert.equal(lookup(seed, '2000000000092'), null);
  assert.equal(lookup(seed, ''), null);
  assert.equal(lookup(seed, '00000000'), null);
});

test('UPC and EAN use equivalent keys without losing the original representation', () => {
  const product = lookup(seed, '036000291452');
  assert.equal(product.code, '036000291452');
  assert.equal(lookup([product], '0036000291452'), product);
  assert.equal(gtin('96385074'), '00000096385074');
});

test('Five stars can mean no repurchase and a later rating replaces the first', () => {
  const first = saveEntry(seed, { ...seed[5], rating: 5, again: 'no' });
  assert.equal(first[0].wish, false);
  const updated = saveEntry(first, { ...first[0], rating: 3 });
  assert.equal(updated.length, seed.length);
  assert.equal(lookup(updated, first[0].code).rating, 3);
  assert.equal(updated[0].again, 'no');
});

test('Filter stars and repurchase apply to the selected person only', () => {
  const selected = results(initial, '', { stars: 4, contact: 'Lisa', again: 'yes' });
  assert.deepEqual(
    selected.map((p) => p.id),
    [7],
  );
  assert.equal(selected[0].saved, false);
  assert.equal(results(initial, '', { state: 'unrated' }).length, 1);
});

test('Local text search tolerates typos, code search distinguishes check digits', () => {
  assert.equal(results(initial, 'haferdrnk', {})[0].id, 0);
  assert.equal(results(initial, 'Backen', {})[0].id, 2);
  assert.deepEqual(
    results(initial, '2000000000046', {}).map((p) => p.id),
    [4],
  );
});

test('Deleting an entry removes private edits while preserving another person’s opinion', () => {
  const edited = saveEntry(seed, { ...seed[0], name: 'My personal name', brand: 'Private brand' });
  const rows = removeEntry(edited, 0);
  const shared = lookup(rows, seed[0].code);
  assert.equal(shared.saved, false);
  assert.equal(shared.rating, null);
  assert.equal(shared.note, '');
  assert.equal(shared.brand, seed[0].brand);
  assert.equal(shared.name, undefined);
  assert.equal(shared.shared.rating, 3);
  assert.deepEqual(results({ ...initial, rows }, 'Cappuccino', {}), []);
});
