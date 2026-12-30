import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openCollection } from '../offline.mjs';
import { exchangeOne } from '../remote.mjs';
import { refreshSharing, restoreOneSharedPhoto } from '../social.mjs';

const identity='00000000-0000-4000-8000-000000000001';
const owner='00000000-0000-4000-8000-000000000002';
const photo='pack-picked.jpg';
const base={rows:[{id:'p',saved:true,ownPhoto:photo}],sync:{device:'device-a',version:1,queue:[],account:'pilot-exampleexample123456-email-'+identity}};
const binary=Uint8Array.of(255,216,255,217);
const remote={
  exchange:async()=>({device:'device-a',operation:null,version:1,ack:false,skipped:false}),
  download:async()=>binary,
  social:async()=>({identity,etag:'stamp'}),
  sharedPhoto:async()=>binary,
};
test('A fresh device can read text and ratings before decoding: one failing photo does not starve others or enter the outbox', async t => {
  const { photoLibrary } = await import('../photoLibrary.mjs');
  const second='pack-next.jpg';
  const rows=[{id:'p',saved:true,ownPhoto:photo,rating:3,note:'Mild'}, {id:'q',saved:true,ownPhoto:second,rating:4}];
  const disk=new Map(), files={has:n=>disk.has(n),install:async(n,b)=>{
    if(n===photo) throw Error('storage full');
    disk.set(n,b);
  }};
  const storage = photoLibrary({exists:files.has,list:()=>[...disk.keys()],remove:n=>disk.delete(n)});
  const reply={device:'device-a',operation:null,version:2,rows,deleted:{},ack:false,skipped:false};
  const source={...remote,exchange:async args => args.p_version===1 ? reply : {...reply,rows:undefined}};
  const directory=mkdtempSync(join(tmpdir(),'yummy-photo-'));
  let connection;
  const open = () => {
    connection?.close();
    const db=connection=new DatabaseSync(join(directory,'shelf.sqlite'));
    return openCollection({execSync:sql=>db.exec(sql),runSync:(sql,...a)=>db.prepare(sql).run(...a),
      getAllSync:(sql,...a)=>db.prepare(sql).all(...a)});
  };
  t.after(()=>{connection?.close();rmSync(directory,{recursive:true,force:true});});
  let db=open();
  const empty={...base,lang:'en',sort:'latest',rows:[]}; storage.restore(empty);
  const shelf=await exchangeOne(empty,source,files);
  const persist=state=>storage.persist(state, db.persist);
  persist(shelf);
  assert.deepEqual(shelf.rows,rows);
  assert.deepEqual(shelf.sync.pendingPhotos?.own, [photo,second]);
  const partial=await exchangeOne(db.load(),source,files);
  persist(partial);
  assert.deepEqual(partial.sync.pendingPhotos.own,[photo]);
  assert.deepEqual(partial.sync.queue,[]);
  assert.equal(disk.has(second),true);
  assert.equal(disk.has(photo),false);
  db=open();
  const restarted=db.load();
  storage.restore(restarted);
  const healed=await exchangeOne(restarted,source,{...files, install:async(n,b)=>disk.set(n,b)});
  persist(healed);
  assert.deepEqual(healed.sync.pendingPhotos?.own ?? [],[]);
  assert.deepEqual(disk.get(photo),binary);
});

test('Failed shared photo writes stay pending only while authorized and do not block healthy images', async () => {
  const shared='shared-'+owner+'-'+photo;
  const data={...base,sync:{...base.sync,social:{etag:'stamp',contacts:[{peer:owner}],incoming:[{owner,photo},{owner,photo:'pack-ok.jpg'}]}}};
  const files=new Set();
  const failed=new Set();
  const retry=(d)=>restoreOneSharedPhoto(d,remote,{has:n=>files.has(n),install:async n=>{
    if(n===shared)throw Error('storage full');files.add(n);
  }},()=>true,failed);
  const first=await retry(data);
  const {data:partial}=await retry(first.data);
  assert.deepEqual(partial.sync.pendingPhotos.shared,[shared]);
  assert.equal(files.size,1);
  const revoked=await refreshSharing(partial,{social:async()=>({identity,etag:'revoked',contacts:[],incoming:[]})},()=>true);
  assert.doesNotMatch(JSON.stringify(revoked.sync),/pack-ok|pack-picked/);
});

test('Changing the active account while a local photo is loading stops the pending upload', async () => {
  const { setupSync, enqueue } = await import('../sync.mjs');
  const { withoutBarcode, saveEntry } = await import('../catalog.mjs');
  const start = setupSync({rows:[],lang:'de',sort:'latest'},'pilot-exampleexample123456-email-'+identity,false,()=> 'device-a');
  const entry = {...withoutBarcode([],42,'device-a'),name:'Galerieglas',ownPhoto:photo};
  const pending = enqueue(start,{...start,rows:saveEntry([],entry)});
  let active=true, uploaded=false;
  const store = {async exchange({p_device,p_command}) { return {device:p_device,operation:p_command.id,version:0,
    ack:false,skipped:false,rows:[],deleted:{}}; }, async upload(){uploaded=true;}};
  const files = {async read() {active=false; return binary;}};
  await assert.rejects(exchangeOne(pending,store,files,()=>active), /cancel/);
  assert.equal(uploaded,false);
  assert.equal(pending.sync.queue.length,1);
});
