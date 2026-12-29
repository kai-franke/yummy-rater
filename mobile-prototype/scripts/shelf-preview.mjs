// Synthetic A17 rehearsal only. No live adapter, mutation method, file input,
// OAuth operation or grant application is available from this module.
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { strFromU8, unzipSync } from 'fflate';
import { codes, gtin, validateCodes } from '../catalog.mjs';
import { copyField, differences, fields as productFields } from '../packs.mjs';
import { archive } from '../ownership.mjs';
import { openCollection } from '../offline.mjs';

const validId = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
function verified(proof) {
  if (!validId(proof?.shelf) || !validId(proof.subject) || !Number.isSafeInteger(proof.revision) ||
      proof.revision < 0 || !Array.isArray(proof.deviceIds) || !proof.deviceIds.length ||
      new Set(proof.deviceIds).size !== proof.deviceIds.length || !proof.deviceIds.every(validId))
    throw Error('missing access or device evidence');
  return proof;
}

async function restoreCopy(source, proof) {
  const { snapshot, photos, devices, revision } = await source.capture();
  if (snapshot?.format !== 'yummy-rater/1' || snapshot.account?.shelf !== proof.shelf ||
      revision !== proof.revision || snapshot.pending !== 0 || snapshot.conflict !== false) throw Error('unready backup');
  if (!Array.isArray(devices) || !isDeepStrictEqual(devices.map(d=>d.id).sort(),[...proof.deviceIds].sort()) ||
      devices.some(d=>d.revision !== proof.revision || d.pending !== 0 || d.conflict !== false)) throw Error('unsynced device');
  validateCodes(snapshot.entries);
  if (new Set(snapshot.entries.map(p=>p.id)).size !== snapshot.entries.length) throw Error('duplicate entry');
  // Only unzip an archive produced here, not a file supplied by someone else.
  const chunks=[];
  await archive(snapshot,photos,bytes=>chunks.push(bytes));
  const files=unzipSync(Buffer.concat(chunks));
  const restored=JSON.parse(strFromU8(files['backup.json']));
  if (!isDeepStrictEqual(restored,JSON.parse(JSON.stringify(snapshot)))) throw Error('backup mismatch');
  const pictures=new Map();
  for (const p of restored.entries) {
    if (!p.ownPhoto || pictures.has(p.ownPhoto)) continue;
    const bytes=files['photos/'+p.ownPhoto], original=await photos.read(p.ownPhoto);
    if (!bytes?.length || !original || !Buffer.from(bytes).equals(Buffer.from(original))) throw Error('photo mismatch');
    pictures.set(p.ownPhoto,bytes);
  }
  return { entries:restored.entries, contacts:restored.contacts, pictures, preferences:restored.preferences };
}

function overlaps(a,b) {
  const index = side => new Map(side.entries.flatMap(p=>codes(p).map(code=>[gtin(code),p])));
  const indexes=[index(a),index(b)];
  const visited=[new Set(),new Set()], only=[[],[]], groups=[];
  for (const [side,source] of [a,b].entries()) for (const item of source.entries) {
    if (visited[side].has(item.id)) continue;
    const stack=[[side,item]], component=[[],[]];
    while (stack.length) {
      const [n,p]=stack.pop();
      if (visited[n].has(p.id)) continue;
      visited[n].add(p.id); component[n].push(p);
      for (const code of codes(p)) {
        const match=indexes[1-n].get(gtin(code));
        if (match) stack.push([1-n,match]);
      }
    }
    const ids=component.map(items=>items.map(p=>p.id));
    if (!component[1-side].length) { only[side].push(...ids[side]); continue; }
    // A chain of aliases may connect one item to several on the opposite shelf.
    // Never invent a pair or a field choice in that situation.
    const ambiguous=component.some(items=>items.length!==1);
    let fields=[];
    if (!ambiguous) {
      const [left,right]=component.map(items=>items[0]);
      fields=differences(left,right);
      if (!isDeepStrictEqual(left.off ?? null,right.off ?? null)) fields.push('off');
      if (left.ownPhoto && left.ownPhoto===right.ownPhoto &&
          !Buffer.from(a.pictures.get(left.ownPhoto)).equals(Buffer.from(b.pictures.get(right.ownPhoto))))
        fields.push('ownPhoto');
    }
    groups.push({ key:JSON.stringify(ids),left:ids[0],right:ids[1],ambiguous,fields:[...new Set(fields)] });
  }
  return {overlaps:groups,only};
}

async function prepare(left,right,signal) {
  signal?.throwIfAborted();
  const a=verified(await left.observe()), b=verified(await right.observe());
  if (a.subject===b.subject || a.shelf===b.shelf) throw Error('two different verified shelves required');
  const first=await restoreCopy(left,a);
  signal?.throwIfAborted();
  const copies=[first, await restoreCopy(right,b)];
  signal?.throwIfAborted();
  if (!isDeepStrictEqual(a,await left.observe()) || !isDeepStrictEqual(b,await right.observe()))
    throw Error('changed while preparing preview');
  const sides=copies.map(({entries,pictures,contacts})=>({
    products:entries.length, photos:pictures.size, contacts:contacts.length,
    allGrants:contacts.filter(c=>c.all).length, selectedGrants:contacts.reduce((n,c)=>n+c.items.length,0),
  }));
  const digest = createHash('sha256');
  digest.update(JSON.stringify([a,b]));
  for (const {entries,pictures,contacts,preferences} of copies) {
    digest.update(JSON.stringify([entries,contacts,preferences]));
    for (const name of [...pictures.keys()].sort())
      digest.update(JSON.stringify([name,createHash('sha256').update(pictures.get(name)).digest('hex')]));
  }
  const report={sides,...overlaps(...copies),grantsToApply:0,canApply:false,evidence:digest.digest('hex')};
  return {copies,report};
}

