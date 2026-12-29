import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { editPlan } from './photoEditing.mjs';
import { privateJpeg } from './privateJpeg.mjs';
import { encodedBytes, releaseTemp } from './photoTemp';

export { releaseTemp };
export async function pickOnePhoto() {
  // A killed Android Activity has lost its account/draft proof. Never apply
  // a stale selection to the next product or signed-in person.
  if (Platform.OS === 'android') {
    const stale = await ImagePicker.getPendingResultAsync();
    for (const asset of stale?.assets ?? []) releaseTemp(asset.uri);
  }
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes:['images'], allowsMultipleSelection:false, allowsEditing:false,
    exif:false, base64:false, quality:1,
  });
  if (picked.canceled) return null;
  if (picked.assets?.length !== 1 || !picked.assets[0]?.uri) throw Error('image');
  return picked.assets[0].uri;
}

function releaseImage(image) {
  if (Platform.OS === 'web') releaseTemp(image?.uri);
  image?.release();
}
async function encode(source, plan, size) {
  const ctx=ImageManipulator.manipulate(source);
  let image, file;
  try {
    if (plan.turns) ctx.rotate(plan.turns*90);
    ctx.crop(plan.crop);
    ctx.resize(size);
    image=await ctx.renderAsync();
    file=await image.saveAsync({format:SaveFormat.JPEG,compress:0.80});
    return privateJpeg(await encodedBytes(file.uri));
  } finally { releaseTemp(file?.uri); releaseImage(image); ctx.release(); }
}
// Keep remote full-size bytes immutable, including legacy files. Only the local
// display derivative is decoded and re-encoded after an authorized download.
export async function thumbnailForDownload(uri) {
  const source=ImageManipulator.manipulate(uri);
  let decoded;
  try {
    decoded=await source.renderAsync();
    const plan=editPlan(decoded.width,decoded.height);
    return await encode(decoded,plan,plan.thumb);
  } finally { releaseImage(decoded); source.release(); }
}
export async function preparePhoto(uri, edit = {}) {
  if (typeof uri !== 'string' || !/^(?:file:|content:|ph:|assets-library:|blob:|data:image\/)/i.test(uri)) throw Error('image');
  // Expo decodes orientation before sizing; picker-reported width/height can
  // be zero or refer to the unrotated original. Work only from decoded pixels.
  const source=ImageManipulator.manipulate(uri);
  let decoded;
  try {
    decoded=await source.renderAsync();
    const plan=editPlan(decoded.width,decoded.height,edit);
    const full=await encode(decoded,plan,plan.full);
    const thumbnail=await encode(decoded,plan,plan.thumb);
    return { full, thumbnail, ...plan.full, thumbWidth:plan.thumb.width, thumbHeight:plan.thumb.height };
  } finally { releaseImage(decoded); source.release(); }
}
