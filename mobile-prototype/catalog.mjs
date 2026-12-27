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

export function lookup(rows, value) {
  const key = gtin(value);
  if (!key) return null;
  return (
    rows.find((p) => p.code && gtin(p.code) === key) ?? {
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

export function withoutBarcode(rows, now = Date.now()) {
  // A repeated timestamp must never reopen a prior entry, even with the same name.
  const ids = new Set(rows.map((row) => row.id));
  let id = 'local-' + now;
  for (let n = 1; ids.has(id); n++) id = 'local-' + now + '-' + n;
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

export function removeEntry(rows, id) {
  return rows.flatMap((p) => {
    if (p.id !== id) return [p];
    if (!p.shared) return [];
    // Rebuild the contact's public product fields from its fixture, dropping my edits.
    const source = seed.find((item) => item.id === id);
    return [
      {
        ...source,
        shared: p.shared,
        saved: false,
        note: '',
        rating: null,
        again: null,
        wish: false,
      },
    ];
  });
}

export function results({ rows, sort, lang }, query, filters) {
  const text = query.trim();
  let selected = rows;
  if (text) {
    selected = /^[\d -]+$/.test(text)
      ? rows.filter(
          (p) =>
            p.code &&
            (gtin(text) ? gtin(p.code) === gtin(text) : p.code.includes(text.replace(/[ -]/g, ''))),
        )
      : new Fuse(rows, {
          keys: ['name', 'brand', 'de', 'en', 'note', 'description'],
          threshold: 0.33,
          ignoreLocation: true,
          ignoreDiacritics: true,
        })
          .search(text)
          .map((hit) => hit.item);
  }
  const { contact, stars, again, state, brand } = filters;
  const opinion = (p) => (contact ? p.shared : p.saved ? p : p.shared);
  return selected
    .filter(
      (p) =>
        (!contact || p.shared?.name === contact) &&
        (!brand || p.brand === brand) &&
        (!stars || opinion(p)?.rating >= stars) &&
        (!again || opinion(p)?.again === again) &&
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
