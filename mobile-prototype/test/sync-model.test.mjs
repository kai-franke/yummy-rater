// Executable design example only. One account, two devices, one product and one contact.
// No database, credentials, UI or network. A real server must verify access and persist atomically.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

function model() {
  let own = { rating: 4, note: 'Gut' };
  const lisa = { rating: 3, note: 'Privat' };
  let access = 'stars';
  let revision = 1;
  const receipts = new Map();

  function apply(command) {
    const { id, fields } = command;
    const seen = receipts.get(id);
    if (seen) return isDeepStrictEqual(seen.command, command) ? seen.status : 'rejected';

    let status = 'applied';
    const draft = { ...own };
    for (const [field, { before, after }] of Object.entries(fields)) {
      if (!Object.hasOwn(own, field)) {
        status = 'rejected';
        break;
      }
      if (own[field] !== before && own[field] !== after) {
        status = 'conflict';
        break;
      }
      draft[field] = after;
    }
    if (status === 'applied' && !isDeepStrictEqual(draft, own)) {
      own = draft;
      revision++;
    }
    receipts.set(id, { command: structuredClone(command), status });
    return status;
  }

  return {
    share(permission) {
      if (permission !== access) revision++;
      access = permission;
    },
    sync(lastRevision, commands = []) {
      const results = commands.map((command) => ({ id: command.id, status: apply(command) }));
      const response = { revision, results };
      if (revision === lastRevision) return response;
      // Always project from current access, even if all receipts have been seen.
      const contacts =
        access === 'none' ? [] : [access === 'stars' ? { rating: lisa.rating } : { ...lisa }];
      return { ...response, view: { own: { ...own }, contacts } };
    },
  };
}

const phone = { id: 'phone-1', fields: { rating: { before: 4, after: 5 } } };

test('Lost response, disjoint tablet edit and revocation: one write, fresh permissions', () => {
  const server = model();
  const cached = server.sync(null);
  server.sync(cached.revision, [phone]); // Response lost.
  const tablet = server.sync(cached.revision, [
    { id: 'tablet-1', fields: { note: { before: 'Gut', after: 'Aufschäumen' } } },
  ]);
  server.share('none');
  const retry = server.sync(cached.revision, [phone]);
  assert.equal(retry.revision, tablet.revision + 1);
  assert.deepEqual(retry.results, [{ id: phone.id, status: 'applied' }]);
  assert.deepEqual(retry.view, { own: { rating: 5, note: 'Aufschäumen' }, contacts: [] });
});

test('Two different ratings require a choice before any field of that command is written', () => {
  const server = model();
  const cached = server.sync(null);
  server.sync(cached.revision, [phone]);
  const conflict = server.sync(cached.revision, [
    {
      id: 'tablet-1',
      fields: {
        note: { before: 'Gut', after: 'Neu' },
        rating: { before: 4, after: 2 },
      },
    },
  ]);
  assert.equal(conflict.results[0].status, 'conflict');
  assert.deepEqual(conflict.view.own, { rating: 5, note: 'Gut' });
  const choice = server.sync(conflict.revision, [
    { id: 'choice-1', fields: { rating: { before: 5, after: 2 } } },
  ]);
  assert.equal(choice.view.own.rating, 2);
});

test('Removing access to only the note invalidates the view, unchanged polls omit the payload', () => {
  const server = model();
  server.share('stars-and-note');
  const old = server.sync(null);
  assert.equal(old.view.contacts[0].note, 'Privat');
  server.share('stars');
  const current = server.sync(old.revision);
  assert.deepEqual(current.view.contacts, [{ rating: 3 }]);
  assert.deepEqual(server.sync(current.revision), { revision: current.revision, results: [] });
});

test('A reused ID with different contents cannot silently overwrite my rating', () => {
  const server = model();
  const first = server.sync(null, [phone]);
  const wrong = server.sync(first.revision, [
    { id: phone.id, fields: { rating: { before: 5, after: 1 } } },
  ]);
  assert.equal(wrong.results[0].status, 'rejected');
  assert.equal(server.sync(null).view.own.rating, 5);
});
