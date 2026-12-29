import test from 'node:test';
import assert from 'node:assert/strict';
import { accessRehearsal } from './fixtures/access-rehearsal.mjs';

// A method is a synthetic credential, NOT an e-mail address or a provider API.
function lab(extra = {}) {
  let time = 0;
  const fixture = accessRehearsal({
    accounts: { A: ['mail-a'], B: ['github-b'], ...extra.accounts },
    methods: { 'mail-a': 'email', 'github-b': 'github', 'github-new': 'github', 'google-new': 'google' },
    now: () => time, lifetime: 100,
  });
  return { ...fixture, advance: (delta) => { time += delta; } };
}
const proofs = (f, intent, current, other) => [
  f.prove(intent, 'current', current), f.prove(intent, 'other', other),
];

test('Q48/P5: explicit add uses two independently scoped proofs and never moves an occupied credential', () => {
  const f = lab();
  const a = f.signIn('mail-a');
  const attempt = f.begin(a, { action: 'add', provider: 'github' });
  assert.throws(() => f.finish(attempt, ...proofs(f, attempt, 'mail-a', 'github-b')), /occupied/);
  assert.deepEqual(f.methodsOf('A'), ['mail-a']);
  assert.deepEqual(f.methodsOf('B'), ['github-b']);
  const next = f.begin(a, { action: 'add', provider: 'github' });
  const [current, fresh] = proofs(f, next, 'mail-a', 'github-new');
  assert.throws(() => f.finish(next, current, current), /proof/);
  f.finish(next, current, fresh);
  assert.equal(f.who(f.signIn('github-new')), 'A');
  assert.equal(f.who(f.signIn('github-b')), 'B');
  assert.throws(() => f.finish(next, current, fresh), /inactive/);
});

test('Q48/P5: cancel, replace or expire an intent without changing either shelf', () => {
  const f=lab(), s=f.signIn('mail-a');
  const first=f.begin(s,{action:'add',provider:'google'});
  const old=proofs(f,first,'mail-a','google-new');
  const replacement=f.begin(s,{action:'add',provider:'github'});
  assert.throws(()=>f.finish(first,...old),/inactive/);
  const github=proofs(f,replacement,'mail-a','github-new');
  assert.throws(()=>f.finish(replacement,old[0],github[1]),/proof/);
  f.cancel(replacement);
  assert.throws(()=>f.finish(replacement,...github),/inactive/);
  const expires=f.begin(s,{action:'add',provider:'github'});
  const late=proofs(f,expires,'mail-a','github-new');
  f.advance(100);
  assert.throws(()=>f.finish(expires,...late),/stale/);
  assert.deepEqual(f.methodsOf('A'),['mail-a']);
  assert.deepEqual(f.methodsOf('B'),['github-b']);
});

test('Q48/P5: racing owners cannot both claim a previously free method', () => {
  const f=lab();
  const a=f.begin(f.signIn('mail-a'),{action:'add',provider:'google'});
  const b=f.begin(f.signIn('github-b'),{action:'add',provider:'google'});
  const pa=proofs(f,a,'mail-a','google-new'), pb=proofs(f,b,'github-b','google-new');
  f.finish(b,...pb);
  assert.throws(()=>f.finish(a,...pa),/occupied/);
  assert.equal(f.who(f.signIn('google-new')),'B');
  assert.deepEqual(f.methodsOf('A'),['mail-a']);
});

test('P6: remaining access must be re-proven and working when a method is removed', () => {
  const f=lab({accounts:{A:['mail-a','google-new']}});
  const old=f.signIn('mail-a'), second=f.signIn('google-new');
  const req={action:'remove',remove:'mail-a',remaining:'google-new'};
  const tx=f.begin(old,req), current=f.prove(tx,'current','mail-a');
  assert.throws(()=>f.finish(tx,current,f.prove(tx,'other','github-b')),/remaining/);
  const remaining=f.prove(tx,'other','google-new');
  f.setWorking('google-new',false);
  assert.throws(()=>f.finish(tx,current,remaining),/proof/);
  assert.throws(()=>f.begin(old,req),/working/);
  assert.deepEqual(f.methodsOf('A'),['google-new','mail-a']);
  f.setWorking('google-new',true);
  const fresh=f.begin(old,req);
  f.finish(fresh,...proofs(f,fresh,'mail-a','google-new'));
  assert.throws(()=>f.who(old),/session/);
  assert.throws(()=>f.who(second),/session/);
  assert.throws(()=>f.signIn('mail-a'),/unavailable/);
  assert.equal(f.who(f.signIn('google-new')),'A');
});

test('P6: racing removals cannot remove both methods or change a neighbouring shelf', () => {
  const f=lab({accounts:{A:['mail-a','google-new']}});
  const a=f.begin(f.signIn('mail-a'),{action:'remove',remove:'mail-a',remaining:'google-new'});
  const b=f.begin(f.signIn('google-new'),{action:'remove',remove:'google-new',remaining:'mail-a'});
  const pa=proofs(f,a,'mail-a','google-new'), pb=proofs(f,b,'google-new','mail-a');
  f.finish(a,...pa);
  assert.throws(()=>f.finish(b,...pb),/stale/);
  const last=f.signIn('google-new');
  assert.throws(()=>f.begin(last,{action:'remove',remove:'google-new',remaining:'google-new'}),/working/);
  assert.throws(()=>f.begin(last,{action:'remove',remove:'google-new',remaining:'github-b'}),/working/);
  assert.deepEqual(f.methodsOf('A'),['google-new']);
  assert.deepEqual(f.methodsOf('B'),['github-b']);
});
