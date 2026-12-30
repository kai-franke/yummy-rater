import { codes, gtin, lookup, withoutBarcode } from './catalog.mjs';
import { replicaShelf } from './accounts.mjs';

export const invitePrefix = 'app.yummyrater.prototype://invite/';
const uuid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
export function inviteToken(value) {
  const url = value?.trim();
  if (!url?.startsWith(invitePrefix)) return null;
  const token = url.slice(invitePrefix.length);
  return new RegExp('^' + uuid + uuid + '$').test(token) ? token : null;
}

export function sharedFile(p) {
  if (!p.photo) return null;
  if (!new RegExp('^' + uuid + '$').test(p.owner) || !/^pack-[a-z0-9-]+\.jpg$/.test(p.photo))
    throw Error('photo');
  return 'shared-' + p.owner + '-' + p.photo;
}

// Install a complete view, including an empty one, before fetching any images.
// Neither an invite secret nor received fields belong in an outgoing change.
export function installSocial(data, reply) {
  const { identity, etag, name, contacts, incoming, invited } = reply;
  if (identity !== replicaShelf(data.sync) || !etag) throw Error('identity');
  if (etag === data.sync.social?.etag) return data;
  if (
    !Array.isArray(contacts) ||
    !Array.isArray(incoming) ||
    incoming.some(
      (p) =>
        !contacts.some((c) => c.peer === p.owner) ||
        !Number.isInteger(p.rating) ||
        p.rating < 1 ||
        p.rating > 5 ||
        codes(p).some((code) => !gtin(code)),
    )
  )
    throw Error('incomplete');
  incoming.forEach(sharedFile);
  return { ...data, sync: { ...data.sync, social: { etag, name, contacts, incoming, invited } } };
}

export async function refreshSharing(data, remote, files, active) {
  const social = data.sync.social;
  const next = installSocial(data, await remote.social('read', { etag: social?.etag }));
  if (next !== data || !active()) return next;
  for (const p of social.incoming) {
    const file = sharedFile(p);
    if (!file || files.has(file)) continue;
    const bytes = await remote.sharedPhoto(p.owner, p.photo);
    if (!active()) throw Error('cancel');
    await files.install(file, bytes, active);
    if (!active()) throw Error('cancel');
  }
  return data;
}

// Build a disposable shelf. A contact can link different packs than we do.
// Own rows and their aliases always win. Name-only entries have no global key.
export function shelfRows(data) {
  const incoming = data.sync.social?.incoming;
  if (!incoming?.length) return data.rows;
  const rows = data.rows.map((p) => ({ ...p }));
  const index = new Map(rows.flatMap((p) => codes(p).map((c) => [gtin(c), p])));
  for (const shared of incoming) {
    const keys = codes(shared).map(gtin);
    const targets = new Set(keys.map((key) => index.get(key)).filter(Boolean));
    const extra = codes(shared).filter((c) => !index.has(gtin(c)));
    if (!targets.size || extra.length) {
      const row = {
        id: 'received-' + shared.owner + '-' + shared.item,
        code: extra[0] ?? '',
        aliases: extra.slice(1),
        name: shared.product,
        brand: shared.brand,
        saved: false,
        note: '',
        rating: null,
        again: null,
        order: 0,
      };
      rows.push(row);
      targets.add(row);
      for (const c of extra) index.set(gtin(c), row);
    }
    for (const row of targets) {
      if (!row.shared) row.shared = shared;
      else (row.linkedShares ??= []).push({ code: shared.code, shared });
    }
  }
  return rows;
}

export function personalDraft(data, p) {
  if (!p.shared?.owner || p.saved) return p;
  const own = p.code ? lookup([], p.code) : withoutBarcode(data.rows, Date.now(), data.sync.device);
  return { ...own, shared: p.shared, linkedShares: p.linkedShares };
}
export function stripIncoming(p) {
  const { shared, linkedShares, ...own } = p;
  return own;
}
