import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { lookup, removeEntry, saveEntry, withoutBarcode } from '../catalog.mjs';
import { enqueue, resolve, setupSync } from '../sync.mjs';
import { accountSessions, rememberMethods } from '../accounts.mjs';
import { backup, erase, inspect } from '../ownership.mjs';
import { installSocial, refreshSharing } from '../social.mjs';
import { supabaseAuth } from '../supabase.mjs';
import { exchangeOne } from '../remote.mjs';
import { applyShelfLookups, collectShelfLookups, foodClient, queueLookup } from '../food.mjs';
import { differences, linkPacks } from '../packs.mjs';
import { uid, shelfClient, openShelfSession } from './fixtures/shelf-client.mjs';

const identity = (user) => uid(user + 10);
const account = (user) => 'pilot-exampleexample123456-email-' + identity(user);
const start = (device, user = 1) =>
  setupSync({ rows: [], lang: 'de', sort: 'latest' }, account(user), false, () => uid(device));
const edit = (s, p) => enqueue(s, { ...s, rows: saveEntry(s.rows, p) });
const migrations = readdirSync(new URL('../../supabase/migrations/', import.meta.url))
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) =>
    readFileSync(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8'),
  );

// PostgreSQL executes all unmodified migrations. Only Supabase's managed schemas,
// JWT context and storage HTTP transport are fixtures.
async function fixture(t, providers = ['email', 'email'], migrationCount = migrations.length) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz default now());
    create table auth.identities(id uuid primary key, user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb default '{"email_verified":true}');
    create table auth.sessions(id uuid primary key, user_id uuid references auth.users on delete cascade, not_after timestamptz);
    create function auth.uid() returns uuid language sql as
      $$select current_setting('fixture.uid')::uuid$$;
    create function auth.jwt() returns jsonb language sql as
      $$select jsonb_build_object('session_id', current_setting('fixture.sid'))$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,owner_id text,created_at timestamptz default now(),primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert,update,delete on storage.objects to authenticated;
  `);
  for (const i of [1, 2, 3]) {
    await db.query('insert into auth.users values ($1)', [uid(i)]);
    await db.query('insert into auth.identities values ($1,$2,$3)', [
      identity(i),
      uid(i),
      providers[i - 1] ?? 'email',
    ]);
    await db.query('insert into auth.sessions values ($1,$2,null)', [uid(i + 20), uid(i)]);
  }
  for (const migration of migrations.slice(0, migrationCount)) await db.exec(migration);
  const select = (i) =>
    db.exec(
      `set role authenticated; set fixture.uid='${uid(i)}'; set fixture.sid='${uid(i + 20)}';`,
    );
  const images = new Map();
  function remote(i = 1) {
    return {
      async exchange({ p_device, p_version, p_command, p_updates }) {
        const { rows } = await db.query('select public.yummy_sync($1,$2,$3,$4,$5) as reply', [
          identity(i),
          p_device,
          p_version,
          p_command,
          p_updates,
        ]);
        return rows[0].reply;
      },
      async upload(name, bytes) {
        const path = identity(i) + '/' + name;
        await db.query("insert into storage.objects(bucket_id,name) values ('yummy-photos',$1)", [
          path,
        ]);
        images.set(path, bytes);
      },
      async download(name) {
        const path = identity(i) + '/' + name;
        const { rows } = await db.query('select name from storage.objects where name=$1', [path]);
        assert.equal(rows.length, 1);
        return images.get(path);
      },
    };
  }
  await select(1);
  return { db, select, remote, images };
}
function photos() {
  const files = new Map();
  return {
    has: (k) => files.has(k),
    read: (k) => files.get(k),
    install: (k, v) => files.set(k, v),
  };
}

const batchCodes = ['036000291452', '96385074', '4006381333931'];

async function hydrationDevices(t, size) {
  const { remote, select } = await fixture(t);
  const api = remote();
  const exchange = (shelf) => exchangeOne(shelf, api, photos());
  const empty = start(110);
  const rows = batchCodes.slice(0, size).reduce((rows, code) => saveEntry(rows, lookup([], code)), []);
  const a = await exchange(enqueue(empty, { ...empty, rows }));
  const b = await exchange(start(111));
  return { a, b, api, select, exchange };
}

// Offline entries can receive different automatic suggestions on two devices.
// Use the actual collection/apply path, with only the external HTTP response replaced.
async function hydrate(shelf, lang, subset = shelf.rows) {
  const client = foodClient(async (url) => {
    const code = new URL(url).pathname.split('/').pop().split('.')[0];
    return Response.json({ status: 1, product: { code, product_name: lang + '-' + code, brands: 'Testmarke' } });
  });
  const queued = shelf.rows.map((row) => queueLookup(row, true, true));
  const ids = new Set(subset.map((row) => row.id));
  const consent = { detail: true, shelf: true };
  const subsetQueued = queued.filter((row) => ids.has(row.id));
  const { answers } = await collectShelfLookups(subsetQueued, lang, client, () => true, consent);
  assert.equal(answers.size, subset.length);
  const rows = applyShelfLookups(queued, answers, consent);
  return enqueue({ ...shelf, rows: queued }, { ...shelf, rows });
}

test('A18: a conflict in the middle of a lookup batch preserves both neighbours and a later personal edit', async (t) => {
  const { a, b, exchange } = await hydrationDevices(t, 3);
  const [before, middle, after] = a.rows;
  const local = await hydrate(a, 'de');
  await exchange(await hydrate(b, 'en', [middle]));
  const waiting = await exchange(local);
  assert.deepEqual(waiting.sync.conflict.keys, ['name']);
  const edited = edit(waiting, { ...lookup(waiting.rows, after.code), note: 'Noch im Zug' });
  const chosen = resolve(edited, { name: 1 });
  let done = await exchange(chosen);
  assert.equal(lookup(done.rows, after.code).note, 'Noch im Zug');
  done = await exchange(done);
  assert.deepEqual(done.sync.queue, []);
  const replica = await exchange(start(112));
  assert.equal(lookup(replica.rows, before.code).name, 'de-' + before.code);
  assert.equal(lookup(replica.rows, middle.code).name, 'en-' + middle.code);
  assert.equal(lookup(replica.rows, after.code).name, 'de-' + after.code);
  assert.equal(lookup(replica.rows, after.code).note, 'Noch im Zug');
});

test('A11/A18: replay a skipped Build 12 batch byte-for-byte, then recover its sibling before later edits', async (t) => {
  const { a, b, api, select, exchange } = await hydrationDevices(t, 2);
  const [gone, keep] = a.rows;
  const local = await hydrate(a, 'de');
  const pending = edit(local, {
    ...lookup(local.rows, keep.code), name: 'Meine Korrektur', manual: { name: true },
  });
  // An old client sent its two-change batch and lost the skip receipt.
  const bytes = JSON.stringify(pending.sync.queue[0]);
  const deleted = await exchange(enqueue(b, { ...b, rows: removeEntry(b.rows, gone.id) }));
  const oldRequest = {
    p_command: JSON.parse(bytes), p_device: a.sync.device, p_version: deleted.sync.version, p_updates: {},
  };
  const lost = await api.exchange(oldRequest);
  assert.ok(lost.ack && lost.skipped);
  const restored = await exchange(edit(deleted, { ...lookup([], gone.code), note: 'Neuer Eintrag' }));

  const reopen = (shelf) => setupSync(JSON.parse(JSON.stringify(shelf)), a.sync.account, false, () => uid(119));
  const recovered = await exchange(reopen(pending));
  assert.equal(recovered.sync.skipped, true);
  assert.equal(lookup(recovered.rows, keep.code).name, 'Meine Korrektur');
  await select(2);
  await assert.rejects(exchange(recovered), /invalid session/);
  await select(1);
  await assert.rejects(exchangeOne(recovered, api, photos(), () => false), /cancel/);
  assert.equal((await api.exchange(oldRequest)).version, restored.sync.version);
  assert.equal(JSON.stringify(pending.sync.queue[0]), bytes);

  // The replacement is persisted before transmission. Lose its acknowledgement too.
  await exchange(recovered);
  let done = await exchange(reopen(recovered));
  if (done.sync.queue.length) done = await exchange(done);
  assert.deepEqual(done.sync.queue, []);
  const replica = await exchange(start(112));
  assert.equal(lookup(replica.rows, gone.code).name, undefined);
  assert.equal(lookup(replica.rows, gone.code).note, 'Neuer Eintrag');
  assert.equal(lookup(replica.rows, keep.code).name, 'Meine Korrektur');
  assert.equal(lookup(replica.rows, keep.code).brand, 'Testmarke');
});

test('A10/A11: decisions on two products cannot lift the deletion fence of their third sibling', async (t) => {
  const { a, b, exchange } = await hydrationDevices(t, 3);
  const [first, second, replaced] = a.rows;
  const local = await hydrate(a, 'de');
  const competing = await exchange(await hydrate(b, 'en', [first, second]));
  const deleted = await exchange(enqueue(competing, { ...competing, rows: removeEntry(competing.rows, replaced.id) }));
  await exchange(edit(deleted, { ...lookup([], replaced.code), note: 'Frisch hinzugefügt' }));

  let next = local;
  const decisions = [];
  for (let i = 0; i < 8 && next.sync.queue.length; i++) {
    next = await exchange(next);
    if (next.sync.conflict) {
      const row = next.sync.conflict.left.id;
      decisions.push(row);
      next = resolve(next, { name: Number(row === second.id) });
    }
  }
  assert.deepEqual(next.sync.queue, []);
  assert.deepEqual(decisions, [first.id, second.id]);
  const replica = await exchange(start(112));
  assert.equal(lookup(replica.rows, first.code).name, 'de-' + first.code);
  assert.equal(lookup(replica.rows, second.code).name, 'en-' + second.code);
  assert.equal(lookup(replica.rows, replaced.code).name, undefined);
  assert.equal(lookup(replica.rows, replaced.code).note, 'Frisch hinzugefügt');
});

test('PostgreSQL: two devices, lost receipt, concurrent writes, link, tombstone and private photo', async (t) => {
  const { db, select, remote } = await fixture(t);
  const store = remote();
  const files = photos();
  const code = '036000291452';
  const p = { ...lookup([], code), rating: 3, name: 'Test', ownPhoto: 'pack-a.jpg' };
  files.install(p.ownPhoto, new Uint8Array([255, 216, 255, 217]));
  const pending = edit(start(100), p);
  const lost = await exchangeOne(pending, store, files);
  assert.equal(lost.sync.version, 1);
  const copies = photos();
  // The text shelf commits first; failed media remains independently pending.
  let b = await exchangeOne(start(101), store, copies);
  assert.equal(b.rows[0].name, 'Test');
  b = await exchangeOne(b, {...store, download:async () => { throw Error('interrupted'); }}, copies);
  assert.deepEqual(b.sync.pendingPhotos.own,[p.ownPhoto]);
  b = await exchangeOne(b, store, copies);
  assert.deepEqual(copies.read(p.ownPhoto), files.read(p.ownPhoto));
  b = await exchangeOne(edit(b, { ...b.rows[0], note: 'Mild' }), store, copies);
  const a = await exchangeOne(pending, store, files);
  assert.equal(a.sync.version, 2);
  assert.equal(a.rows.length, 1);
  assert.equal(a.rows[0].note, 'Mild');
  await assert.rejects(
    exchangeOne(edit(start(100), { ...p, rating: 5 }), store, files),
    /reused operation/,
  );

  // The competing device commits between the read and conditional write.
  let race = true;
  const raced = await exchangeOne(
    edit(a, { ...a.rows[0], rating: 4 }),
    {
      async exchange(args) {
        if (race && args.p_updates) {
          race = false;
          b = await exchangeOne(edit(b, { ...b.rows[0], note: 'Neu' }), store, copies);
        }
        return store.exchange(args);
      },
    },
    files,
  );
  assert.equal(raced.rows[0].note, 'Neu');
  assert.equal(raced.rows[0].rating, 4);
  const wait = await exchangeOne(edit(b, { ...b.rows[0], rating: 2 }), store, copies);
  assert.deepEqual(wait.sync.conflict.keys, ['rating']);
  b = await exchangeOne(resolve(wait, { rating: 0 }), store, copies);
  assert.equal(b.rows[0].rating, 2);
  const q = { ...lookup([], '96385074'), rating: 5, name: 'Zwei' };
  b = await exchangeOne(edit(b, q), store, copies);
  const left = lookup(b.rows, code),
    right = lookup(b.rows, q.code);
  const choices = Object.fromEntries(differences(left, right).map((k) => [k, 0]));
  const linked = enqueue(b, { ...b, rows: linkPacks(b.rows, left, right, choices) });
  b = await exchangeOne(linked, store, copies);
  assert.equal(lookup(b.rows, q.code).id, p.id);
  b = await exchangeOne(enqueue(b, { ...b, rows: removeEntry(b.rows, p.id) }), store, copies);
  const stale = await exchangeOne(edit(raced, { ...raced.rows[0], rating: 5 }), store, files);
  assert.deepEqual(stale.rows, []);
  assert.equal(stale.sync.skipped, true);
  const bread = edit(b, { ...withoutBarcode([], 42, b.sync.device), name: 'Brötchen' });
  assert.equal((await exchangeOne(bread, store, copies)).rows[0].name, 'Brötchen');

  await select(2);
  const other = start(100, 2);
  assert.equal(await exchangeOne(other, remote(2), photos()), other);
  await assert.rejects(exchangeOne(other, store, photos()), /invalid session/);
  assert.deepEqual((await db.query('select * from storage.objects')).rows, []);
  await assert.rejects(remote(1).upload('pack-b.jpg', new Uint8Array()), /row-level security/);
  const own = await exchangeOne(
    edit(other, { ...lookup([], code), rating: 1 }),
    remote(2),
    photos(),
  );
  assert.equal(own.rows[0].rating, 1);
  await assert.rejects(db.exec('select * from yummy_private.entries'), /permission denied/);
  await db.exec('set role anon');
  await assert.rejects(exchangeOne(start(101), store, files), /permission denied/);
  await db.exec(
    `reset role; insert into auth.identities values ('${uid(80)}','${uid(1)}','google');`,
  );
  await select(1);
  await assert.rejects(exchangeOne(start(101), store, files), /invalid session/);
  await db.exec(
    `reset role; delete from auth.identities where id='${uid(80)}'; delete from auth.sessions;`,
  );
  await select(1);
  await assert.rejects(exchangeOne(start(101), store, files), /invalid session/);
});

test('PostgreSQL: invalid entries and unowned fields roll back the entire operation', async (t) => {
  const { remote } = await fixture(t);
  const store = remote();
  const device = start(102);
  const p = lookup([], '036000291452');
  for (const fields of [
    { rating: 6 },
    { shared: { name: 'Lisa' } },
    { ownPhoto: 'pack-missing.jpg' },
    { preview: 'https://example.invalid' },
    { aliases: ['0036000291452'] },
    { aliases: ['12345678'] },
  ]) {
    const pending = edit(device, p);
    const command = pending.sync.queue[0];
    const updates = { [p.id]: { ...pending.rows[0], ...fields } };
    await assert.rejects(
      store.exchange({
        p_device: device.sync.device,
        p_version: 0,
        p_command: command,
        p_updates: updates,
      }),
      /invalid|duplicate/,
    );
    assert.equal(await exchangeOne(device, store, photos()), device);
  }
});

test('0.6.0 upgrade: preserve later queued edits across a lost first answer and a restart', async (t) => {
  const { remote } = await fixture(t);
  const local = {
    ...start(104),
    sync: { account: account(1), device: 1, version: 0, sequence: 0, queue: [] },
  };
  const draft = { ...lookup([], '036000291452'), name: 'Mein Glas', manual: { name: true } };
  const first = edit(local, draft);
  const pending = edit(first, { ...first.rows[0], note: 'Später', rating: 5 });
  const upgraded = setupSync(pending, account(1), false, () => uid(104));
  const store = remote();
  const files = photos();
  assert.equal(upgraded.sync.queue[1].id, uid(104) + '-2');
  await exchangeOne(upgraded, store, files);
  const after = await exchangeOne(upgraded, store, files);
  assert.equal(after.rows[0].note, 'Später');
  assert.equal(after.sync.queue.length, 1);
  const reopened = setupSync(JSON.parse(JSON.stringify(after)), account(1), false, () => uid(105));
  const complete = await exchangeOne(reopened, store, files);
  assert.equal(complete.sync.version, 2);
  assert.deepEqual(complete.sync.queue, []);
  assert.deepEqual((await exchangeOne(start(105), store, files)).rows, complete.rows);
});

test('reject incomplete, stale and unrelated replies without consuming the command', async () => {
  const pending = edit(start(100), lookup([], '036000291452'));
  const base = {
    device: uid(100),
    operation: uid(100) + '-1',
    version: 2,
    ack: true,
    skipped: false,
    rows: [],
    deleted: {},
  };
  for (const change of [
    { operation: 'unrelated' },
    { device: uid(101) },
    { version: -1 },
    { rows: undefined },
    { deleted: null },
  ]) {
    const reply = { ...base, ...change };
    await assert.rejects(exchangeOne(pending, { exchange: async () => reply }, photos()));
    assert.equal(pending.sync.queue.length, 1);
  }
  await assert.rejects(
    exchangeOne(pending, { exchange: async () => base }, photos(), () => false),
    /cancel/,
  );
});

test('Simulated Google and GitHub logins bind the first sync and subsequent reads to their own shelf', async (t) => {
  const providers = ['google', 'github'];
  const { db, select } = await fixture(t, providers);
  const auth = supabaseAuth('exampleexample123456', 'sb_publishable_sample', {
    vault: { write() {}, clear() {} },
    pkce: async () => ({ verifier: 'fixture', challenge: 'fixture' }),
    authorize: async (target, redirect) => {
      const provider = new URL(target).searchParams.get('provider');
      return { type: 'success', url: redirect + '?code=' + provider };
    },
    request: async (target, options) => {
      const { pathname } = new URL(target);
      if (pathname === '/auth/v1/token') {
        const { auth_code } = JSON.parse(options.body);
        return Response.json({
          access_token: auth_code,
          refresh_token: 'fixture',
          expires_in: 3600,
        });
      }
      if (pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
      const provider = options.headers.Authorization.slice('Bearer '.length);
      const i = providers.indexOf(provider) + 1;
      assert.ok(i);
      if (pathname === '/auth/v1/user') {
        return Response.json({
          id: uid(i),
          identities: [{ provider, user_id: uid(i), identity_id: identity(i) }],
        });
      }
      assert.equal(pathname, '/rest/v1/rpc/yummy_sync');
      await select(i);
      const { p_identity, p_device, p_version, p_command, p_updates } = JSON.parse(options.body);
      const { rows } = await db.query('select public.yummy_sync($1,$2,$3,$4,$5) as reply', [
        p_identity,
        p_device,
        p_version,
        p_command,
        p_updates,
      ]);
      return Response.json(rows[0].reply);
    },
  });
  const startLogin = async (provider, device) => {
    const { id } = await auth.signIn(provider);
    const shelf = setupSync({ rows: [] }, id, false, () => uid(device));
    return { shelf, channel: auth.remote(id) };
  };
  const code = '036000291452';
  const google = await startLogin('google', 201);
  const saved = edit(google.shelf, { ...lookup([], code), rating: 5 });
  const confirmed = await exchangeOne(saved, google.channel, photos());
  assert.equal(confirmed.sync.queue.length, 0);
  auth.signOut();
  const github = await startLogin('github', 202);
  await assert.rejects(exchangeOne(confirmed, google.channel, photos()), /cancel/);
  const empty = await exchangeOne(github.shelf, github.channel, photos());
  assert.deepEqual(empty.rows, []);
  const other = edit(empty, { ...lookup([], code), rating: 2 });
  assert.equal((await exchangeOne(other, github.channel, photos())).rows[0].rating, 2);
  auth.signOut();
  const tablet = await startLogin('google', 203);
  const restored = await exchangeOne(tablet.shelf, tablet.channel, photos());
  assert.deepEqual(restored.rows, confirmed.rows);
  assert.equal(restored.rows[0].rating, 5);
});

test('A11: a stale deletion needs a decision, missing local photos recover at equal revision', async (t) => {
  const { remote } = await fixture(t);
  const api = remote();
  const files = photos();
  files.install('pack-repair.jpg', new Uint8Array([255, 216, 255, 217]));
  const a = await exchangeOne(
    edit(start(101), {
      ...lookup([], '036000291452'),
      rating: 4,
      ownPhoto: 'pack-repair.jpg',
    }),
    api,
    files,
  );
  const fresh = photos();
  await exchangeOne(a, api, fresh);
  assert.ok(fresh.has('pack-repair.jpg'));
  const b = await exchangeOne(start(102), api, files);
  await exchangeOne(edit(b, { ...b.rows[0], note: 'new' }), api, files);
  const conflict = await exchangeOne(enqueue(a, { ...a, rows: [] }), api, files);
  assert.equal(conflict.sync.conflict.deleting, true);
  assert.throws(() => resolve(conflict, {}));
  const result = await exchangeOne(resolve(conflict, { deletion: 1 }), api, files);
  assert.equal(result.rows[0].note, 'new');
});

function social({ db, select }) {
  return async (i, op = 'read', args = {}) => {
    await select(i);
    const result = await db.query('select public.yummy_social($1,$2,$3) as data', [
      identity(i),
      op,
      args,
    ]);
    return result.rows[0].data;
  };
}

test('A7–A8: one-time invites, directional grants, field revocation and no direct media access', async (t) => {
  const f = await fixture(t);
  const api = social(f);
  for (const i of [1, 2, 3]) await api(i, 'profile', { name: 'User ' + i });
  const first = await api(1, 'invite');
  await assert.rejects(api(1, 'accept', first), /invalid invite/);
  const b = await api(2, 'accept', first);
  await assert.rejects(api(3, 'accept', first), /invalid invite/);
  await api(3, 'accept', await api(1, 'invite'));
  assert.equal(b.incoming.length, 0);
  const a = await api(1);
  const files = photos();
  files.install('pack-a.jpg', new Uint8Array([255, 216, 255, 217]));
  const product = {
    ...lookup([], '036000291452'),
    rating: 5,
    note: 'private',
    description: 'secret',
    ownPhoto: 'pack-a.jpg',
  };
  const saved = await exchangeOne(edit(start(101), product), f.remote(), files);
  const allow = (contact, all, note) =>
    api(1, 'grant', {
      ...contact,
      all,
      revision: 1,
      items: [{ id: product.id, note, photo: note }],
    });
  await allow(a.contacts[0], true, true);
  await assert.rejects(allow(a.contacts[0], true, false), /stale/);
  await allow(a.contacts[1], false, false);
  const more = await exchangeOne(
    edit(saved, { ...withoutBarcode([], 42), name: 'Bread', rating: 4 }),
    f.remote(),
    files,
  );
  await exchangeOne(edit(more, { ...withoutBarcode([], 43), name: 'Unrated' }), f.remote(), files);
  const visible = await api(2);
  assert.equal(visible.incoming.length, 2);
  assert.equal(visible.incoming[0].note, 'private');
  assert.equal(visible.incoming[0].photo, 'pack-a.jpg');
  assert.equal((await api(2, 'read', { etag: visible.etag })).incoming, undefined);
  assert.deepEqual((await f.db.query('select * from storage.objects')).rows, []);
  await assert.rejects(
    f.db.query("select public.yummy_social($1,'read','{}')", [identity(1)]),
    /invalid session/,
  );
  const limited = await api(3);
  assert.equal(limited.incoming.length, 1);
  assert.doesNotMatch(JSON.stringify(limited), /private|secret|pack-a|note|photo/);
  assert.equal((await api(1)).incoming.length, 0);
  const contact = (await api(1)).contacts[0];
  await api(1, 'grant', { ...contact, revision: 3, items: [] });
  const revoked = await api(2, 'read', { etag: visible.etag });
  assert.equal(revoked.incoming.length, 2);
  assert.doesNotMatch(JSON.stringify(revoked.incoming), /private|pack-a/);
  await api(2, 'remove', { peer: identity(1) });
  assert.deepEqual((await api(2)).incoming, []);
  assert.equal((await api(1)).contacts.length, 1);
  const expired = await api(1, 'invite');
  await f.db.exec("reset role; update yummy_private.invites set expires=now()-interval '1 hour'");
  await assert.rejects(api(2, 'accept', expired), /invalid invite/);
});

test('A12: deletion requires a bound ticket, removes both directions and waits for private storage', async (t) => {
  const f = await fixture(t);
  const api = social(f);
  const { db, select, remote } = f;
  const account = async (op, receipt = null, i = 1) =>
    (await db.query('select public.yummy_account($1,$2,$3) as data', [identity(i), op, receipt]))
      .rows[0].data;
  await api(1, 'profile', { name: 'A' });
  await api(2, 'profile', { name: 'B' });
  await api(2, 'accept', await api(1, 'invite'));
  await exchangeOne(
    edit(start(102, 2), { ...lookup([], '036000291452'), rating: 2 }),
    remote(2),
    photos(),
  );
  await select(1);
  const files = photos();
  files.install('pack-1.jpg', new Uint8Array([255, 216, 255, 217]));
  await exchangeOne(
    edit(start(101), { ...lookup([], '036000291452'), rating: 3, ownPhoto: 'pack-1.jpg' }),
    remote(),
    files,
  );
  await remote().upload('pack-old.jpg', new Uint8Array());
  await db.exec("reset role; update storage.objects set created_at=now()-interval '3 days'");
  await select(1);
  const { receipt, objects } = await account('inspect');
  assert.deepEqual(objects, [identity(1) + '/pack-old.jpg']);
  assert.equal((await db.query('delete from storage.objects returning name')).rows.length, 1);
  await assert.rejects(account('close', uid(1)), /confirmation/);
  await assert.rejects(account('close', receipt, 2), /invalid session/);
  assert.equal((await account('close', receipt)).objects.length, 1);
  await assert.rejects(account('finish', receipt), /storage pending/);
  await assert.rejects(api(1, 'profile', { name: 'A' }), /closed/);
  assert.deepEqual((await api(2)).contacts, []);
  await select(1);
  await assert.rejects(remote().upload('pack-new.jpg', new Uint8Array()), /security/);
  assert.equal((await db.query('delete from storage.objects returning name')).rows.length, 1);
  assert.ok((await account('finish', receipt)).erased);
  await assert.rejects(account('inspect'), /invalid session/);
  await db.exec('set role anon');
  assert.ok((await db.query('select public.yummy_erased($1) as done', [receipt])).rows[0].done);
  await select(2);
  assert.equal((await exchangeOne(start(103, 2), remote(2), photos())).rows[0].rating, 2);
});

test('A13: verified import to the actual sync schema, replay, scan and independent GitHub account', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const { prepare, importSnapshot } = await import('../../migration/import.mjs');
  const { fixture: legacy } = await import('../../migration/fixture.mjs');
  const { plan, transfer } = await import('../../migration/transfer.mjs');
  const source = legacy();
  source.users[0].products = source.users[0].products.slice(0, 1);
  source.users[1].products = source.users[1].products.slice(0, 1);
  source.media[0].original = readFileSync(
    new URL('../../public/no_product_image.jpg', import.meta.url),
  );
  source.media = source.media.slice(0, 1);
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  prepare(db);
  importSnapshot(db, source);
  const f = await fixture(t, ['google', 'github']);
  for (const [i, legacy, provider, rating] of [
    [1, 'A', 'google', 5],
    [2, 'B', 'github', 2],
  ]) {
    await f.select(i);
    const batch = plan(db, {
      legacy,
      provider,
      subject: '42',
      account: account(i).replace('email', provider),
      device: uid(150 + i),
    });
    const first = await transfer(batch, f.remote(i));
    const repeated = await transfer(batch, f.remote(i));
    assert.deepEqual(first.rows, repeated.rows);
    assert.equal(lookup(first.rows, '02000000000008').rating, rating);
    assert.equal(!!first.rows[0].ownPhoto, i === 1);
    await assert.rejects(transfer({ ...batch, device: uid(170 + i) }, f.remote(i)), /occupied/);
  }
});

test('0.8.0 upgrade: same pending receipt, photo, lifecycle ticket and contact after identity rotation', async (t) => {
  const f = await fixture(t, ['email', 'github'], 4);
  const api = social(f);
  await api(1, 'profile', { name: 'A' });
  await api(2, 'profile', { name: 'B' });
  await api(2, 'accept', await api(1, 'invite'));
  await f.select(1);
  const files = photos();
  files.install('pack-upgrade.jpg', new Uint8Array([255, 216, 255, 217]));
  const pending = edit(start(104), { ...lookup([], '036000291452'),
    name: 'Altbestand', rating: 5, ownPhoto: 'pack-upgrade.jpg' });
  const first = await exchangeOne(pending, f.remote(), files);
  const ticket = async () => (await f.db.query(
    "select public.yummy_account($1,'inspect',null) as a", [identity(1)])).rows[0].a.receipt;
  const before = await ticket();
  await f.db.exec('reset role');
  for (const migration of migrations.slice(4)) await f.db.exec(migration);
  // Only the provider row rotates. The verified Supabase user does not change.
  await f.db.query('delete from auth.identities where id=$1', [identity(1)]);
  await f.db.query("insert into auth.identities values ($1,$2,'google')", [uid(80), uid(1)]);
  await f.select(1);
  const restored = await exchangeOne(pending, f.remote(), files);
  assert.equal(restored.sync.version, first.sync.version);
  assert.equal(restored.sync.device, pending.sync.device);
  assert.deepEqual(restored.sync.queue, []);
  assert.equal(restored.rows[0].name, 'Altbestand');
  assert.equal(restored.rows[0].ownPhoto, 'pack-upgrade.jpg');
  assert.deepEqual(await f.remote().download('pack-upgrade.jpg'), files.read('pack-upgrade.jpg'));
  assert.equal(await ticket(), before);
  assert.equal((await api(1)).contacts.length, 1);
  await f.select(2);
  await assert.rejects(exchangeOne(pending, f.remote(1), files), /invalid session/);
});


test('0.8.0 cutover refuses two existing shelves for one Supabase user without moving either', async (t) => {
  const f = await fixture(t, ['email', 'github'], 4);
  for (const i of [1, 2]) {
    await f.select(i);
    const local = edit(start(100+i, i), { ...lookup([], '036000291452'), rating: i });
    await exchangeOne(local, f.remote(i), photos());
  }
  await f.db.exec('reset role');
  await f.db.query('update auth.identities set user_id=$1 where id=$2', [uid(1),identity(2)]);
  const preflight = readFileSync(new URL('../../supabase/checks/shelf_owner_preflight.sql', import.meta.url), 'utf8');
  assert.deepEqual((await f.db.query(preflight)).rows.map(r=>r.shelf), [identity(1),identity(2)]);
  await assert.rejects(f.db.exec(migrations[4]), /ambiguous shelf ownership/);
  await f.db.query('update auth.identities set user_id=$1 where id=$2', [uid(2),identity(2)]);
  for (const i of [1, 2]) {
    await f.select(i);
    assert.equal((await exchangeOne(start(120+i, i), f.remote(i), photos())).rows[0].rating,i);
  }
});

test('A15: RPC allocates a stable shelf and opens it only for verified methods of its live user', async (t) => {
  const { db,select } = await fixture(t);
  const scope = async () => (await db.query('select public.yummy_shelf_context() as a')).rows[0].a;
  const first = await scope();
  assert.equal(first.subject, uid(1));
  assert.equal(first.local_identity, identity(1));
  assert.equal(first.local_provider, 'email');
  assert.notEqual(first.shelf, identity(1));
  assert.deepEqual(first.methods,['email']);
  assert.deepEqual(await scope(), first);
  await select(2);
  assert.notEqual((await scope()).shelf, first.shelf);
  await db.exec('reset role');
  await db.query("insert into auth.identities(id,user_id,provider) values ($1,$2,'google')",[uid(80),uid(1)]);
  await select(1);
  await assert.rejects(scope(), /invalid session/);
  await db.exec('reset role; update yummy_private.shelf_policy set allow_linked=true');
  await select(1);
  assert.deepEqual(await scope(), {...first,methods:['email','google']});
  assert.equal((await db.query('select public.yummy_sync($1,$2,0,null,null) as a',
    [first.shelf,uid(108)])).rows[0].a.identity, first.shelf);
  await db.exec("reset role; update auth.identities set identity_data='{}' where provider='google'");
  await select(1);
  await assert.rejects(scope(), /invalid session/);
  await db.exec("reset role; delete from auth.identities where provider='google'; delete from auth.sessions");
  await select(1);
  await assert.rejects(scope(), /invalid session/);
});

test('A15: contacts open on a fresh stable shelf, not its provider namespace', async t => {
  const session = await openShelfSession(await fixture(t), 1);
  assert.notEqual(session.account.shelf, identity(1));
  assert.equal(session.data.sync.account, account(1));
  const next = await refreshSharing(session.data, session.remote, () => true);
  assert.deepEqual(next.sync.social.contacts, []);
});

test('A15: a fresh shelf grants and revokes a review to a migrated shelf without changing its namespace or receipt', async t => {
  const f = await fixture(t, ['email', 'email'], 4);
  const old = await openShelfSession(f, 2, { stable: false });
  const inspected = await inspect(old.data, old.remote, () => true);
  const pending = edit(inspected, { ...lookup([], '96385074'), rating: 2 });
  const sent = await exchangeOne(pending, old.remote, photos()); // the old device lost the answer
  const originalCommand = JSON.stringify(pending.sync.queue[0]);
  await f.db.exec('reset role');
  for (const migration of migrations.slice(4)) await f.db.exec(migration);

  const owner = await openShelfSession(f, 1);
  const peer = await openShelfSession(f, 2, { prior: pending });
  assert.notEqual(owner.account.shelf, identity(1));
  assert.equal(peer.account.shelf, identity(2));
  assert.deepEqual(peer.store.names, old.store.names);
  assert.equal(owner.store.names.directory, 'photos-' + account(1));
  assert.equal(JSON.stringify(peer.data.sync.queue[0]), originalCommand);
  peer.data = await exchangeOne(peer.data, peer.remote, photos());
  assert.equal(peer.data.sync.version, sent.sync.version);
  assert.deepEqual(peer.data.sync.queue, []);
  assert.equal((await inspect(peer.data, peer.remote, () => true)).sync.ticket, inspected.sync.ticket);

  async function contact(session, op, args) {
    const reply = await session.remote.social(op, args);
    session.data = installSocial(session.data, reply); // same boundary as Contacts
    return reply;
  }
  await contact(owner, 'profile', { name: 'Owner' });
  await contact(peer, 'profile', { name: 'Peer' });
  const { token } = await contact(owner, 'invite');
  await contact(peer, 'accept', { token });
  owner.data = await refreshSharing(owner.data, owner.remote, () => true);
  const product = { ...lookup([], '036000291452'), rating: 5, note: 'Only by permission' };
  owner.data = await exchangeOne(edit(owner.data, product), owner.remote, photos());
  assert.deepEqual(owner.data.sync.social.contacts.map(c => c.peer), [peer.account.shelf]);
  const grant = (sender, items) => contact(sender, 'grant', {
    ...sender.data.sync.social.contacts[0], all: false, revision: sender.data.sync.version, items,
  });
  await grant(owner, [{ id: product.id, note: true, photo: false }]);
  peer.data = await refreshSharing(peer.data, peer.remote, () => true);
  const [shared] = peer.data.sync.social.incoming;
  assert.equal(shared.owner, owner.account.shelf);
  assert.equal(shared.note, 'Only by permission');
  assert.deepEqual(owner.data.sync.social.incoming, []);

  // A real response for a different logged-in user cannot replace this view.
  const foreign = await owner.remote.social('read');
  assert.throws(() => installSocial(peer.data, foreign), /identity/);
  assert.throws(() => installSocial(owner.data, { ...foreign, identity: identity(1) }), /identity/);

  await grant(owner, []);
  peer.data = await refreshSharing(peer.data, peer.remote, () => true);
  assert.deepEqual(peer.data.sync.social.incoming, []);
  assert.equal(peer.data.rows[0].rating, 2);

  // The fresh shelf also consumes inbound grants and removals (not just its own writes).
  await grant(peer, [{ id: peer.data.rows[0].id, note: false, photo: false }]);
  owner.data = await refreshSharing(owner.data, owner.remote, () => true);
  assert.deepEqual(owner.data.sync.social.incoming.map(p => p.rating), [2]);
  await grant(peer, []);
  owner.data = await refreshSharing(owner.data, owner.remote, () => true);
  assert.deepEqual(owner.data.sync.social.incoming, []);
});

test('A15: an export after a cold legacy login uses the shelf confirmed during this session', async t => {
  const f = await fixture(t);
  const old = start(151);
  const id = account(1);
  // A 0.8 client saved its refresh token locally but never synced a remote entry.
  const auth = shelfClient(f, 1, true, { id, refresh: 'fixture' });
  const session = accountSessions(auth, {
    selected: () => id,
    open: () => ({ load: () => old, persist() {} }),
  }).restore();
  assert.equal(session.account.shelf, undefined);
  const online = await inspect(session.data, session.remote, () => true);
  const proof = session.remote.currentAccount();
  assert.notEqual(proof.shelf, identity(1));
  const bound = rememberMethods(online, proof); // same durable write as CloudSync
  assert.equal(backup(bound, session.account, false).account.shelf, proof.shelf);
  assert.throws(() => backup(bound, { ...session.account, id: account(2) }, false), /identity/);
  assert.throws(() => backup(bound, { ...proof, shelf: identity(1) }, false), /identity/);
});

test('A15: erasing a fresh shelf uses its stable Storage prefix and leaves the other owner’s same-name photo intact', async t => {
  const f = await fixture(t);
  const a = await openShelfSession(f, 1), b = await openShelfSession(f, 2);
  const name = 'pack-scope.jpg';
  for (const [session, tag] of [[a, 1], [b, 2]]) {
    session.data = await inspect(session.data, session.remote, () => true);
    await session.remote.upload(name, Uint8Array.of(255, 216, tag, 255, 217));
  }
  assert.notEqual(a.data.sync.ticket, b.data.sync.ticket);
  await assert.rejects(a.remote.removeFiles([identity(1) + '/' + name]), /photo/);
  await assert.rejects(a.remote.removeFiles([b.account.shelf + '/' + name]), /photo/);
  await assert.rejects(erase(a.remote, b.data.sync.ticket), /confirmation/);
  assert.deepEqual(await a.remote.download(name), Uint8Array.of(255, 216, 1, 255, 217));
  await erase(a.remote, a.data.sync.ticket);
  assert.equal(await a.remote.erased(a.data.sync.ticket), true);
  assert.equal(await b.remote.erased(b.data.sync.ticket), false);
  assert.deepEqual(await b.remote.download(name), Uint8Array.of(255, 216, 2, 255, 217));
});

for (const [firstMethod, secondMethod] of [
  ['email','google'], ['google','email'], ['google','github'], ['github','google'],
]) {
  test('A15: ' + firstMethod + ' → ' + secondMethod + ' opens the same saved rating on a new device', async (t) => {
    const f = await fixture(t,[firstMethod,'email']);
    const { db } = f;
    const source=shelfClient(f, 1);
    const first=await source.signIn(firstMethod,'a@example.invalid','123456');
    const original=setupSync({rows:[]},first.id,false,()=>uid(150));
    const pending=edit(original,{...lookup([], '036000291452'),rating:4,name:'Mein Regal'});
    const stored=await exchangeOne(pending,source.remote(first.id),photos());
    assert.equal(stored.sync.queue.length,0);
    // Simulated provider callback, never a real login/link or an email match in the app.
    await db.exec('reset role; update yummy_private.shelf_policy set allow_linked=true');
    await db.query('insert into auth.identities(id,user_id,provider) values ($1,$2,$3)',[uid(84),uid(1),secondMethod]);
    const target=shelfClient(f, 1);
    const second=await target.signIn(secondMethod,'a@example.invalid','123456');
    assert.equal(second.shelf,first.shelf);
    assert.equal(second.id,first.id);
    assert.deepEqual(second.methods,[firstMethod,secondMethod].sort());
    const reopened=await exchangeOne(setupSync({rows:[]},second.id,false,()=>uid(151)),
      target.remote(second.id),photos());
    assert.equal(reopened.rows[0].rating,4);
    assert.equal(reopened.rows[0].name,'Mein Regal');
  });
}

test('A16 preflight only observes an existing shelf; it cannot provision, link, unlink or read another session', async (t) => {
  const {db,select,remote}=await fixture(t);
  const observe=async()=> (await db.query('select public.yummy_access_status() as status')).rows[0].status;
  assert.equal(await observe(),null);
  await remote().exchange({p_device:uid(171),p_version:0,p_command:null,p_updates:null});
  const first=await observe();
  assert.deepEqual(first,{subject:uid(1),shelf:identity(1),methods:['email']});
  await select(2);
  assert.equal(await observe(),null);
  await db.exec('set role anon');
  await assert.rejects(observe(),/permission denied/);
  await db.exec('reset role; delete from auth.sessions');
  await select(1);
  assert.equal(await observe(),null);
});

test('A17: two independently bound synthetic shelves can preview conflicts and cancel without changing rights', async (t) => {
  const {db,select,remote}=await fixture(t);
  const {previewShelves}=await import('../scripts/shelf-preview.mjs');
  const local=[];
  for (const i of [1,2]) {
    await select(i);
    const files=photos();
    // Same filename in two private namespaces, different bytes.
    files.install('pack-sample.jpg',new Uint8Array([255,216, i, 255,217]));
    const shared={...lookup([], '036000291452'),rating:i===1?4:2,name:'Kakao',ownPhoto:'pack-sample.jpg'};
    local[i]=await exchangeOne(edit(start(181+i,i),shared),remote(i),files);
    local[i]=await exchangeOne(edit(local[i],{...withoutBarcode([],i),name:'Brot'}),remote(i),files);
    local[i].files=files;
  }
  const api=social({db,select});
  await api(1,'profile',{name:'A'}); await api(2,'profile',{name:'B'});
  await api(2,'accept',await api(1,'invite'));
  const contact=(await api(1)).contacts[0];
  await api(1,'grant',{...contact,all:true,revision:local[1].sync.version,
    items:[{id:lookup(local[1].rows,'036000291452').id,note:true,photo:true}]});
  for (const i of [1,2]) local[i].sync.social=await api(i);
  const sources=[1,2].map(i=>({
    async observe(){
      await select(i);
      const {rows}=await db.query('select public.yummy_access_status() as a');
      const head=await remote(i).exchange({p_device:uid(210+i),p_version:0,p_command:null,p_updates:null});
      return {...rows[0].a,revision:head.version,deviceIds:[local[i].sync.device],etag:(await api(i)).etag};
    },
    async capture(){
      const snap=backup(local[i],{id:account(i),provider:'email',shelf:identity(i)},false);
      return { snapshot:snap,photos:local[i].files,revision:local[i].sync.version,
        devices:[{id:local[i].sync.device,revision:local[i].sync.version,pending:0,conflict:false}] };
    },
  }));
  const before=local.map(s=>s && JSON.stringify(s.rows));
  const result=await previewShelves(...sources);
  assert.deepEqual(result.sides.map(s=>[s.products,s.photos,s.contacts]),[[2,1,1],[2,1,1]]);
  assert.deepEqual(result.overlaps.map(s=>s.fields),[['rating','ownPhoto']]);
  assert.deepEqual(result.only.map(a=>a.length),[1,1]); // identical names do not prove a match
  assert.equal(result.canApply,false);
  assert.equal(result.grantsToApply,0);
  assert.equal(result.sides[0].allGrants,1);
  assert.deepEqual((await api(1)).contacts,local[1].sync.social.contacts);
  const {rehearseShelfCopy}=await import('../scripts/shelf-preview.mjs');
  const decision={evidence:result.evidence,target:'left',privateCopy:true,
    choices:{[result.overlaps[0].key]:{rating:'left',ownPhoto:'right'}}};
  await assert.rejects(rehearseShelfCopy(...sources,{...decision,choices:{}}),/choice/);
  await assert.rejects(rehearseShelfCopy(...sources,{...decision,evidence:'stale'}),/stale/);
  await assert.rejects(rehearseShelfCopy(...sources,decision,AbortSignal.abort()),/abort/i);
  const draft=await rehearseShelfCopy(...sources,decision);
  assert.equal(draft.rows.length,3);
  assert.deepEqual(draft.contacts,[]);
  const merged=draft.rows.find(p=>p.name==='Kakao');
  assert.equal(merged.rating,4);
  assert.deepEqual(draft.photos.get(merged.ownPhoto),local[2].files.read('pack-sample.jpg'));
  assert.deepEqual(await rehearseShelfCopy(...sources,decision),draft);
  assert.deepEqual(local.map(s=>s && JSON.stringify(s.rows)),before);
  await assert.rejects(previewShelves(sources[0],sources[0]),/two different/);
  const off={...sources[1],capture:async()=>({...await sources[1].capture(),devices:[]})};
  await assert.rejects(previewShelves(sources[0],off),/device/);
  const missing={...sources[1],capture:async()=>({...await sources[1].capture(),photos:{read:()=>null}})};
  await assert.rejects(previewShelves(sources[0],missing),/photo/);
  let observations=0;
  const changed={...sources[1],observe:async()=>({...await sources[1].observe(),etag:String(++observations)})};
  await assert.rejects(previewShelves(sources[0],changed),/changed/);
});

test('A18: a confirmed image miss resets old failures through a receipt without replacing another device’s text deadline', async t => {
  const { remote } = await fixture(t);
  const api = remote(), files = photos();
  const exchange = state => exchangeOne(state, api, files);
  const code = '036000291452', now = Date.now(), old = now - 10 * 86400000;
  const p = { ...lookup([],code), off:{status:'partial',until:old,imageUntil:old,imageFailures:6} };
  const owner = await exchange(edit(start(201),p));
  const other = await exchange(start(202));
  const consent = { shelf:true, detail:false };
  const collect = async (data,client) => {
    const { answers } = await collectShelfLookups(data.rows,'de',client,() => true,consent);
    assert.equal(answers.size,1);
    return enqueue(data, { ...data, rows:applyShelfLookups(data.rows,answers,consent) });
  };
  // Rehearse an older successful metadata response: no public thumbnail exists.
  const miss = foodClient(async () => Response.json({status:1,product:{code}}), () => old);
  const local = await collect(owner,miss);
  const textUntil = now + 86400000;
  await exchange(edit(other,{ ...other.rows[0],off:{ ...other.rows[0].off,until:textUntil } }));
  const committed = await exchange(local);
  assert.deepEqual(committed.sync.queue,[]);
  const fresh = await exchange(start(203));
  assert.equal(fresh.rows[0].off.until,textUntil);
  // The missing-image TTL has now expired. A new transient failure must start
  // at one minute, not inherit the six-hour backoff from the historic entry.
  const unavailable = foodClient(async url => url.startsWith('https://images.') ?
    new Response(null,{status:503}) : Response.json({status:1,product:{code,
      image_front_small_url:'https://images.openfoodfacts.org/images/products/036000291452/front_de.1.200.jpg'}}),
  () => now);
  const retry = await exchange(await collect(fresh,unavailable));
  assert.equal(retry.rows[0].off.imageUntil,now + 60000);
  assert.equal(retry.rows[0].off.imageFailures,1);
  assert.equal(retry.rows[0].off.until,textUntil);
});
