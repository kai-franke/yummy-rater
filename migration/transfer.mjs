import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { gtin, validateCodes } from '../mobile-prototype/catalog.mjs';
import { setupSync } from '../mobile-prototype/sync.mjs';
import { exchangeOne } from '../mobile-prototype/remote.mjs';

const key = (...ids) => createHash('sha256').update(JSON.stringify(ids)).digest('hex');
const jpeg = (bytes) =>
  bytes?.[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217;

// Binding is issued by an operator after independently verifying the provider's
// subject on BOTH sides. It is not the Supabase identity UUID or an email match.
export function plan(db, { legacy, provider, subject, account, device }) {
  const user = db
    .prepare('select * from accounts where legacy=? and provider=? and subject=?')
    .get(legacy, provider, subject);
  if (!user || user.issue || !account?.includes('-' + provider + '-') || !device)
    throw Error('locked');
  const files = new Map(),
    origins = new Map();
  const records = db.prepare('select * from entries where owner=? order by legacy').all(user.id);
  const rows = records.map((e, i) => {
    const p = JSON.parse(e.item);
    if (JSON.parse(e.issues).length || (!p.code && !p.name?.trim())) throw Error('review required');
    const id = e.barcode ?? 'local-' + key(legacy, e.legacy);
    origins.set(id, JSON.parse(e.raw));
    const row = {
      id,
      code: p.code ?? '',
      name: p.name ?? '',
      brand: p.brand ?? '',
      description: p.description ?? '',
      rating: p.rating,
      again: null,
      wish: false,
      note: p.note,
      saved: true,
      order: i + 1,
    };
    row.manual = Object.fromEntries(
      ['name', 'brand', 'description'].filter((k) => row[k]).map((k) => [k, true]),
    );
    if (e.original) {
      if (!jpeg(e.original) || e.original.length > 10485760) throw Error('JPEG conversion review');
      row.ownPhoto =
        'pack-' + key(legacy, e.legacy, key(Buffer.from(e.original).toString('base64'))) + '.jpg';
      files.set(row.ownPhoto, e.original);
    }
    return row;
  });
  validateCodes(rows);
  return { legacy, account, device, rows, origins, files, profile: JSON.parse(user.profile) };
}

// One stable command. Repeating an acknowledged transfer only reads the target.
// Never merge onto an occupied shelf, even if a writer races the initial probe.
export async function transfer(batch, remote) {
  const { account, device, rows, files } = batch;
  const local = setupSync({ rows, lang: 'de', sort: 'latest' }, account, false, () => device);
  const guarded = {
    ...remote,
    async exchange(args) {
      const reply = await remote.exchange(args);
      if (reply.version !== 0 && !reply.ack) throw Error('occupied target');
      return reply;
    },
  };
  const result = await exchangeOne(local, guarded, {
    read: (name) => files.get(name),
    has: (name) => files.has(name),
    install() {
      throw Error('unknown file');
    },
  });
  const sorted = (list) => [...list].sort((a, b) => a.id.localeCompare(b.id));
  if (
    result.sync.queue.length ||
    result.sync.skipped ||
    !isDeepStrictEqual(sorted(rows), sorted(result.rows))
  )
    throw Error('transfer mismatch');
  for (const [name, bytes] of files)
    if (!Buffer.from(await remote.download(name)).equals(bytes)) throw Error('photo mismatch');
  return result;
}

// Reconstruct a separate copy for review. Keep all non-representable changes
// alongside it. Never write directly to the live legacy system.
export function returnCopy(
  batch,
  state,
  { confirmedDevices, expectedDevices, deleted, media = new Map() },
) {
  if (
    !expectedDevices?.length ||
    !isDeepStrictEqual([...confirmedDevices].sort(), [...expectedDevices].sort()) ||
    state.sync.account !== batch.account ||
    state.sync.queue.length ||
    state.sync.conflict ||
    state.sync.skipped
  )
    throw Error('unfinished sync');
  const rows = state.rows.filter((p) => p.saved);
  validateCodes(rows);
  const ids = new Set(rows.map((p) => p.id));
  if (ids.size !== rows.length) throw Error('duplicate');
  const missing = batch.rows.filter((p) => !ids.has(p.id));
  if (!isDeepStrictEqual(missing.map((p) => p.id).sort(), [...deleted].sort()))
    throw Error('unconfirmed deletion');
  const blockers = new Set();
  if (state.sync.social?.contacts?.length) blockers.add('contacts');
  const products = rows.map((row) => {
    const before = batch.rows.find((p) => p.id === row.id);
    const original = batch.origins.get(row.id);
    if (!original) blockers.add('new-id');
    if (row.wish || row.again || row.aliases?.length) blockers.add('mobile-fields');
    if (row.ownPhoto !== before?.ownPhoto) {
      if (row.ownPhoto && !media.get(row.ownPhoto)?.length) throw Error('missing media');
      blockers.add('photo-change');
    }
    if (row.code && (!gtin(row.code) || String(Number(row.code)) !== row.code))
      blockers.add('numeric-code');
    if (original && isDeepStrictEqual(row, before)) return original;
    const product = {
      ...original,
      name: row.name,
      brand: row.brand,
      description: row.description,
      user_rating: row.rating ?? 0,
      user_note: row.note,
    };
    if (row.code) product.ean = Number(row.code);
    if (row.ownPhoto !== before?.ownPhoto) {
      delete product.image;
      delete product.public_id;
    }
    return product;
  });
  return {
    copy: { ...batch.profile, products },
    deleted: missing.map((p) => batch.origins.get(p.id)._id),
    blockers: [...blockers],
    sidecar: { rows, media, contacts: state.sync.social?.contacts ?? [] },
    productionApproved: false,
  };
}
