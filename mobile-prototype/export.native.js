import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { archive } from './ownership.mjs';

export const exportFile = (id) => new File(Paths.cache, 'yummy-' + id + '.zip');
export async function shareArchive(snapshot, photos) {
  const file = exportFile(snapshot.account.id);
  if (!(await Sharing.isAvailableAsync())) throw Error('sharing');
  file.create({ overwrite: true });
  try {
    const handle = file.open();
    try {
      await archive(snapshot, photos, (bytes) => handle.writeBytes(bytes));
    } finally {
      handle.close();
    }
    await Sharing.shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' });
  } finally {
    if (file.exists) file.delete();
  }
}
