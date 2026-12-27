import { codes, saveEntry, withShares, validateCodes } from './catalog.mjs';

// A status and its stars are one choice. Keep source metadata with the selected value.
export const fields = {
  rating: ['rating', 'wish'],
  again: ['again'],
  note: ['note'],
  name: ['name', 'de', 'en'],
  brand: ['brand'],
  description: ['description'],
  ownPhoto: ['ownPhoto'],
  preview: ['preview', 'photo'],
};

export function sameField(a, b, field) {
  return (
    fields[field].every((key) => (a[key] ?? null) === (b[key] ?? null)) &&
    !!a.manual?.[field] === !!b.manual?.[field]
  );
}

export function copyField(target, source, field) {
  const next = { ...target };
  for (const key of fields[field]) next[key] = source[key];
  if (target.manual?.[field] || source.manual?.[field]) {
    next.manual = { ...target.manual };
    if (source.manual?.[field]) next.manual[field] = true;
    else delete next.manual[field];
  }
  return next;
}

export function differences(left, right) {
  return Object.keys(fields).filter((key) => !sameField(left, right, key));
}

export function chooseFields(left, right, keys, choices) {
  let result = left;
  for (const key of keys) {
    if (![0, 1].includes(choices[key])) throw Error('Missing choice');
    if (choices[key] === 1) result = copyField(result, right, key);
  }
  return result;
}

export function linkPacks(rows, left, right, choices) {
  if (left.id === right.id || ![left, right].every((p) => p.saved && p.code && rows.includes(p)))
    throw Error('Invalid pack');
  const selected = chooseFields(left, right, differences(left, right), choices);
  const merged = {
    ...selected,
    aliases: [...codes(left).slice(1), ...codes(right)],
    off: left.off ?? right.off,
    pendingLookup: left.pendingLookup || right.pendingLookup,
  };
  const own = rows.filter((p) => p.saved && p.id !== right.id);
  const result = withShares(saveEntry(own, merged), rows);
  validateCodes(result);
  return result;
}
