import { File, Paths } from 'expo-file-system';

// Never unlink a content://, ph://, document, or user-owned library file.
// Only our SDKs' app-private cache copies may be cleaned up.
export function releaseTemp(uri) {
  if (typeof uri !== 'string') return;
  const root = Paths.cache.uri.replace(/\/$/,'')+'/';
  if (!uri.startsWith(root) || !/^(?:ImagePicker|ImageManipulator|Camera)\/[a-z\d_.-]+$/i.test(uri.slice(root.length))) return;
  try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* OS cache is a fallback. */ }
}
export async function encodedBytes(uri) {
  const file = new File(uri);
  if (!file.size || file.size > 10 * 1024 * 1024) throw Error(file.size?'large':'image');
  return file.bytes();
}
