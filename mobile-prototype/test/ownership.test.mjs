import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { backup, archive, erase, inspect } from '../ownership.mjs';

const data = {
  rows: [
    {
      saved: true,
      code: '036000291452',
      id: '1',
      rating: 5,
      note: '=1+2',
      ownPhoto: 'pack-a.jpg',
      shared: { note: 'secret' },
      linkedShares: [{ note: 'secret' }],
    },
    { saved: false, note: 'secret' },
  ],
  sync: {
    ticket: 'ticket',
    queue: [],
    social: {
      name: 'A',
      contacts: [{ peer: 'b', name: 'secret', all: true, items: [] }],
      incoming: [{ note: 'secret' }],
    },
  },
};

test('A12: streaming archive preserves exact JSON, CSV and original bytes but no received fields or credentials', async () => {
  const snapshot = backup(data, { id: 'a', provider: 'google', refresh: 'secret' }, false);
  const chunks = [];
  const image = new Uint8Array([255, 216, 255, 217]);
  await archive(snapshot, { read: async () => image }, (bytes) => chunks.push(bytes));
  const files = unzipSync(Buffer.concat(chunks));
  assert.deepEqual(files['photos/pack-a.jpg'], image);
  const json = strFromU8(files['backup.json']);
  assert.doesNotMatch(json, /secret|ticket/);
  const p = JSON.parse(json).entries[0];
  const csv = strFromU8(files['entries.csv']);
  assert.equal(p.note, '=1+2');
  assert.match(csv, /"'036000291452"/);
  assert.match(csv, /"'=1\+2"/);
  assert.doesNotMatch(csv, /secret/);
  await assert.rejects(
    archive(snapshot, { read: async () => null }, () => {}),
    /missing/,
  );
});
test('A12: interrupted Storage cleanup can resume, never confirms without finish', async () => {
  const list = ['a', 'b'];
  const api = {
    account: async (op) =>
      op === 'finish'
        ? { erased: true }
        : { receipt: 'x', closing: true, objects: list.slice(0, 1) },
    removeFiles: async () => {},
  };
  await assert.rejects(erase(api, 'x'), /incomplete/);
  api.removeFiles = async () => list.shift();
  await erase(api, 'x');
  assert.deepEqual(list, []);
});
test('A12: only a matching deletion receipt can wipe an offline device after reauthentication fails', async () => {
  const api = {
    account: async () => {
      throw Error('reauth');
    },
    erased: async () => false,
  };
  await assert.rejects(inspect(data, api), /reauth/);
  api.erased = async (ticket) => ticket === 'ticket';
  await assert.rejects(inspect(data, api), /erased/);
  await assert.rejects(inspect({ ...data, sync: {} }, api), /reauth/);
});
