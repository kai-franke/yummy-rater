import test from 'node:test';
import assert from 'node:assert/strict';
import { scanSession, cameraAccess } from '../scan.mjs';
import { lookup, seed } from '../catalog.mjs';

// Q15 / A2: camera and keypad must resolve to one product per visit.
test('A repeated camera hit opens exactly one product and a later scan can open it again', () => {
  const opened = [];
  const open = (code) => opened.push(lookup(seed, code).de);
  const first = scanSession(open);
  first.scan('2000000000008');
  first.scan('2000000000008');
  first.scan('2000000000077');
  assert.deepEqual(opened, ['Haferdrink Barista']);
  scanSession(open).scan('2000000000008');
  assert.deepEqual(opened, ['Haferdrink Barista', 'Haferdrink Barista']);
});

test('Manual input takes priority over late camera frames, including after an invalid check digit', () => {
  const opened = [];
  const visit = scanSession((code) => opened.push(lookup(seed, code).de));
  visit.pause();
  visit.scan('2000000000008');
  assert.equal(visit.submit('2000000000078'), false);
  visit.scan('2000000000008');
  visit.submit('2 000000 000077');
  visit.submit('2000000000008');
  assert.deepEqual(opened, ['Mangosaft']);
});

test('A malformed frame or a paused camera cannot open a product, valid scans resume explicitly', () => {
  const opened = [];
  const visit = scanSession((code) => opened.push(code));
  visit.scan(undefined);
  visit.scan('not a barcode');
  visit.pause();
  visit.scan('2000000000008');
  visit.resume();
  visit.scan('036000291452');
  assert.deepEqual(opened, ['036000291452']);
});

test('Denied permission never triggers another automatic prompt. Returning from Settings checks again', async () => {
  let state = { status: 'denied', granted: false, canAskAgain: false };
  const permissions = {
    getCameraPermissionsAsync: async () => state,
    requestCameraPermissionsAsync: async () => assert.fail('Unexpected permission prompt'),
  };
  assert.equal(await cameraAccess(permissions), 'settings');
  state = { status: 'granted', granted: true, canAskAgain: true };
  assert.equal(await cameraAccess(permissions), 'ready');
});

test('A first denial keeps the keypad available and a second prompt needs a deliberate retry', async () => {
  let state = { status: 'undetermined', granted: false, canAskAgain: true };
  const permissions = {
    getCameraPermissionsAsync: async () => state,
    requestCameraPermissionsAsync: async () => {
      state =
        state.status === 'undetermined'
          ? { status: 'denied', granted: false, canAskAgain: true }
          : { status: 'granted', granted: true, canAskAgain: true };
      return state;
    },
  };
  assert.equal(await cameraAccess(permissions), 'retry');
  assert.equal(await cameraAccess(permissions), 'retry');
  assert.equal(await cameraAccess(permissions, true), 'ready');
});
