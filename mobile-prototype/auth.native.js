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

export const auth =
  project !== undefined || key !== undefined
    ? supabaseAuth(project, key, { request: fetch, pkce, authorize: openAuthSessionAsync })
    : demoAuth;
