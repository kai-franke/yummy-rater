import { sharedFile } from './social.mjs';
// SQLite owns the references. Only release old files after a successful transaction.
// A draft may still be open when product suggestions are saved in the background.
export function photoLibrary(files) {
  let saved = new Set();
  function names(state) {
    const { rows, sync, trial } = Array.isArray(state) ? { rows: state } : state;
    const refs = [...rows, ...(trial?.server.rows ?? []), ...(trial?.other.rows ?? [])];
    for (const device of [sync, trial?.other.sync]) {
      if (!device) continue;
      for (const command of device.queue) {
        for (const change of command.changes) refs.push(change.from, change.to);
      }
      if (device.conflict) refs.push(device.conflict.left, device.conflict.right);
    }
    const shared = (sync?.social?.incoming ?? []).map(sharedFile);
    return new Set([...refs.map((p) => p?.ownPhoto), ...shared].filter(Boolean));
  }
  function discard(name) {
    if (!name || saved.has(name)) return;
    try {
      files.remove(name);
    } catch {
      // Retry orphan cleanup on the next successful load.
    }
  }
  function restore(state) {
    saved = names(state);
    try {
      files.list().forEach(discard);
    } catch {
      // Unavailable storage must not block reading ratings.
    }
  }
  function persist(state, write) {
    const next = names(state);
    const pending = new Set(state.sync?.pendingPhotos?.own);
    for (const name of next) {
      if (!name.startsWith('shared-') && !saved.has(name) && !pending.has(name) && !files.exists(name)) throw Error('Photo unavailable');
    }
    write(state);
    const previous = saved;
    saved = next;
    previous.forEach(discard);
  }
  return { restore, persist, discard };
}
