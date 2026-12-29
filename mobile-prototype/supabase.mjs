import { providers } from './accounts.mjs';

export const redirect = 'app.yummyrater.prototype://auth/callback';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const photoName = /^pack-[a-z0-9-]+\.jpg$/;
const maxBytes = 10 * 1024 * 1024;

// Only the refresh token and its local account binding survive a restart.
export function supabaseAuth(
  project,
  key,
  { request, pkce, authorize, vault, emailProof, now = Date.now, stableShelves = false },
) {
  const configured = /^[a-z0-9]{20}$/.test(project) && /^sb_publishable_[\w-]+$/.test(key);
  const base = 'https://' + project + '.supabase.co';
  const prefix = 'pilot-' + project + '-';
  let access, refreshing;
  let generation = 0;

  function restore(id) {
    if (!configured || !id.startsWith(prefix)) return null;
    const suffix = id.slice(prefix.length);
    const provider = providers.find((p) => suffix.startsWith(p + '-'));
    if (!provider || !uuid.test(suffix.slice(provider.length + 1))) return null;
    const saved = stableShelves && vault.read?.();
    if (saved?.id === id && providers.includes(saved.method) && Array.isArray(saved.methods) &&
      saved.methods.includes(saved.method) && saved.methods.every(p => providers.includes(p)) &&
      uuid.test(saved.subject) && uuid.test(saved.shelf))
      return { id, provider: saved.method, localProvider: provider,
        methods: saved.methods, subject: saved.subject, shelf: saved.shelf };
    return { id, provider };
  }

  async function send(path, body, token, binary = false) {
    if (!configured) throw Error('config');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), binary ? 60000 : 15000);
    try {
      const response = await request(base + path, {
        method: path === '/storage/v1/object/yummy-photos' ? 'DELETE' : body ? 'POST' : 'GET',
        headers: {
          apikey: key,
          'Content-Type': binary ? 'image/jpeg' : 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        body: binary ? body : JSON.stringify(body),
      });
      if (!response.ok) {
        if (response.status === 403 && path.startsWith('/functions/v1/shared-photo'))
          throw Error('revoked');
        if (response.status === 429 && path.startsWith('/auth/v1/otp?')) throw Error('limit');
        if (path === '/auth/v1/verify') throw Error('code');
        if (
          response.status === 401 ||
          response.status === 403 ||
          (path.endsWith('grant_type=refresh_token') && response.status === 400)
        )
          throw Error('reauth');
        throw Error('unavailable');
      }
      if (binary && !body) {
        if (Number(response.headers.get('content-length')) > maxBytes) throw Error('photo');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length > maxBytes || bytes[0] !== 255 || bytes[1] !== 216) throw Error('photo');
        return bytes;
      }
      return response.status === 204 ? null : await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  const api = (path, body, token) => send('/auth/v1' + path, body, token);
  const revoke = (token) => api('/logout?scope=local', {}, token).catch(() => {});

  async function oauth(provider) {
    const { verifier, challenge } = await pkce();
    const url =
      base +
      '/auth/v1/authorize?provider=' +
      provider +
      '&redirect_to=' +
      encodeURIComponent(redirect) +
      '&code_challenge=' +
      challenge +
      '&code_challenge_method=s256';
    const result = await authorize(url, redirect);
    if (result.type !== 'success') throw Error('cancel');
    return exchangeCode(result.url, verifier);
  }

  function exchangeCode(url, verifier) {
    const callback = new URL(url);
    const codes = callback.searchParams.getAll('code');
    if (
      url.split('?')[0] !== redirect ||
      callback.hash ||
      callback.searchParams.has('error') ||
      codes.length !== 1 ||
      !codes[0]
    )
      throw Error('auth');
    return api('/token?grant_type=pkce', { auth_code: codes[0], code_verifier: verifier });
  }

  async function accept(session, provider, epoch, expected) {
    const token = session?.access_token;
    if (!token) throw Error('auth');
    try {
      const user = await api('/user', undefined, token);
      const identity = user.identities?.[0];
      let binding;
      if (stableShelves) {
        const identities = user.identities;
        if (!uuid.test(user.id) || !Array.isArray(identities) || !identities.length ||
          identities.some(i => i.user_id !== user.id || !providers.includes(i.provider) || !uuid.test(i.identity_id)) ||
          !identities.some(i => i.provider === provider)) throw Error('identity');
        if (epoch !== generation) throw Error('cancel');
        const ctx = await send('/rest/v1/rpc/yummy_shelf_context', {}, token).catch(error => {
          if (error.message === 'reauth') throw Error('identity');
          throw error;
        });
        const methods = identities.map(i => i.provider).sort();
        if (ctx?.subject !== user.id || !uuid.test(ctx.shelf) || !uuid.test(ctx.local_identity) ||
          !providers.includes(ctx.local_provider) || !Array.isArray(ctx.methods) ||
          new Set(methods).size !== methods.length || JSON.stringify(methods) !== JSON.stringify([...ctx.methods].sort()))
          throw Error('identity');
        binding = { id: prefix + ctx.local_provider + '-' + ctx.local_identity,
          subject: ctx.subject, shelf: ctx.shelf, methods, method: provider };
        const prior = expected && vault.read?.();
        if (prior?.shelf && (prior.subject !== binding.subject || prior.shelf !== binding.shelf))
          throw Error('identity');
      } else if (
        user.identities?.length !== 1 ||
        identity?.provider !== provider ||
        identity.user_id !== user.id ||
        !uuid.test(user.id) ||
        !uuid.test(identity.identity_id)
      )
        throw Error('identity');
      const id = binding?.id ?? prefix + provider + '-' + identity.identity_id;
      if (expected && id !== expected) throw Error('identity');
      if (epoch !== generation) throw Error('cancel');
      if (!session.refresh_token || !(session.expires_in > 0)) throw Error('auth');
      vault.write({ ...binding, id, refresh: session.refresh_token });
      access = { id, token, shelf: binding?.shelf, until: now() + session.expires_in * 1000 };
      return restore(id);
    } catch (error) {
      if (!expected || ['identity', 'cancel', 'reauth'].includes(error.message)) void revoke(token);
      throw error;
    }
  }

  async function refresh(id, epoch) {
    const saved = vault.read();
    const account = restore(id);
    if (!account || saved?.id !== id || !saved.refresh) throw Error('reauth');
    try {
      const session = await api('/token?grant_type=refresh_token', {
        refresh_token: saved.refresh,
      });
      // Save the rotated token before the extra identity request, even if the network drops.
      if (epoch === generation && session?.refresh_token)
        vault.write({ ...saved, id, refresh: session.refresh_token });
      await accept(session, account.provider, epoch, id);
    } catch (error) {
      if (epoch === generation && ['reauth', 'identity'].includes(error.message)) {
        vault.clear();
        access = null;
        throw Error('reauth');
      }
      throw error;
    }
  }

  // Bind every request to the account AND login lifetime that started the sync.
  function remote(id) {
    if (!restore(id)) throw Error('identity');
    const epoch = generation;
    const legacy = id.slice(-36);
    function check() {
      if (epoch !== generation || (access && access.id !== id)) throw Error('cancel');
    }
    async function ensureAccess() {
      check();
      if (!access || access.until <= now() + 30000) {
        refreshing ??= refresh(id, epoch).finally(() => {
          if (epoch === generation) refreshing = null;
        });
        await refreshing;
      }
      check();
      if (access?.id !== id) throw Error('reauth');
    }
    // A cold 0.8.0 installation may have a rotated refresh token and no cached
    // stable shelf yet. Resolve before constructing even a first Storage path.
    function bound(action) {
      if (!stableShelves) return action(legacy);
      return ensureAccess().then(() => {
        check();
        if (!uuid.test(access?.shelf)) throw Error('identity');
        return action(access.shelf);
      });
    }
    async function authorized(path, body, binary, retry = true) {
      await ensureAccess();
      check();
      const current = access;
      try {
        const value = await send(path, body, current.token, binary);
        check();
        return value;
      } catch (error) {
        check();
        if (error.message !== 'reauth' || !retry) throw error;
        if (current === access) access = null;
        return authorized(path, body, binary, false);
      }
    }
    function photo(name, bytes) {
      if (!photoName.test(name) || bytes?.length > maxBytes) throw Error('photo');
      const path = bytes ? '/storage/v1/object/' : '/storage/v1/object/authenticated/';
      return bound(identity => authorized(path + 'yummy-photos/' + identity + '/' + name, bytes, true));
    }
    return {
      async exchange(args) {
        if (args.p_command && args.p_command.account !== id) throw Error('identity');
        return bound(async identity => {
          const reply = await authorized('/rest/v1/rpc/yummy_sync', { ...args, p_identity: identity });
          if (reply?.identity !== identity) throw Error('identity');
          return reply;
        });
      },
      account: (op, confirmation = null) =>
        bound(identity => authorized('/rest/v1/rpc/yummy_account', { who: identity, op, confirmation })),
      ...(stableShelves && {
        currentAccount: () => { check(); return access?.id === id ? restore(id) : null; },
        accessStatus: () => bound(async identity => {
          const value = await authorized('/rest/v1/rpc/yummy_access_status', {});
          const saved = vault.read();
          if (!saved || saved.id !== id || value?.subject !== saved.subject || value.shelf !== identity ||
            !Array.isArray(value.methods) || !value.methods.length ||
            new Set(value.methods).size !== value.methods.length || !value.methods.every(p => providers.includes(p)))
            throw Error('identity');
          return [...value.methods];
        }),
      }),
      erased: (ticket) => send('/rest/v1/rpc/yummy_erased', { ticket }),
      removeFiles(prefixes) {
        if (!prefixes.length || prefixes.some(p => !photoName.test(p.slice(37)))) throw Error('photo');
        return bound(identity => {
          if (prefixes.some(p => !p.startsWith(identity + '/'))) throw Error('photo');
          return authorized('/storage/v1/object/yummy-photos', { prefixes });
        });
      },
      social: (op, args = {}) =>
        bound(identity => authorized('/rest/v1/rpc/yummy_social', { who: identity, op, args })),
      sharedPhoto(owner, photo) {
        if (!uuid.test(owner) || !photoName.test(photo)) throw Error('photo');
        return bound(identity => authorized(
          '/functions/v1/shared-photo?who=' + identity + '&owner=' + owner + '&photo=' + photo,
          undefined,
          true,
        ));
      },
      download: (name) => photo(name),
      async upload(name, bytes) {
        try {
          await photo(name, bytes);
        } catch (error) {
          if (error.message !== 'unavailable') throw error;
          // An interrupted POST may already have created this immutable object.
          const existing = await photo(name);
          if (existing.length !== bytes.length || !existing.every((v, i) => v === bytes[i]))
            throw Error('photo');
        }
      },
    };
  }
  return {
    demo: false,
    configured,
    restore,
    remote,
    async sendCode(email) {
      if (!configured) throw Error('config');
      const epoch = generation;
      const { verifier, challenge } = await pkce();
      await api('/otp?redirect_to=' + encodeURIComponent(redirect), {
        email,
        create_user: true,
        code_challenge: challenge,
        code_challenge_method: 's256',
      });
      if (epoch !== generation) throw Error('cancel');
      emailProof.write({ verifier, until: now() + 3600000 });
    },
    cancelEmail() {
      emailProof.clear();
    },
    async openEmail(url) {
      if (!configured || url.split(/[?#]/)[0] !== redirect) return null;
      const proof = emailProof.read();
      if (!proof) return null;
      if (!proof.verifier || !(proof.until > now())) {
        emailProof.clear();
        throw Error('link');
      }
      const epoch = ++generation;
      let session;
      try {
        session = await exchangeCode(url, proof.verifier);
      } catch {
        throw Error('link');
      }
      const account = await accept(session, 'email', epoch);
      emailProof.clear();
      return account;
    },
    async signIn(provider, email, code) {
      if (!configured) throw Error('config');
      if (!providers.includes(provider)) throw Error('identity');
      const epoch = ++generation;
      refreshing = access = null;
      if (provider !== 'email') emailProof?.clear();
      const session =
        provider === 'email'
          ? await api('/verify', { email, token: code, type: 'email' })
          : await oauth(provider);
      const account = await accept(session, provider, epoch);
      if (provider === 'email') emailProof?.clear();
      return account;
    },
    signOut() {
      emailProof?.clear();
      const token = access?.token;
      generation++;
      refreshing = access = null;
      vault.clear();
      if (token) void revoke(token);
    },
  };
}
