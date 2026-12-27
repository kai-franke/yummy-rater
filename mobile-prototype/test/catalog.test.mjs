import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initial,
  seed,
  lookup,
  gtin,
  saveEntry,
  removeEntry,
  results,
  withoutBarcode,
  ratingFields,
  entryState,
} from '../catalog.mjs';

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

test('A5: one name is enough, equal names and a repeated clock tick do not merge entries', () => {
  const draft = withoutBarcode([], 33);
  assert.throws(() => saveEntry([], { ...draft, name: '    ' }), /name/);
  const first = saveEntry([], { ...draft, name: ' Brötchen ', ...ratingFields('wish') });
  assert.equal(first[0].name, 'Brötchen');
  assert.equal(first[0].rating, null);
  const second = saveEntry(first, { ...withoutBarcode(first, 33), name: 'Brötchen' });
  assert.equal(second.length, 2);
  assert.notEqual(second[0].id, first[0].id);
  assert.deepEqual(second.map(entryState), ['unrated', 'wish']);
  assert.deepEqual(results({ ...initial, rows: second }, 'Brötchen', { state: 'wish' }), first);
  assert.equal(results({ ...initial, rows: second }, '', { state: 'unrated' })[0].id, second[0].id);
});

test('A5: stars and both unrated states are exclusive and independent of the repurchase answer', () => {
  let rows = [{ ...seed[0], note: 'Bleibt', again: 'no', ownPhoto: 'pack.jpg' }];
  for (const [choice, state] of [
    [4, 'rated'],
    ['wish', 'wish'],
    ['unrated', 'unrated'],
    [2, 'rated'],
    ['unrated', 'unrated'],
  ]) {
    rows = saveEntry(rows, { ...rows[0], ...ratingFields(choice) });
    assert.equal(rows.length, 1);
    assert.equal(entryState(rows[0]), state);
    assert.equal(rows[0].rating, state === 'rated' ? choice : null);
    assert.equal(rows[0].wish, state === 'wish');
    assert.equal(rows[0].again, 'no');
    assert.equal(rows[0].note, 'Bleibt');
    assert.equal(rows[0].ownPhoto, 'pack.jpg');
    assert.deepEqual(rows[0].shared, seed[0].shared);
  }
  for (const value of [0, -1, 1.5, 6, '4']) assert.throws(() => ratingFields(value), /rating/);
});
