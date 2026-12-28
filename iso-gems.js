// The crystal caves for the 3D view: gravel, lattices, spines, beam crystals and their light, pillars, magnets, chiming stones, glass and
// Mirror Rock. The rules are in gems.js. Numbers: tunables.json `ray` and `mirrorRock`.
import { tube, blob, shard, hash, box, STONE } from './iso-world.js';

const paint = (c, shine) => ({ m: 4, c, shine }); // as in iso-world.js, which imports this file
const TAU = Math.PI * 2, SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]], hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), rnd = (x, y, k) => hash(x, y, k + 1500), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const GEM = paint([.46, .35, .76], 3.2), TIP = [.82, .74, 1], SPINE = paint([.62, .3, .58], 3), SPINETIP = [1, .72, .86], ROSE = paint([.86, .44, .8], 3.2), BLUNT = [paint([.42, .32, .66], 2.4), paint([.52, .42, .74], 2.4), paint([.34, .36, .68], 2.4)], LOG = paint([.5, .42, .78], 3.1), RED = paint([.82, .22, .26], 3), COBALT = paint([.2, .34, .86], 3), KNOCK = paint([.74, .62, .4], 2.6), CHIME = [paint([.56, .74, .86], 3), paint([.62, .66, .92], 3), paint([.5, .8, .82], 3)];
export const rayHue = (R, now) => mix(hex(R.green), hex(R.blue), .5 + .5 * Math.sin(now * TAU / R.hueSecs)); // it drifts between two colours, for everybody the same

// ---- Mirror Rock: in the picture the tunnel is laid out again behind it, turned round. In the rules it is rock ----
export function reflect(map, gates, solid) { // { map: the same map with every tile of Mirror Rock replaced by what it shows, faces: where you can look into it }
  const is = (x, y) => gates[map[y]?.[x]]?.reflects, faces = []; if (!map.some((r, y) => [...r].some((c, x) => is(x, y)))) return { map, faces };
  const shows = (x, y) => { let best = null; for (const [a, b] of SIDES) { let n = 1; while (is(x + a * n, y + b * n)) n++; const c = map[y + b * n]?.[x + a * n]; if (c !== undefined && !solid(c) && !(best?.n <= n)) best = { n, c: map[y + b * (2 * n - 1)]?.[x + a * (2 * n - 1)] }; } return !best ? '#' : best.c === undefined || 'E>'.includes(best.c) || gates[best.c]?.reflects ? '.' : best.c; };
  for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) if (is(x, y)) for (const [dx, dy] of SIDES) { const c = map[y + dy]?.[x + dx]; if (c !== undefined && !solid(c)) faces.push({ x, y, dx, dy }); }
  return { map: map.map((r, y) => [...r].map((c, x) => (is(x, y) ? shows(x, y) : c))), faces };
}
export function twin(faces, map, gates, q, sees) { // where something stands in the mirror: { x, y, turn(angle), near: 1 at the glass, 0 as far as it shows }
  let best = null; for (const f of faces) { const at = f.dx ? f.x + (f.dx > 0 ? 1 : 0) : f.y + (f.dy > 0 ? 1 : 0), d = ((f.dx ? q.x : q.y) - at) * (f.dx || f.dy), along = f.dx ? q.y - f.y : q.x - f.x; if (d > 0 && d < sees && along >= 0 && along < 1 && !(best?.d < d)) best = { d, x: f.dx ? 2 * at - q.x : q.x, y: f.dy ? 2 * at - q.y : q.y, turn: a => (f.dx ? Math.PI - a : -a) }; }
  return best && gates[map[Math.floor(best.y)]?.[Math.floor(best.x)]]?.reflects ? { ...best, near: 1 - best.d / sees } : null;
}
export function sheen(out, f, c) { // light that runs over the face, as on still water. For the program that draws daylight
  const at = f.dx ? f.x + (f.dx > 0 ? 1 : 0) : f.y + (f.dy > 0 ? 1 : 0), p = (s, z) => (f.dx ? [at, f.y + s, z * 1.9, .55, .1 + .6 * z, ...c] : [f.x + s, at, z * 1.9, .55, .1 + .6 * z, ...c]); out.push(...p(0, 0), ...p(1, 0), ...p(1, 1), ...p(0, 0), ...p(1, 1), ...p(0, 1));
}

