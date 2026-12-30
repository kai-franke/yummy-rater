import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { privateJpeg } from './privateJpeg.mjs';
import { preparePhoto, thumbnailForDownload } from './editPhoto';
import { photoLibrary } from './photoLibrary.mjs';

export function openPhotos(folder) {
  const directory = new Directory(Paths.document, folder);
  const valid = (name) => typeof name === 'string' && /^(?:shared-[a-f0-9-]{36}-)?pack-[a-z0-9-]+\.jpg$/.test(name);
  const file = (name) => new File(directory, name);

  const stages = /^stage-(?:full|thumb)-[a-z0-9-]+\.jpg$/;
  function clean(target) { if (target.exists) target.delete(); }

  const library = photoLibrary({
    list: () =>
      directory.exists
        ? directory
            .list()
            .filter((entry) => entry instanceof File)
            .map((entry) => entry.name.replace(/^(?:thumb-|installing-)(?=(?:shared-|pack-))/, ''))
        : [],
    exists: has,
    remove(name) {
      if (stages.test(name)) return clean(file(name));
      if (!valid(name)) return;
      for (const owned of [name, 'thumb-' + name, 'installing-' + name]) clean(file(owned));
    },
  });

  const photoUri = (name, small = false) => {
    if (!has(name)) return null;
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
    return valid(name) && !file('installing-' + name).exists && file(name).size > 0;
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
    const fullStage = 'stage-full-' + suffix, thumbStage = 'stage-thumb-' + suffix;
    const temp = file(fullStage), small = file(thumbStage);
    const marker = file('installing-' + name);
    let installing = false;
    try {
      const metadata = privateJpeg(bytes).length !== bytes.length;
      temp.create(); temp.write(bytes);
      if (temp.size !== bytes.length) throw Error('photo');
      // Keep clean immutable bytes verbatim. For a legacy image, let the
      // native decoder apply EXIF orientation, then use only encoded pixels.
      const copies = metadata ? await preparePhoto(temp.uri) :
        { full:bytes, thumbnail:await thumbnailForDownload(temp.uri) };
      if (!active()) throw Error('cancel');
      if (has(name)) return;
      if (metadata) temp.write(copies.full);
      if (temp.size !== copies.full.length || !temp.size) throw Error('photo');
      small.create(); small.write(copies.thumbnail);
      if (small.size !== copies.thumbnail.length || !small.size) throw Error('photo');

      // moveSync changes the receiver's URI. The marker also guards an OS
      // kill between either move and verification: a partial destination is
      // neither readable nor considered installed on the next launch.
      if (!marker.exists) marker.create();
      installing = true;
      small.moveSync(file('thumb-' + name), {overwrite:true});
      temp.moveSync(file(name), {overwrite:true});
      if (file(name).size !== copies.full.length || file('thumb-' + name).size !== copies.thumbnail.length)
        throw Error('photo');
      marker.delete();
      installing = false;
    } finally {
      if (installing) {
        try {
          clean(file(name)); clean(file('thumb-' + name)); clean(marker);
        } catch { /* Leave marker in place if incomplete destinations remain. */ }
      }
      for (const stage of [fullStage, thumbStage]) {
        try { clean(file(stage)); } catch { /* Sweep on the next restore. */ }
      }
    }
  }
  function destroy() {
    if(directory.exists)directory.delete();
  }
  return { destroy, photoUri, keepCapture, discardPhoto, library, has, read, install };
}
