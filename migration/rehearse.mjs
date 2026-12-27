import { backup, DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { lookup } from '../mobile-prototype/catalog.mjs';
import { fixture } from './fixture.mjs';
import { collection, importSnapshot, prepare } from './import.mjs';

function check(ok, message) {
  if (!ok) throw Error(message);
}

function checkAccess(db) {
  const google = collection(db, 'google', '42');
  const github = collection(db, 'github', '42');
  const a = lookup(google, '02000000000008');
  const b = lookup(github, '2000000000008');
  check(
    google.length === 4 &&
      github.length === 2 &&
      a.rating === 5 &&
      b.rating === 2 &&
      a.preview?.length &&
      !b.preview &&
      a.id !== b.id,
    'Kontotrennung oder Scan fehlgeschlagen.',
  );
  for (const provider of ['google', 'github']) {
    check(collection(db, provider, '77') === null, 'Ungeklärtes Konto ist zugänglich.');
  }
}

function state(db) {
  return {
    accounts: db.prepare('SELECT * FROM accounts ORDER BY id').all(),
    entries: db.prepare('SELECT * FROM entries ORDER BY id').all(),
  };
}

function totals({ accounts, entries }) {
  const items = entries.map((entry) => JSON.parse(entry.item));
  return {
    accounts: accounts.length,
    locked: accounts.filter((a) => a.issue).length,
    entries: entries.length,
    ratings: items.filter((p) => p.rating !== null).length,
    notes: items.filter((p) => p.note).length,
    externalImages: items.filter((p) => p.picture?.kind === 'external').length,
    originals: entries.filter((p) => p.original).length,
    previews: entries.filter((p) => p.preview).length,
  };
}

export async function rehearse() {
  const dir = mkdtempSync(join(tmpdir(), 'yummy-a13-'));
  const target = join(dir, 'target.sqlite');
  const copy = join(dir, 'backup.sqlite');
  let db;
  try {
    const source = fixture();
    db = new DatabaseSync(target);
    prepare(db);
    const first = importSnapshot(db, source);
    checkAccess(db);
    const before = state(db);
    db.close();
    db = new DatabaseSync(target);
    const second = importSnapshot(db, source);
    check(
      second.inserted === 0 && isDeepStrictEqual(before, state(db)),
      'Die Wiederholung hat den Zielbestand verändert.',
    );
    checkAccess(db);

    await backup(db, copy);
    db.close();
    db = new DatabaseSync(copy, { readOnly: true });
    check(
      db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' &&
        db.prepare('PRAGMA foreign_key_check').all().length === 0 &&
        isDeepStrictEqual(before, state(db)),
      'Sicherung weicht vom geprüften Zielbestand ab.',
    );
    checkAccess(db);

    return {
      snapshot: source.snapshot,
      runs: [first, second].map(({ inserted }, i) => ({ run: i + 1, inserted })),
      totals: totals(before),
      accounts: second.accounts,
      entries: second.entries,
      checks: { unchanged: true, separateAccounts: true, scan: true, restored: true },
      productionApproved: false,
    };
  } finally {
    if (db?.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) console.log(JSON.stringify(await rehearse(), null, 2));
