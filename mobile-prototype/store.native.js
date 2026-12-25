import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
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

export const load = () => store().load();
export const persist = (state) => store().persist(state);

export const lookupEnabled = () => Storage.getItemSync('off-enabled') === 'yes';
export const setLookupEnabled = (enabled) =>
  Storage.setItemSync('off-enabled', enabled ? 'yes' : 'no');
