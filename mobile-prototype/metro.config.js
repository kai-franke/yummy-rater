const { getDefaultConfig } = require('expo/metro-config');

const mode = require('./scripts/build-mode.cjs').buildMode(process.env);
const config = getDefaultConfig(__dirname);
// Expo inlines these values in production. Keep pilot and demo transforms separate.
config.cacheVersion = JSON.stringify([
  config.cacheVersion,
  mode,
  process.env.EXPO_PUBLIC_SUPABASE_PROJECT,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
]);

// Bundle the web scanner engine with the app so scans work in airplane mode.
config.resolver.assetExts.push('wasm');
module.exports = config;
