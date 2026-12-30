import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { archive, backup } from '../ownership.mjs';
import { saveEntry, withoutBarcode } from '../catalog.mjs';
import { enqueue, setupSync } from '../sync.mjs';
import { exchangeOne } from '../remote.mjs';
import { refreshSharing, restoreOneSharedPhoto, sharedFile } from '../social.mjs';
import { photoLibrary } from '../photoLibrary.mjs';

// Receives the actual pixels saved via the offline browser editor. The server
// responses/transport and device files are local fixtures, never a live account.
// postgres.test.mjs tests the corresponding runtime SQL and permission policies.
export async function assertGalleryRoundTrip(jpeg, thumbnail) {
  const owner='00000000-0000-4000-8000-000000000001', peer='00000000-0000-4000-8000-000000000002';
  const name='pack-gallery-proof.jpg';
  const device=(user,id)=>setupSync({rows:[],lang:'de',sort:'latest'},'pilot-exampleexample123456-email-'+user,false,()=>id);
  function disk(entries=[]) {
    const bytes=new Map(entries);
    return { bytes, has:n=>bytes.has(n), read:n=>bytes.get(n), install:async(n,b)=>bytes.set(n,b) };
  }
  async function exported(data,files) {
    const chunks=[];
    await archive(backup(data,{id:data.sync.account,provider:'email'},false),files,b=>chunks.push(b));
    return unzipSync(Buffer.concat(chunks));
  }
  const android=device(owner,'device-a'), ios=device(owner,'device-b');
  const source=disk([[name,jpeg],['thumb-'+name,thumbnail]]);
  const entry={...withoutBarcode([],42,'device-a'),name:'Galerieglas',rating:5,ownPhoto:name};
  const pending=enqueue(android,{...android,rows:saveEntry(android.rows,entry)});
  let rows=[], version=0, drop=true;
  const objects=new Map();
  const remote={
    async exchange({p_device,p_command,p_updates}) {
      if (p_updates) { rows=Object.values(p_updates); version++; }
      return {device:p_device,operation:p_command?.id??null,version,rows,deleted:{},ack:!!p_updates,skipped:false};
    },
    async upload(n,b) {
      objects.set(n,b);
      if (drop) {drop=false;throw Error('interrupted response');}
    },
    async download(n) { return objects.get(n); },
  };
  await assert.rejects(exchangeOne(pending,remote,source),/interrupted response/);
  assert.equal(pending.sync.queue.length,1);
  assert.deepEqual(source.read(name),jpeg);
  const acknowledged=await exchangeOne(pending,remote,source);
  assert.equal(acknowledged.sync.queue.length,0);
  assert.deepEqual([...objects.keys()],[name]);
  assert.deepEqual(objects.get(name),jpeg);
  const other=disk();
  const readable=await exchangeOne(ios,remote,other);
  assert.deepEqual(readable.sync.pendingPhotos.own,[name]);
  const restored=await exchangeOne(readable,remote,other);
  assert.deepEqual(restored.rows.map(p=>p.ownPhoto),[name]);
  assert.deepEqual(other.read(name),jpeg);
  const files=await exported(restored,other);
  assert.deepEqual(Object.keys(files).sort(),['backup.json','entries.csv','photos/'+name]);
  assert.deepEqual(Buffer.from(files['photos/'+name]),jpeg);

  const incoming={owner,item:entry.id,name:'Testkontakt',product:entry.name,rating:5,photo:name};
  let grant=true;
  const target=disk();
  const library=photoLibrary({list:()=>[...target.bytes.keys()],remove:n=>target.bytes.delete(n)});
  const sharing={
    async social() {return {identity:peer,etag:grant?'yes':'no',contacts:[{peer:owner}],incoming:grant?[incoming]:[]};},
    async sharedPhoto(who,n) {assert.equal(who,owner);assert.ok(grant);return objects.get(n);},
  };
  const received=await refreshSharing(device(peer,'device-c'),sharing,()=>true);
  library.persist(received,()=>{});
  await restoreOneSharedPhoto(received,sharing,target,()=>true,new Set());
  assert.deepEqual(target.read(sharedFile(incoming)),jpeg);
  assert.deepEqual(Object.keys(await exported(received,target)).sort(),['backup.json','entries.csv']);
  grant=false;
  const revoked=await refreshSharing(received,sharing,()=>true);
  library.persist(revoked,()=>{});
  assert.equal(target.bytes.size,0);
  assert.deepEqual(other.read(name),jpeg);
}
