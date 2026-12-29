// Synthetic A17 rehearsal only. No live adapter, mutation method, file input,
// OAuth operation or grant application is available from this module.
import { isDeepStrictEqual } from 'node:util';
import { strFromU8, unzipSync } from 'fflate';
import { codes, gtin, validateCodes } from '../catalog.mjs';
import { differences } from '../packs.mjs';
import { archive } from '../ownership.mjs';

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
  return { entries:restored.entries, contacts:restored.contacts, pictures };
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
      if (left.ownPhoto && left.ownPhoto===right.ownPhoto &&
          !Buffer.from(a.pictures.get(left.ownPhoto)).equals(Buffer.from(b.pictures.get(right.ownPhoto))))
        fields.push('ownPhoto');
    }
    groups.push({ left:ids[0],right:ids[1],ambiguous,fields:[...new Set(fields)] });
  }
  return {overlaps:groups,only};
}

export async function previewShelves(left,right) {
  const a=verified(await left.observe()), b=verified(await right.observe());
  if (a.subject===b.subject || a.shelf===b.shelf) throw Error('two different verified shelves required');
  const copies=[await restoreCopy(left,a), await restoreCopy(right,b)];
  if (!isDeepStrictEqual(a,await left.observe()) || !isDeepStrictEqual(b,await right.observe()))
    throw Error('changed while preparing preview');
  const sides=copies.map(({entries,pictures,contacts})=>({
    products:entries.length, photos:pictures.size, contacts:contacts.length,
    allGrants:contacts.filter(c=>c.all).length, selectedGrants:contacts.reduce((n,c)=>n+c.items.length,0),
  }));
  return {sides,...overlaps(...copies),grantsToApply:0,canApply:false};
}
