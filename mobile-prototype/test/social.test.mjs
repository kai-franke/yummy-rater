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
const start = { rows: [], sync: { account: 'pilot-' + identity, queue: [] } };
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
    refreshSharing(data, { social: async () => ({ identity, etag: 'two' }) }, {}, () => true),
  );
  assert.equal(shelfRows(data)[0].shared.note, 'Zimt');
  const next = await refreshSharing(
    data,
    { social: async () => ({ ...reply, etag: 'two', incoming: [] }) },
    {},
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
