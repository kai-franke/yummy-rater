// In the standalone demo, the JPEG and rating share one localStorage write.
export const photoUri = (value) => (/^data:image\/jpeg;base64,/.test(value) ? value : null);
export const discardPhoto = () => {};
export const keepCapture = (uri) => {
  if (!photoUri(uri)) throw Error('No photo');
  return uri;
};