export async function previewShelves(left,right) { return (await prepare(left,right)).report; }

// Exercise explicit decisions only in a NEW, private, in-memory database.
// This does not transfer a provider, modify the chosen account, or copy any grants.
export async function rehearseShelfCopy(left,right,decision,signal) {
  const {copies,report}=await prepare(left,right,signal);
  if (decision?.evidence!==report.evidence) throw Error('stale preview');
  const target=['left','right'].indexOf(decision.target), source=1-target;
  if (target<0 || decision.privateCopy!==true) throw Error('choose a private test copy');
  if (report.overlaps.some(g=>g.ambiguous)) throw Error('ambiguous group');
  const scopes=['left','right'], choices=decision.choices ?? {};
  const conflicts=report.overlaps.filter(g=>g.fields.length);
  if (!isDeepStrictEqual(Object.keys(choices).sort(),conflicts.map(g=>g.key).sort()))
    throw Error('missing or unexpected group choice');
  const index=copies.map(c=>new Map(c.entries.map(p=>[p.id,p])));
  const photos=new Map(), rows=[], used=new Set();
  const names=copies.map((c,i)=>new Map([...c.pictures.keys()].sort().map((p,j)=>[p,'pack-trial-'+i+'-'+(j+1)+'.jpg'])));
  const assigned=new Map();
  for (const g of report.overlaps) {
    const pair=scopes.map((s,i)=>index[i].get(g[s][0]));
    const picks=choices[g.key] ?? {};
    if (!isDeepStrictEqual(Object.keys(picks).sort(),[...g.fields].sort()) ||
        Object.values(picks).some(v=>!scopes.includes(v))) throw Error('missing or unexpected field choice');
    // Do not silently drop newly introduced product metadata in an overlapping pair.
    const modeled=new Set(['id','code','aliases','saved','order','off','manual',...Object.values(productFields).flat()]);
    if ([...new Set(pair.flatMap(Object.keys))].some(k=>!modeled.has(k) && !isDeepStrictEqual(pair[0][k],pair[1][k])))
      throw Error('unsupported field requires review');
    const manualKeys=new Set(pair.flatMap(p=>Object.keys(p.manual ?? {})));
    if ([...manualKeys].some(k=>!Object.hasOwn(productFields,k) && pair[0].manual?.[k]!==pair[1].manual?.[k]))
      throw Error('unsupported manual field requires review');
    let p=structuredClone(pair[target]);
    for (const field of g.fields) {
      const chosen=pair[scopes.indexOf(picks[field])];
      if (field==='off') p.off=chosen.off;
      else p=copyField(p,chosen,field);
    }
    const barcodes=new Map();
    for (const code of [...codes(pair[target]),...codes(pair[source])]) if (!barcodes.has(gtin(code))) barcodes.set(gtin(code),code);
    [p.code,...p.aliases]=barcodes.values();
    assigned.set(pair[target].id,{p,photoSide:picks.ownPhoto ? scopes.indexOf(picks.ownPhoto) : target});
  }
  function stage(p,side) {
    const next=structuredClone(p);
    if (used.has(next.id)) {
      let n=1;
      while (used.has('trial-import-'+n) || index[target].has('trial-import-'+n) || index[source].has('trial-import-'+n)) n++;
      next.id='trial-import-'+n;
    }
    used.add(next.id);
    if (next.ownPhoto) {
      const original=next.ownPhoto;
      next.ownPhoto=names[side].get(original);
      photos.set(next.ownPhoto,copies[side].pictures.get(original));
    }
    rows.push(next);
  }
  for (const original of copies[target].entries) {
    const merged=assigned.get(original.id);
    stage(merged?.p ?? original, merged?.photoSide ?? target);
  }
  for (const id of report.only[source]) stage(index[source].get(id),source);
  validateCodes(rows);
  signal?.throwIfAborted();
  const db=new DatabaseSync(':memory:');
  try {
    const collection=openCollection({execSync:s=>db.exec(s),runSync:(s,...v)=>db.prepare(s).run(...v),
      getAllSync:(s,...v)=>db.prepare(s).all(...v)});
    const prefs=copies[target].preferences;
    collection.persist({rows,lang:prefs.language,sort:prefs.sort});
    const readback=collection.load();
    if (!isDeepStrictEqual(readback.rows,JSON.parse(JSON.stringify(rows)))) throw Error('copy verification failed');
    signal?.throwIfAborted();
    return {rows:readback.rows,photos,contacts:[],canPublish:false};
  } finally { db.close(); }
}
