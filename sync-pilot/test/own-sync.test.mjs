import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

// A real PostgreSQL engine with a synthetic Supabase Auth schema/claims fixture.
// This does not start GoTrue, PostgREST, or connect to a hosted database.
const migration = await readFile(new URL('../own-sync.sql', import.meta.url), 'utf8');
const mia = '11111111-1111-4111-8111-111111111111';
const alex = '22222222-2222-4222-8222-222222222222';
const anon = '33333333-3333-4333-8333-333333333333';
const item = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const product = { code:'036000291452', name:'Milch', brand:'', description:'', note:'Gut', again:null,
  opinion:{ rating:4,wish:false } };
const create = (entry = item, after = product) => ({ id:randomUUID(), entry, kind:'create', baseVersion:0, after });
const edit = (entry, baseVersion, fields) => ({ id:randomUUID(), entry, kind:'edit', baseVersion, fields });
const del = (entry, baseVersion) => ({ id:randomUUID(), entry, kind:'delete', baseVersion });
const change = (before,after) => ({before,after});
const ratings = (rating,wish=false) => ({rating,wish});

async function install(db) {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, is_anonymous boolean NOT NULL DEFAULT false);
    CREATE TABLE auth.identities(user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, provider text NOT NULL,
      provider_id text NOT NULL, PRIMARY KEY (provider,provider_id));
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    INSERT INTO auth.users VALUES ('${mia}',false),('${alex}',false),('${anon}',true);
    INSERT INTO auth.identities VALUES ('${mia}','google','42'),('${alex}','github','42');
  `);
  await db.exec(migration);
}
async function open(t, persistent=false) {
  const dir = persistent ? await mkdtemp(join(tmpdir(),'yummy-pg-')) : undefined;
  let db = new PGlite(dir);
  t.after(async () => { await db.close(); if (dir) await rm(dir,{recursive:true,force:true}); });
  await install(db);
  return {
    get db() { return db; },
    async restart() { assert.ok(dir); await db.close(); db = new PGlite(dir); await db.waitReady; },
    async sync(owner, ops=[], revision=null, role='authenticated') {
      await db.exec(`SET ROLE ${role}`);
      try {
        await db.query(`SELECT set_config('request.jwt.claim.sub',$1,false)`,[owner ?? '']);
        const { rows } = await db.query('SELECT public.yummy_sync_own_v1($1::jsonb,$2::bigint) AS response', [JSON.stringify(ops),revision]);
        return rows[0].response;
      } finally { await db.exec('RESET ROLE'); }
    }
  };
}

// Each test uses isolated synthetic accounts and a newly initialized PostgreSQL database.
test('lost acknowledgement survives PostgreSQL restart and returns one entry to the second device', async t => {
  const server = await open(t,true);
  const command = create();
  const first = await server.sync(mia,[command]); // device did not receive this receipt
  assert.equal(first.revision,1);
  await server.restart();
  const retry = await server.sync(mia,[command],0);
  assert.deepEqual(retry,first);
  assert.deepEqual(retry.receipts,[{id:command.id,status:'applied'}]);
  assert.deepEqual((await server.sync(mia)).view.entries,[{id:item,version:1,payload:product}]);
  assert.deepEqual((await server.sync(mia,[],1)).view,{kind:'unchanged'});
  const changed = await server.sync(mia,[{...command,after:{...product,note:'Changed'}}],1);
  assert.equal(changed.receipts[0].status,'rejected');
  assert.equal(changed.revision,1);
  assert.equal((await server.sync(mia,[command],1)).receipts[0].status,'applied');
});

test('A10: disjoint edits converge, competing ratings conflict without partially writing a note',async t=>{
  const server=await open(t);
  await server.sync(mia,[create()]);
  const phone=edit(item,1,{note:change('Gut','Für Kaffee')});
  const tablet=edit(item,1,{opinion:change(ratings(4),ratings(5))});
  await server.sync(mia,[phone],1);
  const combined=await server.sync(mia,[tablet],1);
  assert.equal(combined.revision,3);
  assert.equal(combined.view.entries[0].payload.note,'Für Kaffee');
  assert.equal(combined.view.entries[0].payload.opinion.rating,5);
  const conflict=edit(item,1,{note:change('Für Kaffee','Should not save'),opinion:change(ratings(4),ratings(2))});
  const rejected=await server.sync(mia,[conflict],1);
  assert.equal(rejected.receipts[0].status,'conflict');
  assert.deepEqual(rejected.view,combined.view);
  const resolved=await server.sync(mia,[edit(item,3,{opinion:change(ratings(5),ratings(2))})],3);
  assert.equal(resolved.view.entries[0].payload.opinion.rating,2);
  assert.equal((await server.sync(mia,[conflict],3)).receipts[0].status,'conflict');
  assert.equal((await server.sync(mia,[phone],1)).view.entries[0].payload.opinion.rating,2);
});

test('A11: tombstone blocks stale edits and recreation; an old delete cannot erase a newer edit',async t=>{
  const server=await open(t);
  await server.sync(mia,[create()]);
  await server.sync(mia,[edit(item,1,{note:change('Gut','Neu')})],1);
  const stale=del(item,1);
  assert.equal((await server.sync(mia,[stale],1)).receipts[0].status,'conflict');
  const deletion=del(item,2);
  const removed=await server.sync(mia,[deletion],2);
  assert.deepEqual(removed.view,{kind:'full',entries:[]});
  assert.equal(removed.revision,3);
  assert.equal((await server.sync(mia,[deletion],2)).receipts[0].status,'applied');
  assert.equal((await server.sync(mia,[edit(item,1,{note:change('Gut','Alt')})],1)).receipts[0].status,'conflict');
  assert.equal((await server.sync(mia,[create()],1)).receipts[0].status,'conflict');
  assert.deepEqual((await server.sync(mia)).view.entries,[]);
  const {rows}=await server.db.query('SELECT payload,gtin FROM yummy_sync.entry');
  assert.deepEqual(rows,[{payload:null,gtin:null}]);
});

test('accounts independent, direct private tables denied and forged owner rejected',async t=>{
  const server=await open(t);
  const command=create();
  await server.sync(mia,[command]);
  assert.deepEqual((await server.sync(alex)).view.entries,[]);
  assert.equal((await server.sync(alex,[edit(item,1,{note:change('Gut','Stolen')})])).receipts[0].status,'conflict');
  const mine=await server.sync(alex,[{...command,after:{...product,note:'Alex only'}}]);
  assert.equal(mine.receipts[0].status,'applied');
  assert.equal(mine.view.entries[0].payload.note,'Alex only');
  const forged=await server.sync(alex,[{...create(other),owner:mia}]);
  assert.equal(forged.receipts[0].status,'rejected');
  assert.equal((await server.sync(mia)).view.entries[0].payload.note,'Gut');
  await server.db.exec('SET ROLE authenticated');
  try { await assert.rejects(server.db.query('SELECT * FROM yummy_sync.entry'),/permission denied/); }
  finally {await server.db.exec('RESET ROLE');}
  await assert.rejects(server.sync(null),/Authentication required/);
  await assert.rejects(server.sync(mia,[],null,'anon'),/permission denied/);
  await assert.rejects(server.sync(anon),/not eligible/);
});

test('new or multiple linked identities cannot open a previously bound shelf',async t=>{
  const server=await open(t);
  await server.sync(mia,[create()]);
  await server.db.query('INSERT INTO auth.identities VALUES ($1,$2,$3)',[mia,'apple','new']);
  await assert.rejects(server.sync(mia),/not eligible/);
  await server.db.query('DELETE FROM auth.identities WHERE user_id=$1 AND provider=$2',[mia,'google']);
  await assert.rejects(server.sync(mia),/binding changed/);
  await server.db.query('DELETE FROM auth.identities WHERE user_id=$1',[mia]);
  await assert.rejects(server.sync(mia),/not eligible/);
});

test('normalized equivalent codes conflict within one account, are independent across accounts',async t=>{
  const server=await open(t);
  await server.sync(mia,[create()]);
  const equivalent={...product,code:'0036000291452'};
  assert.equal((await server.sync(mia,[create(other,equivalent)],1)).receipts[0].status,'conflict');
  assert.equal((await server.sync(alex,[create(other,equivalent)])).receipts[0].status,'applied');
  const named={...product,code:'',name:'Brötchen'};
  assert.equal((await server.sync(mia,[create(other,named)],1)).receipts[0].status,'applied');
  assert.equal((await server.sync(mia,[edit(other,1,{code:change('',product.code)})],2)).receipts[0].status,'conflict');
  assert.equal((await server.sync(mia)).view.entries.length,2);
});

test('invalid values, forged fields and future versions never change the shelf',async t=>{
  const server=await open(t);
  for(const payload of [{...product,code:'123456789'}, {...product,code:'',name:'  '}, {...product,opinion:ratings(0)},
    {...product,opinion:ratings(4,true)}, {...product,shared:{note:'foreign'}}, {...product,ownPhoto:'secret.jpg'},
    {...product,note:'x'.repeat(10001)}, {...product,again:7}]) {
    assert.equal((await server.sync(mia,[create(item,payload)])).receipts[0].status,'rejected');
  }
  assert.equal((await server.sync(mia)).revision,0);
  await server.sync(mia,[create()]);
  for (const fields of [{shared:change(null,'foreign')},{opinion:change(ratings(4),ratings(5,true))},
    {note:{before:'Gut'}},{note:change('Gut',null)}]) {
    const result=await server.sync(mia,[edit(item,1,fields)],1);
    assert.equal(result.receipts[0].status,'rejected');
    assert.equal(result.revision,1);
  }
  assert.equal((await server.sync(mia,[edit(item,7,{note:change('Gut','Future')})],1)).receipts[0].status,'conflict');
  await assert.rejects(server.sync(mia,[],2),/Invalid revision/);
  assert.equal((await server.sync(mia)).view.entries[0].payload.note,'Gut');
});

test('a malformed ID rolls back all earlier writes and receipts in the same batch',async t=>{
  const server=await open(t);
  const command=create();
  await assert.rejects(server.sync(mia,[command,{...create(other),id:'bad'}]),/Invalid operation id/);
  assert.deepEqual((await server.sync(mia)).view.entries,[]);
  const retry=await server.sync(mia,[command]);
  assert.equal(retry.receipts[0].status,'applied');
  assert.equal(retry.view.entries.length,1);
  await assert.rejects(server.sync(mia,Array(101).fill(command)),/Invalid batch/);
});

test('no-op edit has its own receipt but does not advance the revision or entry version', async t => {
  const server=await open(t);
  await server.sync(mia,[create()]);
  const command=edit(item,1,{note:change('Gut','Neu')});
  await server.sync(mia,[command],1);
  const duplicateValue=edit(item,1,{note:change('Gut','Neu')});
  const result=await server.sync(mia,[duplicateValue],2);
  assert.equal(result.receipts[0].status,'applied');
  assert.equal(result.revision,2);
  assert.deepEqual(result.view,{kind:'unchanged'});
  assert.equal((await server.sync(mia)).view.entries[0].version,2);
});

test('removing a synthetic auth user cascades only that account and denies a stale token',async t=>{
  const server=await open(t);
  await server.sync(mia,[create()]);
  await server.sync(alex,[create()]);
  await server.db.query('DELETE FROM auth.users WHERE id=$1',[mia]);
  await assert.rejects(server.sync(mia),/not eligible/);
  for(const name of ['account','entry','receipt']) {
    const {rows}=await server.db.query(`SELECT owner FROM yummy_sync.${name}`);
    assert.deepEqual(rows,[{owner:alex}]);
  }
  assert.equal((await server.sync(alex)).view.entries.length,1);
});
