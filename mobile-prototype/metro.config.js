const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Bundle the web scanner engine with the app so scans work in airplane mode.
config.resolver.assetExts.push('wasm');
module.exports = config;
