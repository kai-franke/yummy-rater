const key = 'yummy-prototype-v1';
export const load = () => JSON.parse(localStorage.getItem(key));
export const persist = (state) => localStorage.setItem(key, JSON.stringify(state));
