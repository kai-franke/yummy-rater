export function releaseTemp(uri) { if (typeof uri === 'string' && uri.startsWith('blob:')) URL.revokeObjectURL(uri); }
export async function encodedBytes(uri) {
  if (!uri.startsWith('blob:')) throw Error('image');
  const blob = await (await fetch(uri)).blob();
  if (!blob.size || blob.size > 10*1024*1024) throw Error(blob.size?'large':'image');
  return new Uint8Array(await blob.arrayBuffer());
}
