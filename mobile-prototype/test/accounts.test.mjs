import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountSessions, demoAuth, demoIdentity, storageNames, providers } from '../accounts.mjs';
import { openCollection } from '../offline.mjs';
import { redirect, supabaseAuth } from '../supabase.mjs';

test('A1: same email and subject never collapse two providers into one local or legacy account', () => {
  const hint = { email: 'same@example.invalid', subject: '42' };
  const a = demoIdentity({ ...hint, provider: 'google' });
  const b = demoIdentity({ ...hint, provider: 'github' });
  assert.notEqual(a.id, b.id);
  assert.throws(() => demoIdentity({ ...hint, provider: 'apple' }), /identity/);
  const old = storageNames(a.id);
  assert.equal(old.database, 'yummy-prototype.sqlite');
  assert.equal(old.directory, 'product-photos');
  assert.equal(old.choice, 'off-enabled');
  for (const field of ['database', 'directory', 'choice', 'web'])
    assert.notEqual(old[field], storageNames(b.id)[field]);
  assert.throws(() => storageNames('../demo-mia'));
});

test('A1: SQLite restart restores only selected rows, photo references, language and sort', async (t) => {
  const path = mkdtempSync(join(tmpdir(), 'yummy-sessions-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  let selected = null;
  const device = {
    select(id) {
      selected = id;
    },
    selected: () => selected,
    open({ database }) {
      const db = new DatabaseSync(join(path, database));
      return {
        ...openCollection({
          execSync: (sql) => db.exec(sql),
          runSync: (sql, ...args) => db.prepare(sql).run(...args),
          getAllSync: (sql) => db.prepare(sql).all(),
        }),
        close: () => db.close(),
      };
    },
  };
  const start = () => accountSessions(demoAuth, device);
  assert.equal(start().restore(), null);
  const google = await demoAuth.signIn('google');
  const first = start().activate(google, 'de');
  first.store.persist({
    lang: 'en',
    sort: 'stars',
    rows: [{ ...first.data.rows[0], note: 'Nur bei Mia', ownPhoto: 'pack-test.jpg' }],
  });
  first.store.close();
  start().signOut();
  assert.equal(start().restore(), null);
  const second = start().activate(await demoAuth.signIn('github'), 'de');
  second.store.close();
  const active = start().restore();
  assert.equal(active.data.lang, 'de');
  assert.equal(active.data.sort, 'latest');
  assert.equal(active.data.rows[0].rating, 2);
  assert.equal(active.data.rows[0].ownPhoto, undefined);
  assert.equal(active.data.rows[0].note, '');
  active.store.close();
  start().signOut();
  const back = start().activate(google, 'de');
  assert.equal(back.data.rows[0].note, 'Nur bei Mia');
  assert.equal(back.data.rows[0].ownPhoto, 'pack-test.jpg');
  assert.equal(back.data.lang, 'en');
  assert.equal(back.data.sort, 'stars');
  back.store.close();
});

test('unknown pointers, missing shelves and failed saves do not grant offline access', async () => {
  let selected = 'unknown';
  let closed = 0;
  const sessions = accountSessions(demoAuth, {
    selected: () => selected,
    select: (id) => (selected = id),
    open: () => ({
      load: () => null,
      persist: () => {
        throw Error('full');
      },
      close: () => closed++,
    }),
  });
  assert.equal(sessions.restore(), null);
  selected = 'demo-mia';
  assert.throws(() => sessions.restore(), /missing/);
  sessions.signOut();
  const proof = await demoAuth.signIn('apple');
  assert.throws(() => sessions.activate(proof, 'de'), /full/);
  assert.equal(closed, 2);
  assert.equal(sessions.restore(), null);
});

const project = 'exampleexample123456';
const key = 'sb_publishable_sample';
const userId = '00000000-0000-4000-8000-000000000001';
const identityId = '00000000-0000-4000-8000-000000000002';

function simulated(provider, { url = redirect + '?code=single', identities, status = 200 } = {}) {
  const requests = [];
  const auth = supabaseAuth(project, key, {
    pkce: async () => ({ verifier: 'verifier', challenge: 'challenge' }),
    authorize: async (target, callback) => {
      assert.equal(callback, redirect);
      const params = new URL(target).searchParams;
      assert.equal(params.get('provider'), provider);
      assert.equal(params.get('redirect_to'), redirect);
      assert.equal(params.get('code_challenge'), 'challenge');
      assert.equal(params.get('code_challenge_method'), 's256');
      return { type: 'success', url };
    },
    request: async (url, options) => {
      const path = new URL(url).pathname.split('/').at(-1);
      requests.push(path);
      assert.equal(options.headers.apikey, key);
      assert.equal(options.redirect, 'error');
      if (path === 'otp') return Response.json({});
      if (path === 'token')
        assert.deepEqual(JSON.parse(options.body), {
          auth_code: 'single',
          code_verifier: 'verifier',
        });
      if (path === 'verify')
        assert.deepEqual(JSON.parse(options.body), {
          email: 'same@example.invalid',
          token: '654321',
          type: 'email',
        });
      if (path === 'user' || path === 'logout') {
        assert.equal(options.headers.Authorization, 'Bearer synthetic');
        return Response.json({
          id: userId,
          identities: identities ?? [{ provider, identity_id: identityId, user_id: userId }],
        });
      }
      return Response.json({ access_token: 'synthetic' }, { status });
    },
  });
  return { auth, requests };
}

for (const provider of providers) {
  test(
    'native adapter with simulated ' +
      provider +
      ' session checks the server identity and discards tokens',
    async () => {
      const { auth, requests } = simulated(provider);
      if (provider === 'email') await auth.sendCode('same@example.invalid');
      const account = await auth.signIn(provider, 'same@example.invalid', '654321');
      assert.deepEqual(
        requests,
        provider === 'email' ? ['otp', 'verify', 'user', 'logout'] : ['token', 'user', 'logout'],
      );
      assert.deepEqual(account, {
        provider,
        id: 'pilot-' + project + '-' + provider + '-' + identityId,
      });
      assert.deepEqual(auth.restore(account.id), account);
      assert.equal(auth.restore('demo-mia'), null);
      assert.equal(demoAuth.restore(account.id), undefined);
      assert.equal(auth.restore(account.id.replace(project, 'anotherproject123456')), null);
    },
  );
}

test('wrong provider, automatic linking or no identity never opens a collection', async () => {
  const a = { provider: 'google', identity_id: identityId, user_id: userId };
  const b = { ...a, provider: 'github' };
  for (const identities of [[], [a, b], [b], [{ ...a, user_id: 'other' }]]) {
    const { auth, requests } = simulated('google', { identities });
    await assert.rejects(auth.signIn('google'), /identity/);
    assert.equal(requests.at(-1), 'logout');
  }
});

test('wrong callback, duplicate code, rejected OTP and partial configuration fail closed', async () => {
  for (const url of [
    'other://auth/callback?code=x',
    redirect + '?code=x&code=y',
    redirect + '?error=denied',
  ]) {
    const { auth, requests } = simulated('github', { url });
    await assert.rejects(auth.signIn('github'), /auth/);
    assert.deepEqual(requests, []);
  }
  await assert.rejects(
    simulated('email', { status: 403 }).auth.signIn('email', 'same@example.invalid', '654321'),
    /code/,
  );
  const auth = supabaseAuth(project, undefined, {});
  assert.equal(auth.demo, false);
  await assert.rejects(auth.signIn('apple'), /config/);
});
