// Final boundary for our pixel encoder outputs (not a general image decoder).
// Drop APPn, comments and bytes after EOI, including metadata between scans.
// Never edit the source or trust an EXIF=false picker flag to remove metadata.
export function privateJpeg(bytes) {
  function invalid() { throw Error('image'); }
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 255 || bytes[1] !== 216) invalid();
  if (bytes.length > 10 * 1024 * 1024) throw Error('large');
  const chunks = [bytes.subarray(0, 2)];
  let pos = 2, scanning = false, frame = false, scan = false;
  while (pos < bytes.length) {
    if (scanning) {
      const start = pos;
      for (;;) {
        pos = bytes.indexOf(255, pos);
        if (pos < 0 || pos + 1 >= bytes.length) invalid();
        const marker = bytes[pos + 1];
        if (marker === 255) { pos++; continue; }
        if (marker !== 0 && !(marker >= 208 && marker <= 215)) break;
        pos += 2;
      }
      chunks.push(bytes.subarray(start, pos));
      scanning = false;
    }
    const start = pos;
    if (bytes[pos++] !== 255) invalid();
    while (bytes[pos] === 255) pos++;
    const marker = bytes[pos++];
    if (marker === 217) {
      if (!frame || !scan) invalid();
      chunks.push(bytes.subarray(start, pos));
      const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      let offset = 0;
      for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
      return out;
    }
    if (!marker || marker === 216 || marker === 1 || (marker >= 208 && marker < 216)) invalid();
    const length = bytes[pos] * 256 + bytes[pos + 1];
    if (!Number.isInteger(length) || length < 2 || pos + length > bytes.length) invalid();
    pos += length;
    if (!(marker >= 224 && marker <= 239) && marker !== 254) chunks.push(bytes.subarray(start, pos));
    if ([192,193,194].includes(marker)) frame = true;
    if (marker === 218) { if (!frame) invalid(); scan = scanning = true; }
  }
  invalid();
}

