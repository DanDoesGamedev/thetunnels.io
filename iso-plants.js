// The plants, built from the same few shapes as the rest of the cave (iso-world.js). What they do is in plants.js.
import { blob, tube } from './iso-world.js';

const paint = (c, shine) => ({ m: 4, c, shine }); // as in iso-world.js, which imports this file
const TAU = Math.PI * 2, hash = (x, y = 0, i = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + i * 74.7) * 43758.5; return v - Math.floor(v); };
const LEAF = paint([.2, .62, .16], .9), VEIN = paint([.42, .82, .24], .9), STEM = paint([.3, .36, .14], .5), GUM = paint([.72, .14, .24], 1.4), TOOTH = paint([.93, .9, .72], .8), MOSS = [paint([.13, .36, .27], .5), paint([.18, .44, .3], .5), paint([.1, .3, .27], .5)], LIT = [paint([.4, .95, .72], 1.6), paint([.55, 1, .62], 1.6), paint([.35, .85, .9], 1.6)];
function strand(out, a, b, bend, r0, r1, lift, mat, n = 4) { // a stalk that bends
  const at = t => { const u = 1 - t, w = 4 * u * t; return [a[0] * u + b[0] * t - (b[1] - a[1]) * bend * w, a[1] * u + b[1] * t + (b[0] - a[0]) * bend * w, a[2] * u + b[2] * t + lift * w]; };
  for (let i = 0; i < n; i++) tube(out, at(i / n), at((i + 1) / n), r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, mat, { n: 5, cap: false });
}
export function smoker(out, x, y) { // as tall as you are: broad leaves, and a crown of puffed-up bladders
  const cx = x + .5, cy = y + .5; strand(out, [cx, cy, 0], [cx + .06, cy - .04, 1.15], .06, .07, .05, 0, STEM);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, z = .12 + .1 * i, l = .5 - .03 * i, ex = cx + Math.cos(a) * l, ey = cy + Math.sin(a) * l; strand(out, [cx, cy, z], [ex, ey, z + .1], .1, .05, .012, .22, LEAF, 3); blob(out, cx + Math.cos(a) * l * .62, cy + Math.sin(a) * l * .62, z + .26, .15, i % 3 ? LEAF : VEIN, { flat: .3, n: 4, seed: i, rough: .1 }); }
  for (let i = 0; i < 6; i++) { const a = i * TAU / 5, d = i < 5 ? .17 : 0; blob(out, cx + .06 + Math.cos(a) * d, cy - .04 + Math.sin(a) * d, i < 5 ? 1.18 : 1.34, .14, i % 2 ? VEIN : paint([.5, .95, .3], 1.4), { n: 5, seed: i + x, rough: .08 }); }
}
export function chemshroom(out, x, y) { // tight yellow caps with a glassy skin
  const caps = [[.5, .5, .3, .27], [.24, .34, .16, .14], [.75, .3, .13, .12], [.72, .76, .17, .15]];
  caps.forEach(([a, b, h, r], i) => { const px = x + a, py = y + b; tube(out, [px, py, 0], [px, py, h], r * .4, r * .3, paint([.78, .74, .58], .4), { n: 6, cap: false }); blob(out, px, py, h + r * .35, r, paint(i % 2 ? [.82, .74, .1] : [.88, .8, .14], 2), { n: 6, seed: i + x, rough: .05 }); for (let j = 0; j < 4; j++) { const t = j * 1.7 + i; blob(out, px + Math.cos(t) * r * .75, py + Math.sin(t) * r * .75, h + r * .75, r * .2, paint([.55, .3, .06], .6), { n: 3, seed: j }); } });
}
const REED = paint([.62, .56, .36], .4), REED2 = paint([.46, .46, .3], .4), TUFT = [paint([1, .62, .95], 1.7), paint([.95, .75, 1], 1.7), paint([.85, .55, 1], 1.7)];
export function reedling(out, x, y, k, now) { // a bundle of dry fibres, each with a tuft that glows a little. k: how hard it thrashes, 0..1
  const cx = x + .5, cy = y + .5; for (let i = 0; i < 15; i++) {
    const a = i * 2.4, d = .05 + .02 * i, h = .75 + .5 * hash(x, y, i), w = now * (17 + 9 * hash(x, y, i + 9)) + i * 1.9, lean = .16 + .2 * hash(x, y, i + 18) + .05 * Math.sin(now * .7 + i), s = k * .24;
    const at = [cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0], tip = [at[0] + Math.cos(a) * lean + Math.sin(w) * s, at[1] + Math.sin(a) * lean + Math.cos(w * 1.23) * s, h - k * .12 * Math.abs(Math.sin(w * .8))]; strand(out, at, tip, k * .35 * Math.sin(w + 1), .028, .012, .06, i % 3 ? REED : REED2);
    blob(out, tip[0], tip[1], tip[2], .05, TUFT[i % 3], { n: 4, seed: i, rough: .2 }); for (let j = 0; j < 3; j++) { const b = j * 2.1 + i; tube(out, tip, [tip[0] + Math.cos(b) * .1, tip[1] + Math.sin(b) * .1, tip[2] + .07], .01, .002, TUFT[(i + j) % 3], { n: 3, cap: false }); }
  }
}
export function thorns(out, x, y) { // where the floor spikes would be
  for (let i = 0; i < 8; i++) { const px = x + .15 + .7 * hash(x, y, i), py = y + .15 + .7 * hash(x, y, i + 9), a = hash(x, y, i + 18) * TAU, h = .34 + .22 * hash(x, y, i + 27); tube(out, [px, py, -.02], [px + Math.cos(a) * .1, py + Math.sin(a) * .1, h], .055, .003, STEM, { n: 5, tip: i % 3 ? [.62, .74, .3] : [.6, .12, .1], cap: false }); if (i % 2) strand(out, [px, py, .03], [px + Math.cos(a + 1) * .32, py + Math.sin(a + 1) * .32, .03], .3, .03, .02, .07, LEAF, 3); }
}
export function thornWall(out, x, y, dirs) { // brambles over the faces of the rock, thorns outwards
  const cx = x + .5, cy = y + .5; for (const [a, b] of dirs) for (let i = 0; i < 6; i++) {
    const s0 = (hash(x + a, y + b, i) - .5) * .95, s1 = (hash(x + a, y + b, i + 9) - .5) * .95, z0 = .1 + .9 * hash(x, y, i + 18), z1 = .2 + .9 * hash(x, y, i + 27), at = (s, z, d) => [cx + a * d + (a ? 0 : s), cy + b * d + (b ? 0 : s), z]; strand(out, at(s0, z0, .54), at(s1, z1, .56), .15, .045, .035, .05, i % 2 ? STEM : LEAF);
    for (let j = 0; j < 3; j++) { const t = (j + .5) / 3, s = s0 + (s1 - s0) * t, z = z0 + (z1 - z0) * t; tube(out, at(s, z, .56), at(s + (hash(i, j, x) - .5) * .2, z + .1, .84), .035, .003, STEM, { n: 4, tip: [.75, .2, .12], cap: false }); }
  }
}
export function mantrap(out, x, y, alongX, open) { // two halves of a bud, as tall as you. open 0..1 lays them back to each side of the way through
  const cx = x + .5, cy = y + .5, P = (s, d, z) => (alongX ? [cx + d, cy + s, z] : [cx + s, cy + d, z]); // s: across the way through, d: along it
  for (const q of [-1, 1]) {
    const lean = .12 + .34 * open, w = .34 - .2 * open; for (let i = 0; i < 5; i++) { const t = (i + .5) / 5, [px, py, pz] = P(q * (lean + .1 * Math.sin(t * 3) * (1 - open)), 0, .12 + t * 1.4), r = (.2 + .22 * Math.sin(t * Math.PI)) * (1 - .35 * open); blob(out, px, py, pz, r, i % 2 ? LEAF : VEIN, { n: 6, seed: i + q, rough: .06 }); if (open > .1) blob(out, ...P(q * (lean - r * .55), 0, .12 + t * 1.4), r * .62, GUM, { n: 5, seed: i, rough: .05 }); }
    for (let i = 0; i < 6; i++) for (const d of [-1, 1]) { const z = .2 + i * .22, a = P(q * lean * .7, d * (w + .02), z), b = P(q * (lean * .7 - .24 * (1 - open)) , d * (w + .06 + .1 * open), z + .05); tube(out, a, b, .035, .004, TOOTH, { n: 4, cap: false }); }
    strand(out, P(q * .2, 0, .04), P(q * .62, .3 * q, .03), .3, .06, .02, .06, STEM); strand(out, P(q * .2, 0, .04), P(q * .6, -.32 * q, .03), .3, .06, .02, .06, STEM);
  }
}
const SAC = paint([.34, .42, .12], 1), RIPE = paint([.52, .6, .16], 1.3), LIP = paint([.62, .2, .34], 1.3);
export function sprayer(out, x, y, dirs, full) { // bladders on a door frame, each with a pouting mouth turned to whoever comes past. full 0..1: how much is in them
  const cx = x + .5, cy = y + .5; for (const [a, b] of dirs) {
    const at = (s, d, z) => [cx + a * (.52 - d) + (a ? 0 : s), cy + b * (.52 - d) + (b ? 0 : s), z]; for (let i = 0; i < 4; i++) strand(out, at(-.42 + .1 * i, .02, .02), at(.3 - .22 * i, .04, 1.55 - .1 * i), i % 2 ? .3 : -.3, .045, .025, .03, i % 2 ? STEM : LEAF, 5);
    [[-.2, .5, .2], [.18, .82, .23], [-.1, 1.22, .25]].forEach(([s, z, r], i) => { const q = r * (.5 + .5 * full), d = q * .8; blob(out, ...at(s, d, z), q, full > .9 ? RIPE : SAC, { n: 6, seed: i + x, rough: .08, flat: 1.1 }); tube(out, at(s, d + q * .6, z + .02), at(s, d + q * 1.35, z + .05), q * .32, q * .5, LIP, { n: 7, cap: false }); for (let j = 0; j < 3; j++) { const t = j * 2.1 + i; blob(out, ...at(s + Math.cos(t) * r * 1.2, .06, z + Math.sin(t) * r * 1.2), .13, j % 2 ? VEIN : LEAF, { flat: .45, n: 4, seed: j, rough: .1 }); } });
  }
}
export function mossTile(out, x, y, k, lit) { // k: how deep it stands. 1 hides whatever is there, near 0 is a thin carpet
  for (let i = 0; i < 6; i++) { const px = x + (i % 3 + .5) / 3 + (hash(x, y, i) - .5) * .16, py = y + (i < 3 ? .25 : .75) + (hash(x, y, i + 9) - .5) * .2, h = (.36 + .24 * hash(x, y, i + 18)) * k; blob(out, px, py, .02, .27 + .05 * hash(x, y, i + 27), (lit ? LIT : MOSS)[(i + x + y) % 3], { flat: Math.max(.07, h / .3), n: 4, seed: i + x * 3 + y, rough: .3 }); }
  if (lit) for (let i = 0; i < 3; i++) { const px = x + hash(x, y, i + 40), py = y + hash(x, y, i + 50); tube(out, [px, py, 0], [px, py, .16], .012, .012, LIT[i], { n: 3, cap: false }); blob(out, px, py, .18, .03, LIT[i], { n: 3, seed: i }); }
}
export function creeperTile(out, x, y, dirs, k) { // vines flat on the rock, with curled feelers
  const cx = x + .5, cy = y + .5; for (const [a, b] of dirs) for (let i = 0; i < 5; i++) {
    const at = (s, z, d) => [cx + a * d + (a ? 0 : s), cy + b * d + (b ? 0 : s), z], s0 = (i / 4 - .5) * 1.05, s1 = s0 + (hash(x + a, y + b, i) - .5) * .6 * k, z = .3 + 1 * hash(x, y, i + 9) * k; strand(out, at(s0, .02, .6), at(s1, z, .54), .2, .05, .03, .02, i % 2 ? STEM : paint([.42, .55, .16], .8));
    strand(out, at(s1, z, .54), at(s1 + .15, z - .16, .54 + .26 * k), .5, .028, .006, .1, VEIN, 3); blob(out, ...at(s0 + (s1 - s0) * .6, z * .6, .6), .09 * k, i % 2 ? LEAF : VEIN, { n: 3, flat: .5, seed: i });
  }
}
export function grip(out, p, c, n, now) { // it has hold of someone: vines from the rock at c to the body at p, one more for each lash
  for (let i = 0; i <= n; i++) { const a = i * 1.7 + now * .8, z = .25 + .16 * i; strand(out, [c.x + (hash(i) - .5) * .7, c.y + (hash(i, 3) - .5) * .7, .3 + .2 * i], [p.x + Math.cos(a) * .2, p.y + Math.sin(a) * .2, z], .12 * Math.sin(now * 5 + i), .045, .02, .05, i % 2 ? STEM : LEAF); }
}
