import { setupSync } from './sync.mjs';
import { initial, seed } from './catalog.mjs';

export const providers = ['google', 'apple', 'github', 'email'];
export const demoAccounts = [
  { id: 'demo-mia', name: 'Mia', provider: 'google', subject: '42' },
  { id: 'demo-noah', name: 'Noah', provider: 'apple', subject: '58' },
  { id: 'demo-alex', name: 'Alex', provider: 'github', subject: '42' },
  { id: 'demo-kim', name: 'Kim', provider: 'email', subject: '86' },
];

export const demoAuth = {
  demo: true,
  async sendCode() {},
  async signIn(provider, email, code) {
    if (provider === 'email' && code !== '246810') throw Error('code');
    const proof = demoAccounts.find((a) => a.provider === provider);
    return demoIdentity(proof);
  },
  restore: (id) => demoAccounts.find((a) => a.id === id),
};

export function demoIdentity({ provider, subject }) {
  const account = demoAccounts.find((a) => a.provider === provider && a.subject === subject);
  if (!account) throw Error('identity');
  return account;
}

export function firstCollection(account, lang) {
  // The earlier single-user prototype is Mia's test shelf only.
  if (account.id === 'demo-mia') return { ...initial, lang };
  let rows = [];
  if (account.id === 'demo-alex') {
    rows = [{ ...seed[0], rating: 2, again: 'no', note: '', shared: null }];
  }
  return { rows, lang, sort: 'latest' };
}

export function storageNames(id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw Error('identity');
  const legacy = id === 'demo-mia';
  return {
    legacy,
    database: legacy ? 'yummy-prototype.sqlite' : 'yummy-' + id + '.sqlite',
    directory: legacy ? 'product-photos' : 'photos-' + id,
    web: legacy ? 'yummy-prototype-v1' : 'yummy-collection-' + id,
    choice: legacy ? 'off-enabled' : 'off-enabled-' + id,
  };
}

// A saved pointer only opens an already initialized collection in the same auth mode.
export function accountSessions(auth, device) {
  function open(account, lang, resume) {
    const store = device.open(storageNames(account.id));
    try {
      let data = store.load();
      if (!data) {
        if (resume) throw Error('missing');
        data = firstCollection(account, lang);
      }
      if (!Array.isArray(data.rows) || !['en', 'de'].includes(data.lang)) throw Error('storage');
      let prepared = setupSync(data, account.id, !!auth.demo, device.newDevice);
      let addedMethods = [];
      if (account.shelf) {
        const old = prepared.sync.binding;
        if (old && (old.subject !== account.subject || old.shelf !== account.shelf))
          throw Error('identity');
        const methods = account.methods;
        const known = old?.methods ?? [account.localProvider];
        if (!resume) addedMethods = methods.filter(method => !known.includes(method));
        if (!old || JSON.stringify(old.methods) !== JSON.stringify(methods)) {
          prepared = { ...prepared, sync: { ...prepared.sync,
            binding: { subject: account.subject, shelf: account.shelf, methods } } };
        }
      } else if (prepared.sync.binding) {
        // Never reopen an already bound store from an unverified legacy namespace.
        throw Error('identity');
      }
      if (prepared !== data) store.persist(prepared);
      data = prepared;
      if (!resume) device.select(account.id);
      return { account, store, data, addedMethods, remote: auth.remote?.(account.id) };
    } catch (error) {
      store.close?.();
      throw error;
    }
  }
  return {
    restore() {
      const id = device.selected();
      if (!id || id === 'signed-out') return null;
      const account = auth.restore(id);
      if (!account) return null;
      return open(account, null, true);
    },
    activate(identity, lang) {
      const account = auth.restore(identity.id);
      if (!account || account.provider !== identity.provider) throw Error('identity');
      return open(account, lang, false);
    },
    signOut() {
      auth.signOut?.();
      device.select('signed-out');
    },
  };
}
