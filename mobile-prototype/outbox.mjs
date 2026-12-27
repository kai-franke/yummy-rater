// Local preparation only. No account data is transmitted by this module.
// Keep foreign ratings, local media paths and display/cache metadata out of commands.
function personal(row) {
  if (!row?.saved) return null;
  return {
    code: row.code || '',
    name: row.name ?? '',
    brand: row.brand ?? '',
    description: row.description ?? '',
    note: row.note ?? '',
    again: row.again ?? null,
    // These two values form one logical field; they must never conflict separately.
    opinion: { rating: row.rating ?? null, wish: row.wish === true },
  };
}

// A command describes the local edit, not a server-confirmed version. The future
// reconciliation layer must attach a verified base version before transmission.
export function localChange(before, after, newId) {
  const previous = personal(before);
  const next = personal(after);
  if (JSON.stringify(previous) === JSON.stringify(next)) return null;
  const entry = after?.id ?? before.id;
  if (!previous || !next) {
    return { id: newId(), entry, kind: next ? 'create' : 'delete', before: previous, after: next };
  }
  const fields = {};
  for (const key of Object.keys(next)) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) {
      fields[key] = { before: previous[key], after: next[key] };
    }
  }
  return { id: newId(), entry, kind: 'edit', fields };
}
