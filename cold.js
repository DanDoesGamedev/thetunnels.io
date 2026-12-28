// Cold: rooms so cold that they slow you, and the mist that comes off cold water. No drawing, sound or DOM.
// A level names its cold rooms (`cold`, a list of [x, y, width, height]) and says if it has mist (`mist`: true).
// The mist starts at the edge of deep water and in cold rooms and creeps outwards from there, always the same way, so two
// computers that know the time of the level draw the same mist. Numbers: tunables.json `cold` and `mist`.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function readCold(L, map, { open, deep }) {
  const W = map[0].length, rooms = new Set(), far = new Map(), todo = [];
  for (const [x, y, w, h] of L.cold || []) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (open(i, j)) rooms.add(j * W + i);
  if (L.mist) { // steps from the nearest cold water or cold room, over open floor
    map.forEach((r, y) => r.forEach((_, x) => { if (deep(x, y) || rooms.has(y * W + x)) { far.set(y * W + x, 0); todo.push([x, y]); } }));
    for (const [x, y] of todo) for (const [a, b] of SIDES) { const k = (y + b) * W + x + a; if (!far.has(k) && open(x + a, y + b)) { far.set(k, far.get(y * W + x) + 1); todo.push([x + a, y + b]); } }
  }
  return { rooms, far, W, any: rooms.size > 0 || far.size > 0 };
}
const cell = (C, x, y) => Math.floor(y) * C.W + Math.floor(x);
export const coldAt = (C, x, y) => !!C?.rooms.has(cell(C, x, y));
export function mistAt(C, x, y, time, M) { // 0: clear, 1: thick
  const d = C?.far.get(cell(C, x, y)); return d === undefined ? 0 : clamp(Math.min(M.most, M.first + M.perSec * time) - d, 0, 1);
}
// How much slower the cold makes you: a little at once, and more the longer you stay
export const chill = (secs, K) => (secs > 0 ? K.first * Math.min(1, secs) + (K.most - K.first) * Math.min(1, secs / K.secs) : 0);
