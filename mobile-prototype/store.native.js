import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { openPhotos } from './photos';
import { openCollection } from './offline.mjs';
import { accountSessions } from './accounts.mjs';
import { auth } from './auth';

const key = auth.demo ? 'yummy-active-demo' : 'yummy-active-pilot';
export const sessions = accountSessions(auth, {
  selected: () => SecureStore.getItem(key),
  select: (id) =>
    SecureStore.setItem(key, id, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  open({ database, directory, choice, legacy }) {
    const db = openDatabaseSync(database);
    try {
      const collection = openCollection(
        db,
        legacy ? () => JSON.parse(Storage.getItemSync('yummy-prototype-v1')) : undefined,
        randomUUID,
      );
      const photos = openPhotos(directory);
      return {
        photos,
        load() {
          const state = collection.load();
          if (state) photos.library.restore(state.rows);
          return state;
        },
        persist: (state) => photos.library.persist(state, collection.persist),
        pendingChanges: collection.pendingChanges,
        lookupPreference: () => Storage.getItemSync(choice),
        setLookupEnabled: (value) => Storage.setItemSync(choice, value ? 'yes' : 'no'),
        close: () => db.closeSync(),
      };
    } catch (error) {
      db.closeSync();
      throw error;
    }
  },
});

export function watchSession() {}
