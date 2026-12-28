// The Fungal Creep for the 3D view: Sondebulbs, the Sondebloom, its eggs, sap and the orange mist. The rules are in fungal.js.
import { blob, hash, tube } from './iso-world.js';

const paint = (c, shine) => ({ m: 4, c, shine }), TAU = Math.PI * 2, near = (o, cam, r = 13) => Math.hypot(o.x - cam.x, o.y - cam.y) < r, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = v => v * v * (3 - 2 * v); // paint: as in iso-world.js
const VINE = paint([.24, .3, .12], .5), STALK = paint([.44, .34, .2], .5), PURPLE = paint([.42, .13, .42], 1.4), INNER = paint([1, .66, .2], 2.6), HUSK = paint([.3, .19, .13], .4), SAP = paint([1, .62, .14], 3.4), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const curl = (out, at, r, z0, z1, turns, thick, mat, seed) => { let was = null; for (let i = 0; i <= 9; i++) { const k = i / 9, a = seed + k * turns * TAU, q = [at[0] + Math.cos(a) * r(k), at[1] + Math.sin(a) * r(k), z0 + (z1 - z0) * k]; if (was) tube(out, was, q, thick * (1.1 - .5 * (k - 1 / 9)), thick * (1.1 - .5 * k), mat, { n: 4, cap: false }); was = q; } };

export function bulb(out, x, y, k, now) { // k: 0 quiet, 1 as it speaks. An orange seed with purple streaks, tied to its stalk by a vine
  const h = .5 + .22 * hash(x * 3, y * 7, 1), a = hash(x, y, 2) * TAU, lean = .08 + .06 * hash(x, y, 3) + .012 * Math.sin(now * .9 + a), tx = x + Math.cos(a) * lean, ty = y + Math.sin(a) * lean, r = .17 * (1 + .3 * k), z = h + r * .8, skin = paint(mix([.92, .42, .1], [1, .78, .3], k), 2 + k);
  tube(out, [x, y, 0], [(x + tx) / 2, (y + ty) / 2, h * .55], .05, .035, STALK, { n: 5, cap: false }); tube(out, [(x + tx) / 2, (y + ty) / 2, h * .55], [tx, ty, h], .035, .05, STALK, { n: 5, cap: false }); blob(out, tx, ty, z, r, skin, { n: 6, seed: x + y, rough: .06, flat: 1.25 });
  for (let i = 0; i < 4; i++) { const b = a + i * TAU / 4; let was = null; for (let j = 0; j < 4; j++) { const t = -.9 + j * .62, c = Math.cos(t) * r * 1.03, q = [tx + Math.cos(b + t * .25) * c, ty + Math.sin(b + t * .25) * c, z + Math.sin(t) * r * 1.28]; if (was) tube(out, was, q, .018, .014, PURPLE, { n: 3, cap: false }); was = q; } }
  curl(out, [tx, ty], q => .06 + r * Math.sin(q * Math.PI) * 1.02, h * .3, z + r * .7, 1.6, .017, VINE, a); for (let i = 0; i < 3; i++) { const b = a + 1 + i * 2.1; blob(out, x + Math.cos(b) * .17, y + Math.sin(b) * .17, .04, .09, VINE, { flat: .3, n: 3, seed: i, rough: .2 }); }
}
export function bloom(out, x, y, up, down, now) { // up: how far it has opened. down: how far it has wilted. Two tiles wide
  const k = ease(up) * (1 - .55 * down), sway = Math.sin(now * .8 + x) * .02, skin = (i, t) => paint(mix(mix([.95, .45, .12], [1, .72, .26], i % 2), [.3, .17, .12], down * t), 1.8 - down), h = .5 * k + .12;
  tube(out, [x, y, 0], [x + sway, y, h], .3 * k + .06, .2 * k + .05, paint(mix([.42, .4, .18], [.24, .18, .1], down), .5), { n: 7, cap: false });
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 7; i++) {
    const a = (i + ring * .5) * TAU / 7 + .2, l = (ring ? .56 : .86) * k, rise = ((ring ? .62 : .34) + .05 * Math.sin(now * 1.1 + i)) * (1 - down * 1.25), c = Math.cos(a), s = Math.sin(a), at = t => [x + sway + c * l * t, y + s * l * t, h + Math.max(-h + .06, rise * Math.sin(t * 1.9)) * (t < .9 ? 1 : .86)], m = skin(i + ring, 1);
    for (let j = 0; j < 3; j++) { const p = at((j + .55) / 3), w = [.17, .25, .16][j] * k; blob(out, p[0], p[1], Math.max(.05, p[2]), w, m, { flat: .34, n: 5, seed: i * 3 + j, rough: .08 }); } tube(out, at(.05), at(.98), .03 * k + .005, .008, down > .6 ? HUSK : PURPLE, { n: 4, cap: false });
  }
  if (down < .95) { blob(out, x + sway, y, h + .16 * k, .25 * k * (1 - .5 * down), down > .5 ? HUSK : INNER, { n: 6, seed: 4, rough: .1 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + now * .15, d = .13 * k; tube(out, [x + Math.cos(a) * d * .6, y + Math.sin(a) * d * .6, h + .2 * k], [x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 1.5, h + (.52 - .4 * down) * k], .018, .03, i % 2 ? PURPLE : INNER, { n: 4 }); } }
  for (let i = 0; i < 6; i++) curl(out, [x + Math.cos(i * 1.05) * .5, y + Math.sin(i * 1.05) * .5], t => .3 * (1 - t) + .05, .03, .1 + .2 * k, .7, .03, VINE, i * 2);
}
export function clutch(out, x, y, shake, now) { // seven eggs in what is left of the petals. shake: one of them is about to open
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .3; blob(out, x + Math.cos(a) * .62, y + Math.sin(a) * .62, .03, .26, HUSK, { flat: .16, n: 4, seed: i, rough: .3 }); }
  for (let i = 0; i < 7; i++) { const a = i * 2.4, d = i ? .24 + .045 * i : 0, j = !i && shake ? shake : 0, w = Math.sin(now * 41 + i) * .05 * j, r = (i ? .12 + .02 * (i % 3) : .19) * (1 + .12 * j * Math.abs(Math.sin(now * 17))), px = x + Math.cos(a) * d + w, py = y + Math.sin(a) * d + w * .7; blob(out, px, py, r * 1.1, r, paint(mix([.86, .36, .1], [1, .8, .35], i ? .1 * (i % 3) : .25 + .7 * j), 2.8), { n: 6, seed: i + x, rough: .03, flat: 1.3 }); for (let q = 0; q < 3; q++) { const b = q * 2.1 + i; tube(out, [px + Math.cos(b) * r * .97, py + Math.sin(b) * r * .97, r * .7], [px + Math.cos(b + .4) * r * .7, py + Math.sin(b + .4) * r * .7, r * 2.05], .012, .008, PURPLE, { n: 3, cap: false }); } }
}
export function sap(out, q, now) { for (let i = 0; i < 5; i++) { const a = i * 1.9 + q.x, d = i ? .13 + .03 * i : 0; blob(out, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, .03, (i ? .1 : .2) * (1 + .04 * Math.sin(now * 2 + i)), SAP, { flat: .45, n: 5, seed: i, rough: .06 }); } }

