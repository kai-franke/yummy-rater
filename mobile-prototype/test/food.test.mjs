import test from 'node:test';
import assert from 'node:assert/strict';
import {
  foodClient,
  enrich,
  needsImage,
  needsLookup,
  queueLookup,
  clearLookup,
  collectLookups,
  shelfLookupMode,
  shelfLookupKey,
  collectShelfLookups,
  applyShelfLookups,
} from '../food.mjs';
import { initial, lookup } from '../catalog.mjs';

const code = '3017620422003';
const draft = lookup([], code);
const image =
  'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_de.12.200.jpg';
const product = {
  code,
  product_name_de: 'Creme',
  product_name: 'Spread',
  brands: 'Beispiel',
  generic_name_de: 'Aufstrich',
  image_front_small_url: image,
};
const found = (data = product) => Response.json({ status: 1, product: data });
test('Only public product fields and a small front image are requested for a valid code', async () => {
  const calls = [];
  const client = foodClient(async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.match(options.headers['User-Agent'], /YummyRater\/0\.8\.2/);
    return url === image
      ? new Response(new Uint8Array([255, 216, 255, 217]), {
          headers: { 'Content-Type': 'image/jpeg' },
        })
      : found();
  });
  const result = await client.lookup(code, 'de');
  assert.match(
    calls[0],
    /^https:\/\/world.openfoodfacts.org\/api\/v2\/product\/3017620422003.json\?fields=/,
  );
  assert.equal(calls[1], image);
  assert.equal(result.status, 'found');
  const p = enrich(draft, result);
  assert.equal(p.name, 'Creme');
  assert.equal(p.brand, 'Beispiel');
  assert.equal(p.description, 'Aufstrich');
  assert.match(p.preview, /^data:image\/jpeg;base64,/);
  assert.equal(p.saved, undefined);
  assert.equal(needsLookup(p), false);
});

test('Equivalent codes share one request, cached misses expire, and 429 pauses all codes', async () => {
  let calls = 0,
    time = 0;
  const client = foodClient(
    async () => {
      calls++;
      return calls === 1
        ? new Response(null, { status: 404 })
        : new Response(null, { status: 429, headers: { 'retry-after': '120' } });
    },
    () => time,
  );
  const a = await Promise.all([client.lookup(code), client.lookup('0' + code)]);
  assert.equal(a[0].status, 'unknown');
  assert.equal((await client.lookup(code)).status, 'unknown');
  assert.equal(calls, 1);
  time += 86400001;
  assert.equal((await client.lookup(code)).status, 'limited');
  time += 90000;
  assert.equal((await client.lookup('036000291452')).status, 'limited');
  assert.equal(calls, 2);
  time += 30001;
  await client.lookup(code);
  assert.equal(calls, 3);
});

test('A late match preserves cleared fields, personal and shared opinions and ordering', async () => {
  const entry = {
    ...draft,
    name: 'Eigene Creme',
    brand: '',
    manual: { brand: true },
    photo: 0,
    saved: true,
    rating: 4,
    again: 'no',
    note: 'Mild',
    shared: initial.rows[0].shared,
    order: 11,
  };
  const result = await foodClient(async () =>
    found({ ...product, image_front_small_url: undefined, rating: 1, note: 'ignore' }),
  ).lookup(code, 'en');
  assert.equal(result.fields.name, 'Spread');
  assert.deepEqual(enrich(entry, result), {
    ...entry,
    off: { until: result.until, status: 'partial' },
  });
  assert.equal(enrich(initial.rows[0], result), initial.rows[0]);
});

test('No requests for empty, invalid or sample codes or a complete local product', async () => {
  let calls = 0;
  const client = foodClient(async () => {
    calls++;
  });
  for (const value of ['', code + '2', '2000000000091', ...initial.rows.map((p) => p.code)]) {
    assert.equal(needsLookup({ code: value }), false);
    assert.equal((await client.lookup(value)).status, 'skipped');
  }
  assert.equal(needsLookup({ ...draft, name: 'A', brand: 'B', description: 'C', photo: 0 }), false);
  assert.equal(calls, 0);
});

test('Bad responses never cause a product match or a third-party image request', async () => {
  for (const invalid of [
    new Response('bad json'),
    new Response(null, { status: 503 }),
    found({ ...product, code: '036000291452' }),
    found(null),
  ]) {
    assert.equal((await foodClient(async () => invalid).lookup(code)).status, 'unavailable');
  }
  let calls = 0;
  const result = await foodClient(async () => {
    calls++;
    return found({
      ...product,
      image_front_small_url: 'https://example.org/track.jpg',
      brands: null,
    });
  }).lookup(code);
  assert.equal(calls, 1);
  assert.equal(result.status, 'partial');
  assert.equal(result.fields.name, 'Spread');
  assert.equal(result.fields.preview, undefined);
});

