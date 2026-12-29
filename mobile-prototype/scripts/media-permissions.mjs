import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// The per-image OS picker needs none of these. Keep this release policy
// separate from dependency defaults so a plugin upgrade cannot silently relax it.
export const forbidden = [
  'RECORD_AUDIO', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE',
  'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO',
  'READ_MEDIA_VISUAL_USER_SELECTED', 'ACCESS_MEDIA_LOCATION',
  'MANAGE_EXTERNAL_STORAGE', 'MANAGE_MEDIA', 'WRITE_MEDIA_STORAGE',
  'SYSTEM_ALERT_WINDOW',
].map(name => 'android.permission.' + name);

export function verifyMediaPermissions(manifest, blocked) {
  if (!manifest.includes("package: name=") || !manifest.includes('android.permission.CAMERA')) {
    throw Error('Expected the aapt badging report for a camera app');
  }
  const names = new Set(manifest.match(/android\.permission\.[A-Z0-9_]+/g) || []);
  for (const name of forbidden) {
    if (!blocked.includes(name)) throw Error('Missing explicit Expo block: ' + name);
    if (names.has(name)) throw Error('Forbidden permission in APK: ' + name);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  verifyMediaPermissions(readFileSync(0, 'utf8'), expo.android.blockedPermissions);
}
