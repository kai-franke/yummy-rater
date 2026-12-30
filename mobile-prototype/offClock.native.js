import Storage from 'expo-sqlite/kv-store';

// Device-wide provider backoff, independent of signed-in account and consent.
export const offClock = {
  getItem: key => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
};
