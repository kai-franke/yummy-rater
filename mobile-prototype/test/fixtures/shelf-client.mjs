import assert from 'node:assert/strict';
import { accountSessions } from '../../accounts.mjs';
import { supabaseAuth } from '../../supabase.mjs';

export const uid = (i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');

// Only the provider callback and HTTP transport are simulated. The account and
// contact clients call the actual RPCs under this synthetic user's database role.
export function shelfClient({ db, select, images }, user, stableShelves = true, saved) {
  return supabaseAuth('exampleexample123456', 'sb_publishable_sample', {
    stableShelves,
    vault: { read: () => saved, write: value => { saved = value; }, clear: () => { saved = undefined; } },
    pkce: async () => ({ verifier: 'fixture', challenge: 'fixture' }),
    authorize: async (_, callback) => ({ type: 'success', url: callback + '?code=ok' }),
    request: async (target, options) => {
      const path = new URL(target).pathname;
      if (path === '/auth/v1/logout') return new Response(null, { status: 204 });
      if (path === '/auth/v1/token' || path === '/auth/v1/verify')
        return Response.json({ access_token: uid(user + 20), refresh_token: 'fixture', expires_in: 3600 });
      if (path === '/rest/v1/rpc/yummy_erased') {
        await db.exec('set role anon');
        const { ticket } = JSON.parse(options.body);
        return Response.json((await db.query('select public.yummy_erased($1) as done', [ticket])).rows[0].done);
      }
      assert.equal(options.headers.Authorization, 'Bearer ' + uid(user + 20));
      if (path === '/auth/v1/user') {
        await db.exec('reset role');
        const { rows } = await db.query(
          'select id as identity_id,user_id,provider from auth.identities where user_id=$1', [uid(user)]);
        return Response.json({ id: uid(user), identities: rows });
      }
      await select(user);
      if (path === '/storage/v1/object/yummy-photos' && options.method === 'DELETE') {
        const { prefixes } = JSON.parse(options.body);
        for (const name of prefixes) {
          const { rows } = await db.query(
            "delete from storage.objects where bucket_id='yummy-photos' and name=$1 returning name", [name]);
          if (rows.length) images.delete(name);
        }
        return Response.json([]);
      }
      const storage = /^\/storage\/v1\/object\/(authenticated\/)?yummy-photos\/([^/]+\/[^/]+)$/.exec(path);
      if (storage) {
        const [, authenticated, name] = storage;
        if (authenticated && options.method === 'GET') {
          const { rows } = await db.query(
            "select name from storage.objects where bucket_id='yummy-photos' and name=$1", [name]);
          return rows.length ? new Response(images.get(name)) : new Response(null, { status: 404 });
        }
        assert.equal(options.method, 'POST');
        await db.query("insert into storage.objects(bucket_id,name) values('yummy-photos',$1)", [name]);
        images.set(name, options.body);
        return Response.json({});
      }
      const rpc = async (call, params) => Response.json(
        (await db.query('select public.' + call + ' as result', params)).rows[0].result);
      const args = JSON.parse(options.body);
      switch (path) {
        case '/rest/v1/rpc/yummy_shelf_context':
          return rpc('yummy_shelf_context()', []);
        case '/rest/v1/rpc/yummy_account':
          return rpc('yummy_account($1,$2,$3)', [args.who, args.op, args.confirmation]);
        case '/rest/v1/rpc/yummy_social':
          return rpc('yummy_social($1,$2,$3)', [args.who, args.op, args.args]);
        case '/rest/v1/rpc/yummy_sync':
          return rpc('yummy_sync($1,$2,$3,$4,$5)',
            [args.p_identity, args.p_device, args.p_version, args.p_command, args.p_updates]);
        default: throw Error('unexpected path: ' + path);
      }
    },
  });
}

export async function openShelfSession(f, user, { stable = true, prior = null } = {}) {
  const auth = shelfClient(f, user, stable);
  const identity = await auth.signIn('email', 'test@example.invalid', '123456');
  const device = {
    newDevice: () => uid(150 + user), select() {},
    open(names) { return { names, load: () => prior, persist() {} }; },
  };
  return accountSessions(auth, device).activate(identity, 'de');
}
