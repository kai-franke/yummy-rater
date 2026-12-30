import { Zip, ZipPassThrough, strToU8 } from 'fflate';
import { replicaShelf } from './accounts.mjs';
import { stripIncoming } from './social.mjs';

const quote = (value) => {
  const raw = String(value ?? '');
  // Keep leading zeros and defuse spreadsheet formulas. JSON retains exact values.
  const text = /^[\s\uFEFF]*[=+@-]|^0\d|^[\r\n\t]/.test(raw) ? "'" + raw : raw;
  return '"' + text.replaceAll('"', '""') + '"';
};
export function backup(data, account, consent) {
  const { name, contacts = [] } = data.sync.social ?? {};
  let shelf = account.shelf;
  if (data.sync.binding !== undefined) {
    // The 0.8 session pointer may predate the first online shelf confirmation.
    shelf = replicaShelf(data.sync);
    const hasProof = account.shelf !== undefined || account.subject !== undefined;
    if (account.id !== data.sync.account ||
      (hasProof && (account.shelf !== shelf || account.subject !== data.sync.binding.subject)))
      throw Error('identity');
  }
  return {
    format: 'yummy-rater/1',
    created: new Date().toISOString(),
    account: { id: account.id, provider: account.provider, ...(shelf && { shelf }), name },
    preferences: { language: data.lang, sort: data.sort, openFoodFacts: consent },
    contacts: contacts.map(({ peer, all, items }) => ({ peer, all, items })),
    entries: data.rows.filter((p) => p.saved).map(stripIncoming),
    pending: data.sync.queue.length,
    conflict: !!data.sync.conflict,
  };
}

export async function archive(snapshot, photos, write) {
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    write(chunk);
  });
  function add(name, bytes) {
    const file = new ZipPassThrough(name);
    zip.add(file);
    file.push(bytes, true);
  }
  const keys = [
    'id',
    'code',
    'aliases',
    'name',
    'brand',
    'description',
    'rating',
    'wish',
    'again',
    'note',
    'ownPhoto',
    'order',
  ];
  const lines = snapshot.entries.map((p) =>
    keys.map((k) => quote(k === 'aliases' ? p.aliases?.join(' ') : p[k])).join(','),
  );
  add('entries.csv', strToU8('\ufeff' + [keys.join(','), ...lines].join('\r\n') + '\r\n'));
  add('backup.json', strToU8(JSON.stringify(snapshot, null, 2)));
  for (const name of new Set(snapshot.entries.map((p) => p.ownPhoto).filter(Boolean))) {
    if (!/^pack-[a-z0-9-]+\.jpg$/.test(name)) throw Error('photo');
    const bytes = await photos.read(name);
    if (!bytes?.length) throw Error('missing photo');
    add('photos/' + name, bytes);
  }
  zip.end();
}

export async function erase(remote, ticket) {
  if (!ticket) throw Error('ticket');
  let state = await remote.account('close', ticket);
  let previous;
  while (state.closing && state.receipt === ticket) {
    if (!state.objects.length) {
      const result = await remote.account('finish', ticket);
      if (result?.erased === true) return;
      break;
    }
    if (previous === state.objects[0]) break;
    previous = state.objects[0];
    await remote.removeFiles(state.objects);
    state = await remote.account('inspect');
  }
  throw Error('incomplete');
}

// Always check the old random ticket after a revoked session. Login expiry,
// missing network and a missing receipt never imply account deletion.
export async function inspect(data, remote, active) {
  const ticket = data.sync.ticket;
  let info;
  try {
    info = await remote.account('inspect');
  } catch (error) {
    if (ticket && error.message === 'reauth' && (await remote.erased(ticket)) === true)
      throw Error('erased');
    throw error;
  }
  if (!info?.receipt || (ticket && info.receipt !== ticket)) throw Error('identity');
  if (info.closing) throw Error('closing');
  if (!ticket) return { ...data, sync: { ...data.sync, ticket: info.receipt } };
  if (active() && info.objects.length && !data.sync.queue.length)
    // A temporary housekeeping failure must not block removal of revoked shares.
    await remote.removeFiles(info.objects).catch(() => {});
  return data;
}