// ---- things that never move ----
export function gravel(out, x, y) { // shards underfoot, each catching the light a little differently
  for (let i = 0; i < 13; i++) { const px = x + .05 + .9 * rnd(x, y, i), py = y + .05 + .9 * rnd(x, y, i + 20), a = rnd(x, y, i + 40) * TAU, r = .03 + .045 * rnd(x, y, i + 60), m = paint(mix([.44, .36, .72], [.62, .74, .95], rnd(x, y, i + 80)), 3.2); if (i % 3) tube(out, [px, py, .01], [px + Math.cos(a) * r * 2.4, py + Math.sin(a) * r * 2.4, .03 + r], r, r * .3, m, { n: 4, tip: TIP }); else blob(out, px, py, .02, r * 1.2, m, { n: 3, flat: .6, seed: i + x, rough: .4 }); }
}
export function singer(out, x, y) { // synaestheacite: thin leaning blades of every colour, close together
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = .05 + .024 * i, px = x + .5 + Math.cos(a) * d, py = y + .5 + Math.sin(a) * d, h = .16 + .3 * rnd(x, y, i), t = i / 16 * TAU, c = [.55 + .4 * Math.sin(t), .5 + .35 * Math.sin(t + 2.1), .65 + .35 * Math.sin(t + 4.2)]; shard(out, px, py, 0, Math.cos(a) * .08, Math.sin(a) * .08, h, .045, paint(c, 3.3), c.map(v => Math.min(1, v + .3))); }
}
export function spines(out, x, y, faces) { // a wall that hurts: long, thin and sharp, where harmless crystal is short and blunt
  for (const [dx, dy] of faces) for (let i = 0; i < 12; i++) { const s = (rnd(x, y, i + dx * 5 + dy * 11) - .5) * .95, z = .12 + .95 * rnd(x, y, i + 50 + dx) * (i % 3 ? .55 : 1), l = .34 + .3 * rnd(x, y, i + 70 + dy), bx = x + .5 + dx * .34 + (dy ? s : 0), by = y + .5 + dy * .34 + (dx ? s : 0); tube(out, [bx, by, z * .7], [bx + dx * l + (rnd(x, y, i + 90) - .5) * .24, by + dy * l + (rnd(x, y, i + 95) - .5) * .24, z + .2], .055, .003, SPINE, { n: 4, tip: SPINETIP, cap: false }); }
}
export function blunt(out, x, y, faces) { // harmless: thick six-sided columns with flat ends
  for (const [dx, dy] of faces) for (let i = 0; i < 5; i++) { const s = (rnd(x, y, i + dx * 5 + dy * 11 + 200) - .5) * .75, l = .16 + .26 * rnd(x, y, i + 270 + dy), r = .07 + .06 * rnd(x, y, i + 290), bx = x + .5 + dx * .36 + (dy ? s : 0), by = y + .5 + dy * .36 + (dx ? s : 0), m = BLUNT[i % 3]; tube(out, [bx, by, .02 + .07 * i], [bx + dx * l * .7 + s * .2 * Math.abs(dy), by + dy * l * .7 + s * .2 * Math.abs(dx), .14 + .08 * i + l], r, r * .92, m, { n: 6, tip: m.c.map(v => v * 1.35) }); }
}
export function lattice(out, x, y, along) { // crystals grown across each other, with gaps to look and throw through
  const at = (s, d = 0) => (along ? [x + s, y + .5 + d] : [x + .5 + d, y + s]);
  for (let i = 0; i < 7; i++) { const s = (i + .5) / 7, k = i % 2 ? 1 : -1, l = .32 + .18 * rnd(x, y, i), a = at(s - k * l, .06 * k), b = at(s + k * l, -.06 * k), h = 1.15 + .3 * rnd(x, y, i + 9); tube(out, [...a, -.02], [...b, h], .055, .035, i % 3 ? GEM : BLUNT[2], { n: 5, tip: TIP }); }
  for (const z of [.3, .85]) tube(out, [...at(0), z], [...at(1), z + .1], .035, .035, GEM, { n: 5, cap: false });
}
export function torch(out, l, dx, dy) { // little crystals on the wall that shine by themselves
  for (let i = 0; i < 5; i++) { const s = (i - 2) * .07, z = .86 + .1 * (i % 2); shard(out, l.x + dx * 1.1 + dy * s * 2, l.y + dy * 1.1 + dx * s * 2, z, -dx * .5 + dy * s, -dy * .5 + dx * s, .28 + .1 * (i % 3), .055, paint([.7, .56, 1], 3.4), [1, .94, 1]); }
}
export function organ(out, x, y, a, z) { // one pipe of an echo hall in the crystal caves: a column that has grown, not been cut
  tube(out, [x, y, 0], [x, y, z], .12, .1, BLUNT[a % 3], { n: 6, tip: [.72, .68, .95] }); shard(out, x, y, z - .02, .02, .02, .26, .09, GEM, [.95, .9, 1]);
}