test('Image failures preserve text, and opting out cancels pending requests', async () => {
  const client = foodClient(async (url, { signal }) => {
    if (url === image) return new Response('not an image');
    if (url.includes(code)) return found();
    return new Promise((resolve, reject) =>
      signal.addEventListener('abort', () => reject(Error('aborted'))),
    );
  });
  const result = await client.lookup(code, 'de');
  assert.equal(result.status, 'partial');
  assert.equal(result.fields.name, 'Creme');
  assert.equal(result.fields.preview, undefined);
  const pending = client.lookup('036000291452', 'de');
  client.disable();
  assert.equal((await pending).status, 'unavailable');
});

test('Thirty distinct lookups exhaust the rolling minute even on failures', async () => {
  let calls = 0,
    time = 0;
  const client = foodClient(
    async () => {
      calls++;
      throw Error('offline');
    },
    () => time,
  );
  const codes = [];
  for (let n = 10000000; codes.length < 31; n++) if (lookup([], String(n))) codes.push(String(n));
  for (const value of codes.slice(0, 30))
    assert.equal((await client.lookup(value)).status, 'unavailable');
  assert.equal((await client.lookup(codes[30])).status, 'limited');
  assert.equal(calls, 30);
  time = 60000;
  assert.equal((await client.lookup(codes[30])).status, 'unavailable');
  assert.equal(calls, 31);
});

test('An offline photo wins over late image suggestions while missing text is filled', async () => {
  const entry = {
    ...draft,
    ownPhoto: 'pack-test.jpg',
    saved: true,
    note: 'Mild',
    name: 'Mein Glas',
  };
  assert.equal(needsImage(entry), false);
  const calls = [];
  const client = foodClient(async (url) => {
    calls.push(url);
    return found();
  });
  const result = await client.lookup(entry.code, 'de', needsImage(entry));
  assert.equal(calls.length, 1);
  assert.ok(!calls[0].includes('image_front'));
  assert.ok(!calls[0].includes('pack-test'));
  const updated = enrich(entry, {
    ...result,
    fields: { ...result.fields, preview: 'data:image/jpeg;base64,abc' },
  });
  assert.equal(updated.name, 'Mein Glas');
  assert.equal(updated.brand, 'Beispiel');
  assert.equal(updated.preview, undefined);
  assert.equal(updated.ownPhoto, entry.ownPhoto);
  assert.equal(updated.note, 'Mild');
});

test('A4: offline metadata lookup still requires explicitly queued saved gaps with consent', async () => {
  const saved = { ...draft, saved: true };
  const rows = [
    queueLookup(draft, true, true),
    queueLookup(saved, false, true),
    queueLookup(saved, true, false),
    queueLookup(initial.rows[0], true, true),
    queueLookup({ ...saved, code: '', name: 'Brötchen' }, true, true),
    queueLookup({ ...saved, code: '123456789' }, true, true),
    queueLookup(
      { ...saved, manual: { name: true, brand: true, description: true, preview: true } },
      true,
      true,
    ),
    queueLookup(
      { ...saved, name: 'Meine Creme', ownPhoto: 'pack.jpg', manual: { description: true } },
      true,
      true,
    ),
  ];
  assert.deepEqual(
    rows.filter((p) => p.pendingLookup),
    [rows.at(-1)],
  );
  const requests = [];
  const client = foodClient(async (url) => {
    requests.push(url);
    return found();
  });
  const answers = await collectLookups(rows, 'de', client, () => true);
  assert.equal(requests.length, 1);
  assert.doesNotMatch(requests[0], /image_front|pack.jpg|Meine/);
  const original = rows.at(-1);
  const next = enrich(original, answers.get(original.id));
  assert.equal(next.pendingLookup, undefined);
  assert.equal(next.name, 'Meine Creme');
  assert.equal(next.ownPhoto, 'pack.jpg');
  assert.equal(next.brand, 'Beispiel');
  assert.equal(next.description, undefined);
  assert.equal((await collectLookups([next], 'de', client, () => true)).size, 0);
  assert.equal(clearLookup(original).pendingLookup, undefined);
});

test('A4: an unavailable service keeps work pending, a confirmed miss ends it and cancellation stops the batch', async () => {
  const pending = queueLookup({ ...draft, saved: true }, true, true);
  const other = queueLookup({ ...lookup([], '036000291452'), saved: true }, true, true);
  const rows = [pending, other];
  for (const status of [429, 503]) {
    let calls = 0;
    const client = foodClient(async () => {
      calls++;
      return new Response(null, { status });
    });
    assert.equal((await collectLookups(rows, 'en', client, () => true)).size, 0);
    assert.equal(calls, 1);
    assert.equal(pending.pendingLookup, true);
  }
  let current = true;
  let calls = 0;
  const client = foodClient(async () => {
    current = false;
    calls++;
    return new Response(null, { status: 404 });
  });
  const result = await collectLookups(rows, 'en', client, () => current);
  assert.equal(calls, 1);
  assert.equal(enrich(other, result.get(pending.id)), other);
  assert.deepEqual(enrich(pending, result.get(pending.id)), clearLookup(pending));
});


