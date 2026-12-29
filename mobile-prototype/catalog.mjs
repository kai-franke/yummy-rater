import Fuse from 'fuse.js';

// Synthetic fixtures. Each shared field represents a value the sender has allowed.
function pack(index, brand, de, en, rating, again, note, shared, saved = true) {
  const code = '20000000000' + index;
  return {
    id: index,
    code: code + checksum(code),
    brand,
    de,
    en,
    rating,
    again,
    note,
    shared,
    saved,
    photo: index,
    order: 10 - index,
    wish: index === 5,
  };
}

export const seed = [
  pack(0, 'Møll', 'Haferdrink Barista', 'Barista oat milk', 5, 'yes', 'Perfekt für Cappuccino.', {
    name: 'Lisa',
    rating: 3,
    again: 'maybe',
  }),
  pack(1, 'Nuto', 'Erdnussmus', 'Peanut butter', 4, 'yes', '', {
    name: 'Ben',
    rating: 5,
    again: 'yes',
  }),
  pack(2, 'Cora', 'Dunkle Schokolade', 'Dark chocolate', 3, 'maybe', 'Sehr herb. Gut zum Backen.'),
  pack(3, 'Limo', 'Limette Zero', 'Lime zero', 2, 'no', ''),
  pack(4, 'Kross', 'Paprika Chips', 'Paprika chips', 5, 'yes', ''),
  pack(5, 'Nord', 'Erdbeer-Skyr', 'Strawberry skyr', null, null, ''),
  pack(6, 'Morgen', 'Knuspermüsli', 'Crunchy granola', null, null, ''),
  pack(
    7,
    'Sol',
    'Mangosaft',
    'Mango juice',
    null,
    null,
    '',
    { name: 'Lisa', rating: 5, again: 'yes', note: 'Zum Frühstück!' },
    false,
  ),
  pack(
    8,
    'Verde',
    'Basilikumpesto',
    'Basil pesto',
    null,
    null,
    '',
    { name: 'Ben', rating: 4, again: 'maybe' },
    false,
  ),
];

