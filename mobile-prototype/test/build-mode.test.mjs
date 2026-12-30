import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/verify-build.mjs', import.meta.url));
const root = new URL('../', import.meta.url);
const project = 'syntheticproject0001';
const key = 'sb_publishable_synthetic_no_access_12345678';
const envKeys = ['EXPO_PUBLIC_SUPABASE_PROJECT', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_STABLE_SHELVES'];
const configured = { [envKeys[0]]: project, [envKeys[1]]: key };
function fixture(t, { ios = 'demo', android = ios, web = 'local html', native = '' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'yummy-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ['app.json', 'package.json'])
    copyFileSync(new URL(name, root), join(dir, name));
  for (const [platform, mode] of Object.entries({ ios, android })) {
    const path = join(dir, 'dist/_expo/static/js', platform);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'test.hbc'), [
      'yummy_social', 'yummy_account', 'yummy_erased', 'yummy_sync', 'backup.json', 'shared-photo',
      'app.yummyrater.prototype://auth/callback', 'YUMMY-NATIVE-V1:' + mode + '!',
      ...(mode === 'demo' ? [] : [project, key]), native,
    ].join('\0'));
  }
  writeFileSync(join(dir, 'dist/Yummy-Rater.html'), web);
  return (expected, supplied = {}, apkPayload = false) => {
    const env = { ...process.env };
    for (const name of envKeys) delete env[name];
    Object.assign(env, supplied);
    const result = spawnSync(process.execPath, [cli, ...(expected ? [expected] : []),
      ...(apkPayload ? ['--android-stdin'] : [])], {
      cwd: dir, env, encoding: 'utf8',
      input: apkPayload ? readFileSync(join(dir, 'dist/_expo/static/js/android/test.hbc')) : undefined,
    });
    assert.ifError(result.error);
    return result;
  };
}

test('demo must be requested explicitly and cannot silently accept partial configuration', t => {
  const verify = fixture(t);
  assert.equal(verify('demo').status, 0);
  assert.notEqual(verify().status, 0);
  assert.notEqual(verify('demo', { [envKeys[0]]: '' }).status, 0);
  assert.notEqual(verify('demo', { [envKeys[0]]: project }).status, 0);
});

test('both native artifacts must match the requested mode, even with identical staging values', t => {
  const ordinary = fixture(t, { ios: 'configured' });
  assert.equal(ordinary('configured', configured).status, 0);
  assert.notEqual(ordinary('demo').status, 0);
  const optedIn = { ...configured, [envKeys[2]]: 'true' };
  const gated = fixture(t, { ios: 'configured-stable' });
  assert.equal(gated('configured-stable', optedIn).status, 0);
  assert.notEqual(gated('configured', configured).status, 0);
  assert.notEqual(ordinary('configured-stable', optedIn).status, 0);
  const mixed = fixture(t, { ios: 'configured', android: 'configured-stable' });
  assert.notEqual(mixed('configured', configured).status, 0);
});

test('malformed public settings, private values and unknown gate spelling fail without echoing input', t => {
  const verify = fixture(t, { ios: 'configured' });
  for (const supplied of [
    { ...configured, [envKeys[0]]: project + '.other.invalid' },
    { ...configured, [envKeys[1]]: 'sb_secret_do_not_echo_this_value' },
    { ...configured, [envKeys[1]]: 'sb_publishable_' },
    { ...configured, [envKeys[2]]: 'TRUE' },
    { [envKeys[1]]: key }, { [envKeys[2]]: 'true' },
  ]) {
    const { status, stdout, stderr } = verify('configured', supplied);
    assert.notEqual(status, 0);
    for (const value of Object.values(supplied).filter(s => s.length > 10))
      assert.ok(!(stdout + stderr).includes(value));
  }
});

test('public demo HTML cannot contain credentials, native markers, or a private value', t => {
  for (const web of [key, 'sb_secret_not_a_real_secret', 'YUMMY-NATIVE-V1:demo!', 'PRIVATE KEY']) {
    assert.notEqual(fixture(t, { web })('demo').status, 0);
  }
  assert.notEqual(fixture(t, { native: 'sb_secret_test' })('demo').status, 0);
});

test('signing gate checks the bundle supplied from the APK rather than a nearby export', t => {
  const ordinary = fixture(t, { ios: 'demo', android: 'configured' });
  assert.equal(ordinary('configured', configured, true).status, 0);
  assert.notEqual(ordinary('demo', {}, true).status, 0);
});

test('demo artifact carrying a configured publishable key is rejected even with a demo stamp', t => {
  assert.notEqual(fixture(t, { native: key })('demo').status, 0);
});
