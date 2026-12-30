// Build-time only. Validate without echoing environment values into CI or a crash report.
const modes = ['demo', 'configured', 'configured-stable'];
const marker = (mode) => 'YUMMY-NATIVE-V1:' + mode + '!';

function buildMode(env) {
  const project = env.EXPO_PUBLIC_SUPABASE_PROJECT;
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const stable = env.EXPO_PUBLIC_STABLE_SHELVES;
  if (![undefined, 'false', 'true'].includes(stable)) throw Error('Invalid stable-shelves flag');
  if (project === undefined && key === undefined && stable !== 'true') return 'demo';
  if (!/^[a-z0-9]{20}$/.test(project) || !/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key))
    throw Error('Invalid or incomplete public native configuration');
  return stable === 'true' ? 'configured-stable' : 'configured';
}
module.exports = { buildMode, modes, marker };
