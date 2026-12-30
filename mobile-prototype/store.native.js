import { exportFile } from './export';
import { deleteDatabaseSync, openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { openPhotos } from './photos';
import { openCollection } from './offline.mjs';
import { accountSessions } from './accounts.mjs';
import { auth } from './auth';

const key = auth.demo ? 'yummy-active-demo' : 'yummy-active-pilot';
export const sessions = accountSessions(auth, {
  newDevice: randomUUID,
  selected: () => SecureStore.getItem(key),
  select: (id) =>
    SecureStore.setItem(key, id, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  open({ database, directory, choice, shelfChoice, legacy }) {
    const db = openDatabaseSync(database);
    try {
      const collection = openCollection(
        db,
        legacy ? () => JSON.parse(Storage.getItemSync('yummy-prototype-v1')) : undefined,
      );
      const photos = openPhotos(directory);
      let closed = false;
      function close() {
        if (!closed) db.closeSync();
        closed = true;
      }
      const archive = exportFile(directory.slice('photos-'.length));
      if (!auth.demo && archive.exists) archive.delete();
      return {
        photos,
        load() {
          const state = collection.load();
          if (state) photos.library.restore(state);
          return state;
        },
        persist: (state) => photos.library.persist(state, collection.persist),
        lookupPreference: (scope) => Storage.getItemSync((scope === 'shelf' ? shelfChoice : choice)),
        setLookupEnabled: (value, scope) => Storage.setItemSync((scope === 'shelf' ? shelfChoice : choice), value ? 'yes' : 'no'),
        close,
        destroy() {
          if (auth.demo) throw Error('demo');
          photos.destroy();
          if (archive.exists) archive.delete();
          Storage.removeItemSync(choice);
          Storage.removeItemSync(shelfChoice);
          close();
          deleteDatabaseSync(database);
        },
      };
    } catch (error) {
      db.closeSync();
      throw error;
    }
  },
});

export function watchSession() {}
