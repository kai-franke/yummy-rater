import test from 'node:test';
import assert from 'node:assert/strict';
import {
  invitePrefix,
  inviteToken,
  installSocial,
  personalDraft,
  refreshSharing,
  shelfRows,
  sharedFile,
  stripIncoming,
} from '../social.mjs';
import { lookup, saveEntry, results, opinions } from '../catalog.mjs';
import { photoLibrary } from '../photoLibrary.mjs';

const identity = '00000000-0000-4000-8000-000000000001';
const owner = '00000000-0000-4000-8000-000000000002';
const start = { rows: [], sync: { account: 'pilot-exampleexample123456-email-' + identity, queue: [] } };
const review = {
  owner,
  item: 'a',
  code: '036000291452',
  name: 'Alex',
  rating: 5,
  product: 'Apfel',
  brand: 'Farm',
  note: 'Zimt',
  photo: 'pack-a.jpg',
};
const reply = {
  identity,
  etag: 'one',
  contacts: [{ peer: owner }],
  incoming: [review],
  token: 'secret',
};
test('A7: QR and link require exact scheme and two complete UUIDs', () => {
  const link = invitePrefix + identity + owner;
  assert.equal(inviteToken(link), identity + owner);
  for (const bad of [link + '?redirect=x', link.slice(0, -1), link.replace('invite', 'auth'), null])
    assert.equal(inviteToken(bad), null);
});
test('A7/A9: lookup joins several opinions without transferring personal fields', () => {
  const second = { ...review, item: 'b', owner: identity, rating: 2 };
  const data = installSocial(start, {
    ...reply,
    contacts: [...reply.contacts, { peer: identity }],
    incoming: [review, second],
  });
  const rows = shelfRows(data);
  assert.equal(rows.length, 1);
  assert.equal(opinions(lookup(rows, review.code)).length, 2);
  assert.equal(results({ rows }, 'Zimt', { contact: owner, stars: 4, brand: 'Farm' }).length, 1);
  assert.equal(results({ rows }, 'Zimt', { contact: identity, stars: 4 }).length, 0);
  const draft = stripIncoming(personalDraft(data, rows[0]));
  assert.doesNotMatch(JSON.stringify(draft), /Zimt|pack-a|Alex|Farm/);
  assert.doesNotMatch(JSON.stringify(data), /secret/);
  const separate = installSocial(start, {
    ...reply,
    incoming: [review, second].map((p) => ({ ...p, owner, code: '' })),
  });
  assert.equal(shelfRows(separate).length, 2);
});
test('A8: offline copy survives failure and is evicted with the full view before any own upload', async () => {
  const data = installSocial(
    { ...start, rows: saveEntry([], { ...lookup([], review.code), rating: 1 }) },
    reply,
  );
  const names = new Set([sharedFile(review)]);
  const library = photoLibrary({ list: () => [...names], remove: (n) => names.delete(n) });
  library.restore(data);
  await assert.rejects(
    refreshSharing(data, { social: async () => ({ identity, etag: 'two' }) }, () => true),
  );
  assert.equal(shelfRows(data)[0].shared.note, 'Zimt');
  const next = await refreshSharing(
    data,
    { social: async () => ({ ...reply, etag: 'two', incoming: [] }) },
    () => true,
  );
  library.persist(next, () => {});
  assert.equal(names.size, 0);
  assert.equal(shelfRows(next)[0].rating, 1);
  assert.doesNotMatch(JSON.stringify(next), /Zimt|pack-a/);
});

test('A8: partial revoke clears only the note and photo from a previously indexed shelf', () => {
  const data = installSocial(start, reply);
  const old = shelfRows(data);
  assert.equal(results({ rows: old }, 'Zimt', {}).length, 1);
  const { note, photo, ...publicOpinion } = review;
  const next = installSocial(data, { ...reply, etag: 'changed', incoming: [publicOpinion] });
  const rows = shelfRows(next);
  assert.equal(results({ rows }, 'Zimt', {}).length, 0);
  assert.equal(results({ rows }, 'Apfel', {}).length, 1);
  assert.equal(sharedFile(rows[0].shared), null);
});

test('A15: only a complete unbound legacy account may use its provider identity', () => {
  assert.deepEqual(installSocial(start, reply).sync.social.incoming, [review]);
  for (const account of ['pilot-' + identity, 'demo-' + identity,
    'pilot-exampleexample123456-unknown-' + identity, 'pilot-short-email-' + identity]) {
    assert.throws(() => installSocial({ ...start, sync: { ...start.sync, account } }, reply), /identity/);
  }
  assert.throws(() => installSocial(start, { ...reply, identity: identity.slice(-12) }), /identity/);
});

