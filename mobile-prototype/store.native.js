import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { library } from './photos';
import { openCollection } from './offline.mjs';

let collection;
function store() {
  if (!collection) {
    collection = openCollection(openDatabaseSync('yummy-prototype.sqlite'), () =>
      JSON.parse(Storage.getItemSync('yummy-prototype-v1')),
    );
  }
  return collection;
}

export function load() {
  const state = store().load();
  library.restore(state?.rows ?? []);
  return state;
}
export const persist = (state) => library.persist(state, store().persist);

export const lookupPreference = () => Storage.getItemSync('off-enabled');
export const setLookupEnabled = (enabled) =>
  Storage.setItemSync('off-enabled', enabled ? 'yes' : 'no');
