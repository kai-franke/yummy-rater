import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import build from './build-mode.cjs';

const [expected, ...extra] = process.argv.slice(2);
const apkPayload = extra.length === 1 && extra[0] === '--android-stdin';
assert.ok(build.modes.includes(expected) && (!extra.length || apkPayload),
  'Specify demo | configured | configured-stable [--android-stdin]');
assert.ok(build.buildMode(process.env) === expected, 'Unexpected native configuration mode');

const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
assert.equal(expo.version, pkg.version);
assert.equal(expo.ios.buildNumber, String(expo.android.versionCode));
assert.equal(expo.android.allowBackup, false);
assert.equal(expo.android.package, expo.ios.bundleIdentifier);

const publicValues = expected === 'demo' ? [] : [
  process.env.EXPO_PUBLIC_SUPABASE_PROJECT,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
];
const privateMarkers = ['sb_secret_', 'PRIVATE KEY', 'service_role'];
function checkNative(bytes, target) {
  if (expected === 'demo')
    assert.ok(!/sb_publishable_[A-Za-z0-9_-]{20,}/.test(bytes.toString('latin1')),
      'Unexpected public key in demo payload');
  for (const mode of build.modes)
    assert.ok(bytes.includes(build.marker(mode)) === (mode === expected), 'Wrong native profile: ' + target);
  for (const name of [
    'yummy_social', 'yummy_account', 'yummy_erased', 'yummy_sync', 'backup.json', 'shared-photo',
    expo.scheme + '://auth/callback',
  ])
    assert.ok(bytes.includes(name), 'Missing ' + name + ' on ' + target);
  for (const value of publicValues)
    assert.ok(bytes.includes(value), 'Missing expected native configuration: ' + target);
  for (const marker of privateMarkers)
    assert.ok(!bytes.includes(marker), 'Private value in native payload');
}

if (apkPayload) {
  checkNative(readFileSync(0), 'APK');
  console.log('Android APK payload checked:', expected);
} else {
  const web = readFileSync('dist/Yummy-Rater.html');
  for (const value of ['sb_publishable_', ...publicValues, ...build.modes.map(build.marker), ...privateMarkers])
    assert.ok(!web.includes(value), 'Unexpected native or private value in standalone export');
  for (const target of ['ios', 'android']) {
    const path = 'dist/_expo/static/js/' + target + '/';
    const bundles = readdirSync(path).filter((name) => name.endsWith('.hbc'));
    assert.equal(bundles.length, 1);
    checkNative(readFileSync(path + bundles[0]), target);
  }
  console.log('Android, iOS and standalone export checked. Native target mode:', expected);
}
