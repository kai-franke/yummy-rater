// Access localStorage lazily so loading the UI never depends on KV availability.
export const offClock = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};
