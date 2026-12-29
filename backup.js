// Your settings as a file, to carry to another device: Settings > Gameplay > Export / Import. Pure, so scripts/test-backup.mjs can run it.
const GAME = 'thetunnels', SIZES = { speed: [.6, 1], brightness: [0, 1], hud: [1, 1.6], detail: [.5, 1], buttons: [.8, 1.5] };
export const pack = parts => ({ game: GAME, kind: 'settings', version: 1, ...parts });
const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const object = v => v && typeof v === 'object' && !Array.isArray(v);
// What the file says, keeping only what this version knows, each of the right kind and in range. null if it is not ours.
export function unpack(text, known) {
  let f; try { f = JSON.parse(text); } catch { return null; }
  if (!object(f) || f.game !== GAME || f.kind !== 'settings') return null;
  const same = (from, defaults, range) => Object.fromEntries(Object.entries(object(from) ? from : {}).filter(([k, v]) => k in defaults && k !== 'fx' && typeof v === typeof defaults[k] && (typeof v !== 'number' || Number.isFinite(v))).map(([k, v]) => [k, typeof v === 'number' ? within(v, ...range(k)) : v]));
  const sound = same(f.sound, known.sound, () => [0, 1]), options = same(f.options, known.options, k => SIZES[k] || [0, 1]);
  if (object(f.sound?.fx)) sound.fx = Object.fromEntries(Object.entries(f.sound.fx).filter(([k, v]) => known.sounds.includes(k) && Number.isFinite(v)).map(([k, v]) => [k, within(v, 0, 2)]));
  const keys = object(f.keys) ? Object.fromEntries(Object.entries(f.keys).filter(([k, v]) => k in known.keys && Array.isArray(v) && v.every(c => typeof c === 'string')).map(([k, v]) => [k, v.slice(0, 2)])) : null;
  return { sound, options, keys, language: known.languages.includes(f.language) ? f.language : null };
}
