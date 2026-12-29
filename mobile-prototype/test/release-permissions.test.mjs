import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyMediaPermissions } from '../scripts/media-permissions.mjs';

const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const clean = "package: name='app.yummyrater.prototype'\nuses-permission: name='android.permission.CAMERA'";
test('The candidate can use the camera but no broad photo, file, location metadata or microphone access', () => {
  verifyMediaPermissions(clean,expo.android.blockedPermissions);
  for (const permission of [
    'READ_MEDIA_IMAGES','READ_MEDIA_VIDEO','READ_MEDIA_VISUAL_USER_SELECTED','ACCESS_MEDIA_LOCATION',
    'READ_MEDIA_AUDIO','MANAGE_EXTERNAL_STORAGE','MANAGE_MEDIA','WRITE_MEDIA_STORAGE',
    'READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','RECORD_AUDIO',
  ]) {
    const report=clean+"\nuses-permission-sdk-23: name='android.permission."+permission+"'";
    assert.throws(()=>verifyMediaPermissions(report,expo.android.blockedPermissions), /Forbidden permission/);
  }
  assert.throws(()=>verifyMediaPermissions('',expo.android.blockedPermissions), /badging/);
});
