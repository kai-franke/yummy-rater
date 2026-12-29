import { gtin, validateCodes } from './catalog.mjs';
import { localChange } from './outbox.mjs';

// A local, single-user database for the device trial. Both settings and entries
// must reach durable storage before we confirm a save to the person at the shelf.
export function openCollection(db, readLegacy, newOperationId) {
  db.execSync(`
    PRAGMA secure_delete = ON;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK(id=1), lang TEXT NOT NULL, sort TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_state (
      id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY NOT NULL, gtin TEXT UNIQUE, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outbox (
      sequence INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT UNIQUE NOT NULL, payload TEXT NOT NULL
    );
  `);

  function load() {
    const [settings] = db.getAllSync('SELECT lang, sort FROM settings WHERE id=1');
    if (!settings) {
      const previous = readLegacy?.() ?? null;
      if (previous) persist(previous, false);
      return previous;
    }
    const rows = db
      .getAllSync('SELECT payload FROM entries')
      .map((item) => JSON.parse(item.payload));
    const [state] = db.getAllSync('SELECT payload FROM sync_state WHERE id=1');
    return { ...settings, rows, ...(state && JSON.parse(state.payload)) };
  }

  function persist({ lang, sort, rows, sync, trial }, recordChanges = true) {
    db.execSync('BEGIN IMMEDIATE');
    try {
      // The old local-only prototype used outbox. Once setupSync has prepared
      // the shelf, its queue is the only writer, including on remote refresh.
      const recordLegacy = !sync && newOperationId && recordChanges &&
        db.getAllSync('SELECT id FROM settings WHERE id=1').length > 0;
      db.runSync('INSERT OR REPLACE INTO settings (id,lang,sort) VALUES (1,?,?)', lang, sort);
      if (sync) {
        db.runSync(
          'INSERT OR REPLACE INTO sync_state VALUES (1,?)',
          JSON.stringify({ sync, trial }),
        );
      }
      validateCodes(rows);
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
      // Initial demo fixtures and the legacy import are not new user changes.
      if (recordLegacy) {
        for (const id of new Set([...current.keys(), ...next.keys()])) {
          const before = current.get(id);
          const after = next.get(id);
          if (before === after) continue;
          const change = localChange(before && JSON.parse(before), after && JSON.parse(after), newOperationId);
          if (change) db.runSync('INSERT INTO outbox (id,payload) VALUES (?,?)', change.id, JSON.stringify(change));
        }
      }
      db.execSync('COMMIT');
    } catch (error) {
      db.execSync('ROLLBACK');
      throw error;
    }
  }

  function pendingChanges() {
    return db.getAllSync('SELECT payload FROM outbox ORDER BY sequence').map((item) => JSON.parse(item.payload));
  }

  // Only call for IDs with a validated applied receipt for this account. Conflicts,
  // rejected commands and network errors are not acknowledgements.
  function acknowledgeApplied(ids) {
    db.execSync('BEGIN IMMEDIATE');
    try {
      for (const id of ids) db.runSync('DELETE FROM outbox WHERE id=?', id);
      db.execSync('COMMIT');
    } catch (error) {
      db.execSync('ROLLBACK');
      throw error;
    }
  }

  return { load, persist, pendingChanges, acknowledgeApplied };
}