test('A15: a bound shelf never falls back to its namespace, even on an unchanged etag', () => {
  const local = { ...start, sync: { ...start.sync, binding: { subject: identity, shelf: owner } } };
  const cached = installSocial(local, { ...reply, identity: owner });
  assert.throws(() => installSocial(cached, reply), /identity/);
  for (const binding of [null, {}, { shelf: identity }, { subject: 'bad', shelf: identity }])
    assert.throws(() => installSocial({ ...start, sync: { ...start.sync, binding } }, reply), /identity/);
});

test('A7: offline QR round trip with the bundled ZXing decoder', async () => {
  const { default: qr } = await import('qrcode-generator');
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  const { readFileSync } = await import('node:fs');
  prepareZXingModule({
    overrides: {
      wasmBinary: readFileSync(new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))),
    },
  });
  const code = qr(0, 'M');
  code.addData(invitePrefix + identity + owner);
  code.make();
  const n = code.getModuleCount();
  const width = 4 * (n + 8);
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const i = Math.floor(y / 4) - 4,
        j = Math.floor(x / 4) - 4;
      if (i >= 0 && j >= 0 && i < n && j < n && code.isDark(i, j)) {
        const at = (y * width + x) * 4;
        data.fill(0, at, at + 3);
      }
    }
  const [result] = await readBarcodes({ width, height: width, data }, { formats: ['QRCode'] });
  assert.equal(inviteToken(result.text), identity + owner);
});

test('An open detail follows fresh opinions without keeping private received fields in its selection', async () => {
  const { openDetail, detailItem } = await import('../social.mjs');
  for (const rows of [[], saveEntry([], {...lookup([], review.code), rating:1, note:'Mine'})]) {
    const allowed = installSocial({...start, rows}, reply);
    const selection = openDetail(allowed, shelfRows(allowed)[0]);
    assert.doesNotMatch(JSON.stringify(selection), /Zimt|pack-a|Alex|Farm|Apfel/);
    const current = data => detailItem(selection, shelfRows(data));
    assert.deepEqual(opinions(current(allowed)).map(o => o.shared.note), ['Zimt']);
    const revoked = installSocial(allowed, {...reply, etag:'revoked', incoming:[]});
    assert.deepEqual(opinions(current(revoked)), []);
    assert.equal(current(revoked).note, rows.length ? 'Mine' : '');
    const restored = installSocial(revoked, {...reply, etag:'new', incoming:[{...review,note:'Anders'}]});
    assert.deepEqual(opinions(current(restored)).map(o => o.shared.note), ['Anders']);
  }
});

test('Photo review changes only the confirmed target permission despite unrelated unsent work', async () => {
  const { photoGrant } = await import('../social.mjs');
  const contact={peer:owner,stamp:'stamp',all:false,items:[{id:'p',note:true,photo:true},{id:'other',note:false,photo:true}]};
  const data={rows:[{id:'p',saved:true,rating:3}],sync:{version:7,queue:[{changes:[{id:'other'}]}],social:{etag:'fresh',contacts:[contact]}}};
  const revoke=photoGrant(data,{etag:'fresh',version:7},contact,'p',false);
  assert.deepEqual(revoke,{peer:owner,stamp:'stamp',revision:7,all:false,items:[{id:'p',note:true,photo:false},{id:'other',note:false,photo:true}]});
  const next={...contact, stamp:'new-stamp', items:revoke.items};
  const fresh={...data,sync:{...data.sync,social:{etag:'again',contacts:[next]}}};
  assert.deepEqual(photoGrant(fresh,{etag:'again',version:7},next,'p',true).items, contact.items);
  assert.throws(()=>photoGrant(fresh,{etag:'fresh',version:7},contact,'p',true));
  const pending={...fresh,sync:{...fresh.sync,queue:[{changes:[{id:'p'}]}]}};
  assert.equal(photoGrant(data,{etag:'fresh',version:8},contact,'p',false).revision,8);
  assert.throws(()=>photoGrant(fresh,{etag:'again',version:8},next,'p',true));
  assert.throws(()=>photoGrant(pending,{etag:'again',version:7},next,'p',true));
  assert.throws(()=>photoGrant(fresh,{etag:'again',version:7},next,'not-saved',true));
  const none={...contact,stamp:'none',items:[]};
  const privateShelf={...data,sync:{...data.sync,social:{etag:'new',contacts:[none]}}};
  assert.deepEqual(photoGrant(privateShelf,{etag:'new',version:7},none,'p',true).items,[{id:'p',note:false,photo:true}]);
});

test('Photo review cannot rewrite a malformed or ambiguous grant', async () => {
  const { photoGrant } = await import('../social.mjs');
  const first={id:'p',note:false,photo:true};
  for (const bad of [[first,{...first,photo:false}],[first,{id:'q',photo:'false',note:true}],[first,{id:'q',photo:false}]]) {
    const contact={peer:owner,stamp:'stamp',all:false,items:bad};
    const data={rows:[],sync:{version:7,queue:[],social:{etag:'read',contacts:[contact]}}};
    assert.throws(()=>photoGrant(data,{etag:'read',version:7},contact,'p',false));
  }
});