function checksum(body) {
  const sum = [...body].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

// Only the supported GTIN formats. Keep the scanned digits for display.
export function gtin(value) {
  const digits = value.replace(/[ -]/g, '');
  if (![8, 12, 13, 14].includes(digits.length) || !/^\d+$/.test(digits) || /^0+$/.test(digits))
    return null;
  if (checksum(digits.slice(0, -1)) !== Number(digits.at(-1))) return null;
  return digits.padStart(14, '0');
}

export const codes = (p) => (p.code ? [p.code, ...(p.aliases ?? [])] : []);

export function validateCodes(rows) {
  const seen = new Set();
  for (const p of rows) {
    for (const code of codes(p)) {
      const key = gtin(code);
      if (!key || seen.has(key)) throw Error('Invalid or duplicate barcode');
      seen.add(key);
    }
  }
}

export function lookup(rows, value) {
  const key = gtin(value);
  if (!key) return null;
  return (
    rows.find((p) => codes(p).some((code) => gtin(code) === key)) ?? {
      id: key,
      code: value.replace(/[ -]/g, ''),
      brand: '',
      note: '',
      rating: null,
      again: null,
    }
  );
}

export const title = (p, lang) => p.name || p[lang] || p.code;
export const initial = { rows: seed, lang: 'de', sort: 'latest' };

export function withoutBarcode(rows, now = Date.now(), device = 1) {
  // A repeated timestamp must never reopen a prior entry, even with the same name.
  const ids = new Set(rows.map((row) => row.id));
  const prefix = 'local-' + device + '-' + now;
  let id = prefix;
  for (let n = 1; ids.has(id); n++) id = prefix + '-' + n;
  return { id, code: '', name: '', brand: '', note: '', rating: null, wish: false, again: null };
}

export function entryState(p) {
  if (p.rating) return 'rated';
  return p.wish ? 'wish' : 'unrated';
}

// Personal notes, photos and the optional repurchase answer are independent of stars.
export function ratingFields(choice) {
  if (choice === 'wish' || choice === 'unrated') return { rating: null, wish: choice === 'wish' };
  if (!Number.isInteger(choice) || choice < 1 || choice > 5) throw Error('Invalid rating');
  return { rating: choice, wish: false };
}

export function saveEntry(rows, draft) {
  const name = draft.name?.trim();
  if (!draft.code && !name) throw Error('Missing product name');
  const entry = {
    ...draft,
    ...(name !== undefined && { name }),
    ...ratingFields(draft.rating ?? (draft.wish ? 'wish' : 'unrated')),
    saved: true,
    order: 1 + Math.max(0, ...rows.map((p) => p.order)),
  };
  return [entry, ...rows.filter((p) => p.id !== draft.id)];
}

// Keep each permission-filtered fixture with its original pack, even after linking codes.
export function opinions(p) {
  return [...(p.shared ? [{ code: p.code, shared: p.shared }] : []), ...(p.linkedShares ?? [])];
}

export function withShares(own, previous) {
  const shares = previous.flatMap(opinions);
  const rows = own.map((p) => {
    const keys = codes(p).map(gtin);
    const matches = shares.filter((s) => keys.includes(gtin(s.code)));
    const shared = matches.find((s) => gtin(s.code) === keys[0])?.shared;
    const linkedShares = matches.filter((s) => gtin(s.code) !== keys[0]);
    return { ...p, shared, linkedShares: linkedShares.length ? linkedShares : undefined };
  });
  for (const { code, shared } of shares) {
    if (lookup(rows, code).saved) continue;
    const source = lookup(seed, code);
    rows.push({
      ...source,
      shared,
      saved: false,
      note: '',
      rating: null,
      again: null,
      wish: false,
    });
  }
  return rows;
}

export function removeEntry(rows, id) {
  return withShares(
    rows.filter((p) => p.saved && p.id !== id),
    rows,
  );
}

// Immutable row arrays are replaced on edit or revocation. A weak cache avoids
// indexing the same 450 products for every keystroke.
const searches = new WeakMap();
function searchIndex(rows) {
  if (!searches.has(rows))
    searches.set(
      rows,
      new Fuse(rows, {
        keys: [
          'name',
          'brand',
          'de',
          'en',
          'note',
          'description',
          'shared.product',
          'shared.brand',
          'shared.note',
          'linkedShares.shared.product',
          'linkedShares.shared.brand',
          'linkedShares.shared.note',
        ],
        threshold: 0.33,
        ignoreLocation: true,
        ignoreDiacritics: true,
      }),
    );
  return searches.get(rows);
}
export function results({ rows, sort, lang }, query, filters) {
  const text = query.trim();
  let selected = rows;
  if (text) {
    selected = /^[\d -]+$/.test(text)
      ? rows.filter((p) =>
          codes(p).some((code) =>
            gtin(text) ? gtin(code) === gtin(text) : code.includes(text.replace(/[ -]/g, '')),
          ),
        )
      : searchIndex(rows)
          .search(text)
          .map((hit) => hit.item);
  }
  const { contact, stars, again, state, brand } = filters;
  const matches = (o) =>
    (!contact || (o.owner ?? o.name) === contact) &&
    (!stars || o.rating >= stars) &&
    (!again || o.again === again);
  const opinion = (p) =>
    !contact && p.saved
      ? p
      : opinions(p)
          .map((s) => s.shared)
          .find(matches);
  return selected
    .filter(
      (p) =>
        (!brand || p.brand === brand) &&
        (contact ? !!opinion(p) : matches(opinion(p) ?? {})) &&
        (!state || (state === 'missing' ? !p.rating : p.saved && entryState(p) === state)),
    )
    .sort((a, b) =>
      sort === 'name'
        ? title(a, lang).localeCompare(title(b, lang), lang)
        : sort === 'stars'
          ? (opinion(b)?.rating || 0) - (opinion(a)?.rating || 0)
          : b.order - a.order,
    );
}
