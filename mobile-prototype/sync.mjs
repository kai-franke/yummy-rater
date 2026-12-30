import { codes, validateCodes, withShares } from './catalog.mjs';
import { differences, sameField, copyField, chooseFields, linkPacks } from './packs.mjs';

// Only personal entries travel. Lookup consent and work, UI settings and received
// permissions stay with the replica. The demo shares an account-local photo library.
function personal(rows) {
  return rows.filter((p) => p.saved).map(({ shared, linkedShares, pendingLookup, ...own }) => own);
}

const index = (rows) => new Map(rows.map((p) => [p.id, p]));
// PostgreSQL jsonb can reorder keys. An unchanged pack must still compare equal.
function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => equal(a[k], b[k]));
}
const replica = (device) => ({ device, version: 0, sequence: 0, queue: [] });

export function setupSync(data, account, demo, newDevice) {
  if (data.sync) {
    if (data.sync.account !== account || !!data.trial !== demo) throw Error('Wrong account');
    // 0.6.0 had no transport. Its queued native operations still used device 1.
    if (!demo && data.sync.device === 1 && newDevice) {
      const device = newDevice();
      const queue = data.sync.queue.map((op) => ({
        ...op,
        device,
        id: device + '-' + op.sequence,
      }));
      return { ...data, sync: { ...data.sync, device, queue } };
    }
    return data;
  }
  const sync = { ...replica(demo ? 1 : newDevice()), account };
  if (!demo) return enqueue({ ...data, rows: [], sync }, data);
  // Start both simulated devices from the same existing (possibly upgraded) shelf.
  const server = { account, version: 0, rows: personal(data.rows), deleted: {}, receipts: {} };
  const other = { rows: withShares(server.rows, data.rows), sync: { ...replica(2), account } };
  return { ...data, sync, trial: { server, other } };
}

export function switchDevice(data) {
  const { rows, sync, trial } = data;
  return { ...data, ...trial.other, trial: { server: trial.server, other: { rows, sync } } };
}

// Called before the single durable write for a user action, including a two-pack merge.
export function enqueue(data, next) {
  if (data.rows === next.rows) return next;
  const before = index(personal(data.rows));
  const after = index(personal(next.rows));
  const changes = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const from = before.get(id) ?? null;
    const to = after.get(id) ?? null;
    if (!equal(from, to)) changes.push({ id, from, to });
  }
  if (!changes.length) return { ...next, sync: data.sync };
  const { sync } = data;
  const sequence = sync.sequence + 1;
  const command = {
    account: sync.account,
    device: sync.device,
    id: sync.device + '-' + sequence,
    sequence,
    version: sync.version,
    changes,
  };
  return { ...next, sync: { ...sync, sequence, queue: [...sync.queue, command] } };
}

function reconcile(from, local, current) {
  let proposed = { ...current, order: Math.max(local.order, current.order) };
  const conflicts = [];
  for (const key of differences(from, local)) {
    if (sameField(current, local, key)) continue;
    const suggested = ['name', 'brand', 'description', 'preview'].includes(key);
    // An automatic suggestion cannot replace a correction or an intentional blank.
    if (suggested && !local.manual?.[key] && current.manual?.[key]) continue;
    // Two devices may automatically download a missing public image in
    // different locales. Keep the already confirmed thumbnail rather than
    // asking the person to resolve a conflict between derived previews.
    if (key === 'preview' && !local.manual?.preview && !from.preview &&
        !from.photo && local.preview && current.preview && !sameField(from, current, key)) continue;
    if (
      !sameField(from, current, key) &&
      !(suggested && local.manual?.[key] && !current.manual?.[key])
    )
      conflicts.push(key);
    proposed = copyField(proposed, local, key);
  }
  if (local.off && !equal(local.off, from.off)) {
    // Image-only attempts and text lookups can complete on different devices.
    // Merge the changed cache fields, not personal fields or stale deadlines.
    const updates = Object.fromEntries(Object.entries(local.off).filter(([key, value]) => !equal(value, from.off?.[key])));
    proposed.off = { ...current.off, ...updates };
  }
  return { proposed, conflicts };
}

// Build 12 has no operation-kind tag. A pack link moves the removed pack's
// barcode(s) to the surviving pack; a mere delete plus an edit is independent.
function isPackLink(changes) {
  if (changes.length !== 2) return false;
  const removed = changes.find((change) => !change.to)?.from;
  const aliases = changes.find((change) => change.to)?.to.aliases;
  return !!(removed?.code && aliases && codes(removed).every((code) => aliases.includes(code)));
}

function blocked(change, command, rows, deleted) {
  const mark = deleted[change.id];
  return (mark?.version > command.version && mark.device !== command.device) ||
    (!!change.from && !rows.has(change.id));
}

