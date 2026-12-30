// Device-only work. The server row (or authorized shared projection), not
// this list, decides what may be downloaded. Never enqueue cache repairs.
export function setPendingPhotos(data, scope, names) {
  const previous = data.sync.pendingPhotos?.[scope] ?? [];
  if (previous.length === names.length && names.every((n,i) => n === previous[i])) return data;
  return { ...data, sync: { ...data.sync, pendingPhotos: { ...data.sync.pendingPhotos, [scope]:names } } };
}

export async function collectMissingPhotos(names, files, download, active) {
  const missing = [];
  for (const name of new Set(names.filter(Boolean))) {
    if (!active()) throw Error('cancel');
    try {
      if (files.has(name)) continue;
      if (download) {
        const bytes = await download(name);
        if (!active()) throw Error('cancel');
        await files.install(name, bytes, active);
        if (!active()) throw Error('cancel');
        if (files.has(name)) continue;
      }
    } catch (error) {
      if (!active() || ['cancel','reauth','identity','closing','erased'].includes(error?.message))
        throw error;
      // Decoder, file system or transfer failed for this file, not the shelf.
    }
    missing.push(name);
  }
  return missing;
}
