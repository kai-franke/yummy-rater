import * as photos from './photos';
import { accountSessions } from './accounts.mjs';
import { auth } from './auth';

const key = 'yummy-active-demo';
export const sessions = accountSessions(auth, {
  selected: () => localStorage.getItem(key),
  select: (id) => localStorage.setItem(key, id),
  open: ({ web, choice }) => ({
    photos,
    load: () => JSON.parse(localStorage.getItem(web)),
    persist: (state) => localStorage.setItem(web, JSON.stringify(state)),
    lookupPreference: () => localStorage.getItem('yummy-' + choice),
    setLookupEnabled: (value) => localStorage.setItem('yummy-' + choice, value ? 'yes' : 'no'),
  }),
});

export function watchSession() {
  function refresh(event) {
    if (!event.key || event.key === key) window.location.reload();
  }
  window.addEventListener('storage', refresh);
  return () => window.removeEventListener('storage', refresh);
}
