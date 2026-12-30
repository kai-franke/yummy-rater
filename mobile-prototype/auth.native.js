import { Linking } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { fetch } from 'expo/fetch';
import { fromByteArray } from 'base64-js';
import { demoAuth } from './accounts.mjs';
import { supabaseAuth } from './supabase.mjs';

const project = process.env.EXPO_PUBLIC_SUPABASE_PROJECT;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// Expo inlines these three public inputs. Only the selected profile should
// survive Hermes compilation; the verifier checks the actual native bytes.
const localDemo = project === undefined && key === undefined;
const buildProfile = localDemo ? 'YUMMY-NATIVE-V1:demo!'
  : process.env.EXPO_PUBLIC_STABLE_SHELVES === 'true' ? 'YUMMY-NATIVE-V1:configured-stable!'
  : 'YUMMY-NATIVE-V1:configured!';
const urlSafe = (value) => value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pkce() {
  const verifier = urlSafe(fromByteArray(await Crypto.getRandomBytesAsync(32)));
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return { verifier, challenge: urlSafe(digest) };
}

function secureSlot(sessionKey) {
  return {
    read: () => JSON.parse(SecureStore.getItem(sessionKey)),
    write: (session) =>
      SecureStore.setItem(sessionKey, JSON.stringify(session), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
    clear: () =>
      SecureStore.setItem(sessionKey, 'null', {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }),
  };
}
const vault = secureSlot('yummy-pilot-refresh');
const emailProof = secureSlot('yummy-mail-' + project);

// Read the launch URL once. A later sign-out must not replay it.
let launched = false;
export function watchEmailLink(receive) {
  if (auth.demo || !auth.configured) return;
  let active = true;
  const handle = (url) => {
    if (active && url) receive(url);
  };
  const sub = Linking.addEventListener('url', ({ url }) => handle(url));
  if (!launched)
    Linking.getInitialURL()
      .then((url) => {
        if (!active || launched) return;
        launched = true;
        handle(url);
      })
      .catch(() => {});
  return () => {
    active = false;
    sub.remove();
  };
}

const adapter =
  !localDemo
    ? supabaseAuth(project, key, {
        request: fetch,
        // A test build may opt in after both SQL migrations are deployed to its
        // isolated project. The independent database gate still defaults to off.
        stableShelves: buildProfile.endsWith(':configured-stable!'),
        pkce,
        vault,
        emailProof,
        authorize: openAuthSessionAsync,
      })
    : demoAuth;

export const auth = { ...adapter, buildProfile };
