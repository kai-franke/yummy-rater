import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { fetch } from 'expo/fetch';
import { fromByteArray } from 'base64-js';
import { demoAuth } from './accounts.mjs';
import { supabaseAuth } from './supabase.mjs';

const project = process.env.EXPO_PUBLIC_SUPABASE_PROJECT;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const urlSafe = (value) => value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pkce() {
  const verifier = urlSafe(fromByteArray(await Crypto.getRandomBytesAsync(32)));
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return { verifier, challenge: urlSafe(digest) };
}

const sessionKey = 'yummy-pilot-refresh';
const vault = {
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

export const auth =
  project !== undefined || key !== undefined
    ? supabaseAuth(project, key, { request: fetch, pkce, vault, authorize: openAuthSessionAsync })
    : demoAuth;
