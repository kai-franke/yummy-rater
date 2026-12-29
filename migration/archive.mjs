// Isolated, file-based intake. This program has no database URL or cloud credentials.
import { createHash } from 'node:crypto';
import { backup, DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importSnapshot, prepare } from './import.mjs';
import { isDeepStrictEqual } from 'node:util';

const sum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const inside = (base, file) => file === base || file.startsWith(base + sep);
const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));

function checkName(path) {
  if (
    typeof path !== 'string' ||
    /[\\:\x00-\x1f]/.test(path) ||
    path.split('/').some((name) => !name || name === '.' || name === '..')
  )
    throw Error('unsafe source name');
}

// Extract only into a new private directory. Verify the archive without access
// to the original snapshot, then re-import the extracted files for comparison.
export function recover(file, output) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('pragma trusted_schema=off');
    if (
      db.prepare('pragma integrity_check').get().integrity_check !== 'ok' ||
      db.prepare('pragma foreign_key_check').all().length
    )
      throw Error('damaged database');
    const files = db.prepare('select name, bytes, digest from source_files').all();
    for (const row of files) {
      checkName(row.name);
      if (sum(row.bytes) !== row.digest) throw Error('damaged file');
    }
    const dir = outputDirectory(output);
    for (const row of files) {
      const path = join(dir, row.name);
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(path, row.bytes, { flag: 'wx', mode: 0o600 });
    }
    const { source, assets } = loadDirectory(dir);
    if (files.length !== assets.size + 1) throw Error('unexpected files');
    const fresh = new DatabaseSync(':memory:');
    try {
      prepare(fresh);
      importSnapshot(fresh, source);
      for (const table of ['accounts', 'entries']) {
        const sql = 'select * from ' + table + ' order by id';
        if (!isDeepStrictEqual(fresh.prepare(sql).all(), db.prepare(sql).all()))
          throw Error('restore mismatch');
      }
    } finally {
      fresh.close();
    }
    return { ...inventory(source), restored: true, productionApproved: false };
  } finally {
    db.close();
  }
}

export function loadDirectory(folder) {
  const dir = realpathSync(folder);
  function read(path) {
    checkName(path);
    const file = realpathSync(join(dir, path));
    if (!inside(dir, file)) throw Error('outside snapshot');
    return readFileSync(file);
  }
  const manifest = read('snapshot.json');
  const spec = JSON.parse(manifest);
  if (
    !spec.snapshot ||
    !Array.isArray(spec.users) ||
    !Array.isArray(spec.proofs) ||
    !Array.isArray(spec.media)
  )
    throw Error('missing manifest');
  const objectId = (value) => (typeof value === 'string' ? value : value?.$oid);
  const users = spec.users.map((u) => ({
    ...u,
    _id: objectId(u._id),
    products: (u.products ?? []).map((p) => ({ ...p, _id: objectId(p._id) })),
  }));
  const assets = new Map();
  function load(ref) {
    if (!ref) return;
    const bytes = read(ref.file);
    if (sum(bytes) !== ref.sha256 || !bytes.length) throw Error('media integrity');
    assets.set(ref.file, bytes);
    return bytes;
  }
  const media = spec.media.map((m) => {
    if (!users.find((u) => u._id === m.user)?.products.some((p) => p._id === m.product))
      throw Error('orphan manifest row');
    return { ...m, original: load(m.original), preview: load(m.preview) };
  });
  if (spec.proofs.some((p) => !users.some((u) => u._id === p.user))) throw Error('orphan proof');
  return { source: { ...spec, users, media }, assets, manifest };
}

