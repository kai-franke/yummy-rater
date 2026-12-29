import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { privateJpeg } from '../privateJpeg.mjs';

const pixels = readFileSync(new URL('../assets/no_product_image.jpg', import.meta.url));
function tagged(bytes) {
  const marker = Buffer.from('Exif\0\0SYNTHETIC GPS latitude; thumbnail and camera ID');
  const app1 = Buffer.from([255, 225, 0, marker.length + 2]);
  return Buffer.concat([bytes.subarray(0, 2), app1, marker, bytes.subarray(2), Buffer.from('private trailing data')]);
}
test('Only JPEG image data reaches the private collection, never location, comments or bytes after the image', () => {
  const original = tagged(pixels);
  const copy = Buffer.from(privateJpeg(original));
  assert.equal(original.includes('SYNTHETIC GPS'), true);
  assert.equal(copy.includes('Exif'), false);
  assert.equal(copy.includes('private trailing data'), false);
  assert.deepEqual([...copy.subarray(-2)], [255, 217]);
  assert.ok(copy.length > 1000);
  assert.throws(() => privateJpeg(original.subarray(0, 30)));
  assert.throws(() => privateJpeg(original.subarray(0, -30)));
});

