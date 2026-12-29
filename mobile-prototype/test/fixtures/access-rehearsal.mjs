// Deliberately test-only: no real identity provider, token, database or transport.
// A Symbol is an in-process fixture handle, not a production authentication scheme.
export function accessRehearsal({ accounts, methods, now, lifetime }) {
  const identities = new Map(Object.entries(methods).map(([id, provider]) => [id, { provider, working: true }]));
  const shelves = new Map();
  const owners = new Map();
  const sessions = new Map();
  const pending = new Map();
  const proofs = new Map();

  for (const [shelf, ids] of Object.entries(accounts)) {
    shelves.set(shelf, { revision: 0, generation: 0 });
    for (const id of ids) {
      if (!identities.has(id) || owners.has(id)) throw Error('invalid fixture');
      owners.set(id, shelf);
    }
  }

  function signIn(id) {
    if (!owners.has(id) || !identities.get(id)?.working) throw Error('unavailable method');
    const shelf = owners.get(id);
    const handle = Symbol('synthetic session');
    sessions.set(handle, { shelf, id, generation: shelves.get(shelf).generation });
    return handle;
  }
  function session(handle) {
    const s = sessions.get(handle);
    if (!s || s.generation !== shelves.get(s.shelf).generation || owners.get(s.id) !== s.shelf)
      throw Error('stale session');
    return s;
  }
  function active(key) {
    const tx = pending.get(key);
    if (!tx) throw Error('inactive transaction');
    if (now() >= tx.until || shelves.get(tx.shelf).revision !== tx.revision)
      throw Error('stale transaction');
    session(tx.login);
    return tx;
  }
  function cancel(key) {
    pending.delete(key);
    for (const [handle, proof] of proofs) if (proof.key === key) proofs.delete(handle);
  }
  function begin(login, request) {
    const s = session(login);
    if (request.action === 'remove') {
      if (owners.get(request.remove) !== s.shelf || request.remove === request.remaining ||
          owners.get(request.remaining) !== s.shelf || !identities.get(request.remaining)?.working)
        throw Error('another working method required');
    } else if (request.action !== 'add' || ![...identities.values()].some(i=>i.provider===request.provider)) {
      throw Error('invalid request');
    }
    // Replacing an activity in the same login makes even its successful late
    // callback inert. Independent devices may still prepare competing intents.
    for (const [key, tx] of pending) if (tx.login === login) cancel(key);
    const key = Symbol('synthetic intent');
    pending.set(key, { ...request, login, shelf:s.shelf, current:s.id,
      revision:shelves.get(s.shelf).revision, until:now()+lifetime });
    return key;
  }
  // Controlled fixture callback after a new successful proof. Nothing here
  // models how a real provider would establish this evidence or remove a login.
  function prove(key, role, id) {
    active(key);
    if (!['current','other'].includes(role) || !identities.get(id)?.working) throw Error('no proof');
    const handle = Symbol('synthetic proof');
    proofs.set(handle, { key, role, id });
    return handle;
  }
  function finish(key, first, second) {
    const tx = active(key), a = proofs.get(first), b = proofs.get(second);
    if (a?.key !== key || b?.key !== key || a.role !== 'current' || b.role !== 'other' ||
        a.id !== tx.current || owners.get(a.id) !== tx.shelf || !identities.get(a.id)?.working ||
        !identities.get(b.id)?.working) throw Error('invalid or stale proof');
    const state = shelves.get(tx.shelf);
    if (tx.action === 'add') {
      if (identities.get(b.id).provider !== tx.provider) throw Error('wrong provider proof');
      if (owners.has(b.id)) throw Error('occupied identity');
      if ([...owners].some(([id,s])=>s===tx.shelf && identities.get(id).provider===tx.provider))
        throw Error('provider already bound');
      owners.set(b.id,tx.shelf);
    } else {
      if (b.id !== tx.remaining || b.id === tx.remove || owners.get(b.id) !== tx.shelf ||
          owners.get(tx.remove) !== tx.shelf) throw Error('remaining method proof required');
      owners.delete(tx.remove);
      state.generation++; // Applies only to this fixture's sessions.
    }
    state.revision++;
    cancel(key);
  }
  return {
    signIn, who:handle=>session(handle).shelf, begin, prove, finish,
    cancel,
    methodsOf:shelf=>[...owners].filter(([,owner])=>owner===shelf).map(([id])=>id).sort(),
    setWorking(id,value) {
      if (!identities.has(id) || typeof value!=='boolean') throw Error('invalid fixture');
      identities.get(id).working=value;
    },
  };
}
