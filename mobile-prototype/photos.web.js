import { fromByteArray } from 'base64-js';
// The persisted web demo stores the private full-size JPEG atomically with
// the review. Small draft previews stay in memory, not browser-wide storage.
const previews = new Map();
const data = (bytes) => 'data:image/jpeg;base64,'+fromByteArray(bytes);
export const photoUri = (value, small = false) => /^data:image\/jpeg;base64,/.test(value) ?
  ((small && previews.get(value)) || value) : null;
export const discardPhoto = (value) => { previews.delete(value); };
export const keepCapture = ({full, thumbnail}) => {
  const key=data(full); previews.set(key,data(thumbnail)); return key;
};
