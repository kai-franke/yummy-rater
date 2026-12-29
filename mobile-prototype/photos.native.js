import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { thumbnailForDownload } from './editPhoto';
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
            .map((entry) => entry.name.replace(/^thumb-(?=(?:shared-|pack-))/, ''))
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
    return small && thumb.exists && has(name) ? thumb.uri : file(name).uri;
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
  async function install(name, bytes, active = () => true) {
    if (!valid(name) || !bytes?.length || bytes.length > 10 * 1024 * 1024) throw Error('photo');
    if (!active()) throw Error('cancel');
    if (has(name)) return;
    directory.create({ idempotent: true });
    const suffix = randomUUID() + '.jpg';
    const temp = file('pack-download-' + suffix);
    const small = file('pack-download-thumb-' + suffix);
    let placedPreview = false;
    try {
      temp.create(); temp.write(bytes);
      if (temp.size !== bytes.length) throw Error('photo');
      const thumbnail = await thumbnailForDownload(temp.uri);
      if (!active()) throw Error('cancel');
      if (has(name)) return;
      small.create(); small.write(thumbnail);
      if (small.size !== thumbnail.length) throw Error('photo');
      small.moveSync(file('thumb-' + name), { overwrite:true });
      placedPreview = true;
      temp.moveSync(file(name), { overwrite:true });
    } finally {
      if (placedPreview && !has(name)) {
        const orphan = file('thumb-' + name);
        if (orphan.exists) orphan.delete();
      }
      // File.moveSync changes this object's URI: clean only the original
      // staging paths, never the installed private file.
      for (const prefix of ['pack-download-', 'pack-download-thumb-']) {
        const leftover = file(prefix + suffix);
        if (leftover.exists) leftover.delete();
      }
    }
  }
  function destroy() {
    if(directory.exists)directory.delete();
  }
  return { destroy, photoUri, keepCapture, discardPhoto, library, has, read, install };
}
