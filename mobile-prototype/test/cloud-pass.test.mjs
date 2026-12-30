import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedFile} from '../social.mjs';

const identity='00000000-0000-4000-8000-000000000001', owner='00000000-0000-4000-8000-000000000002';
const start={rows:[],sync:{account:'pilot-exampleexample123456-email-'+identity,version:0,device:'a',queue:[]}};
const pictures=['pack-slow.jpg','pack-next.jpg','pack-last.jpg'].map((photo,i)=>({owner,item:'guest-'+i,photo,rating:3}));
test('Cloud pass installs grants then the own text shelf without waiting for shared media; bounded repairs do not starve or repeat a failing file', async () => {
  const { syncShelfPass }=await import('../cloudPass.mjs');
  const received={identity,etag:'one',contacts:[{peer:owner}],incoming:pictures};
  const calls=[], bytes=new Map(), failed=new Set();
  const files={has:n=>bytes.has(n),install:async(n,b)=>bytes.set(n,b)};
  let snapshot=received;
  const remote={
    social:async()=>{calls.push('grants');return snapshot;},
    exchange:async({p_version})=>{calls.push('shelf');return {version:1,device:'a',operation:null,ack:false,skipped:false,
      ...(p_version===0 && {rows:[{id:'p',saved:true,note:'Mild',rating:5}],deleted:{}})};},
    sharedPhoto:async(_,n)=>{calls.push(n);if(n==='pack-slow.jpg')throw Error('offline');return Uint8Array.of(1);}
  };
  const pass= data => syncShelfPass(data,remote,files,()=>true,failed);
  const grant=(await pass(start)).data;
  assert.deepEqual(calls,['grants']);
  const own=(await pass(grant)).data;
  assert.deepEqual(own.rows.map(p=>[p.note,p.rating]),[['Mild',5]]);
  assert.deepEqual(calls,['grants','grants','shelf']);
  let step=await pass(own);
  assert.equal(step.more,true);
  assert.deepEqual(calls.slice(3),['grants','shelf','pack-slow.jpg']);
  step=await pass(step.data);
  assert.equal(step.more,true);
  assert.ok(files.has(sharedFile(pictures[1])));
  // A changed projection wins before an unattempted or previously failed image.
  snapshot={...received,etag:'revoked',incoming:[]}; calls.length=0;
  step=await pass(step.data);
  assert.deepEqual(calls,['grants']);
  assert.deepEqual(step.data.sync.pendingPhotos.shared,[]);
});

test('A reply revoked during the shared download or cancelled after navigation does not publish private bytes', async () => {
  const {syncShelfPass}=await import('../cloudPass.mjs');
  const grants={identity,etag:'one',contacts:[{peer:owner}],incoming:[pictures[0]]};
  const data={...start,sync:{...start.sync,social:grants}};
  for (const action of ['revoke','cancel']) {
    let published=false, active=true, current=grants;
    const remote={exchange:async()=>({version:0,device:'a',operation:null,ack:false,skipped:false}),
      social:async()=>current, sharedPhoto:async()=>{
        if(action==='cancel')active=false;
        else current={...grants,etag:'revoked',incoming:[]};
        return Uint8Array.of(1);
      }};
    const work=syncShelfPass(data,remote,{has:()=>false,install:async()=>{published=true;}},()=>active,new Set());
    if(action==='cancel') await assert.rejects(work,/cancel/);
    else assert.deepEqual((await work).data.sync.social.incoming,[]);
    assert.equal(published,false);
  }
});
