import test from 'node:test';
import { mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pkg from '../package.json' with { type: 'json' };
import { syntheticJpeg } from './fixtures/synthetic-jpeg.mjs';
import assert from 'node:assert/strict';
import {
  foodClient,
  enrich,
  needsImage,
  needsLookup,
  queueLookup,
  clearLookup,
  nextShelfWake,
  shelfLookupMode,
  shelfLookupKey,
  collectShelfLookups,
  applyShelfLookups,
} from '../food.mjs';
import { initial, lookup } from '../catalog.mjs';

const grants = { detail: true, shelf: true };
const detailOnly = { detail: true, shelf: false };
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
  const calls = [], sent = [];
  const client = foodClient(async (url, options) => {
    calls.push(url);
    sent.push(options);
    return url === image
      ? new Response(syntheticJpeg, {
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
  for (const options of sent) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['User-Agent'], 'YummyRater/' + pkg.version + ' (https://github.com/kai-franke/yummy-rater)');
  }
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
  assert.equal((await pending).status, 'skipped');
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
  const { answers } = await collectShelfLookups(rows, 'de', client, () => true, detailOnly);
  assert.equal(requests.length, 1);
  assert.doesNotMatch(requests[0], /image_front|pack.jpg|Meine/);
  const original = rows.at(-1);
  const [next] = applyShelfLookups([original], answers, detailOnly);
  assert.equal(next.pendingLookup, undefined);
  assert.equal(next.name, 'Meine Creme');
  assert.equal(next.ownPhoto, 'pack.jpg');
  assert.equal(next.brand, 'Beispiel');
  assert.equal(next.description, undefined);
  assert.equal((await collectShelfLookups([next], 'de', client, () => true, detailOnly)).answers.size, 0);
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
    assert.equal((await collectShelfLookups(rows, 'en', client, () => true, detailOnly)).answers.size, 0);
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
  const { answers } = await collectShelfLookups(rows, 'en', client, () => current, detailOnly);
  assert.equal(calls, 1);
  assert.equal(applyShelfLookups(rows, answers, detailOnly), rows);
});


test('Migrated rows without offline intent get only missing shelf thumbnails; private, shared, cached and deliberately cleared rows do not', async () => {
  const saved = { ...draft, saved: true, name: 'Mein Glas', rating: 4, note: 'Privat', order: 20 };
  const another = { ...lookup([], '036000291452'), saved: true, name: 'Zweite Packung', order: 19 };
  const manual = { ...another, manual: { preview: true }, preview: null };
  const privatePhoto = { ...another, ownPhoto: 'pack-local.jpg' };
  const sharedOnly = { ...another, saved: false, shared: { name: 'Kontakt' } };
  const cached = { ...another, preview: 'cached' };
  const rows = [saved, manual, privatePhoto, sharedOnly, cached, initial.rows[0]];
  assert.deepEqual(rows.map(p => shelfLookupMode(p, grants)), ['image', null, null, null, null, null]);
  assert.notEqual(shelfLookupKey([], grants), shelfLookupKey(rows, grants));
  const requests = [];
  const client = foodClient(async (url) => {
    requests.push(url);
    return url === image ? new Response(syntheticJpeg, {
      headers: { 'Content-Type': 'image/jpeg' },
    }) : found();
  });
  const { answers } = await collectShelfLookups(rows, 'de', client, () => true, grants);
  assert.deepEqual(requests.length, 2);
  assert.doesNotMatch(requests.join(''), /Glas|Privat|Kontakt|pack-local/);
  const old = [saved];
  const next = applyShelfLookups(old, answers, grants);
  assert.match(next[0].preview, /^data:image\/jpeg;base64,/);
  assert.equal(next[0].name, saved.name);
  assert.equal(next[0].brand, saved.brand);
  assert.equal(next[0].description, saved.description);
  assert.equal(next[0].rating, saved.rating);
  assert.equal(next[0].note, saved.note);
  assert.equal(next[0].order, saved.order);
  assert.equal(shelfLookupKey(next, grants), '[]');
  assert.equal(needsLookup(next[0]), true); // description/brand can still be fetched in detail
  assert.equal((await collectShelfLookups(next, 'de', client, () => true, grants)).answers.size, 0);
  // The result for the old version must not resurrect a removed image, replace
  // a private photo, change a new code, or recreate a deleted product.
  for (const changed of [
    [{ ...saved, manual: { preview: true } }],
    [{ ...saved, ownPhoto: 'pack-new.jpg' }],
    [{ ...saved, code: another.code }],
    [],
  ]) assert.equal(applyShelfLookups(changed, answers, grants), changed);
  const current = [{ ...saved, rating: 5, note: 'Neues Urteil' }];
  const merged = applyShelfLookups(current, answers, grants);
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
  const first = await collectShelfLookups(items, 'de', client, () => true, grants, 3);
  assert.equal(calls, 3);
  assert.equal(first.answers.size, 3);
  const after = applyShelfLookups(items, first.answers, grants);
  assert.equal(after[0].off.status, 'unknown');
  assert.equal(shelfLookupMode(after[0], grants), null);
  assert.equal(shelfLookupMode(after[0], grants, after[0].off.imageUntil + 1), 'image');
  // Image-only attempts do not suppress a later explicit detail lookup for text.
  assert.equal(needsLookup(after[0]), true);
  const second = await collectShelfLookups(after, 'de', client, () => true, grants);
  assert.equal(calls, 5);
  assert.equal(second.answers.size, 2);
  assert.equal(shelfLookupKey(applyShelfLookups(after, second.answers, grants), grants), '[]');
  const data = await collectShelfLookups(items, 'de', {
    lookup: async () => ({ status: 'limited', retryAt: Date.now() + 60000 }),
  }, () => true, grants);
  assert.equal(data.resumeAfter, items[0].id);
  assert.ok(data.retryAt > Date.now());
  calls = 0;
  const failed = await collectShelfLookups(items, 'de', {
    lookup: async () => { calls++; return { status: 'unavailable' }; },
  }, () => true, grants);
  assert.ok(failed.retryAt > Date.now());
  assert.equal(calls, 1);
  assert.equal(failed.answers.size, 0);
  let permitted = true;
  const cancelled = await collectShelfLookups(items, 'de', {
    lookup: async () => { permitted = false; return { status: 'unknown', key: items[0].id, until: Date.now() + 1000 }; }
  }, () => permitted, grants);
  assert.equal(cancelled.answers.size, 0);
});

test('An upgrade with old detail consent and no shelf grant sends only explicitly queued barcodes', async () => {
  const imported = { ...draft, saved: true };
  const queued = queueLookup({ ...lookup([], '036000291452'), saved: true }, true, true);
  const hits = [];
  const client = foodClient(async url => { hits.push(url); return new Response(null, {status:404}); });
  const { answers } = await collectShelfLookups([imported, queued], 'de', client, () => true, detailOnly);
  assert.equal(hits.length, 1);
  assert.match(hits[0], /036000291452.json/);
  const next = applyShelfLookups([imported, queued], answers, detailOnly);
  assert.equal(next[0], imported);
  assert.equal(next[1].pendingLookup, undefined);
});

test('Removing a personal photo after a text refresh immediately allows a shelf image', async () => {
  const personal = { ...draft, saved: true, ownPhoto:'pack-mine.jpg' };
  const result = await foodClient(async () => found()).lookup(code, 'de', false);
  assert.equal(shelfLookupMode({ ...enrich(personal,result), ownPhoto:null }, grants), 'image');
});

test('A later text refresh preserves the independent short image failure deadline', async () => {
  const now = 1760000000000;
  const client = foodClient(async url => url === image ? new Response(null,{status:503}) : found(), () => now);
  const original = { ...draft, saved:true };
  const next = enrich(original, await client.lookup(code,'de'));
  assert.equal(next.off.imageUntil, now + 60000);
  const text = await foodClient(async () => found(), () => now).lookup(code,'de',false);
  const refreshed = enrich(next,text);
  assert.equal(shelfLookupMode(refreshed,grants,now+59999),null);
  assert.equal(shelfLookupMode(refreshed,grants,now+60000),'image');
  assert.equal(nextShelfWake([refreshed],grants,now),now+60000);
});

test('A truncated JPEG with valid initial bytes cannot become a durable offline thumbnail', async () => {
  const body = syntheticJpeg.subarray(0, Math.floor(syntheticJpeg.length / 2));
  for (const damaged of [body, Buffer.concat([body, Buffer.from([255,217])])]) {
    // SOI + plausible JFIF header + EOI is still not decodable.
    const result = await foodClient(async url => url === image ?
      new Response(damaged, {headers:{'content-type':'image/jpeg'}}) : found()).lookup(code,'de');
    assert.equal(enrich(draft,result).preview, undefined);
    assert.equal(result.status, 'partial');
  }
});

test('One malformed product cannot starve the next barcode; a provider outage or 429 pauses the whole batch', async () => {
  const entries = [{ ...draft, saved:true }, { ...lookup([], '036000291452'), saved:true }];
  for (const [response, expectedCalls] of [[new Response('{'), 2],
    [new Response(null, {status:503}), 1], [new Response(null, {status:429,headers:{'retry-after':'120'}}), 1]]) {
    let calls = 0;
    const client = foodClient(async () => ++calls === 1 ? response : new Response(null, {status:404}));
    const batch = await collectShelfLookups(entries, 'de', client, () => true, grants);
    assert.equal(calls, expectedCalls);
    if (expectedCalls === 2) {
      const updated = applyShelfLookups(entries,batch.answers,grants);
      assert.equal(shelfLookupKey(updated,grants),'[]');
      assert.equal(updated[1].off.status,'unknown');
    } else {
      assert.ok(batch.retryAt > Date.now() + (response.status === 429 ? 119000 : 59000));
      assert.equal(batch.answers.size, 0);
    }
  }
});

test('Background or a changed session between metadata and image prevents the next request and apply', async () => {
  for (const cancel of ['background','account']) {
    let foreground = true;
    const calls = [];
    const client = foodClient(async url => {
      calls.push(url);
      if (cancel === 'account') client.disable();
      else foreground = false;
      return found();
    }, Date.now, () => foreground);
    const result = await client.lookup(code,'de');
    assert.equal(result.status,'skipped');
    if (!foreground) assert.equal((await client.lookup('036000291452','de')).status,'skipped');
    assert.equal(calls.length,1);
  }
});

test('A shelf batch amortizes small previews but stops after one large preview', async () => {
  const rows = [];
  for (let n=10000000; rows.length<20; n++) {
    const p = lookup([],String(n)); if (p) rows.push({ ...p, saved:true });
  }
  for (const [size,expected] of [[1200,8], [100000,1]]) {
    const client = { lookup: async () => ({ status:'found', fields:{preview:'x'.repeat(size)} }) };
    const { answers } = await collectShelfLookups(rows,'en',client,() => true,grants);
    assert.equal(answers.size,expected);
  }
});

test('A pending image retry survives intervening text-only edits with no shelf grant', async () => {
  const personal = queueLookup({ ...draft,saved:true },true,true);
  const client = foodClient(async url => url === image ? new Response(null,{status:503}) : found());
  const partial = enrich(personal,await client.lookup(code,'de'));
  assert.equal(partial.pendingLookup,true);
  const text = await foodClient(async () => found()).lookup(code,'de',false);
  const next = queueLookup(enrich(partial,text),true,false);
  assert.equal(next.pendingLookup,true);
  assert.equal(shelfLookupMode(next,detailOnly,next.off.imageUntil),'pending');
});

test('Provider Retry-After survives cold restart and account change without remembering a product or consent', async t => {
  const dir = mkdtempSync(join(tmpdir(),'off-clock-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  // A fresh client and adapter per launch, sharing only durable device KV.
  let now = 1760000000000, calls = 0;
  const launch = () => foodClient(async () => ++calls === 1 ?
    new Response(null,{status:429,headers:{'retry-after':'180'}}) : new Response(null,{status:404}),
  () => now, () => true, {
    getItem: key => existsSync(join(dir,key)) ? readFileSync(join(dir,key),'utf8') : null,
    setItem: (key,value) => writeFileSync(join(dir,key),value),
  });
  const first = launch();
  const blocked = await first.lookup(code,'de',true,'image');
  assert.equal(blocked.status,'limited');
  assert.equal(blocked.retryAt,1760000180000);
  first.disable(); // sign out; the device pause must not disappear
  now += 90000;
  const cold = launch();
  const other = { ...lookup([], '036000291452'), saved:true };
  // No consent on this account generates no request. With a grant, both paths
  // wait until the actual provider deadline, not merely the one-minute minimum.
  await collectShelfLookups([other],'en',cold,() => true,{ detail:false,shelf:false });
  assert.equal((await cold.lookup(other.code,'en',false)).status,'limited');
  const batch = await collectShelfLookups([other],'en',cold,() => true,grants);
  assert.equal(batch.retryAt,1760000180000);
  assert.equal(calls,1);
  assert.deepEqual(readdirSync(dir),['yummy-off-provider-not-before-v1']);
  assert.equal(readFileSync(join(dir,readdirSync(dir)[0]),'utf8'),'1760000180000');
  now = blocked.retryAt;
  assert.equal((await launch().lookup(other.code,'en',false)).status,'unknown');
  assert.equal(calls,2);
});
