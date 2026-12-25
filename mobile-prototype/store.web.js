const key = 'yummy-prototype-v1';
export const load = () => JSON.parse(localStorage.getItem(key));
export const persist = (state) => localStorage.setItem(key, JSON.stringify(state));

export const lookupEnabled = () => localStorage.getItem('yummy-off-enabled') === 'yes';
export const setLookupEnabled = (enabled) =>
  localStorage.setItem('yummy-off-enabled', enabled ? 'yes' : 'no');
