// A1–A13, entirely local. No project setup, uploads, credentials or user interaction.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);

function run(dir, ...args) {
  execFileSync(process.execPath, args, {
    cwd: fileURLToPath(new URL(dir, root)),
    stdio: 'inherit',
    env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
  });
}
function tests(dir) {
  const files = readdirSync(new URL(dir + '/test/', root))
    .filter((name) => name.endsWith('.test.mjs'))
    .sort();
  if (!files.length) throw Error('Missing tests');
  run(dir, '--test', '--test-isolation=none', ...files.map((name) => 'test/' + name));
}
const mobile = 'mobile-prototype';
const [expectedMode = 'demo', ...extra] = process.argv.slice(2);
if (!['demo', 'configured', 'configured-stable'].includes(expectedMode) || extra.length)
  throw Error('Expected demo | configured | configured-stable');
run(
  '.',
  '--test',
  '--test-isolation=none',
  ...readdirSync(new URL('migration/', root))
    .filter((name) => name.endsWith('.test.mjs'))
    .map((name) => 'migration/' + name),
);
run('.', 'migration/rehearse.mjs');
tests('sync-pilot');
tests(mobile);
run(mobile, 'scripts/benchmark.mjs');
run(mobile, 'node_modules/expo/bin/cli', 'export', '--platform', 'all', '--max-workers', '2');
run(mobile, 'standalone.mjs');
run(mobile, ...(process.env.EXPO_NO_DOTENV === '1' ? [] : ['--env-file-if-exists=.env.local']),
  'scripts/verify-build.mjs', expectedMode);
run(mobile, '--test', '--test-isolation=none', 'test/camera.mjs');
run(mobile, 'test/pilot-browser.mjs');
