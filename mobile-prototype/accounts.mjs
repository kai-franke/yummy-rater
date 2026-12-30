import { setupSync } from './sync.mjs';
import { initial, seed } from './catalog.mjs';

export const providers = ['google', 'apple', 'github', 'email'];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const isUuid = (value) => typeof value === 'string' && uuid.test(value);

export function parsePilotAccount(id) {
  const match = typeof id === 'string' && /^pilot-([a-z0-9]{20})-([a-z]+)-(.+)$/.exec(id);
  if (!match || !providers.includes(match[2]) || !isUuid(match[3])) return null;
  return { project: match[1], provider: match[2], identity: match[3] };
}

// accountSessions opens a bound replica only after checking its subject and shelf.
// Only an unbound legacy replica compares replies to its original provider UUID.
export function replicaShelf({ account, binding }) {
  if (binding === undefined) {
    const legacy = parsePilotAccount(account);
    if (legacy) return legacy.identity;
  } else if (isUuid(binding?.subject) && isUuid(binding.shelf)) {
    return binding.shelf;
  }
  throw Error('identity');
}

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
    shelfChoice: 'off-shelf-v1-' + id,
  };
}

// Keep newly proven methods pending in the same durable account-local write as
// the binding. Learning a method is not evidence that a person saw the banner.
export function rememberMethods(data, account) {
  if (!account?.shelf) return data;
  const old = data.sync.binding;
  if (old && (old.subject !== account.subject || old.shelf !== account.shelf))
    throw Error('identity');
  const methods = account.methods;
  // A pre-notice binding could already have swallowed a method on restore.
  const known = Array.isArray(old?.notice) ? old.methods : [account.localProvider];
  const notice = [...new Set([...(old?.notice ?? []), ...methods.filter(p => !known.includes(p))])]
    .filter(p => methods.includes(p));
  if (old && JSON.stringify([old.methods,old.notice]) === JSON.stringify([methods,notice])) return data;
  return { ...data, sync: { ...data.sync, binding: { subject: account.subject, shelf: account.shelf, methods, notice } } };
}

export function dismissMethodNotice(data, shown) {
  const binding = data.sync.binding;
  if (!binding?.notice?.length) return data;
  return { ...data, sync: { ...data.sync, binding: { ...binding, notice: binding.notice.filter(p => !shown.includes(p)) } } };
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
      if (account.shelf) {
        prepared = rememberMethods(prepared, account);
      } else if (prepared.sync.binding) {
        // Never reopen an already bound store from an unverified legacy namespace.
        throw Error('identity');
      }
      if (prepared !== data) store.persist(prepared);
      data = prepared;
      if (!resume) device.select(account.id);
      return { account, store, data, remote: auth.remote?.(account.id) };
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
