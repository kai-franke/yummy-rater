import { collectMissingPhotos, setPendingPhotos } from './pendingPhotos.mjs';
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
  const authorized = new Set(incoming.map(sharedFile));
  const next = { ...data, sync: { ...data.sync, social: { etag, name, contacts, incoming, invited } } };
  return setPendingPhotos(next, 'shared',
    (data.sync.pendingPhotos?.shared ?? []).filter(file => authorized.has(file)));
}

// Read only the permission projection. In particular, a fresh shelf must not
// wait for the sender's JPEGs before the viewer's text and ratings can commit.
export async function refreshSharing(data, remote, active) {
  const reply = await remote.social('read', { etag:data.sync.social?.etag });
  if (!active()) throw Error('cancel');
  return installSocial(data, reply);
}

// One download per authorized pass. Remember only failures within this retry
// round, so a bad first file cannot starve the rest or create a tight loop.
// The durable pending list is never used as authorization to fetch a file.
export async function restoreOneSharedPhoto(data, remote, files, active, failed) {
  const authorized = new Map(data.sync.social.incoming.filter(p => p.photo).map(p => [sharedFile(p),p]));
  const missing = await collectMissingPhotos([...authorized.keys()], files, null, active);
  const available = missing.filter(name => !failed.has(name));
  const [name] = available;
  let pending = missing;
  if (name) {
    const {owner, photo} = authorized.get(name);
    let latest = data;
    const errors = await collectMissingPhotos([name], files, async () => {
      const bytes = await remote.sharedPhoto(owner,photo);
      if (!active()) throw Error('cancel');
      // A slow response can outlive the permission used for its request.
      // Revalidate before allowing the native installer to publish the bytes.
      latest = await refreshSharing(data, remote, active);
      if (latest !== data) throw Error('changed projection');
      return bytes;
    }, active);
    if (latest !== data) return {data:latest};
    if (errors.length) failed.add(name);
    else pending = missing.filter(file => file !== name);
  }
  return { data:setPendingPhotos(data, 'shared', pending), more:available.length > 1 };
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

// Navigation remembers the personal starting point and the identity of the
// projection, never a copy of another person's opinion or product description.
export function openDetail(data, projected) {
  return { own: stripIncoming(personalDraft(data, projected)), sourceId: projected.id };
}
export function detailItem({ own, sourceId }, rows) {
  const saved = rows.find(row => row.saved && row.id === own.id);
  const projected = saved ?? (own.code
    ? rows.find(row => codes(row).some(c => gtin(c) === gtin(own.code)))
    : rows.find(row => row.id === sourceId));
  return { ...(saved ?? own), shared: projected?.shared, linkedShares: projected?.linkedShares };
}

// Only the confirmed outgoing grant is edited. The server compares both
// stamp and shelf revision in one transaction. Narrowing a grant needs no
// outbox flush. Expansion also requires a current, saved, rated product.
export function photoGrant(data, read, selected, id, enabled) {
  const {sync} = data;
  const contact = sync.social?.contacts.find(c => c.peer === selected.peer);
  if (!read || read.etag !== sync.social?.etag || !Number.isSafeInteger(read.version) ||
      read.version < sync.version || !selected.stamp || contact?.stamp !== selected.stamp)
    throw Error('stale permission');
  if (typeof enabled !== 'boolean' || typeof contact.all !== 'boolean' ||
      !Array.isArray(contact.items) || contact.items.some(i => !i || typeof i.id !== 'string' ||
        !i.id || typeof i.note !== 'boolean' || typeof i.photo !== 'boolean') ||
      new Set(contact.items.map(i => i.id)).size !== contact.items.length)
    throw Error('invalid permission');
  const current = contact.items.find(i => i.id === id);
  if (enabled && (read.version !== sync.version ||
      !data.rows.some(p => p.saved && p.id === id && p.rating) ||
      sync.queue.some(op => op.changes.some(change => change.id === id)) ||
      [sync.conflict?.left?.id, sync.conflict?.right?.id].includes(id)
  )) throw Error('stale product');
  if (!!current?.photo === enabled) throw Error('unchanged');
  const items = current
    ? contact.items.map(i => i.id === id ? {...i, photo:enabled} : i)
    : [...contact.items, {id, note:false, photo:true}];
  return { peer:contact.peer, stamp:contact.stamp, revision:read.version, all:contact.all,
    items:items.filter(i => i.id !== id || !contact.all || i.note || i.photo) };
}
