import { gtin } from './catalog.mjs';

// A local, single-user database for the device trial. Both settings and entries
// must reach durable storage before we confirm a save to the person at the shelf.
export function openCollection(db, readLegacy) {
  db.execSync(`
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK(id=1), lang TEXT NOT NULL, sort TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY NOT NULL, gtin TEXT UNIQUE, payload TEXT NOT NULL
    );
  `);

  function load() {
    const [settings] = db.getAllSync('SELECT lang, sort FROM settings WHERE id=1');
    if (!settings) {
      const previous = readLegacy?.() ?? null;
      if (previous) persist(previous);
      return previous;
    }
    const rows = db.getAllSync('SELECT payload FROM entries').map((item) => JSON.parse(item.payload));
    return { ...settings, rows };
  }

  function persist({ lang, sort, rows }) {
    db.execSync('BEGIN IMMEDIATE');
    try {
      db.runSync('INSERT OR REPLACE INTO settings (id,lang,sort) VALUES (1,?,?)', lang, sort);
      const current = new Map(
        db.getAllSync('SELECT id,payload FROM entries').map((item) => [item.id, item.payload]),
      );
      const next = new Map(rows.map((row) => [JSON.stringify(row.id), JSON.stringify(row)]));
      if (next.size !== rows.length) throw new Error('Duplicate entry');
      // Remove only deleted or changed entries. This also frees their unique GTINs.
      for (const [id, payload] of current) {
        if (next.get(id) !== payload) db.runSync('DELETE FROM entries WHERE id=?', id);
      }
      for (const row of rows) {
        const id = JSON.stringify(row.id);
        const payload = next.get(id);
        if (current.get(id) === payload) continue;
        const code = row.code ? gtin(row.code) : null;
        if (row.code && !code) throw new Error('Invalid barcode');
        db.runSync('INSERT INTO entries (id,gtin,payload) VALUES (?,?,?)', id, code, payload);
      }
      db.execSync('COMMIT');
    } catch (error) {
      db.execSync('ROLLBACK');
      throw error;
    }
  }

  return { load, persist };
}
