import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { privateJpeg } from '../privateJpeg.mjs';

// Run the real native file adapter with only Expo's filesystem, random IDs
// and native pixel codec substituted. Expo File.moveSync mutates its URI.
const moduleUrl = new URL('../photos.native.js', import.meta.url).href;
const boundary = {
  'expo-file-system':'export const {File,Directory,Paths}=globalThis.photoTest;',
  'expo-crypto':'export const randomUUID=()=>globalThis.photoTest.id();',
  './editPhoto':`export const thumbnailForDownload=uri=>globalThis.photoTest.decode(uri);
    export const preparePhoto=uri=>globalThis.photoTest.normalize(uri);`,
};
function disk() {
  const values = new Map(), faults = {};
  let sequence = 0;
  class File {
    constructor(dir,name) { this.name=name; }
    get uri() { return 'file:///'+this.name; }
    get exists() { return values.has(this.name); }
    get size() { return values.get(this.name)?.length ?? 0; }
    create() { values.set(this.name, new Uint8Array()); }
    bytes() { return Promise.resolve(values.get(this.name)); }
    write(bytes) { values.set(this.name, bytes); }
    delete() {
      if (this.name === faults.remove) throw Error('disk');
      values.delete(this.name);
    }
    moveSync(target) {
      if (target.name === faults.move) {
        values.set(target.name, Uint8Array.of(255)); // interrupted destination
        throw Error('storage full');
      }
      values.set(target.name,values.get(this.name)); this.delete(); this.name=target.name;
    }
  }
  class Directory {
    exists=true;
    create() {}
    list() { return [...values.keys()].map(n=>new File(this,n)); }
  }
  return {values,faults,File,Directory,Paths:{document:'test'},id:()=>String(++sequence),
    decode:async()=>clean, normalize:async()=>({full:clean,thumbnail:clean})};
}
const legacy=new Uint8Array(readFileSync(new URL('./fixtures/gallery-gps.jpg', import.meta.url)));
const clean=privateJpeg(legacy);
const name='pack-one.jpg';
const ref={rows:[{id:'p',ownPhoto:name}],sync:{queue:[]}};
let testId=0;
async function open(fixture) {
  globalThis.photoTest=fixture;
  const hooks=registerHooks({resolve(specifier,context,next) {
    if(context.parentURL?.split('?')[0]===moduleUrl && boundary[specifier])
      return {url:'data:text/javascript,'+encodeURIComponent(boundary[specifier])+'#'+encodeURIComponent(context.parentURL),shortCircuit:true};
    return next(specifier,context);
  }});
  try {const {openPhotos}=await import(moduleUrl+'?fixture='+ ++testId);return openPhotos('test');}
  finally {hooks.deregister();}
}

test('Native installation never exposes a partially moved full photo, including after reopening; retry preserves the clean original', async () => {
  const f=disk(); let photos=await open(f);
  f.faults.move=name; f.faults.remove=name;
  await assert.rejects(photos.install(name,clean), /storage full/);
  assert.equal(photos.has(name), false);
  assert.equal(photos.photoUri(name),null);
  assert.ok(f.values.has(name)); // Even the partial destination survives this simulated interruption.
  photos=await open(f); photos.library.restore(ref);
  assert.equal(photos.has(name), false);
  delete f.faults.move; delete f.faults.remove;
  await photos.install(name,clean);
  assert.deepEqual(await photos.read(name),clean);
  assert.deepEqual([...f.values.keys()].sort(),[name,'thumb-'+name].sort());
});

test('Native decoder failure, cancellation and limit violations never install or expose an invalid photo', async () => {
  const f=disk(); const photos=await open(f);
  f.decode=async()=>{throw Error('decode');};
  await assert.rejects(photos.install(name,clean),/decode/);
  let active=true;
  f.decode=async()=>{active=false; return clean;};
  await assert.rejects(photos.install(name,clean,()=>active),/cancel/);
  await assert.rejects(photos.install(name,Uint8Array.of(255,216,255,217)));
  await assert.rejects(photos.install(name,new Uint8Array(10*1024*1024+1)));
  assert.equal(photos.has(name),false);
  assert.deepEqual([...f.values.keys()],[]);
});

test('Native cache normalizes a legacy GPS image into private viewable copies without changing its source or remote file', async () => {
  const f=disk(); const photos=await open(f);
  const bytes=legacy.slice();
  assert.ok(Buffer.from(legacy).includes('Exif'));
  const shared='shared-00000000-0000-4000-8000-000000000002-'+name;
  await photos.install(shared,bytes);
  assert.equal(photos.has(shared),true);
  assert.deepEqual(await photos.read(shared),clean);
  assert.equal(Buffer.from(f.values.get('thumb-'+shared)).includes('Exif'),false);
  assert.deepEqual(bytes,legacy);
  photos.library.restore({rows:[],sync:{queue:[],social:{incoming:[]}}});
  assert.equal(photos.has(shared),false);
});

test('Upgrade leaves a pre-existing legacy file untouched; the warned owner ZIP retains its original bytes', async () => {
  const {archive,backup}=await import('../ownership.mjs');
  const {unzipSync}=await import('fflate');
  const f=disk(); f.values.set(name,legacy.slice());
  const photos=await open(f);
  const local={...ref,rows:[{id:'p',saved:true,ownPhoto:name}],lang:'en'};
  photos.library.restore(local);
  // A pre-upgrade file is not a new download or an implicit replacement.
  assert.equal(photos.has(name),true);
  const parts=[];
  await archive(backup(local,{id:'demo',provider:'email'},false),photos,b=>parts.push(b));
  const exported=unzipSync(Buffer.concat(parts))['photos/'+name];
  assert.ok(Buffer.from(exported).includes('Exif'));
  assert.deepEqual(exported,legacy);
  assert.deepEqual(await photos.read(name),legacy);
});
