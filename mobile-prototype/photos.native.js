import { Directory, File, Paths } from 'expo-file-system';
import { photoLibrary } from './photoLibrary.mjs';

const directory = new Directory(Paths.document, 'product-photos');
const valid = (name) => typeof name === 'string' && /^pack-[a-z0-9-]+\.jpg$/.test(name);
const file = (name) => new File(directory, name);

export const library = photoLibrary({
  list: () =>
    directory.exists
      ? directory
          .list()
          .filter((entry) => entry instanceof File)
          .map((entry) => entry.name)
      : [],
  exists: (name) => valid(name) && file(name).size > 0,
  remove(name) {
    if (valid(name) && file(name).exists) file(name).delete();
  },
});

export const photoUri = (name) => (valid(name) ? file(name).uri : null);
export const discardPhoto = library.discard;

export function keepCapture(uri) {
  const source = new File(uri);
  if (!source.size) throw Error('No photo');
  directory.create({ idempotent: true });
  const name = 'pack-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.jpg';
  source.moveSync(file(name));
  return name;
}
