import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { photoLibrary } from './photoLibrary.mjs';

export function openPhotos(folder) {
  const directory = new Directory(Paths.document, folder);
  const valid = (name) => typeof name === 'string' && /^(?:shared-[a-f0-9-]{36}-)?pack-[a-z0-9-]+\.jpg$/.test(name);
  const file = (name) => new File(directory, name);

  const library = photoLibrary({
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

  const photoUri = (name) => (valid(name) ? file(name).uri : null);
  const discardPhoto = library.discard;

  function keepCapture(uri) {
    const source = new File(uri);
    if (source.size > 10 * 1024 * 1024) throw Error('large');
    if (!source.size) throw Error('No photo');
    directory.create({ idempotent: true });
    const name = 'pack-' + randomUUID() + '.jpg';
    source.moveSync(file(name));
    return name;
  }
  function has(name) {
    return valid(name) && file(name).size > 0;
  }
  async function read(name) {
    if (!has(name)) throw Error('photo');
    return file(name).bytes();
  }
  function install(name, bytes) {
    if (!valid(name)) throw Error('photo');
    if (has(name)) return;
    directory.create({ idempotent: true });
    const temp = file('pack-download-' + randomUUID() + '.jpg');
    temp.create({ overwrite: true });
    temp.write(bytes);
    temp.moveSync(file(name), { overwrite: true });
  }
  function destroy() {
    if(directory.exists)directory.delete();
  }
  return { destroy, photoUri, keepCapture, discardPhoto, library, has, read, install };
}
