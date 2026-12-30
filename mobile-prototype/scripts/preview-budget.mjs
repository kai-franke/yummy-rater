// Uncompressed JSON of the real client-side enqueue/exchangeOne path.
// Same synthetic 8 KiB JPEG in both cases. This fixture is not suitable for
// estimating compressed wire bytes or real image/photo contents.
import assert from 'node:assert/strict';
import { lookup } from '../catalog.mjs';
import { foodClient, collectShelfLookups, applyShelfLookups } from '../food.mjs';
import { enqueue, setupSync } from '../sync.mjs';
import { exchangeOne } from '../remote.mjs';
import { syntheticJpeg } from '../test/fixtures/synthetic-jpeg.mjs';

const comment = Buffer.alloc(8192 - syntheticJpeg.length);
comment[0] = 255; comment[1] = 254; comment.writeUInt16BE(comment.length-2, 2);
const image = Buffer.concat([syntheticJpeg.subarray(0, 2), comment, syntheticJpeg.subarray(2)]);
const consent = { shelf:true, detail:false };
const bytes = value => Buffer.byteLength(JSON.stringify(value));
async function measure(size, limit) {
  let time = Date.now(), groups = 0, calls = 0, sent = 0, received = 0, publicRequests = 0;
  let rows = [];
  for (let i=10000000; rows.length<size; i++) {
    const p = lookup([], String(i));
    if (p) rows.push({ ...p, saved:true, name:'Import', rating:4, order:rows.length+1 });
  }
  let data = { ...setupSync({rows:[],lang:'de',sort:'latest'}, 'synthetic', false, () => 'device'), rows };
  let version = 0;
  const remote = { exchange: async args => {
    calls++; sent += bytes(args);
    const ack = args.p_updates !== null;
    if (ack) { version++; rows = rows.map(p => args.p_updates[p.id] || p); }
    const reply = { device:args.p_device, operation:args.p_command.id, ack, skipped:false, version, rows, deleted:{} };
    received += bytes(reply);
    return reply;
  }};
  const client = foodClient(async url => {
    publicRequests++;
    if (url.startsWith('https://images.')) return new Response(image,{headers:{'content-type':'image/jpeg'}});
    const code = url.split('/').pop().split('.')[0];
    return Response.json({status:1, product:{code,image_front_small_url:'https://images.openfoodfacts.org/images/products/'+code+'/front_de.1.200.jpg'}});
  }, () => time);
  while (data.rows.some(p => !p.preview)) {
    const { answers, retryAt } = await collectShelfLookups(data.rows, 'de', client, () => true, consent, limit);
    if (retryAt) time = retryAt;
    if (!answers.size) { assert.ok(retryAt); continue; }
    groups++;
    data = enqueue(data, { ...data, rows:applyShelfLookups(data.rows,answers,consent) });
    data = await exchangeOne(data, remote, {});
    assert.equal(data.sync.queue.length,0);
  }
  return { products:size, batch:limit || 'adaptive', groups, publicRequests, rpc:calls, requestBytes:sent, responseBytes:received };
}
for (const size of [37,120]) {
  const before = await measure(size,3);
  const after = await measure(size,undefined);
  assert.equal(before.publicRequests, 2*size);
  assert.equal(after.publicRequests, before.publicRequests);
  assert.ok(after.rpc < before.rpc && after.responseBytes < before.responseBytes);
  console.log(JSON.stringify(before)); console.log(JSON.stringify(after));
}