export function apply(server, command) {
  const rows = index(server.rows);
  const deleted = { ...server.deleted };
  const version = server.version + 1;
  const { changes } = command;
  // Match SQL's all-or-nothing deletion check before displaying a comparison.
  if (changes.some((change) => blocked(change, command, rows, deleted)))
    return { server, skipped: true };
  const merge = isPackLink(changes);
  if (merge) {
    const first = changes.find((c) => c.to);
    const second = changes.find((c) => !c.to);
    const left = rows.get(first.id);
    const right = rows.get(second.id);
    if (!left || !right) return { server, skipped: true };
    if (!equal(first.from, left) || !equal(second.from, right))
      return { server, conflict: { merge: true, left, right, keys: differences(left, right) } };
  }
  for (const { id, from, to } of changes) {
    const current = rows.get(id);
    if (!to) {
      if (!merge && current && !equal(current, from))
        return { server, conflict: { deleting: true, left: from, right: current, keys: ['deletion'] } };
      rows.delete(id);
      deleted[id] = { version, device: command.device };
    } else if (merge || !current) {
      rows.set(id, to);
    } else {
      const base = from ?? { rating: null, wish: false, again: null, note: '', brand: '' };
      const { proposed, conflicts } = reconcile(base, to, current);
      if (conflicts.length)
        return { server, conflict: { left: proposed, right: current, keys: conflicts } };
      rows.set(id, proposed);
    }
  }
  const next = [...rows.values()];
  validateCodes(next);
  return { server: { ...server, rows: next, deleted, version } };
}

// One ordered sender per replica. Keep the exact request until acknowledged,
// then only its sequence number. Never return an old snapshot on a retry.
export function deliver(server, command) {
  const { account, device, sequence } = command;
  if (account !== server.account || command.version > server.version) throw Error('Wrong scope');
  if (command.id !== device + '-' + sequence && command.id !== device + '-' + sequence + '-choice')
    throw Error('Invalid operation');
  const last = server.receipts[device];
  if (last && last.sequence >= sequence) {
    if (!equal(last.command, command)) throw Error('Reused operation');
    return { server, skipped: last.skipped };
  }
  if (sequence !== (last?.sequence ?? 0) + 1) throw Error('Out of order');
  const result = apply(server, command);
  if (result.conflict) return result;
  const receipt = { sequence, command, skipped: !!result.skipped };
  return {
    ...result,
    server: {
      ...result.server,
      receipts: { ...server.receipts, [device]: receipt },
    },
  };
}

// SQL skips the *entire* command when any source was deleted. Consume its exact
// receipt first (including on upgrade/replay). The still-valid rows become a new
// command, before any subsequent local edits. No tail command could have been
// sent by our ordered sender. The original base revision remains the deletion fence.
export function consumeReceipt(sync, reply) {
  const [head, ...rest] = sync.queue;
  const next = { ...sync, queue: rest, conflict: null, skipped: sync.skipped || reply.skipped };
  if (!reply.skipped || head.changes.length < 2 || isPackLink(head.changes)) return next;

  const rows = index(reply.rows);
  const survivors = head.changes.filter((change) => !blocked(change, head, rows, reply.deleted));
  if (!survivors.length) return next;
  const queue = [{ ...head, changes: survivors }, ...rest].map((op, i) => {
    const sequence = head.sequence + i + 1;
    return { ...op, sequence, id: op.device + '-' + sequence };
  });
  return { ...next, sequence: sync.sequence + 1, queue };
}

export function synchronize(data, loseReply = false) {
  let { sync, trial } = data;
  let { server } = trial;
  if (sync.account !== server.account || sync.version > server.version) throw Error('Wrong scope');
  if (!sync.queue.length && sync.version === server.version) return data;
  while (sync.queue.length) {
    const [command] = sync.queue;
    if (command.device !== sync.device) throw Error('Wrong device');
    const reply = deliver(server, command);
    server = reply.server;
    if (reply.conflict) {
      sync = { ...sync, conflict: { ...reply.conflict, version: server.version } };
      return { ...data, sync, trial: { ...trial, server } };
    }
    if (loseReply) return { ...data, trial: { ...trial, server } };
    server = {
      ...server,
      receipts: { ...server.receipts, [sync.device]: { sequence: command.sequence } },
    };
    sync = consumeReceipt(sync, { ...server, skipped: reply.skipped });
  }
  const local = index(data.rows);
  const rows = withShares(server.rows, data.rows).map((p) =>
    p.saved && local.get(p.id)?.pendingLookup ? { ...p, pendingLookup: true } : p,
  );
  return { ...data, rows, sync: { ...sync, version: server.version }, trial: { ...trial, server } };
}

export function resolve(data, choices) {
  const { sync, trial } = data;
  const { left, right, keys, merge, deleting, version } = sync.conflict;
  if (trial && version !== trial.server.version) return synchronize(data);
  const [head, ...rest] = sync.queue;
  if (merge && !isPackLink(head.changes)) {
    // An older stored comparison called every two-row delete/edit a link.
    // Re-evaluate the exact pending request rather than merging unrelated packs.
    const recheck = { ...data, sync: { ...sync, conflict: null } };
    return trial ? synchronize(recheck) : recheck;
  }
  let changes;
  if (merge) {
    const [to] = linkPacks([left, right], left, right, choices);
    changes = [
      { id: left.id, from: left, to: personal([to])[0] },
      { id: right.id, from: right, to: null },
    ];
  } else {
    if (deleting && ![0, 1].includes(choices.deletion)) throw Error('Missing choice');
    const chosen = deleting ? (choices.deletion ? right : null) : chooseFields(left, right, keys, choices);
    changes = head.changes.map((change) => change.id === right.id
      ? { id: right.id, from: right, to: chosen }
      : change);
  }
  // No receipt existed for this attempt. Revalidate the chosen field(s) against
  // the displayed row. Keep the original revision for every deletion fence.
  const command = { ...head, id: head.device + '-' + head.sequence + '-choice', changes };
  if (!trial) return { ...data, sync: { ...sync, queue: [command, ...rest], conflict: null } };
  return synchronize({ ...data, sync: { ...sync, queue: [command, ...rest], conflict: null } });
}
