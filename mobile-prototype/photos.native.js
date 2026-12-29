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
            .map((entry) => entry.name.replace(/^thumb-(?=pack-)/, ''))
        : [],
    exists: (name) => valid(name) && file(name).size > 0,
    remove(name) {
      if (!valid(name)) return;
      for (const owned of [file(name), file('thumb-' + name)]) if (owned.exists) owned.delete();
    },
  });

  const photoUri = (name, small = false) => {
    if (!valid(name)) return null;
    const thumb = file('thumb-' + name);
    return small && thumb.exists ? thumb.uri : file(name).uri;
  };
  const discardPhoto = library.discard;

  // The only inputs here are re-encoded and checked pixel copies. A gallery
  // URI is never moved, copied verbatim, modified or used as an outbox name.
  function keepCapture({ full, thumbnail }) {
    if (!full?.length || !thumbnail?.length) throw Error('photo');
    if (full.length > 10 * 1024 * 1024 || thumbnail.length > 10 * 1024 * 1024) throw Error('large');
    directory.create({ idempotent: true });
    const name = 'pack-' + randomUUID() + '.jpg';
    try {
      for (const [target, bytes] of [[file(name),full],[file('thumb-' + name),thumbnail]]) {
        target.create(); target.write(bytes);
        if (target.size !== bytes.length) throw Error('photo');
      }
      return name;
    } catch (error) { library.discard(name); throw error; }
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
