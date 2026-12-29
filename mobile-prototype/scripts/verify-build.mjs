import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
assert.equal(expo.version, pkg.version);
assert.equal(expo.ios.buildNumber, String(expo.android.versionCode));
assert.equal(expo.android.allowBackup, false);
assert.equal(expo.android.package, expo.ios.bundleIdentifier);
const values = [
  process.env.EXPO_PUBLIC_SUPABASE_PROJECT,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
];
const web = readFileSync('dist/Yummy-Rater.html');
assert.ok(!web.includes('sb_publishable_'));
for (const target of ['ios', 'android']) {
  const path = 'dist/_expo/static/js/' + target + '/';
  const bundles = readdirSync(path).filter((name) => name.endsWith('.hbc'));
  assert.equal(bundles.length, 1);
  const bytes = readFileSync(path + bundles[0]);
  for (const name of [
    'yummy_social',
    'yummy_account',
    'yummy_erased',
    'yummy_sync',
    'backup.json',
    'shared-photo',
    expo.scheme + '://auth/callback',
  ])
    assert.ok(bytes.includes(name), 'Missing ' + name + ' on ' + target);
  for (const value of values)
    if (value) assert.ok(bytes.includes(value) && !web.includes(value), 'Unexpected config');
  for (const marker of ['sb_secret_', 'PRIVATE KEY', 'service_role'])
    assert.ok(!bytes.includes(marker), 'Private value');
}
console.log(
  'Android, iOS and standalone export checked. Native target mode:',
  values.every(Boolean) ? 'configured' : 'demo',
);