// Everything that grows here, near the camera. state(o): what the view remembers of one plant
export function growth(out, G, state, cam, now, T, dt) {
  for (const o of G.pods) if (o.plant.startsWith('sonde') && near(o, cam)) { const q = state(o); q.k = clamp((q.k || 0) + (o.open ? dt * (o.plant === 'sondebloom' ? 1 / T.sondebloom.wiltSecs : 6) : -dt * 3), 0, 1); q.up = Math.min(1, (q.up ?? (G.levelTime < 1 ? 1 : 0)) + dt / T.sondebloom.growSecs); if (o.plant === 'sondebulb') bulb(out, o.x, o.y, q.k, now); else if (o.plant === 'sondebloom') bloom(out, o.x, o.y, q.up, q.k, now); else clutch(out, o.x, o.y, q.k, now); }
  for (const q of G.remains) if (q.sap && near(q, cam)) sap(out, q, now);
}
export function lamps(G, T, state) { // the light they give: a glow for a bulb that speaks, a bloom and an egg that moves
  return G.pods.flatMap(o => { if (!o.plant.startsWith('sonde')) return []; const k = state(o).k || 0, c = [1.5, .66, .2]; return o.plant === 'sondebulb' ? (k > .05 ? [{ x: o.x, y: o.y, z: .7, r: 2.2, c: c.map(v => v * k) }] : []) : [{ x: o.x, y: o.y, z: .8, r: o.plant === 'sondebloom' ? 3 : T.sondeclutch.glow * (1 + k), c: c.map(v => v * (o.plant === 'sondebloom' ? .9 * (1 - k * .8) : .45 + k)) }]; });
}
export function haze(soft, glowing, G, view, sim, cam, now, state) { // spores over the plants, so that a field can be made out in the dark, and the orange mist of a Sondehound
  const calm = view.opts.calm ? .4 : 1; for (const o of G.pods) if (o.plant === 'sondebulb' && near(o, cam, 11)) { const k = state(o).k || 0; glowing.push(o.x, o.y, .62, .3 + .3 * k, 1, .45, .1, .2 + .5 * k, .1, 1); } else if (['sondebloom', 'sondeclutch'].includes(o.plant) && near(o, cam)) for (let i = 0; i < 9; i++) { const h = n => hash(i, n, o.x), z = (h(3) + now * .09 * calm) % 1; glowing.push(o.x + (h(1) - .5) * 1.7, o.y + (h(2) - .5) * 1.7, .3 + 1.4 * z, .06, 1, .62, .2, .7 * Math.sin(z * Math.PI), 0, .3); }
  for (const m of view.mists || []) { const t = (now - m.at) / 4; if (t < 0 || t > 1 || !near(m, cam, 16)) continue; const r = .5 + 2.6 * Math.sqrt(t); for (let i = 0; i < 60; i++) { const h = n => hash(i, n, m.x * 3), a = h(1) * TAU + now * calm * (h(2) - .5) * .5, d = Math.sqrt(h(3)) * r, x = m.x + Math.cos(a) * d, y = m.y + Math.sin(a) * d; if (!sim.solid(x, y)) soft.push(x, y, .2 + 1.3 * h(4), .7 + .7 * h(5), .95, .42 + .2 * h(6), .1, .34 * Math.sin(Math.min(1, t * 1.3) * Math.PI * .5) * (1 - t), .25, 1); } }
}