// ---- things that move, change or shine. Built for every frame, near you only ----
export const Z = 1; // how high the line of light runs
export function turner(out, q, dir, c) { // a crystal in a stone cup, pointing one of four ways
  const [dx, dy] = dir, s = q.t > 0 ? Math.sin(q.t * 40) * .02 : 0, x = q.x + s, y = q.y, lit = paint(mix([.5, .42, .8], c, .6), 3.4); tube(out, [q.x, q.y, 0], [q.x, q.y, .46], .34, .24, STONE, { n: 8 }); tube(out, [q.x, q.y, .46], [q.x, q.y, .54], .27, .27, paint([.65, .54, .82], 1.4), { n: 8 });
  blob(out, x, y, .92, .25, lit, { n: 4, seed: 3, rough: .25, flat: 1.4 }); tube(out, [x, y, Z], [x + dx * .52, y + dy * .52, Z], .17, .02, lit, { n: 6, tip: [1, 1, 1], cap: false }); for (const k of [-1, 1]) tube(out, [x - dy * .1 * k, y + dx * .1 * k, .8], [x - dx * .28 - dy * .24 * k, y - dy * .28 + dx * .24 * k, 1.16], .09, .01, GEM, { n: 5, tip: TIP, cap: false });
}
export function eye(out, x, y, on, c) { // the seal: a stone eye. Closed and dull, or open and full of light
  tube(out, [x, y, 0], [x, y, .72], .36, .27, STONE, { n: 8 }); const iris = on ? paint(mix(c, [1, 1, 1], .25), 3.6) : paint([.2, .19, .26], .6); blob(out, x, y, Z - .02, .27, paint([.42, .4, .46], .5), { n: 7, seed: 2, rough: .08 });
  for (const [dx, dy] of SIDES) { const at = k => [x + dx * k, y + dy * k, Z]; tube(out, at(.2), at(.275), .17, .15, iris, { n: 9 }); tube(out, at(.275), at(.29), on ? .05 : .13, on ? .05 : .13, paint([.02, .02, .03], .2), { n: 8 }); }
}
export function thornTile(out, x, y, k, now) { // k: 0 shut, towards 1 as the light makes it draw in
  for (let i = 0; i < 15; i++) { const a = rnd(x, y, i) * TAU, d = .42 * Math.sqrt(rnd(x, y, i + 20)), px = x + .5 + Math.cos(a) * d, py = y + .5 + Math.sin(a) * d, h = (.7 + .75 * rnd(x, y, i + 40)) * (1 - .8 * k), w = .02 * Math.sin(now * 1.3 + i) + k * .05 * Math.sin(now * 40 + i), tx = px + Math.cos(a + 1) * .16 + w, ty = py + Math.sin(a + 1) * .16 + w; tube(out, [px, py, -.02], [tx, ty, h * .6], .06, .045, ROSE, { n: 5, cap: false }); tube(out, [tx, ty, h * .6], [tx + Math.cos(a) * .12, ty + Math.sin(a) * .12, h], .045, .003, ROSE, { n: 5, tip: [1, .82, .96], cap: false }); }
}
export function chimer(out, q, now) { // a row of slender stones. They shiver while they ring, harder and harder
  const k = q.t > 0 ? .02 + .05 * (1 - Math.min(1, q.t / 8)) : 0; tube(out, [q.x, q.y, 0], [q.x, q.y, .1], .4, .34, STONE, { n: 8 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = i ? .24 : 0, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, h = .55 + .2 * ((i * 3) % 5), w = Math.sin(now * 61 + i * 2) * k; tube(out, [x, y, .08], [x + w, y - w, h], .075, .06, CHIME[i % 3], { n: 6, tip: q.t > 0 ? [1, 1, 1] : [.78, .9, .98] }); }
}
export function knocker(out, x, y, on) { // percussionite: round, amber and cloudy. Struck, it holds light for a while
  const m = on > 0 ? paint(mix(KNOCK.c, [1, .92, .7], Math.min(1, on)), 3.8) : KNOCK; tube(out, [x, y, 0], [x, y, .2], .34, .26, STONE, { n: 7 }); blob(out, x, y, .5, .33, m, { n: 5, seed: x * 3 + y, rough: .22 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; blob(out, x + Math.cos(a) * .27, y + Math.sin(a) * .27, .34 + .06 * (i % 3), .12, m, { n: 4, seed: i, rough: .2 }); }
}
export function pillar(out, q, whole) { // tall, and leaning further the more it has been shoved
  const x = q.x + .5, y = q.y + .5, l = (1 - whole) * .3, m = paint([.52, .42, .84], 3.3); tube(out, [x, y, 0], [x + l * .5, y - l * .5, 1.2], .36, .3, m, { n: 6 }); shard(out, x + l * .5, y - l * .5, 1.1, l * .7, -l * .7, 1.1, .3, m, [.92, .86, 1]); for (let i = 0; i < 5; i++) { const a = i * 1.26 + .4; shard(out, x + Math.cos(a) * .24, y + Math.sin(a) * .24, 0, Math.cos(a) * .16, Math.sin(a) * .16, .35 + .3 * rnd(q.x, q.y, i), .09, GEM, TIP); }
}
export function glass(out, q) { // thin slivers, some on edge. They look like what they are
  for (let i = 0; i < 9; i++) { const X = q.x * 2 | 0, Y = q.y * 2 | 0, a = rnd(X, Y, i) * TAU, px = q.x + (rnd(X, Y, i + 20) - .5) * .8, py = q.y + (rnd(X, Y, i + 40) - .5) * .8, r = .07 + .08 * rnd(X, Y, i + 60); tube(out, [px, py, .01], [px + Math.cos(a) * r * 1.6, py + Math.sin(a) * r * 1.6, i % 3 ? .04 : .2], r * .5, .004, paint([.66, .86, .92], 3.6), { n: 3, tip: [1, 1, 1], cap: false }); }
}
export function thing(out, o, roll) { // crystal logs and magnets, or false
  const { w, h, pole, rolls } = o.def;
  if (rolls) { const v = h > w, l = Math.max(w, h) / 2, r = Math.min(w, h) * .44, e = v ? [0, 1] : [1, 0], turn = (v ? o.x : o.y) / r; for (const [a, b, c, m] of [[-1, 1, 0, LOG], [-.95, -.2, .35, BLUNT[1]], [.1, .97, -.4, BLUNT[0]]]) { const k = c ? .3 * r : 0, t = turn + c * 9, ox = Math.sin(t) * k, oz = Math.cos(t) * k; tube(out, [o.x + e[0] * l * a + (v ? ox : 0), o.y + e[1] * l * a + (v ? 0 : ox), r + oz], [o.x + e[0] * l * b + (v ? ox : 0), o.y + e[1] * l * b + (v ? 0 : ox), r + oz], r * (c ? .82 : 1), r * (c ? .78 : .94), m, { n: 6, tip: m.c.map(v => v * 1.3) }); } return true; }
  if (pole) { const m = pole > 0 ? RED : COBALT, t = m.c.map(v => Math.min(1, v + .35)); box(out, o.x, o.y, .1, w * .44, h * .44, .1, STONE); blob(out, o.x, o.y, .5, w * .42, m, { n: 4, seed: 5 + pole, rough: .25 }); for (let i = 0; i < 7; i++) { const a = i * .9, up = i % 2; shard(out, o.x + Math.cos(a) * .2, o.y + Math.sin(a) * .2, .4, Math.cos(a) * (up ? .12 : .24), Math.sin(a) * (up ? .12 : .24), up ? .62 : .34, .1, m, t); } return true; }
  return false;
}
export function ribbon(out, pts, wide, c, z = Z) { // a flat band of light along the line, for the program that draws daylight
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * wide, ny = (b[0] - a[0]) / l * wide, v = ([x, y], k) => [x + nx * k, y + ny * k, z, k, .3, ...c]; out.push(...v(a, -1), ...v(b, -1), ...v(b, 1), ...v(a, -1), ...v(b, 1), ...v(a, 1)); }
}
