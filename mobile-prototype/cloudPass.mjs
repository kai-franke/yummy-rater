import { exchangeOne, restoreOwnPhotos } from './remote.mjs';
import { refreshSharing, restoreOneSharedPhoto } from './social.mjs';

// Each changed projection and receipt gets its own SQLite commit before
// optional media work. Never start a shared download on a failed grant read.
export async function syncShelfPass(data, remote, files, active, failedShared) {
  let confirmed = false;
  try {
    const next = await refreshSharing(data, remote, active);
    if (next !== data) return {data:next};
    confirmed = true;
  } catch (error) {
    if (!active() || ['reauth','identity','cancel','closing','erased'].includes(error?.message))
      throw error;
  }
  if (!active()) throw Error('cancel');
  const next = data.sync.conflict
    ? await restoreOwnPhotos(data, remote, files, active)
    : await exchangeOne(data, remote, files, active);
  if (!active()) throw Error('cancel');
  if (next !== data) return {data:next};
  if (!confirmed) throw Error('unavailable');
  return restoreOneSharedPhoto(data, remote, files, active, failedShared);
}
