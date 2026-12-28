// What water leaves behind, for the 3D view: how high it stands on each tile, springs in the walls, walls that let a room fill, and mist.
// The rules are in sim.js (`basins`, `floods`) and cold.js. Numbers: tunables.json `iso.wet`.
import { tube, blob, hash } from './iso-world.js';

const paint = (c, shine) => ({ m: 4, c, shine }); // as in iso-world.js, which imports this file
const TAU = Math.PI * 2, SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]], STREAM = paint([.42, .56, .6], 3), HOLE = paint([.012, .02, .022], .3), SLIME = paint([.12, .2, .15], .9), SHELL = paint([.52, .52, .45], .4);

// The map as it is when every room is dry. The rooms that can flood are drawn as wet stone, and the shader lays the water over them
export function dryMap(G) { const map = G.map.map(r => [...r]); if (G.layer !== 'under') for (const F of G.waters) for (const q of F.tiles) map[q.y][q.x] = q.ch; return map; }

// One byte of water height and one of frost for each tile. The height runs two tiles past the edge, so that it is the same right up to the wall
export function tideBytes(G, sim) {
  const W = G.map[0].length, H = G.map.length, out = new Uint8Array(W * H * 2); if (G.layer === 'under') return { W, H, out };
  for (const F of G.waters) { const h = Math.round(sim.tideHeight(F) * 255); if (h) for (const { x, y } of F.tiles) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const n = ((y + j) * W + x + i) * 2; if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H) out[n] = Math.max(out[n], h); } }
  for (const n of G.cold?.rooms || []) for (const [i, j] of [[0, 0], ...SIDES, [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const k = (n + j * W + i) * 2 + 1; if (k > 0 && k < out.length) out[k] = 255; }
  return { W, H, out };
}

// Things that never move. Returns the mouths water comes out of: { x, y, dx, dy, room } (`room`: only while that water rises)
export function buildWet(out, { G, map, solid, floors, wet, rate }) {
  const mouths = [], tile = (x, y) => map[y]?.[x], rnd = (x, y, k) => hash(x, y, k + 700);
  const waterAt = (x, y) => G.waters.find(F => F.at.has(y * 1000 + x));
  map.forEach((row, y) => row.forEach((ch, x) => {
    if (ch !== '#') { // a few barnacles, where the floor is wet
      if (floors[ch]?.sound === 'water' && !floors[ch].deep) for (let i = 0; i < 6; i++) if (rnd(x, y, i) < rate.shells) barnacle(out, x + rnd(x, y, i + 10), y + rnd(x, y, i + 20), .0, .05 + .05 * rnd(x, y, i + 30)); return;
    }
    for (const [dx, dy] of SIDES) { const a = x + dx, b = y + dy, F = waterAt(a, b); if (tile(a, b) === undefined || solid(tile(a, b))) continue; const px = x + .5 + dx * .56, py = y + .5 + dy * .56, k = rnd(x, y, dx * 3 + dy * 5 + 40);
      if (F?.basin) { // rock like a sponge: this is how you know that the room fills
        for (let i = 0; i < 5; i++) { const s = (rnd(x, y, i + dx * 7 + dy * 9 + 50) - .5) * .85, z = .2 + .75 * rnd(x, y, i + dx * 7 + dy * 9 + 60), r = .05 + .06 * rnd(x, y, i + 70); blob(out, px + dy * s, py + dx * s, z, r, HOLE, { n: 5, rough: .1 }); tube(out, [px + dy * s + dx * .05, py + dx * s + dy * .05, z - r * .5], [px + dy * s + dx * .07, py + dx * s + dy * .07, z * .35], r * .5, r * .2, SLIME, { n: 5, cap: false }); }
        if (k < .7) mouths.push({ x: px + dx * .1, y: py + dy * .1, dx, dy, z: .75, room: F });
      } else if (wet && floors[tile(a, b)]?.sound === 'water' && !floors[tile(a, b)].deep && k < rate.springs) { // a spring: a dark mouth, and a thin stream down the rock
        blob(out, px - dx * .04, py - dy * .04, .74, .13, HOLE, { n: 6, rough: .15 }); for (const s of [-.07, .05]) { const at = [px + dx * .12 + dy * s, py + dy * .12 + dx * s]; tube(out, [px + dy * s, py + dx * s, .72], [...at, .55], .03, .035, STREAM, { n: 6, cap: false }); tube(out, [...at, .55], [at[0] + dx * .06, at[1] + dy * .06, .02], .035, .05, STREAM, { n: 6, cap: false }); }
        mouths.push({ x: px + dx * .2, y: py + dy * .2, dx, dy, z: .3, room: null });
      } else if (wet && k > 1 - rate.shells) for (let i = 0; i < 4; i++) barnacle(out, px + dy * (rnd(x, y, i + 80) - .5) * .7, py + dx * (rnd(x, y, i + 80) - .5) * .7, .08 + .3 * rnd(x, y, i + 90), .05 + .04 * rnd(x, y, i + 95));
    }
  }));
  return mouths;
}
function barnacle(out, x, y, z, r) { tube(out, [x, y, z], [x, y, z + r * 1.2], r, r * .5, SHELL, { n: 6, cap: false }); tube(out, [x, y, z + r * 1.1], [x, y, z + r * 1.15], r * .42, r * .42, HOLE, { n: 6 }); }

// Mist: low, slow puffs over every tile it has reached. They are the same for everybody: only the time of the level counts. `add` takes x, y, z, size and how thick it is
export function mist(G, sim, { x: cx, y: cy }, now, reach, add) {
  if (!G.cold?.far.size || G.layer === 'under') return;
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
    if (Math.hypot(x + .5 - cx, y + .5 - cy) > reach) continue; const k = sim.mistOver({ x: x + .5, y: y + .5 }); if (!(k > 0)) continue;
    for (let i = 0; i < 3; i++) { const a = hash(x, y, i + 900) * TAU + now * (.12 + .1 * hash(x, y, i + 910)), r = .35 * hash(x, y, i + 920); add(x + .5 + Math.cos(a) * r, y + .5 + Math.sin(a) * r, .15 + .75 * hash(x, y, i + 930), .8 + .6 * hash(x, y, i + 940), k); }
  }
}
