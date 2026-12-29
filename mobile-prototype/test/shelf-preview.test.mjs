import test from 'node:test';
import assert from 'node:assert/strict';
import {previewShelves,rehearseShelfCopy} from '../scripts/shelf-preview.mjs';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(key,code,aliases=[])=>({id:key,code,aliases,saved:true,name:'Beispiel',rating:4,wish:false,again:null});
function side(n,entries) {
  const identity={subject:id(n),shelf:id(n+10),revision:1,deviceIds:[id(n+20)],etag:'unchanged'};
  return {observe:async()=>structuredClone(identity),capture:async()=>({
    snapshot:{format:'yummy-rater/1',account:{shelf:identity.shelf},preferences:{language:'de',sort:'latest'},
      entries,contacts:[],pending:0,conflict:false},revision:1,
    devices:[{id:id(n+20),revision:1,pending:0,conflict:false}],photos:{read:()=>null},
  })};
}
test('A17: one-to-many aliases need review, even when every product has the same name',async()=>{
  const a=side(1,[row('left','036000291452',['96385074'])]);
  const b=side(2,[row('first','96385074'),row('second','0036000291452')]);
  const p=await previewShelves(a,b);
  assert.equal(p.overlaps.length,1);
  assert.equal(p.overlaps[0].ambiguous,true);
  assert.deepEqual(p.overlaps[0].right.sort(),['first','second']);
  await assert.rejects(rehearseShelfCopy(a,b,{target:'right',evidence:p.evidence,privateCopy:true,choices:{}}),/ambiguous/);
});
test('A17: abort mid-read or change while copying yields no draft; equal local IDs do not merge',async()=>{
  const a=side(1,[row('same',null)]), b=side(2,[row('same',null)]);
  const p=await previewShelves(a,b);
  const choice={target:'right',evidence:p.evidence,privateCopy:true,choices:{}};
  const copy=await rehearseShelfCopy(a,b,choice);
  assert.equal(copy.rows.length,2);
  assert.equal(new Set(copy.rows.map(s=>s.id)).size,2);
  assert.equal(copy.canPublish,false);
  const c=new AbortController();
  const stopped={...a,capture:async()=>{const v=await a.capture();c.abort();return v;}};
  let reads=0;
  const tracked={...b,capture:async()=>{reads++;return b.capture();}};
  await assert.rejects(rehearseShelfCopy(stopped,tracked,choice,c.signal),/abort/i);
  assert.equal(reads,0);
  const changed=side(2,[{...row('same',null),name:'Nachträglich geändert'}]);
  await assert.rejects(rehearseShelfCopy(a,changed,choice),/stale/);
});
