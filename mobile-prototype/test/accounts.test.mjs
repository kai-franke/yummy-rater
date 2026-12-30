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
  for (const field of ['database', 'directory', 'choice', 'shelfChoice', 'web'])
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

function simulated(
  provider,
  { url = redirect + '?code=single', identities, status = 200, proof = {}, now = Date.now } = {},
) {
  const requests = [];
  let saved;
  const vault = { read: () => saved, write: (v) => (saved = v), clear: () => (saved = null) };
  const auth = supabaseAuth(project, key, {
    vault,
    now,
    emailProof: {
      read: () => proof.value,
      write: (v) => {
        proof.value = v;
      },
      clear: () => {
        proof.value = null;
      },
    },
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
      if (path === 'otp') {
        assert.equal(new URL(url).searchParams.get('redirect_to'), redirect);
        assert.deepEqual(JSON.parse(options.body), {
          email: 'same@example.invalid',
          create_user: true,
          code_challenge: 'challenge',
          code_challenge_method: 's256',
        });
        return Response.json({}, { status });
      }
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
      return Response.json(
        { access_token: 'synthetic', refresh_token: 'rotation', expires_in: 3600 },
        { status },
      );
    },
  });
  return { auth, requests, vault };
}

for (const provider of providers) {
  test(
    'native adapter with simulated ' +
      provider +
      ' session binds only the refresh token to the verified account',
    async () => {
      const { auth, requests, vault } = simulated(provider);
      if (provider === 'email') await auth.sendCode('same@example.invalid');
      const account = await auth.signIn(provider, 'same@example.invalid', '654321');
      assert.deepEqual(
        requests,
        provider === 'email' ? ['otp', 'verify', 'user'] : ['token', 'user'],
      );
      assert.deepEqual(account, {
        provider,
        id: 'pilot-' + project + '-' + provider + '-' + identityId,
      });
      assert.deepEqual(vault.read(), { id: account.id, refresh: 'rotation' });
      auth.signOut();
      assert.equal(vault.read(), null);
      assert.equal(requests.at(-1), 'logout');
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

function restoredAuth(handler) {
  const id = 'pilot-' + project + '-email-' + identityId;
  let saved = { id, refresh: 'previous' };
  const vault = { read: () => saved, write: (v) => (saved = v), clear: () => (saved = null) };
  const calls = [];
  let time = 0;
  const auth = supabaseAuth(project, key, {
    vault,
    now: () => time,
    request: async (url, options) => {
      const path = new URL(url).pathname;
      calls.push(path);
      const response = await handler?.(path, options);
      if (response) return response;
      if (path.endsWith('/token'))
        return Response.json({
          access_token: 'access',
          refresh_token: 'rotated',
          expires_in: 60,
        });
      assert.equal(options.headers.Authorization, 'Bearer access');
      if (path.endsWith('/user'))
        return Response.json({
          id: userId,
          identities: [{ provider: 'email', identity_id: identityId, user_id: userId }],
        });
      if (path.endsWith('/yummy_sync')) {
        assert.equal(JSON.parse(options.body).p_identity, identityId);
        return Response.json({ identity: identityId, version: 0 });
      }
      return Response.json({});
    },
  });
  return { id, auth, calls, vault, remote: auth.remote(id), expire: () => (time += 60000) };
}

test('offline reopen defers refresh, concurrent RPCs rotate once and expiry uses the new token', async () => {
  const tokens = [];
  const { auth, id, remote, calls, vault, expire } = restoredAuth((path, options) => {
    if (path.endsWith('/token')) tokens.push(JSON.parse(options.body).refresh_token);
  });
  assert.equal(auth.restore(id).id, id);
  assert.deepEqual(calls, []);
  await Promise.all([remote.exchange({}), remote.exchange({})]);
  assert.deepEqual(tokens, ['previous']);
  assert.deepEqual(vault.read(), { id, refresh: 'rotated' });
  expire();
  await remote.exchange({});
  assert.deepEqual(tokens, ['previous', 'rotated']);
  auth.signOut();
  await assert.rejects(remote.exchange({}), /cancel/);
  assert.equal(vault.read(), null);
});

test('a late refresh cannot reinstate a signed-out session', async () => {
  const gate = Promise.withResolvers();
  const { auth, remote, vault, calls } = restoredAuth(
    (path) => path.endsWith('/token') && gate.promise,
  );
  const pending = remote.exchange({});
  auth.signOut();
  gate.resolve();
  await assert.rejects(pending, /cancel/);
  assert.equal(vault.read(), null);
  assert.equal(calls.includes('/rest/v1/rpc/yummy_sync'), false);
});

test('expired refresh and changed identities pause sync, temporary outages keep the session', async () => {
  for (const [route, result] of [
    ['/token', new Response(null, { status: 400 })],
    [
      '/user',
      Response.json({
        id: userId,
        identities: [{ provider: 'email', identity_id: userId, user_id: userId }],
      }),
    ],
  ]) {
    const { remote, vault, calls } = restoredAuth((path) => path.endsWith(route) && result);
    await assert.rejects(remote.exchange({}), /reauth/);
    assert.equal(vault.read(), null);
    assert.equal(calls.includes('/rest/v1/rpc/yummy_sync'), false);
  }
  const offline = restoredAuth(() => new Response(null, { status: 503 }));
  await assert.rejects(offline.remote.exchange({}), /unavailable/);
  assert.equal(offline.vault.read().refresh, 'previous');
  const wrong = restoredAuth(
    (path) => path.endsWith('/yummy_sync') && Response.json({ identity: userId }),
  );
  await assert.rejects(wrong.remote.exchange({}), /identity/);
});

test('photo transport scopes paths and verifies the bytes on an interrupted upload', async () => {
  const bytes = new Uint8Array([255, 216, 255, 217]);
  const { remote } = restoredAuth((path, options) => {
    if (!path.startsWith('/storage/')) return;
    assert.ok(path.endsWith('/yummy-photos/' + identityId + '/pack-test.jpg'));
    if (options.method === 'POST') return new Response(null, { status: 409 });
    assert.ok(path.includes('/object/authenticated/'));
    return new Response(bytes);
  });
  await remote.upload('pack-test.jpg', bytes);
  await assert.rejects(remote.upload('pack-test.jpg', new Uint8Array([1, 2])), /photo/);
  assert.throws(() => remote.download('../pack-test.jpg'), /photo/);
});

test('Email link after cold start consumes the proof once and verifies the returned identity', async () => {
  const proof = {};
  await simulated('email', { proof }).auth.sendCode('same@example.invalid');
  const { auth, requests, vault } = simulated('email', { proof });
  const url = redirect + '?code=single';
  assert.equal(await auth.openEmail('other://auth/callback?code=single'), null);
  const account = await auth.openEmail(url);
  assert.equal(account.provider, 'email');
  assert.equal(vault.read().id, account.id);
  assert.equal(proof.value, null);
  assert.equal(await auth.openEmail(url), null);
  assert.deepEqual(requests, ['token', 'user']);
});

test('Email links cannot open a shelf after cancellation, expiry or an error callback', async () => {
  let time = 0;
  const { auth, requests, vault } = simulated('email', { now: () => time });
  const url = redirect + '?code=single';
  await auth.sendCode('same@example.invalid');
  await assert.rejects(auth.openEmail(redirect + '#error=access_denied'), /link/);
  await assert.rejects(auth.openEmail(url + '&code=other'), /link/);
  auth.cancelEmail();
  assert.equal(await auth.openEmail(url), null);
  await auth.sendCode('same@example.invalid');
  time += 3600001;
  await assert.rejects(auth.openEmail(url), /link/);
  assert.deepEqual(requests, ['otp', 'otp']);
  assert.ok(!vault.read());
});

test('Email rate limit never creates a pending link', async () => {
  const { auth } = simulated('email', { status: 429 });
  await assert.rejects(auth.sendCode('same@example.invalid'), /limit/);
  assert.equal(await auth.openEmail(redirect + '?code=single'), null);
});

test('A7–A12: REST binds grants to the current identity and a revoked image never refreshes the session', async () => {
  const { remote, calls } = restoredAuth((path, options) => {
    if (path.endsWith('/yummy_social')) {
      assert.equal(JSON.parse(options.body).who, identityId);
      return Response.json({ contacts: [] });
    }
    if (path.endsWith('shared-photo')) return new Response(null, { status: 403 });
    if (path.endsWith('yummy-photos')) {
      assert.equal(options.method, 'DELETE');
      assert.deepEqual(JSON.parse(options.body).prefixes, [identityId + '/pack-test.jpg']);
      return Response.json([]);
    }
  });
  await remote.social('read');
  await assert.rejects(remote.sharedPhoto(userId, 'pack-test.jpg'), /revoked/);
  assert.throws(() => remote.removeFiles([userId + '/pack-test.jpg']));
  assert.throws(() => remote.removeFiles([identityId + '/../pack-test.jpg']));
  await remote.removeFiles([identityId + '/pack-test.jpg']);
  assert.equal(calls.filter((p) => p.endsWith('/token')).length, 1);
});

test('A15: an upgraded client opens the original SQLite/photo namespace via a second login and uses the server shelf for transport', async () => {
  const alt = '00000000-0000-4000-8000-000000000033';
  const shelf = '00000000-0000-4000-8000-000000000044';
  const identities = [
    { provider:'email', user_id:userId, identity_id:identityId },
    { provider:'google', user_id:userId, identity_id:alt },
  ];
  let saved; let reply = {subject:userId, shelf, local_identity:identityId, local_provider:'email', methods:['email','google']};
  const calls = [];
  const auth = supabaseAuth(project,key,{
    stableShelves:true, vault:{read:()=>saved,write:v=>(saved=v),clear:()=>{saved=null}},
    pkce:async()=>({verifier:'fixture',challenge:'fixture'}),
    authorize:async()=>({type:'success',url:redirect+'?code=ok'}),
    request:async(url,opt)=>{
      const path=new URL(url).pathname;
      calls.push(path);
      if (path.endsWith('/user')) return Response.json({id:userId,identities});
      if (path.endsWith('/yummy_shelf_context') || path.endsWith('/yummy_access_status')) return Response.json(reply);
      if (path.endsWith('/yummy_sync')){
        assert.equal(JSON.parse(opt.body).p_identity,shelf);
        return Response.json({identity:shelf});
      }
      if (path.includes('/storage/')) return new Response(new Uint8Array([255,216,255,217]));
      if (path.endsWith('/logout')) return new Response(null,{status:204});
      return Response.json({access_token:'token',refresh_token:'refresh',expires_in:3600});
    },
  });
  const a=await auth.signIn('google');
  assert.equal(a.id,'pilot-'+project+'-email-'+identityId);
  assert.equal(a.provider,'google');
  assert.deepEqual(a.methods,['email','google']);
  assert.deepEqual(auth.restore(a.id),a);
  const remote=auth.remote(a.id);
  await remote.exchange({});
  await remote.download('pack-test.jpg');
  assert.equal(calls.at(-1),'/storage/v1/object/authenticated/yummy-photos/'+shelf+'/pack-test.jpg');
  assert.deepEqual(await remote.accessStatus(),['email','google']);
  reply={...reply,subject:alt};
  await assert.rejects(remote.accessStatus(),/identity/);
  auth.signOut();
  await assert.rejects(remote.exchange({}),/cancel/);
  await assert.rejects(auth.signIn('google'),/identity/);
});

test('A15: a second method reuses the 0.8 SQLite queue and file namespace; changed binding does not unlock it', async (t) => {
  const first = { id:'pilot-'+project+'-email-'+identityId, provider:'email' };
  const path = mkdtempSync(join(tmpdir(), 'yummy-bound-'));
  t.after(() => rmSync(path,{recursive:true,force:true}));
  let selected, identity=first;
  const device={
    newDevice:()=>userId,selected:()=>selected,select:v=>{selected=v},
    open(names) {
      const db=new DatabaseSync(join(path,names.database));
      return {...openCollection({execSync:s=>db.exec(s),runSync:(s,...v)=>db.prepare(s).run(...v),
        getAllSync:(s,...v)=>db.prepare(s).all(...v)}), names,close:()=>db.close()};
    },
  };
  const sessions=accountSessions({ restore:id=>id===first.id?identity:null },device);
  const old=sessions.activate(first,'de');
  const { enqueue }=await import('../sync.mjs');
  const pending=enqueue(old.data,{...old.data,rows:[{id:'one',saved:true,name:'offline',ownPhoto:'pack-local.jpg'}]});
  old.store.persist(pending);
  const names=old.store.names;
  old.store.close();
  identity={...first,provider:'google',localProvider:'email',subject:userId,shelf:identityId,methods:['email','google']};
  const next=sessions.activate(identity,'en');
  assert.deepEqual(next.store.names,names);
  assert.deepEqual(next.data.sync.queue,pending.sync.queue);
  assert.deepEqual(next.data.sync.binding.notice,['google']);
  assert.equal(next.data.rows[0].ownPhoto,'pack-local.jpg');
  next.store.close();
  const resumed=sessions.restore();
  assert.deepEqual(resumed.data.sync.binding.notice,['google']);
  assert.equal(resumed.data.lang,'de');
  resumed.store.close();
  identity={...identity,subject:'00000000-0000-4000-8000-000000000022'};
  assert.throws(()=>sessions.activate(identity,'en'),/identity/);
});

test('Q47: token refresh discovers a new method, restart retains notice until explicitly dismissed', async () => {
  const localId='pilot-'+project+'-email-'+identityId;
  const googleId='00000000-0000-4000-8000-000000000033';
  let saved={id:localId,refresh:'old',shelf:identityId,subject:userId,method:'email',methods:['email']};
  const auth=supabaseAuth(project,key,{
    stableShelves:true,vault:{read:()=>saved,write:v=>(saved=v),clear:()=>{saved=undefined}},
    request:async(url)=>{
      const path=new URL(url).pathname;
      if (path.endsWith('/token')) return Response.json({access_token:'now',refresh_token:'new',expires_in:3600});
      if (path.endsWith('/user')) return Response.json({id:userId,identities:[
        {provider:'email',user_id:userId,identity_id:identityId},
        {provider:'google',user_id:userId,identity_id:googleId}]});
      if (path.endsWith('/yummy_shelf_context')) return Response.json({
        subject:userId,shelf:identityId,local_identity:identityId,local_provider:'email',methods:['email','google']});
      return Response.json({identity:identityId});
    },
  });
  let disk={rows:[],lang:'de',sort:'latest',sync:{account:localId,device:googleId,version:0,sequence:0,queue:[],
    binding:{subject:userId,shelf:identityId,methods:['email'],notice:[]}}};
  const device={selected:()=>localId,open:()=>({load:()=>structuredClone(disk),persist:v=>{disk=structuredClone(v)}})};
  const open=()=>accountSessions(auth,device).restore();
  await open().remote.exchange({});
  assert.deepEqual(saved.methods,['email','google']);
  assert.deepEqual(open().data.sync.binding.notice,['google']);
  // Process can be killed before the shelf or its banner ever becomes visible.
  assert.deepEqual(open().data.sync.binding.notice,['google']);
  const {dismissMethodNotice}=await import('../accounts.mjs');
  const current=open(); current.store.persist(dismissMethodNotice(current.data,['google']));
  assert.deepEqual(open().data.sync.binding.notice,[]);
  assert.deepEqual(open().data.sync.binding.methods,['email','google']);
});
