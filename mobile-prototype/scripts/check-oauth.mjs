// Explicit staging check. Simulate a denial without visiting a provider.
// Never print authorization URLs, state, keys or provider responses.
import { createHash, randomBytes } from 'node:crypto';
import { supabaseAuth } from '../supabase.mjs';

const project = process.env.EXPO_PUBLIC_SUPABASE_PROJECT;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const base = 'https://' + project + '.supabase.co/auth/v1';
const targets = { google: 'https://accounts.google.com', github: 'https://github.com' };

async function check(provider) {
  let checked = false;
  const auth = supabaseAuth(project, key, {
    pkce: async () => {
      const verifier = randomBytes(32).toString('base64url');
      return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
    },
    authorize: async (url, redirect) => {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      const location = response.headers.get('location');
      if (response.status !== 302 || !location) throw Error('redirect');
      const target = new URL(location);
      if (
        target.origin !== targets[provider] ||
        target.searchParams.get('redirect_uri') !== base + '/callback' ||
        !target.searchParams.get('client_id') ||
        !target.searchParams.get('state')
      )
        throw Error('target');
      // Use this attempt's state once. Verify the configured app redirect without
      // sending a provider code, following deep links or creating a user session.
      const callback = new URL(base + '/callback');
      callback.searchParams.set('state', target.searchParams.get('state'));
      callback.searchParams.set('error', 'access_denied');
      callback.searchParams.set('error_description', 'User cancelled');
      const denied = await fetch(callback, {
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      const back = denied.headers.get('location');
      if (
        denied.status < 300 ||
        denied.status >= 400 ||
        !back ||
        back.split(/[?#]/)[0] !== redirect ||
        !/[?#&]error=access_denied(?:&|#|$)/.test(back)
      )
        throw Error('return');
      checked = true;
      return { type: 'success', url: back };
    },
  });
  if (!auth.configured) throw Error('config');
  const response = await fetch(base + '/settings', {
    headers: { apikey: key },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('settings');
  if (!(await response.json()).external?.[provider]) throw Error('disabled');
  try {
    await auth.signIn(provider);
  } catch (error) {
    if (checked && error.message === 'auth') return;
    throw error;
  }
  throw Error('redirect');
}

for (const provider of Object.keys(targets)) {
  try {
    await check(provider);
    console.log(
      provider,
      '– aktiviert, Weiterleitung und App-Rückkehr bei simuliertem Abbruch geprüft.',
    );
  } catch (error) {
    const reasons = {
      config: 'Projektkennung oder öffentlicher Schlüssel ungültig.',
      settings: 'Auth-Einstellungen nicht abrufbar. Projekt und Schlüssel prüfen.',
      disabled: 'Anbieter ist nicht aktiviert.',
      redirect: 'Keine Weiterleitung zum Anbieter erhalten.',
      return: 'Rückleitung zur App bei Abbruch nicht bestätigt.',
      target: 'Ziel oder Callback der Weiterleitung unerwartet.',
    };
    console.error(provider, '–', reasons[error.message] ?? 'Verbindung oder Antwort prüfen.');
    process.exitCode = 1;
  }
}
