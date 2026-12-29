import { validateCodes } from './catalog.mjs';
import { apply } from './sync.mjs';

function validate(reply, version, sync) {
  if (reply?.device !== sync.device || reply.operation !== (sync.queue[0]?.id ?? null))
    throw Error('wrong receipt');
  if (
    !Number.isSafeInteger(reply?.version) ||
    reply.version < version ||
    typeof reply.ack !== 'boolean' ||
    typeof reply.skipped !== 'boolean'
  )
    throw Error('invalid response');
  if ((reply.ack && !sync.queue.length) || (reply.skipped && !reply.ack))
    throw Error('unexpected receipt');
  if (reply.rows === undefined) return;
  if (
    !Array.isArray(reply.rows) ||
    !reply.deleted ||
    Array.isArray(reply.deleted) ||
    Object.values(reply.deleted).some((mark) =>
      !Number.isSafeInteger(mark?.version) || mark.version < 1 ||
      mark.version > reply.version || typeof mark.device !== 'string') ||
    typeof reply.deleted !== 'object' ||
    new Set(reply.rows.map((p) => p.id)).size !== reply.rows.length ||
    reply.rows.some(
      (p) =>
        !p.saved ||
        typeof p.id !== 'string' ||
        p.shared ||
        p.linkedShares ||
        p.pendingLookup ||
        (p.ownPhoto && !/^pack-[a-z0-9-]+\.jpg$/.test(p.ownPhoto)),
    )
  )
    throw Error('invalid snapshot');
  validateCodes(reply.rows);
}

async function obtainPhotos(rows, remote, files, active) {
  for (const { ownPhoto } of rows) {
    if (!ownPhoto || files.has(ownPhoto)) continue;
    const bytes = await remote.download(ownPhoto);
    if (!active()) throw Error('cancel');
    await files.install(ownPhoto, bytes, active);
    if (!active()) throw Error('cancel');
  }
}

// Consume at most one receipt per durable local write. If interrupted after the
// server commits, the same queue head will be recognized before recomputing it.
export async function exchangeOne(data, remote, files, active = () => true) {
  const { sync } = data;
  const [command, ...rest] = sync.queue;
  if (
    data.trial ||
    (command && (command.account !== sync.account || command.device !== sync.device))
  )
    throw Error('wrong account');
  const args = {
    p_device: sync.device,
    p_command: command ?? null,
    p_version: sync.version,
    p_updates: null,
  };
  let reply = await remote.exchange(args);
  validate(reply, sync.version, sync);
  if (!active()) throw Error('cancel');
  if (!command && reply.version === sync.version && reply.rows === undefined) {
    // Restore a lost local file even if the server revision did not change.
    await obtainPhotos(data.rows, remote, files, active);
    return data;
  }
  if (!reply.rows) throw Error('incomplete');
  for (let attempt = 0; command && !reply.ack; attempt++) {
    if (attempt === 3) throw Error('busy');
    const { server, conflict, skipped } = apply(reply, command);
    if (conflict) {
      await obtainPhotos([conflict.left, conflict.right], remote, files, active);
      return { ...data, sync: { ...sync, conflict: { ...conflict, version: reply.version } } };
    }
    const updates = {};
    if (!skipped) {
      for (const { id } of command.changes) {
        const p = server.rows.find((row) => row.id === id);
        if (p?.ownPhoto && !reply.rows.some((row) => row.ownPhoto === p.ownPhoto)) {
          const bytes = await files.read(p.ownPhoto);
          if (!active()) throw Error('cancel');
          await remote.upload(p.ownPhoto, bytes);
          if (!active()) throw Error('cancel');
        }
        updates[id] = p ?? null;
      }
    }
    if (!active()) throw Error('cancel');
    const version = reply.version;
    reply = await remote.exchange({ ...args, p_version: version, p_updates: updates });
    validate(reply, version, sync);
    if (!reply.rows || !active()) throw Error('incomplete');
  }
  const next = { ...sync, queue: rest, conflict: null, skipped: sync.skipped || reply.skipped };
  // Preserve all optimistic edits until the last command is acknowledged.
  if (rest.length) return { ...data, sync: next };
  await obtainPhotos(reply.rows, remote, files, active);
  const pending = new Set(data.rows.filter((p) => p.pendingLookup).map((p) => p.id));
  const rows = reply.rows.map((p) => (pending.has(p.id) ? { ...p, pendingLookup: true } : p));
  return { ...data, rows, sync: { ...next, version: reply.version } };
}