test('Migrated rows without offline intent get only missing shelf thumbnails; private, shared, cached and deliberately cleared rows do not', async () => {
  const saved = { ...draft, saved: true, name: 'Mein Glas', rating: 4, note: 'Privat', order: 20 };
  const another = { ...lookup([], '036000291452'), saved: true, name: 'Zweite Packung', order: 19 };
  const manual = { ...another, manual: { preview: true }, preview: null };
  const privatePhoto = { ...another, ownPhoto: 'pack-local.jpg' };
  const sharedOnly = { ...another, saved: false, shared: { name: 'Kontakt' } };
  const cached = { ...another, preview: 'cached' };
  const rows = [saved, manual, privatePhoto, sharedOnly, cached, initial.rows[0]];
  assert.deepEqual(rows.map(p => shelfLookupMode(p)), ['image', null, null, null, null, null]);
  assert.notEqual(shelfLookupKey([]), shelfLookupKey(rows));
  const requests = [];
  const client = foodClient(async (url) => {
    requests.push(url);
    return url === image ? new Response(new Uint8Array([255, 216, 255, 217]), {
      headers: { 'Content-Type': 'image/jpeg' },
    }) : found();
  });
  const { answers } = await collectShelfLookups(rows, 'de', client, () => true);
  assert.deepEqual(requests.length, 2);
  assert.doesNotMatch(requests.join(''), /Glas|Privat|Kontakt|pack-local/);
  const old = [saved];
  const next = applyShelfLookups(old, answers);
  assert.match(next[0].preview, /^data:image\/jpeg;base64,/);
  assert.equal(next[0].name, saved.name);
  assert.equal(next[0].brand, saved.brand);
  assert.equal(next[0].description, saved.description);
  assert.equal(next[0].rating, saved.rating);
  assert.equal(next[0].note, saved.note);
  assert.equal(next[0].order, saved.order);
  assert.equal(shelfLookupKey(next), '[]');
  assert.equal(needsLookup(next[0]), true); // description/brand can still be fetched in detail
  assert.equal((await collectShelfLookups(next, 'de', client, () => true)).answers.size, 0);
  // The result for the old version must not resurrect a removed image, replace
  // a private photo, change a new code, or recreate a deleted product.
  for (const changed of [
    [{ ...saved, manual: { preview: true } }],
    [{ ...saved, ownPhoto: 'pack-new.jpg' }],
    [{ ...saved, code: another.code }],
    [],
  ]) assert.equal(applyShelfLookups(changed, answers), changed);
  const current = [{ ...saved, rating: 5, note: 'Neues Urteil' }];
  const merged = applyShelfLookups(current, answers);
  assert.equal(merged[0].rating, 5);
  assert.equal(merged[0].note, 'Neues Urteil');
});

test('Shelf lookup batches are bounded; confirmed misses and partial results persist an expiry; failures stop before further calls', async () => {
  const items = [];
  for (let n = 10000000; items.length < 5; n++) {
    const p = lookup([], String(n));
    if (p) items.push({ ...p, saved: true, name: 'Import', rating: 3, order: n });
  }
  let calls = 0;
  const client = foodClient(async () => { calls++; return new Response(null, { status: 404 }); });
  const first = await collectShelfLookups(items, 'de', client, () => true);
  assert.equal(calls, 3);
  assert.equal(first.answers.size, 3);
  const after = applyShelfLookups(items, first.answers);
  assert.equal(after[0].off.status, 'unknown');
  assert.equal(shelfLookupMode(after[0]), null);
  assert.equal(shelfLookupMode(after[0], after[0].off.imageUntil + 1), 'image');
  // Image-only attempts do not suppress a later explicit detail lookup for text.
  assert.equal(needsLookup(after[0]), true);
  const second = await collectShelfLookups(after, 'de', client, () => true);
  assert.equal(calls, 5);
  assert.equal(second.answers.size, 2);
  assert.equal(shelfLookupKey(applyShelfLookups(after, second.answers)), '[]');
  const data = await collectShelfLookups(items, 'de', {
    lookup: async () => ({ status: 'limited', retryAt: Date.now() + 60000 }),
  }, () => true);
  assert.equal(data.stopped, false);
  assert.ok(data.retryAt > Date.now());
  calls = 0;
  const failed = await collectShelfLookups(items, 'de', {
    lookup: async () => { calls++; return { status: 'unavailable' }; },
  }, () => true);
  assert.equal(failed.stopped, true);
  assert.equal(calls, 1);
  assert.equal(failed.answers.size, 0);
  let permitted = true;
  const cancelled = await collectShelfLookups(items, 'de', {
    lookup: async () => { permitted = false; return { status: 'unknown', key: items[0].id, until: Date.now() + 1000 }; }
  }, () => permitted);
  assert.equal(cancelled.answers.size, 0);
});
