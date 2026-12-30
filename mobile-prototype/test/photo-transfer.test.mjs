import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeOne } from '../remote.mjs';
import { refreshSharing } from '../social.mjs';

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
test('An interrupted second-device preview write is retried rather than acknowledged as installed', async () => {
  const err=Promise.reject(Error('storage full'));
  err.catch(()=>{}); // The fixture can be used against a client that wrongly ignores the result.
  let saved=null;
  const files={has:()=>!!saved,install:()=>err};
  await assert.rejects(exchangeOne(base,remote,files), /storage full/);
  assert.equal(saved,null);
  await exchangeOne(base,remote,{...files,async install(name,bytes) {
    await Promise.resolve(); saved={name,bytes};
  }});
  assert.equal(saved.name,photo);
  assert.deepEqual(saved.bytes,binary);
});
test('A contact view is not declared ready before its private photo cache write succeeds', async () => {
  const err=Promise.reject(Error('storage full')); err.catch(()=>{});
  const data={...base,sync:{...base.sync,social:{etag:'stamp',incoming:[{owner,photo}]}}};
  await assert.rejects(refreshSharing(data,remote,{has:()=>false,install:()=>err},()=>true), /storage full/);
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
