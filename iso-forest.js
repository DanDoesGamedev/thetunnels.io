// The Underground Forest for the 3D view: soft moss, trees, standing and rolling logs, ferns along the rock, the Stonesiren's five
// lights and the glow the linked ones share. The rules are in forest.js, gems.js (logs) and the data rows.
import { blob, hash, shard, tube } from './iso-world.js';

const paint = (c, shine) => ({ m: 4, c, shine }), TAU = Math.PI * 2, rnd = (x, y, k) => hash(x, y, k + 2300); // as in iso-world.js, which imports this file
const BARK = paint([.27, .2, .13], .35), BARK2 = paint([.34, .26, .17], .35), RING = [.62, .47, .29], FERN = [paint([.2, .46, .14], .6), paint([.3, .55, .18], .6), paint([.16, .38, .17], .6)], CUSHION = [paint([.27, .33, .15], .1), paint([.31, .36, .18], .1), paint([.24, .3, .14], .1)], CAP = paint([.72, .5, .26], .8);
const GLOOM = [.04, .035, .03]; // the top of a trunk goes up out of the light

export function moss(out, x, y, solid) { // one thick pale carpet, deeper at its edges, with a few stalks standing in it
  for (let i = 0; i < 9; i++) { const px = x + (i % 3 + .5) / 3 + (rnd(x, y, i) - .5) * .2, py = y + (Math.floor(i / 3) + .5) / 3 + (rnd(x, y, i + 9) - .5) * .2; blob(out, px, py, -.02, .33 + .08 * rnd(x, y, i + 18), CUSHION[(i + x * 2 + y) % 3], { flat: .2 + .16 * rnd(x, y, i + 27), n: 5, seed: i + x * 3 + y, rough: .12 }); }
  for (let i = 0; i < 5; i++) { const px = x + rnd(x, y, i + 40), py = y + rnd(x, y, i + 50), h = .12 + .1 * rnd(x, y, i + 60); tube(out, [px, py, .04], [px + .03, py, h], .008, .006, CUSHION[1], { n: 3, cap: false }); blob(out, px + .03, py, h, .02, CAP, { n: 3, seed: i }); }
}
export function tree(out, x, y, solid) { // roots over the floor, a trunk that goes up into the dark, and stumps of dead branches
  const cx = x + .5, cy = y + .5, l = (rnd(x, y, 1) - .5) * .16, m = (rnd(x, y, 2) - .5) * .16; tube(out, [cx, cy, -.02], [cx + l * .4, cy + m * .4, .55], .47, .34, BARK, { n: 9, cap: false }); tube(out, [cx + l * .4, cy + m * .4, .55], [cx + l, cy + m, 1.9], .34, .27, BARK2, { n: 9, cap: false }); tube(out, [cx + l, cy + m, 1.9], [cx + l * 1.8, cy + m * 1.8, 3.3], .27, .2, BARK2, { n: 9, tip: GLOOM });
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + rnd(x, y, i + 3), d = .62 + .3 * rnd(x, y, i + 12), ex = cx + Math.cos(a) * d, ey = cy + Math.sin(a) * d; if (solid(Math.floor(ex), Math.floor(ey))) continue; tube(out, [cx + Math.cos(a) * .3, cy + Math.sin(a) * .3, .26], [cx + Math.cos(a) * .5, cy + Math.sin(a) * .5, .08], .13, .09, BARK, { n: 5, cap: false }); tube(out, [cx + Math.cos(a) * .5, cy + Math.sin(a) * .5, .08], [ex, ey, .0], .09, .02, BARK, { n: 5, cap: false }); }
  for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + .3, r0 = .36, r1 = .29; tube(out, [cx + Math.cos(a) * r0 + l * .4, cy + Math.sin(a) * r0 + m * .4, .4], [cx + Math.cos(a + .25) * r1 + l, cy + Math.sin(a + .25) * r1 + m, 2], .05, .03, i % 2 ? BARK : BARK2, { n: 4, cap: false }); } // the ridges of the bark
  const b = rnd(x, y, 30) * TAU; tube(out, [cx + l, cy + m, 1.35], [cx + l + Math.cos(b) * .62, cy + m + Math.sin(b) * .62, 1.8], .09, .02, BARK2, { n: 5, cap: false }); if (rnd(x, y, 31) > .45) for (let i = 0; i < 3; i++) blob(out, cx + Math.cos(b + 2 + i * .3) * .38, cy + Math.sin(b + 2 + i * .3) * .38, .5 + .17 * i, .12 - .02 * i, CAP, { flat: .35, n: 5, seed: i, rough: .1 }); // shelves of fungus
}
export function ferns(out, x, y, faces) { // out of the foot of the rock, where nobody walks
  for (const [dx, dy] of faces) for (let i = 0; i < 2; i++) { const s = (rnd(x + dx, y + dy, i) - .5) * .8, bx = x + .5 + dx * .52 + (dy ? s : 0), by = y + .5 + dy * .52 + (dx ? s : 0); for (let j = 0; j < 5; j++) { const a = Math.atan2(dy, dx) + (j - 2) * .55, r = .26 + .12 * rnd(x, y, i * 5 + j), mx = bx + Math.cos(a) * r * .55, my = by + Math.sin(a) * r * .55, h = .2 + .16 * rnd(x, y, i + j + 40), m = FERN[(i + j + x) % 3]; tube(out, [bx, by, .02], [mx, my, h], .035, .05, m, { n: 3, cap: false }); tube(out, [mx, my, h], [bx + Math.cos(a) * r, by + Math.sin(a) * r, h * .55], .05, .004, m, { n: 3, cap: false }); } }
}
export function trunk(out, q, whole) { // a log on its end, held up by nothing much. It leans further the more it has been shoved
  const x = q.x + .5, y = q.y + .5, l = (1 - whole) * .34; tube(out, [x, y, 0], [x + l, y - l, 1.95], .33, .29, BARK2, { n: 10, tip: RING }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; tube(out, [x + Math.cos(a) * .32, y + Math.sin(a) * .32, .02], [x + l * .95 + Math.cos(a + .2) * .28, y - l * .95 + Math.sin(a + .2) * .28, 1.88], .045, .035, BARK, { n: 4, cap: false }); }
  tube(out, [x + .2, y + .2, .9], [x + .46, y + .4, 1.16], .06, .02, BARK, { n: 5, cap: false }); for (let i = 0; i < 4; i++) { const a = i * 1.7; shard(out, x + Math.cos(a) * .3, y + Math.sin(a) * .3, 0, Math.cos(a) * .1, Math.sin(a) * .1, .22, .06, BARK, [.4, .32, .2]); }
}
export function log(out, o) { // round and stripped, with its rings showing, and it turns as it rolls
  const { w, h } = o.def, v = h > w, l = Math.max(w, h) / 2, r = Math.min(w, h) * .46, e = v ? [0, 1] : [1, 0], turn = (v ? o.x : o.y) / r, at = (a, d, t) => [o.x + e[0] * l * a + (v ? Math.sin(t) * d : 0), o.y + e[1] * l * a + (v ? 0 : Math.sin(t) * d), r + Math.cos(t) * d];
  tube(out, at(-1, 0, 0), at(1, 0, 0), r, r * .96, BARK2, { n: 11, tip: RING }); for (let i = 0; i < 6; i++) { const t = turn + i * TAU / 6; tube(out, at(-.97, r * .97, t), at(.97, r * .94, t + .15), .045, .035, i % 3 ? BARK : CUSHION[0], { n: 4, cap: false }); }
}

// ---- light without a surface, for the program that draws daylight ----
export function gazeCone(out, b, far, now) { // smoky, weak, and thinner the further it goes. far: where rock stops it
  const N = 7, z = 1.15, c = [.3, .95, .38], v = (d, s, k) => { const a = b.ang + s * b.half, f = .5 * (1 - d / b.r) ** 1.2 * (.8 + .2 * Math.sin(now * 1.7 + d * 2.3 + b.ang)); return [b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, z - .5 * d / b.r, k, .3, ...c.map(q => q * f)]; };
  for (let i = 0; i < N; i++) { const d0 = far * i / N, d1 = far * (i + 1) / N; for (const s of [-1, 1]) out.push(...v(d0, s, s), ...v(d1, s, s), ...v(d1, 0, 0), ...v(d0, s, s), ...v(d1, 0, 0), ...v(d0, 0, 0)); }
}
