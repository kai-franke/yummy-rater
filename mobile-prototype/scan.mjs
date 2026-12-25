import { gtin } from './catalog.mjs';

export async function cameraAccess(camera, retry = false) {
  let permission = await camera.getCameraPermissionsAsync();
  if (!permission.granted && permission.canAskAgain && (permission.status === 'undetermined' || retry)) {
    permission = await camera.requestCameraPermissionsAsync();
  }
  if (permission.granted) return 'ready';
  return permission.canAskAgain ? 'retry' : 'settings';
}

export function scanSession(onCode) {
  let finished = false;
  let paused = false;
  function submit(value) {
    if (finished) return;
    if (typeof value !== 'string' || !gtin(value)) return false;
    finished = true;
    onCode(value);
    return true;
  }
  return {
    submit,
    scan(value) {
      if (!paused) return submit(value);
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
  };
}
