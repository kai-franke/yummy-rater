// SQLite owns the references. Only release old files after a successful transaction.
// A draft may still be open when product suggestions are saved in the background.
export function photoLibrary(files) {
  let saved = new Set();
  const names = (rows) => new Set(rows.map((p) => p.ownPhoto).filter(Boolean));
  function discard(name) {
    if (!name || saved.has(name)) return;
    try {
      files.remove(name);
    } catch {
      // Retry orphan cleanup on the next successful load.
    }
  }
  function restore(rows) {
    saved = names(rows);
    try {
      files.list().forEach(discard);
    } catch {
      // Unavailable storage must not block reading ratings.
    }
  }
  function persist(state, write) {
    const next = names(state.rows);
    for (const name of next) {
      if (!saved.has(name) && !files.exists(name)) throw Error('Photo unavailable');
    }
    write(state);
    const previous = saved;
    saved = next;
    previous.forEach(discard);
  }
  return { restore, persist, discard };
}
