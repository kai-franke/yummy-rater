import { isDeepStrictEqual } from 'node:util';
import { gtin } from '../mobile-prototype/catalog.mjs';

// This target is for a single frozen rehearsal snapshot. It never accepts live updates.
export function prepare(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, legacy TEXT NOT NULL UNIQUE, profile TEXT NOT NULL,
      provider TEXT, subject TEXT, issue TEXT,
      UNIQUE(provider, subject)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts(id),
      legacy TEXT NOT NULL, raw TEXT NOT NULL, item TEXT NOT NULL, barcode TEXT,
      issues TEXT NOT NULL, original BLOB, preview BLOB,
      UNIQUE(owner, legacy), UNIQUE(owner, barcode)
    ) STRICT;
  `);
}

function validId(id) {
  return typeof id === 'string' && id.trim().length > 0;
}

function checkKeys(rows) {
  const ids = rows.map((row) => row._id);
  if (!ids.every(validId) || new Set(ids).size !== ids.length)
    throw Error('Fehlende oder doppelte Quell-ID. Zuerst eine stabile Zuordnung festlegen.');
}

function identity(user, proofs) {
  const matches = proofs.filter((p) => p.user === user._id);
  const proof = matches[0];
  const ids = [user.provider_id, ...(Array.isArray(user.provider_ids) ? user.provider_ids : [])];
  if (
    matches.length !== 1 ||
    !['github', 'google'].includes(proof.provider) ||
    !validId(proof.subject) ||
    !ids.includes(proof.subject)
  ) {
    return { provider: null, subject: null, issue: 'unverified-account' };
  }
  const { provider, subject } = proof;
  if (proofs.some((p) => p.user !== user._id && p.provider === provider && p.subject === subject))
    return { provider: null, subject: null, issue: 'conflicting-account' };
  return { provider, subject, issue: null };
}

function photo(user, product, media, issues) {
  const { image, public_id } = product;
  if (!image && !public_id) return {};
  const matches = media.filter((m) => m.user === user && m.product === product._id);
  const file = matches.length === 1 && matches[0];
  if (file && public_id && file.public_id === public_id) {
    if (file.original?.length && file.preview?.length)
      return { kind: 'own', original: file.original, preview: file.preview };
    issues.push('missing-file');
  } else if (file && !public_id && file.image === image && file.source && file.license) {
    return { kind: 'external', image, source: file.source, license: file.license };
  } else {
    issues.push('unverified-image');
  }
  return {};
}

function products(userId, rows = [], media) {
  checkKeys(rows);
  const codes = rows.map(({ ean }) => {
    if (typeof ean === 'string' && /^\d+$/.test(ean)) return gtin(ean);
    if (Number.isSafeInteger(ean) && ean > 0) return gtin(String(ean));
    return null;
  });
  const seen = new Set();
  const duplicates = new Set();
  for (const code of codes) {
    if (!code) continue;
    if (seen.has(code)) duplicates.add(code);
    seen.add(code);
  }

  return rows.map((product, index) => {
    const { ean, user_rating, name, brand, description, user_note, createdAt, updatedAt } = product;
    const issues = [];
    let barcode = codes[index];
    if (barcode && duplicates.has(barcode)) {
      issues.push('duplicate-code');
      barcode = null;
    } else if (ean != null && !barcode) {
      // A possible lost zero is a review case, never an instruction to add a code.
      const lostZero = Number.isSafeInteger(ean) && ean > 0 && gtin('0' + ean);
      issues.push(lostZero ? 'possible-leading-zero' : 'invalid-code');
    }
    let rating = null;
    if (Number.isInteger(user_rating) && user_rating >= 1 && user_rating <= 5) rating = user_rating;
    else if (user_rating != null && user_rating !== 0) issues.push('invalid-rating');

    const { original = null, preview = null, ...picture } = photo(userId, product, media, issues);
    const item = {
      name,
      brand,
      description,
      createdAt,
      updatedAt,
      note: user_note ?? '',
      code: barcode ? String(ean) : null,
      rating,
      again: null,
      wish: false,
      saved: true,
      picture: picture.kind ? picture : null,
    };
    return {
      legacy: product._id,
      raw: JSON.stringify(product),
      item: JSON.stringify(item),
      barcode,
      issues: JSON.stringify(issues),
      original,
      preview,
    };
  });
}

// Verify the actual stored owner, fields and media even on a repeated import.
function verify(stored, expected) {
  for (const [key, value] of Object.entries(expected)) {
    const actual = stored[key] instanceof Uint8Array ? Buffer.from(stored[key]) : stored[key];
    if (!isDeepStrictEqual(actual, value)) throw Error('Abweichung beim Inhaltsvergleich: ' + key);
  }
  return stored.id;
}

export function importSnapshot(db, { users, proofs, media }) {
  checkKeys(users);
  if (!users.length) throw Error('Leerer Quellstand.');
  const addUser = db.prepare(`INSERT INTO accounts (legacy, profile, provider, subject, issue)
    VALUES ($legacy, $profile, $provider, $subject, $issue) ON CONFLICT(legacy) DO NOTHING`);
  const addEntry = db.prepare(`INSERT INTO entries
    (owner, legacy, raw, item, barcode, issues, original, preview)
    VALUES ($owner, $legacy, $raw, $item, $barcode, $issues, $original, $preview)
    ON CONFLICT(owner, legacy) DO NOTHING`);
  const findUser = db.prepare('SELECT * FROM accounts WHERE legacy = ?');
  const findEntry = db.prepare('SELECT * FROM entries WHERE owner = ? AND legacy = ?');
  const accounts = [];
  const entries = [];
  let inserted = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const repeated = !!db.prepare('SELECT 1 FROM accounts LIMIT 1').get();
    for (const user of users) {
      const { products: rows, ...profile } = user;
      const account = {
        legacy: user._id,
        profile: JSON.stringify(profile),
        ...identity(user, proofs),
      };
      inserted += addUser.run(account).changes;
      const owner = verify(findUser.get(user._id), account);
      accounts.push({ source: user._id, target: owner, issue: account.issue });
      for (const entry of products(user._id, rows, media)) {
        const record = { owner, ...entry };
        inserted += addEntry.run(record).changes;
        const target = verify(findEntry.get(owner, entry.legacy), record);
        entries.push({ owner, source: entry.legacy, target, issues: JSON.parse(entry.issues) });
      }
    }
    if (repeated && inserted) throw Error('Zusätzliches Quellobjekt oder fehlender Zieldatensatz.');
    if (
      db.prepare('SELECT count(*) n FROM accounts').get().n !== accounts.length ||
      db.prepare('SELECT count(*) n FROM entries').get().n !== entries.length
    )
      throw Error('Quellobjekt fehlt im wiederholten Abzug.');
    db.exec('COMMIT');
    return { inserted, accounts, entries };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// Test seam for a provider-verified identity. No lookup by email or local ID alone.
export function collection(db, provider, subject) {
  const account = db
    .prepare('SELECT id FROM accounts WHERE provider = ? AND subject = ?')
    .get(provider, subject);
  if (!account) return null;
  return db
    .prepare('SELECT id, item, preview FROM entries WHERE owner = ? ORDER BY id')
    .all(account.id)
    .map(({ id, item, preview }) => ({ id, ...JSON.parse(item), preview }));
}
