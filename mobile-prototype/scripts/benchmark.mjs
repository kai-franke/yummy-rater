import { performance } from 'node:perf_hooks';
import { results, lookup } from '../catalog.mjs';
import { shelfRows } from '../social.mjs';
import assert from 'node:assert/strict';
const products = Array.from({ length: 450 }, (_, i) => ({
  id: 'local-' + i,
  code: i === 0 ? '036000291452' : '',
  name: 'Brötchen ' + i,
  brand: 'Markt',
  note: 'Knusprig',
  rating: 5,
  saved: true,
  order: i,
}));
const data = {
  rows: products.slice(0, 150),
  sync: {
    social: {
      incoming: products.slice(150).map((p, i) => ({
        ...p,
        product: p.name,
        item: p.id,
        name: 'Kontakt',
        owner: 'peer-' + (i % 2),
      })),
    },
  },
};
const rows = shelfRows(data);
assert.equal(rows.length, 450);
const samples = [];
for (let i = 0; i < 101; i++) {
  const start = performance.now();
  const found = results({ rows, sort: 'name', lang: 'de' }, 'Brötchn', {
    contact: 'peer-1',
    brand: 'Markt',
    stars: 4,
  });
  assert.equal(found.length, 150);
  samples.push(performance.now() - start);
}
const cold = samples.shift();
samples.sort((a, b) => a - b);
const start = performance.now();
for (let i = 0; i < 1000; i++) assert.equal(lookup(rows, '2000000000091').rating, null);
console.log({
  products: rows.length,
  coldSearchMs: cold.toFixed(2),
  warmP95Ms: samples[94].toFixed(2),
  unknownScanMs: ((performance.now() - start) / 1000).toFixed(3),
});
