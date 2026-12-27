import { providers } from './accounts.mjs';

export const redirect = 'app.yummyrater.prototype://auth/callback';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

// Native pilot only. Never resolve a legacy account or merge identities by email.
// The session on the phone is a local collection pointer, not a server credential.
export function supabaseAuth(project, key, { request, pkce, authorize }) {
  const configured = /^[a-z0-9]{20}$/.test(project) && /^sb_publishable_[\w-]+$/.test(key);
  const base = 'https://' + project + '.supabase.co/auth/v1';
  const prefix = 'pilot-' + project + '-';
  function restore(id) {
    if (!configured || !id.startsWith(prefix)) return null;
    const suffix = id.slice(prefix.length);
    const provider = providers.find((p) => suffix.startsWith(p + '-'));
    if (!provider || !uuid.test(suffix.slice(provider.length + 1))) return null;
    return { id, provider };
  }
  async function api(path, body, token) {
    if (!configured) throw Error('config');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await request(base + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          apikey: key,
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error(path === '/verify' ? 'code' : 'auth');
      return response.status === 204 ? null : await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  async function oauth(provider) {
    const { verifier, challenge } = await pkce();
    const url =
      base +
      '/authorize?provider=' +
      provider +
      '&redirect_to=' +
      encodeURIComponent(redirect) +
      '&code_challenge=' +
      challenge +
      '&code_challenge_method=s256';
    const result = await authorize(url, redirect);
    if (result.type !== 'success') throw Error('cancel');
    const callback = new URL(result.url);
    const codes = callback.searchParams.getAll('code');
    if (
      result.url.split('?')[0] !== redirect ||
      callback.hash ||
      callback.searchParams.has('error') ||
      codes.length !== 1 ||
      !codes[0]
    )
      throw Error('auth');
    return api('/token?grant_type=pkce', { auth_code: codes[0], code_verifier: verifier });
  }
  return {
    demo: false,
    configured,
    restore,
    sendCode: (email) => api('/otp', { email, create_user: true }),
    async signIn(provider, email, code) {
      if (!configured) throw Error('config');
      if (!providers.includes(provider)) throw Error('identity');
      const session =
        provider === 'email'
          ? await api('/verify', { email, token: code, type: 'email' })
          : await oauth(provider);
      const token = session?.access_token;
      if (!token) throw Error('auth');
      // Re-read the authenticated identity from GoTrue instead of trusting callback data.
      try {
        const user = await api('/user', undefined, token);
        const identity = user.identities?.[0];
        if (
          user.identities?.length !== 1 ||
          identity.provider !== provider ||
          identity.user_id !== user.id ||
          !uuid.test(user.id) ||
          !uuid.test(identity.identity_id)
        )
          throw Error('identity');
        return restore(prefix + provider + '-' + identity.identity_id);
      } finally {
        // This build needs no refresh token or continuing backend session.
        await api('/logout?scope=local', {}, token).catch(() => {});
      }
    },
  };
}