export function inventory(source) {
  const products = source.users.flatMap((u) => u.products ?? []);
  const bytes = (key) => source.media.reduce((n, m) => n + (m[key]?.length || 0), 0);
  return {
    accounts: source.users.length,
    providerArrays: source.users.filter((u) => Array.isArray(u.provider_ids)).length,
    entries: products.length,
    ratings: products.filter(
      (p) => Number.isInteger(p.user_rating) && p.user_rating >= 1 && p.user_rating <= 5,
    ).length,
    notes: products.filter((p) => p.user_note).length,
    uploads: products.filter((p) => p.public_id).length,
    originalBytes: bytes('original'),
    previewBytes: bytes('preview'),
  };
}

// A delta is a review list, not permission to propagate a deletion.
export function delta(before, after) {
  function records(source) {
    const map = new Map();
    for (const { _id, products, ...profile } of source.users) {
      map.set(JSON.stringify([_id]), {
        profile,
        proofs: source.proofs.filter((p) => p.user === _id),
      });
      for (const p of products ?? [])
        map.set(JSON.stringify([_id, p._id]), {
          product: p,
          media: source.media.filter((m) => m.user === _id && m.product === p._id),
        });
    }
    return map;
  }
  const a = records(before),
    b = records(after);
  const changes = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    if (!isDeepStrictEqual(a.get(key), b.get(key)))
      changes.push({
        source: JSON.parse(key),
        kind: !a.has(key) ? 'insert' : !b.has(key) ? 'delete' : 'change',
      });
  }
  return changes;
}

function outputDirectory(path) {
  const target = resolve(path);
  const parent = realpathSync(dirname(target));
  if (inside(root, parent) || relative(parent, target).startsWith('..'))
    throw Error('unsafe target');
  mkdirSync(target, { mode: 0o700 });
  return target;
}

export async function stage(folder, output, previous) {
  const { source, assets, manifest } = loadDirectory(folder);
  const dir = outputDirectory(output);
  const file = join(dir, 'target.sqlite');
  const copy = join(dir, 'restore.sqlite');
  const db = new DatabaseSync(file);
  try {
    prepare(db);
    const first = importSnapshot(db, source);
    db.exec(
      'create table source_files(name text primary key, bytes blob not null, digest text not null) strict',
    );
    const insert = db.prepare('insert into source_files values(?,?,?)');
    insert.run('snapshot.json', manifest, sum(manifest));
    for (const [name, bytes] of assets) insert.run(name, bytes, sum(bytes));
    const changes = previous ? delta(loadDirectory(previous).source, source) : [];
    writeFileSync(join(dir, 'review.json'), JSON.stringify({ ...first, changes }, null, 2), {
      flag: 'wx',
      mode: 0o600,
    });
    await backup(db, copy);
    const restored = new DatabaseSync(copy);
    try {
      if (
        restored.prepare('pragma integrity_check').get().integrity_check !== 'ok' ||
        restored.prepare('pragma foreign_key_check').all().length ||
        importSnapshot(restored, source).inserted !== 0
      )
        throw Error('restore failed');
      const rows = restored.prepare('select * from source_files').all();
      if (
        rows.length !== assets.size + 1 ||
        rows.some(
          (r) =>
            sum(r.bytes) !== r.digest ||
            !Buffer.from(r.bytes).equals(
              r.name === 'snapshot.json' ? manifest : assets.get(r.name),
            ),
        )
      )
        throw Error('restore mismatch');
    } finally {
      restored.close();
    }
    return {
      ...inventory(source),
      changes: changes.length,
      restored: true,
      locked: first.accounts.filter((a) => a.issue).length,
      review: first.entries.filter((e) => e.issues.length).length,
      productionApproved: false,
    };
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  process.umask(0o077);
  try {
    const [folder, output, previous] = process.argv.slice(2);
    const result =
      folder === '--restore' ? recover(output, previous) : await stage(folder, output, previous);
    console.log(JSON.stringify(result));
  } catch {
    console.error(
      'Import gestoppt. Manifest, Nachweise, Mediendateien und neuen Zielordner außerhalb des Projekts prüfen.',
    );
    process.exitCode = 1;
  }
}
