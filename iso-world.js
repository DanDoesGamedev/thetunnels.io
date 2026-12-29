// What the isometric view (iso.js) is built from: the cave surface and everything standing in it, as triangles.
// No drawing and no DOM, so scripts/check-iso.mjs can build every level. Reads sim.G and never changes it.
// One vertex is 12 numbers: position 3, normal 3, then open sky (AO), a, b, material, u, v. Materials (see SURF_F in iso.js):
// 0 cave (a rock, b wet, u deep water, v gravel) · 1 wood · 3 paper · 4 plain colour (a, b, u = red, green, blue; v shine) · 5 stone
import * as PL from './iso-plants.js';
import { railSides } from './mine.js';
import { wayOut } from './story.js';
import { buildWet } from './iso-water.js';
import * as GM from './iso-gems.js';
import * as FO from './iso-forest.js';
export const Q2 = Math.SQRT1_2, TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (x, y = 0, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y, k) { const X = Math.floor(x), Y = Math.floor(y), u = smooth(0, 1, x - X), v = smooth(0, 1, y - Y), a = hash(X, Y, k), b = hash(X + 1, Y, k), c = hash(X, Y + 1, k), d = hash(X + 1, Y + 1, k); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
const fbm = (x, y, k, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * vnoise(x, y, k + i); x *= 2.1; y *= 2.1; a *= .5; } return s; };

// ---- shapes ----
export const WOOD = { m: 1 }, STONE = { m: 5 }, PAPER = { m: 3 }, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const paint = (c, shine = .1) => ({ m: 4, c: typeof c === 'string' ? hex(c) : c, shine });
const CRACK = paint([.015, .012, .01], .1), IRON = paint([.36, .34, .33], .8), RUST = paint([.38, .27, .2], .35), BRASS = paint([.72, .54, .24], 1.1), RAIL = paint([.5, .46, .42], 1.4), TUB = paint([.4, .25, .17], .5), ORE = paint([.72, .46, .16], 2.6), RIM = WOOD, BONE = paint([.78, .72, .58], .2), FLESH = paint([.52, .13, .11], .7);
function put(out, x, y, z, nx, ny, nz, mat, u = 0, v = 0, c = mat.c) {
  const ao = .55 + .45 * smooth(0, .5, z); if (mat.m === 4) out.push(x, y, z, nx, ny, nz, ao, c[0], c[1], 4, c[2], mat.shine); else out.push(x, y, z, nx, ny, nz, ao, .35, 0, mat.m, u, v);
}
export function box(out, x, y, z, hx, hy, hz, mat, rot = 0, grain = 0) { // grain: axis the planks run along
  const c = Math.cos(rot), s = Math.sin(rot), h = [hx, hy, hz], off = hash(x * 91 | 0, y * 57 | 0) * 3, wood = mat.m === 1 || mat.m === 5;
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, along = grain === u ? u : grain === v ? v : u, across = along === u ? v : u;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = a * h[u]; p[v] = b * h[v]; n[ax] = sg; put(out, x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + p[2], n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2], mat, wood ? p[along] * .55 + off : (a + 1) / 2, wood ? p[across] * .55 + off * .37 : (b + 1) / 2); }
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function tube(out, a, b, ra, rb, mat, { n = 7, tip = mat.c, cap = true } = {}) { // a cylinder or cone from a to b; `tip` is its colour at b
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), U = norm(cross(d, Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), V = cross(d, U), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), off = hash(a[0] * 77 | 0, a[1] * 53 | 0) * 4;
  const at = (i, end) => { const k = i / n * TAU, c = Math.cos(k), s = Math.sin(k), N = [0, 1, 2].map(j => U[j] * c + V[j] * s), r = end ? rb : ra, o = end ? b : a; put(out, o[0] + N[0] * r, o[1] + N[1] * r, o[2] + N[2] * r, ...N, mat, end * L * .55 + off, i / n * .4 + off, end ? tip : mat.c); };
  for (let i = 0; i < n; i++) { at(i, 0); at(i + 1, 0); at(i + 1, 1); at(i, 0); at(i + 1, 1); at(i, 1); }
  if (cap) for (const [o, r, sg, col] of [[a, ra, -1, mat.c], [b, rb, 1, tip]]) if (r > .012) for (let i = 0; i < n; i++) for (const k of [null, i, i + 1]) { const t = (k ?? 0) / n * TAU, q = k === null ? 0 : r; put(out, o[0] + (U[0] * Math.cos(t) + V[0] * Math.sin(t)) * q, o[1] + (U[1] * Math.cos(t) + V[1] * Math.sin(t)) * q, o[2] + (U[2] * Math.cos(t) + V[2] * Math.sin(t)) * q, d[0] * sg, d[1] * sg, d[2] * sg, mat, .5 + Math.cos(t) * q, .5 + Math.sin(t) * q, col); }
}
// A jagged mass of crystal standing on the outline pts (clockwise on the map). Corners are moved by where they are in the world, so blocks side by side share
// their broken edges and read as one rock face. top(x, y): how high it stands there. Every face is flat and has its own shade, like a broken stone
export function crag(out, pts, top, mat, seed = 0) {
  const at = (x, y, z, k) => { const a = Math.round(x * 64), b = Math.round(y * 64), j = z > 0 ? .13 : .05, u = hash(a, b, k * 7 + 51) - .5, v = hash(a, b, k * 7 + 52) - .5; return [x + u * j * 2, y + v * j * 2, z ? z + (hash(a, b, k * 7 + 53) - .5) * .2 : 0]; };
  const ring = []; pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) * 2.6)); for (let j = 0; j < n; j++) ring.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n]); });
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length, levels = [0, .22, .5, .76, 1];
  const wall = ring.map(([x, y]) => { const h = top(x, y); return levels.map((q, k) => { const lean = 1 - .1 * q; return at(cx + (x - cx) * lean, cy + (y - cy) * lean, q * h, k); }); }), inner = ring.map(([x, y]) => at(cx + (x - cx) * .45, cy + (y - cy) * .45, top(x, y) + .18, 6)), peak = at(cx, cy, top(cx, cy) + .3, 8);
  const face = (a, b, c) => { let N = norm(cross(b.map((v, m) => v - a[m]), c.map((v, m) => v - a[m]))); const m = [a, b, c].reduce((s, p) => s.map((v, q) => v + p[q] / 3), [0, 0, 0]); if (N[0] * (m[0] - cx) + N[1] * (m[1] - cy) + N[2] * .6 < 0) N = N.map(v => -v);
    const h = hash(m[0] * 50 | 0, m[1] * 50 | 0, (m[2] * 40 | 0) + seed), t = .5 + .8 * h; for (const p of [a, b, c]) put(out, ...p, ...N, mat, 0, 0, mat.c.map((q, i) => Math.min(1, q * t * (.62 + .4 * p[2]) + (i === 2 ? .03 : 0)))); };
  const n = ring.length; for (let i = 0; i < n; i++) { const a = wall[i], b = wall[(i + 1) % n];
    for (let k = 0; k < levels.length - 1; k++) if (hash(i, k, seed + 3) < .5) { face(a[k], b[k], b[k + 1]); face(a[k], b[k + 1], a[k + 1]); } else { face(a[k], b[k], a[k + 1]); face(b[k], b[k + 1], a[k + 1]); }
    const p = a.at(-1), q = b.at(-1), r = inner[i], s = inner[(i + 1) % n]; face(p, q, r); face(q, s, r); face(r, s, peak); }
}
export function shard(out, x, y, z, dx, dy, dz, r, mat, tip) { tube(out, [x, y, z], [x + dx * .62, y + dy * .62, z + dz * .62], r, r * .85, mat, { n: 5, tip: mat.c.map(q => q * 1.15), cap: false }); tube(out, [x + dx * .62, y + dy * .62, z + dz * .62], [x + dx, y + dy, z + dz], r * .85, .006, { ...mat, c: mat.c.map(q => q * 1.15) }, { n: 5, tip, cap: false }); } // a crystal: a five-sided rod with a point
export function blob(out, x, y, z, r, mat, { flat = 1, seed = 1, rough = .2, n = 9, turn = null, long = 1, rot = 0 } = {}) { // a lumpy stone. turn: 3x3 rotation, for boulders that roll
  const P = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n * 2; i++) {
    const a = i % (n * 2) / (n * 2) * TAU, t = j / n * Math.PI, d = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)], k = r * (1 + rough * (vnoise(d[0] * 1.6 + seed, d[1] * 1.6 + d[2] * 2.3, 5) * .75 + vnoise(d[0] * 4 + seed, d[1] * 4 - d[2] * 3, 9) * .3));
    let p = d.map(q => q * k); if (turn) p = [0, 1, 2].map(m => turn[m * 3] * p[0] + turn[m * 3 + 1] * p[1] + turn[m * 3 + 2] * p[2]); p[0] *= long; p[2] *= flat; P.push([p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2], i / n * r * 1.2, j / n * r * 1.2]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n * 2; i++) { const w = n * 2 + 1, q = [j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1].map(m => P[m]); for (const f of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
    const N = cross(f[1].slice(0, 3).map((v, m) => v - f[0][m]), f[2].slice(0, 3).map((v, m) => v - f[0][m])); if (Math.hypot(...N) < 1e-9) continue; const e = norm(N);
    for (const p of f) { const o = norm(p.slice(0, 3)), S = norm([0, 1, 2].map(m => e[m] * .65 + o[m] * .35)); put(out, x + p[0], y + p[1], z + p[2], ...S, mat, p[3], p[4]); } } }
}

// ---- barnacle rot: one tile of it. `reach` says which neighbours it holds on to, `k` how far it has grown (0..1) ----
const CRUST = [[.36, .35, .27], [.42, .37, .29], [.31, .32, .25]], SHELL = [.62, .59, .5], VINE = paint([.35, .24, .2], .5), PIT = [.03, .03, .025];
function vine(out, a, b, bend, r0, r1, lift) { const at = t => { const u = 1 - t, w = 4 * u * t; return [a[0] * u + b[0] * t - (b[1] - a[1]) * bend * w, a[1] * u + b[1] * t + (b[0] - a[0]) * bend * w, a[2] * u + b[2] * t + lift * w]; }; for (let i = 0; i < 4; i++) tube(out, at(i / 4), at((i + 1) / 4), r0 + (r1 - r0) * i / 4, r0 + (r1 - r0) * (i + 1) / 4, VINE, { n: 5, cap: false }); }
export function rotTile(x, y, reach, k) {
  const out = [], h = n => hash(x, y, n), cx = x + .5 + (h(1) - .5) * .2, cy = y + .5 + (h(2) - .5) * .2, mat = paint(CRUST[Math.floor(h(3) * 3)], .5), z = .09 + h(4) * .02;
  const edge = i => { const a = i / 15 * TAU, r = (i % 2 ? .4 : .62) * (.8 + .5 * hash(x * 17 + i % 15, y * 7, 5)) * k; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }; // the crust: a flat, ragged scab, raised in the middle
  for (let i = 0; i < 15; i++) { const [ax, ay] = edge(i), [bx, by] = edge(i + 1); put(out, cx, cy, z + .03 * k, 0, 0, 1, mat); for (const [px, py] of [[ax, ay], [bx, by]]) put(out, px, py, z - .03, (px - cx) * .8, (py - cy) * .8, .8, mat, 0, 0, mat.c.map(q => q * .6)); }
  [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([a, b], i) => {
    const bend = (h(10 + i) - .5) * .8;
    if (reach[i] === 2) { if (i < 2) for (const q of [0, 1]) vine(out, [cx + b * (q - .5) * .3, cy + a * (q - .5) * .3, .1], [cx + (cx + a - cx) * k, cy + (cy + b - cy) * k, .1], bend * (q ? 1 : -.7), .045, .035, .05); } // it holds on to the next tile
    else if (reach[i]) for (const q of [0, 1, 2]) { const w = (h(20 + i * 3 + q) - .5) * .9, l = (.55 + .4 * h(40 + i * 3 + q)) * k; vine(out, [cx, cy, .1], [cx + a * l + b * w, cy + b * l + a * w, .06], bend + (q - 1) * .3, .035, .006, .06); } // and feels its way over free floor
  });
  for (let i = 0, n = 4 + Math.floor(h(6) * 4); i < n; i++) { // barnacles: little cones with a dark mouth
    const a = h(60 + i) * TAU, d = .5 * Math.sqrt(h(70 + i)) * k, r = (.075 + .085 * h(80 + i)) * k, t = r * (1 + .9 * h(90 + i)), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, lx = Math.cos(a) * r * .5, ly = Math.sin(a) * r * .5, col = SHELL.map(q => q * (.7 + .5 * h(95 + i)));
    const at = (q, end) => { const R = end ? r * .5 : r * 1.15; put(out, px + lx * end + Math.cos(q) * R, py + ly * end + Math.sin(q) * R, .06 + t * end, Math.cos(q) * .65, Math.sin(q) * .65, .76, shell, 0, 0, end ? col : col.map(v => v * .6)); }, shell = paint(col, .3), pit = paint(PIT, .2);
    for (let j = 0; j < 7; j++) { const a0 = j / 7 * TAU, a1 = (j + 1) / 7 * TAU; at(a0, 0); at(a1, 0); at(a1, 1); at(a0, 0); at(a1, 1); at(a0, 1); for (const q of [null, a0, a1]) put(out, px + lx + (q === null ? 0 : Math.cos(q) * r * .4), py + ly + (q === null ? 0 : Math.sin(q) * r * .4), .062 + t, 0, 0, 1, pit); }
  }
  if (h(7) > .72) blob(out, cx + (h(8) - .5) * .5, cy + (h(9) - .5) * .5, .06, .15 * k, paint([.24, .25, .2], .3), { flat: .7, seed: h(5) * 9, rough: .5, n: 5 });
  return out;
}
export function lashing(out, x, y, t) { // t 0..1: vines whipping up round your legs and falling back
  const up = Math.sin(Math.min(1, t * 1.6) * Math.PI) ** .7; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .4, r = .5 - .25 * up, h = (.5 + .5 * hash(i, 3)) * up; vine(out, [x + Math.cos(a) * .55, y + Math.sin(a) * .55, .03], [x + Math.cos(a + 1.1) * r * .5, y + Math.sin(a + 1.1) * r * .5, h], .35, .045, .008, h * .5); }
}
// ---- the cave: a surface over the map. Rock between you and the camera is cut low so it never hides the floor ----
const CHUNK = 6; // tiles
export function buildCave({ map, tileSolid, data, F, SE, CE, rough = 1 }) { // rough: how broken the walls are (biomes.json)
  const K = F.meshPerTile, rows = map.length, cols = map[0].length, nx = cols * K + 1, ny = rows * K + 1, tile = (x, y) => map[y]?.[x], N = nx * ny;
  const kind = (fn) => { const g = new Float32Array((rows + 2) * (cols + 2)); for (let y = -1; y <= rows; y++) for (let x = -1; x <= cols; x++) g[(y + 1) * (cols + 2) + x + 1] = fn(tile(x, y)); return g; };
  const R = Math.round(K * .42), ker = Array.from({ length: 2 * R + 1 }, (_, i) => Math.sin(Math.PI * (i + 1) / (2 * R + 2)) ** 2), sum = ker.reduce((a, b) => a + b); for (let i = 0; i < ker.length; i++) ker[i] /= sum;
  const spread = fn => { // tiles -> soft-edged field on the vertices
    const g = kind(fn); if (g.every(v => v === g[0])) return new Float32Array(N).fill(g[0]); let a = new Float32Array(N); const w = cols + 2;
    for (let j = 0; j < ny; j++) { const y0 = Math.floor((j - .001) / K) + 1, y1 = Math.floor((j + .001) / K) + 1; for (let i = 0; i < nx; i++) { const x0 = Math.floor((i - .001) / K) + 1, x1 = Math.floor((i + .001) / K) + 1; a[j * nx + i] = (g[y0 * w + x0] + g[y0 * w + x1] + g[y1 * w + x0] + g[y1 * w + x1]) / 4; } }
    let b = new Float32Array(N); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * a[j * nx + Math.min(nx - 1, Math.max(0, i + k))]; b[j * nx + i] = s; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * b[Math.min(ny - 1, Math.max(0, j + k)) * nx + i]; a[j * nx + i] = s; } return a;
  };
  const raw = spread(c => (tileSolid(c) && !data.gates[c] ? 1 : 0)), wet = spread(c => (data.floors[c]?.sound === 'water' ? 1 : 0)), deep = spread(c => (data.floors[c]?.deep || data.floors[c]?.spans ? 1 : 0)), gravel = spread(c => (data.floors[c]?.sound === 'gravel' && !data.floors[c].look ? 1 : data.floors[c]?.floods ? -1 : 0)); // below 0: a room that floods. How high the water stands is up to iso.js
  const pit = spread(c => (data.hazards[c]?.kind === 'pit' ? 1 : 0)), hollow = n => smooth(.3, .62, pit[n]);
  const far = new Float32Array(N).fill(99); for (let n = 0; n < N; n++) if (raw[n] < .5) far[n] = 0; // distance from open floor, in tiles
  const st = 1 / K, dg = Math.SQRT2 / K; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = j * nx + i; if (i) far[n] = Math.min(far[n], far[n - 1] + st); if (j) { far[n] = Math.min(far[n], far[n - nx] + st, i ? far[n - nx - 1] + dg : 99, i < nx - 1 ? far[n - nx + 1] + dg : 99); } }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const n = j * nx + i; if (i < nx - 1) far[n] = Math.min(far[n], far[n + 1] + st); if (j < ny - 1) { far[n] = Math.min(far[n], far[n + nx] + st, i ? far[n + nx - 1] + dg : 99, i < nx - 1 ? far[n + nx + 1] + dg : 99); } }
  const EDGE = 2.4, rock = new Float32Array(N), high = new Float32Array(N), tan = SE / CE;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const b = raw[j * nx + i]; rock[j * nx + i] = b + (b > .03 && b < .97 ? .1 * rough * fbm(i / K * 1.7, j / K * 1.7, 3) : 0); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = j * nx + i, x = i / K, y = j / K, t = smooth(.48, .84, rock[n]); if (far[n] > EDGE + .3) { high[n] = F.wallHeight; continue; }
    let h = 0; if (t > 0) { const r = fbm(x * 1.1, y * 1.1, 11, 4); let top = F.wallHeight + .7 * r;
      for (let d = .08; d < 3; d += .1) { const a = Math.round((x - d * Q2) * K), c = Math.round((y - d * Q2) * K); if (a < 0 || c < 0) break; if (rock[c * nx + a] < .5) { top = Math.min(top, F.lip + .1 * r + d * tan * .95); break; } } h = t * top; }
    high[n] = h + (1 - t) * (.05 * fbm(x * 2.3, y * 2.3, 21, 3) * (1 - deep[n]) - .05 * smooth(.3, .7, wet[n]) - F.poolDepth * smooth(.35, .62, deep[n]) + .035 * Math.max(0, gravel[n]) + .09 * Math.min(0, gravel[n]) - F.pitDepth * hollow(n));
  }
  const verts = new Float32Array(N * 12); let k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, k += 12) {
    const n = j * nx + i; if (far[n] > EDGE + .3) { verts[k] = i / K; verts[k + 1] = j / K; continue; }
    const gx = (high[j * nx + Math.min(nx - 1, i + 1)] - high[j * nx + Math.max(0, i - 1)]) * K / 2, gy = (high[Math.min(ny - 1, j + 1) * nx + i] - high[Math.max(0, j - 1) * nx + i]) * K / 2, l = Math.hypot(gx, gy, 1), t = smooth(.48, .84, rock[n]);
    const ao = (t > .02 ? .45 + .55 * smooth(0, .9, high[n]) : 1 - .55 * smooth(.08, .5, raw[n])) * (1 - smooth(1.3, EDGE, far[n])) * (1 - .985 * smooth(.25, .6, pit[n])); // no light reaches down a shaft. Rock fades to nothing away from the floor
    verts[k] = i / K; verts[k + 1] = j / K; verts[k + 2] = high[n]; verts[k + 3] = -gx / l; verts[k + 4] = -gy / l; verts[k + 5] = 1 / l; verts[k + 6] = ao; verts[k + 7] = t; verts[k + 8] = wet[n]; verts[k + 10] = deep[n]; verts[k + 11] = gravel[n];
  }
  const chunks = [], idx = new Uint32Array((nx - 1) * (ny - 1) * 6); let m = 0;
  for (let cy = 0; cy < rows; cy += CHUNK) for (let cx = 0; cx < cols; cx += CHUNK) {
    const from = m; for (let j = cy * K; j < Math.min(ny - 1, (cy + CHUNK) * K); j++) for (let i = cx * K; i < Math.min(nx - 1, (cx + CHUNK) * K); i++) { const a = j * nx + i; if (far[a] > EDGE && far[a + nx + 1] > EDGE) continue; idx[m++] = a; idx[m++] = a + 1; idx[m++] = a + nx; idx[m++] = a + 1; idx[m++] = a + nx + 1; idx[m++] = a + nx; }
    if (m > from) chunks.push({ x: cx + CHUNK / 2, y: cy + CHUNK / 2, from, count: m - from });
  }
  return { verts, idx: idx.subarray(0, m), chunks };
}

// ---- pit props: a timber frame here and there where a passage is two tiles wide ----
export function timber(map, tileSolid, much = 1) {
  const out = [], H = map.length, W = map[0].length, open = (x, y) => map[y]?.[x] === '.', rock = (x, y) => tileSolid(map[y]?.[x]) && map[y]?.[x] !== 'd' && map[y]?.[x] !== 'g';
  for (const axis of ['x', 'y']) { const A = axis === 'x' ? H : W, B = axis === 'x' ? W : H, at = (a, b) => (axis === 'x' ? [b, a] : [a, b]);
    for (let b = 1; b < B - 2; b++) { let run = 0; for (let a = 0; a <= A; a++) { const ok = open(...at(a, b)) && open(...at(a, b + 1)) && rock(...at(a, b - 1)) && rock(...at(a, b + 2)); if (ok) { run++; continue; }
      if (run >= 3) for (let i = 0, n = Math.max(1, Math.round(run / 5 * much)); i < n; i++) { const c = a - run + run * (i + .5) / n, [x, y] = axis === 'x' ? [b + 1, c] : [c, b + 1]; out.push({ type: 'frame', x, y, axis, width: 2 }); } run = 0; } } }
  return out;
}

// ---- mirror crystal and echo halls ----
const GEMS = paint([.46, .35, .76], 3.2), GEMTIP = [.82, .74, 1];
const OPEN4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DULL = paint([.3, .27, .4], 1.1);
function crystal(out, q, map, solid, F, tan, GEM = GEMS) { // a wall of crystal, as high as the rock round it and grown into it. It throws light off its open faces, or off the slant it is cut to in a corner
  const { x, y, cut } = q, tile = (a, b) => map[Math.floor(b)]?.[Math.floor(a)], rock = (a, b) => solid(tile(a, b)), k = x * 31 + y * 17 | 0, r = .5, grow = .42, ex = d => (rock(x + d, y) && tile(x + d, y) === '#' ? r + grow : r), ey = d => (rock(x, y + d) && tile(x, y + d) === '#' ? r + grow : r);
  const top = (px, py) => { let h = F.wallHeight * .92 + .3 * vnoise(px * 1.7, py * 1.7, 12); for (let d = .1; d < 3; d += .15) if (!rock(px - d * Q2, py - d * Q2)) { h = Math.min(h, F.crystalLow + d * tan * .8); break; } return h; }; // low where it would hide the floor behind it, as rock is
  const box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i, all) => { const near = cut && (all[(i + 1) % 4].every((v, m) => v === cut[m]) ? 'before' : all[(i + 3) % 4].every((v, m) => v === cut[m]) ? 'after' : null), wide = [x + a * ex(a), y + b * ey(b)], plain = [x + a * r, y + b * r]; return cut && a === cut[0] && b === cut[1] ? [] : near === 'before' ? [wide, plain] : near === 'after' ? [plain, wide] : [wide]; });
  crag(out, box, top, GEM, k);
  const h = top(x, y), back = cut ? cut.map(v => -v * .2) : [0, 0]; for (let i = 0; i < 6; i++) { const a = i * 1.05 + hash(k, i, 5), d = .12 + .3 * hash(k, i, 6), l = (.25 + .5 * hash(k, i, 7)) * Math.min(1, h); shard(out, x + back[0] + Math.cos(a) * d, y + back[1] + Math.sin(a) * d, h - .1, Math.cos(a) * l * .5, Math.sin(a) * l * .5, l, .06 + .09 * hash(k, i, 8), GEM, GEMTIP); } // a crown of shards
  for (const [dx, dy] of cut ? [[cut[0] * Q2, cut[1] * Q2]] : OPEN4.filter(([a, b]) => !rock(x + a, y + b))) for (let i = 0; i < 5; i++) { // and more of them breaking out of the foot of each open face
    const al = (i / 4 - .5) * .9 + (hash(k, i, dx * 3 + dy * 7 + 20) - .5) * .15, l = .18 + .3 * hash(k, i, dx * 3 + dy * 7 + 30), o = cut ? -.06 : .42; shard(out, x + dx * o - dy * al, y + dy * o + dx * al, 0, dx * l * .75 - dy * al * .35, dy * l * .75 + dx * al * .35, l * 1.1, .045 + .05 * hash(k, i, 41), GEM, GEMTIP); }
}
function pipes(out, h, solid, grown) { // stone pipes, or columns of crystal, along both ends of an echo hall, where the sound comes back from
  const dull = paint([.27, .24, .32], .12), side = h.long ? h.w : h.h;
  for (const e of [0, 1]) for (let i = 0; i < side; i++) { const along = h.long ? h.x + i : h.y + i, at = (h.long ? h.y : h.x) + (e ? (h.long ? h.h : h.w) - 1 : 0), out1 = at + (e ? 1 : -1), T = h.long ? [along, out1] : [out1, along], I = h.long ? [along, at] : [at, along]; if (!solid(...T) || solid(...I)) continue;
    for (let j = 0; j < 4; j++) { const a = along + .13 + j * .25, w = (e ? out1 : at) + (e ? -.02 : .02), z = (e ? .55 : 1.25) + .45 * Math.sin((i + j / 4) / side * Math.PI) * (e ? .4 : 1), [x, y] = h.long ? [a, w] : [w, a]; if (grown) { GM.organ(out, x, y, i * 4 + j, z); continue; } tube(out, [x, y, 0], [x, y, z], .1, .085, dull, { n: 8, tip: [.4, .36, .47] }); tube(out, [x, y, z], [x, y, z + .02], .06, .06, paint([.03, .02, .05], .1), { n: 8 }); }
  }
}

// ---- things that never move ----
const DIRS = [[-1, 0], [0, -1], [0, 1], [1, 0]]; // up the screen first, so stairs climb away from the camera
export function runs(map, ch) { // neighbouring tiles of one kind, as rectangles
  const seen = new Set(), out = []; map.forEach((r, y) => r.forEach((c, x) => { if (c !== ch || seen.has(x + ',' + y)) return; let w = 1, h = 1; while (map[y][x + w] === ch) w++; while (map[y + h]?.[x] === ch) h++; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) seen.add(x + i + ',' + (y + j)); out.push({ x, y, w, h }); })); return out;
}
export const across = (map, r, solid) => (r.h > r.w || (r.h === r.w && solid(map[r.y - 1]?.[r.x]) && solid(map[r.y + r.h]?.[r.x])) ? 'y' : 'x'); // which way a door or grate spans
export function buildStill({ G, L, layer, data, tileSolid, F, tan = .7 }) { // tan: the camera's tilt
  const out = [], lights = [], beams = [], shafts = [], water = [], fumes = [], { map, faces } = GM.reflect(G.map, data.gates, tileSolid), tile = (x, y) => map[y]?.[x], { floors, hazards, gates } = data;
  const casts = (x, y, hx, hy, lo, hi) => beams.push([x, y, hx, hy, lo, hi]), rnd = (x, y, k) => hash(x, y, k + 300);
  if (layer === 'surf') for (const d of L.decor || timber(map, tileSolid, L.biome?.props)) if (d.type === 'frame') { const s = d.axis === 'x' ? [1, 0] : [0, 1], w = d.width / 2 - .1; for (const q of [-1, 1]) { box(out, d.x + s[0] * w * q, d.y + s[1] * w * q, .8, .09, .09, .82, WOOD, .04 * q, 2); casts(d.x + s[0] * w * q, d.y + s[1] * w * q, .09, .09, 0, 1.6); } box(out, d.x, d.y, 1.62, s[0] ? w + .25 : .1, s[0] ? .1 : w + .25, .1, WOOD, .02, s[0] ? 0 : 1); }
  for (const o of G.pods) if (o.plant === 'beam') { prop(out, Math.floor(o.x), Math.floor(o.y), o.open); if (!o.open) casts(o.x, o.y, .1, .1, 0, 1.7); }
  const lines = new Map(), ridden = (x, y) => { const k = y * 1000 + x; if (!lines.has(k)) { const all = [[x, y]], seen = new Set([k]); for (const [a, b] of all) for (const [i, j] of railSides(map, a, b, map[y][x])) { const n = (b + j) * 1000 + a + i; if (!seen.has(n)) { seen.add(n); all.push([a + i, b + j]); } } const on = G.objects.some(o => o.def.rides && seen.has(Math.floor(o.y) * 1000 + Math.floor(o.x))); for (const n of seen) lines.set(n, on); } return lines.get(k); }; // a line with a cart on it ends in a stop, one without just ends
  map.forEach((row, y) => row.forEach((ch, x) => {
    const fl = floors[ch], hz = hazards[ch], cx = x + .5, cy = y + .5;
    if (fl?.snap) for (let i = 0; i < 9; i++) { const a = rnd(x, y, i) * TAU, l = .16 + .22 * rnd(x, y, i + 20), px = cx + (rnd(x, y, i + 40) - .5) * .55, py = cy + (rnd(x, y, i + 60) - .5) * .55; tube(out, [px - Math.cos(a) * l, py - Math.sin(a) * l, .03 + .012 * i], [px + Math.cos(a) * l, py + Math.sin(a) * l, .05 + .05 * rnd(x, y, i + 80)], .022, .009, WOOD, { n: 5, cap: false }); }
    if (fl?.look === 'bones') for (let i = 0; i < 7; i++) { // ribs, long bones and a skull here and there
      const a = rnd(x, y, i) * TAU, l = .1 + .17 * rnd(x, y, i + 20), px = x + .1 + .8 * rnd(x, y, i + 40), py = y + .1 + .8 * rnd(x, y, i + 60), c = Math.cos(a) * l, s = Math.sin(a) * l, z = .035 + .008 * i;
      if (!i && rnd(x, y, 99) < .3) { blob(out, px, py, .12, .13, BONE, { flat: .85, seed: x + y, n: 6, rough: .08 }); for (const q of [-1, 1]) blob(out, px + Math.cos(a) * .1 - Math.sin(a) * .05 * q, py + Math.sin(a) * .1 + Math.cos(a) * .05 * q, .13, .035, paint([.03, .02, .02]), { n: 4 }); }
      else if (i % 3 === 1) { const f = t => [px + c * t - s * .5 * (1 - t * t), py + s * t + c * .5 * (1 - t * t), z + .09 * (1 - t * t)]; for (const t of [-1, -.4, .2]) tube(out, f(t), f(t + .6), .02, .016, BONE, { n: 5, cap: false }); }
      else { tube(out, [px - c, py - s, z], [px + c, py + s, z + .01], .022, .022, BONE, { n: 5, cap: false }); for (const q of [-1, 1]) blob(out, px + c * q, py + s * q, z, .042, BONE, { n: 4, seed: i }); }
    }
    if (fl?.look === 'ore') for (let i = 0; i < 9; i++) { const px = x + .06 + .88 * rnd(x, y, i), py = y + .06 + .88 * rnd(x, y, i + 20), r = .04 + .06 * rnd(x, y, i + 40); if (i % 3) blob(out, px, py, .03, r, STONE, { flat: .7, seed: i + x, n: 3 }); else shard(out, px, py, .02, (rnd(x, y, i + 60) - .5) * .16, (rnd(x, y, i + 80) - .5) * .16, r * 1.7, r * .7, ORE, [1, .8, .42]); }
    if (hz?.kind === 'pit' && [[-1, 0], [0, -1]].every(([a, b]) => hazards[tile(x + a, y + b)]?.kind !== 'pit')) { let w = 1, h = 1; while (hazards[tile(x + w, y)]?.kind === 'pit') w++; while (hazards[tile(x, y + h)]?.kind === 'pit') h++; lights.push({ x: x + w / 2, y: y + h / 2, z: 1, r: F.pitLight.r + Math.max(w, h) / 2, c: F.pitLight.c }); } // a shaft shows a little in the dark: you must be able to see it before you run into it
    if (hz?.kind === 'pit') for (const [dx, dy] of DIRS) if (hazards[tile(x + dx, y + dy)]?.kind !== 'pit') { // a rim of planks, some of them gone
      for (const s of [-.25, .25]) if (rnd(x, y, dx * 5 + dy * 9 + s * 4 + 20) > .16) { const k = rnd(x, y, dx * 3 + dy * 7 + s * 8 + 40) - .5; box(out, cx + dx * .49 + (dy ? s : 0), cy + dy * .49 + (dx ? s : 0), .05 + .02 * k, dx ? .085 : .235, dx ? .235 : .085, .03, RIM, .12 * k, dx ? 1 : 0); }
      const [ax, ay] = [cx + dx * .5 + (dy ? .5 : 0), cy + dy * .5 + (dx ? .5 : 0)]; if (rnd(x, y, dx + dy * 3 + 60) > .45) tube(out, [ax, ay, -.3], [ax + .03, ay, .22 + .14 * rnd(x, y, 61)], .05, .04, WOOD, { n: 5 });
    }
    if (gates[ch]?.look === 'fence') { const run = d => gates[tile(x + d[0], y + d[1])]?.look === 'fence' || tileSolid(tile(x + d[0], y + d[1])), X = run([1, 0]) && run([-1, 0]) && !(run([0, 1]) && run([0, -1]) && gates[tile(x, y + 1)]?.look === 'fence'), at = s => (X ? [x + s, cy] : [cx, y + s]); // welded bars, bent here and there
      for (let i = 0; i < 6; i++) { const [px, py] = at((i + .5) / 6), b = (rnd(x, y, i) - .5) * .09; if (rnd(x, y, i + 9) > .07) tube(out, [px, py, 0], [px + (X ? b : 0), py + (X ? 0 : b), 1.3], .024, .02, RUST, { n: 5 }); } for (const z of [.22, .72, 1.22]) tube(out, [...at(0), z], [...at(1), z + (rnd(x, y, z * 9 | 0) - .5) * .05], .03, .03, IRON, { n: 5, cap: false }); for (const s of [0, 1]) box(out, ...at(s), .72, .05, .05, .74, RUST, 0, 2); }
    if (fl?.look === 'rags') for (let i = 0; i < 6; i++) { const a = rnd(x, y, i) * TAU, px = x + rnd(x, y, i + 20), py = y + rnd(x, y, i + 40); if (i < 4) blob(out, px, py, .02, .2 + .1 * rnd(x, y, i + 60), paint([[.24, .17, .1], [.15, .16, .13], [.3, .22, .15], [.17, .1, .08]][i], .4), { flat: .28, seed: i + x * 3 + y, n: 6, rough: .5 }); else tube(out, [px, py, .1], [px + Math.cos(a) * .22, py + Math.sin(a) * .22, .13], .03, .02, i % 2 ? WOOD : BRASS, { n: 5 }); }
    if (fl?.shards) GM.gravel(out, x, y); else if (fl?.plant === 'synaestheacite') GM.singer(out, x, y);
    if (gates[ch]?.look === 'lattice') { const on = (a, b) => gates[tile(x + a, y + b)]?.look === 'lattice' || tileSolid(tile(x + a, y + b)); GM.lattice(out, x, y, on(1, 0) && on(-1, 0)); }
    if (fl?.soft) FO.moss(out, x, y); if (gates[ch]?.look === 'tree') { FO.tree(out, x, y, (a, b) => tileSolid(tile(a, b))); casts(cx, cy, .3, .3, 0, 1.9); }
    if (ch === '#' && L.biome?.fern && rnd(x, y, 8) < L.biome.fern) FO.ferns(out, x, y, DIRS.filter(([dx, dy]) => tile(x + dx, y + dy) !== undefined && !tileSolid(tile(x + dx, y + dy)) && !floors[tile(x + dx, y + dy)]?.deep));
    if (hz?.look === 'crystal') GM.spines(out, x, y, DIRS.filter(([dx, dy]) => tile(x + dx, y + dy) !== undefined && !tileSolid(tile(x + dx, y + dy))));
    if (fl?.sound === 'gravel' && !fl.look) for (let i = 0; i < 9; i++) blob(out, x + rnd(x, y, i), y + rnd(x, y, i + 20), .03, .035 + .06 * rnd(x, y, i + 40), STONE, { flat: .65, seed: i + x, n: 3 });
    if (fl?.glows) for (let i = 0; i < 8; i++) { const a = i * 2.4, d = .07 + .045 * i, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, h = .3 - .025 * i + .08 * rnd(x, y, i), r = .15 - .009 * i; tube(out, [px, py, 0], [px, py, h], .03, .025, paint([.62, .66, .56], .3), { n: 5, cap: false }); blob(out, px, py, h, r, paint(i % 3 ? [.2, .52, .46] : [.34, .66, .52], .9), { flat: .5, seed: i + x, n: 5, rough: .1 }); }
    if (fl?.echoes) { const h = G.halls.find(h => x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h); box(out, cx, cy, .006, h?.long ? .5 : .018, h?.long ? .018 : .5, .012, paint([.5, .44, .66], .9)); } // grooves across the floor, like ripples
    if (layer === 'surf' && !fl?.deep && G.waters.some(F => F.at.has(y * 1000 + x))) for (let i = 0; i < 5; i++) { const px = x + rnd(x, y, i), py = y + rnd(x, y, i + 20), k = rnd(x, y, i + 40); if (k > .72) blob(out, px, py, .0, .06 + .05 * k, paint([.5, .52, .46], .8), { flat: .7, seed: i + x, n: 3 }); else if (k < .4) for (let j = 0; j < 3; j++) { const a = rnd(x, y, i * 3 + j) * TAU, l = .12 + .2 * k; tube(out, [px, py, -.08], [px + Math.cos(a) * l, py + Math.sin(a) * l, -.05], .025, .006, paint([.12, .3, .2], 1.1), { n: 4, cap: false }); } } // weed and shells: this floor is under water half the time
    if (fl?.plant === 'verdantsmoker') PL.smoker(out, x, y); if (fl?.plant === 'chemshroom') PL.chemshroom(out, x, y);
    if (hz?.trap) { box(out, cx, cy, .008, .44, .44, .016, paint([.17, .17, .19], .7)); for (let i = 0; i < 9; i++) blob(out, x + .25 + .25 * (i % 3), y + .25 + .25 * Math.floor(i / 3), .028, .045, paint([.02, .02, .02]), { flat: .3, n: 5, seed: i }); } // a plate with holes in it; the spikes are drawn only while they are up
    if (gates[ch]?.look === 'cairn') { for (let i = 0; i < 24; i++) { const h = .05 + .55 * (i / 24), d = .3 * (1 - i / 26), a = rnd(x, y, i) * TAU, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, b = rnd(x, y, i + 30) * TAU; tube(out, [px - Math.cos(b) * .16, py - Math.sin(b) * .16, h], [px + Math.cos(b) * .16, py + Math.sin(b) * .16, h + .05], .035, .03, BONE, { n: 5 }); } skull(out, cx, cy, .72, rnd(x, y, 9) * TAU); casts(cx, cy, .3, .3, 0, .8); }
    if (gates[ch]?.look === 'fetish') { tube(out, [cx, cy, 0], [cx, cy, 1.05], .05, .035, WOOD, { n: 6 }); for (const z of [.55, .85]) tube(out, [cx - .24, cy, z], [cx + .24, cy, z + .06], .025, .02, WOOD, { n: 5 }); skull(out, cx, cy, 1.17, rnd(x, y, 9) * TAU); for (const s of [-.22, .22]) { skull(out, cx + s, cy, .46, rnd(x, y, s > 0 ? 3 : 4) * TAU); tube(out, [cx + s, cy, .9], [cx + s * 1.3, cy, .62], .012, .004, paint([.08, .05, .04]), { n: 4 }); } casts(cx, cy, .1, .1, 0, 1.2); }
    if (gates[ch]?.look === 'warden') { const HIDE = paint([.16, .14, .12], .2); blob(out, cx - .08, cy, .22, .4, HIDE, { flat: .6, seed: x, n: 8 }); blob(out, cx + .12, cy + .1, .36, .27, HIDE, { flat: .75, seed: y, n: 7 }); for (let i = 0; i < 4; i++) tube(out, [cx - .3 + .13 * i, cy - .26, .3], [cx - .27 + .13 * i, cy + .02, .52], .022, .012, BONE, { n: 4 }); skull(out, cx + .34, cy + .24, .2, .9); for (const s of [-.3, .34]) tube(out, [cx + .05, cy + s, .2], [cx + .42, cy + s * 1.25, .04], .08, .05, HIDE, { n: 6 }); casts(cx, cy, .4, .4, 0, .6); } // a Warden, down for good
    if (gates[ch]?.trap) for (const [dx, dy] of DIRS) if (!tileSolid(tile(x + dx, y + dy))) { box(out, cx + dx * .54, cy + dy * .54, .62, dx ? .04 : .3, dx ? .3 : .04, .12, paint([.24, .23, .25], .2)); box(out, cx + dx * .585, cy + dy * .585, .62, dx ? .012 : .22, dx ? .22 : .012, .035, paint([.005, .005, .005])); } // a dressed stone with a slot in it, at about the height of your chest
    if (hz?.look === 'thorn') hz.kind === 'floor' ? PL.thorns(out, x, y) : PL.thornWall(out, x, y, DIRS.filter(([dx, dy]) => !tileSolid(tile(x + dx, y + dy)) || gates[tile(x + dx, y + dy)]));
    else if (hz?.kind === 'floor' && !hz.trap) for (let i = 0; i < 7; i++) { const px = x + .2 + .3 * (i % 3) + (i > 2 && i < 5 ? .15 : 0) + (rnd(x, y, i) - .5) * .1, py = y + .2 + .3 * Math.floor(i / 2.5) + (rnd(x, y, i + 9) - .5) * .1, h = .34 + .2 * rnd(x, y, i + 18); tube(out, [px, py, -.02], [px + (rnd(x, y, i + 27) - .5) * .1, py + (rnd(x, y, i + 36) - .5) * .1, h], .055, .004, RUST, { n: 6, tip: i % 3 ? [.62, .6, .58] : [.45, .06, .05], cap: false }); }
    if (hz?.kind === 'wall' && !hz.look) for (const [dx, dy] of DIRS) if (!tileSolid(tile(x + dx, y + dy)) || gates[tile(x + dx, y + dy)]) for (let i = 0; i < 13; i++) { const al = (rnd(x, y, i + dx * 5 + dy * 11) - .5) * .95, z = .12 + 1. * rnd(x, y, i + 50 + dx) * (i % 3 ? .55 : 1), l = .2 + (data.tunables.wallSpikes + .06) * rnd(x, y, i + 70 + dy), bx = cx + dx * .3 + (dy ? al : 0), by = cy + dy * .3 + (dx ? al : 0); tube(out, [bx, by, z * .75], [bx + dx * l + (rnd(x, y, i + 90) - .5) * .2, by + dy * l + (rnd(x, y, i + 95) - .5) * .2, z + .16], .095, .003, paint([.5, .45, .45], 1.1), { n: 4, tip: [.95, .4, .34], cap: false }); }
    if (ch === '#' && L.biome?.gems && rnd(x, y, 7) < L.biome.gems) GM.blunt(out, x, y, DIRS.filter(([dx, dy]) => tile(x + dx, y + dy) !== undefined && !tileSolid(tile(x + dx, y + dy)))); // harmless crystals growing out of the rock
    if (fl?.rail) rails(out, x, y, railSides(map, x, y, ch), rnd, !ridden(x, y));
    if (ch === '#' && L.biome?.shored) shore(out, x, y, (a, b) => { const c = tile(x + a, y + b); return c !== undefined && !tileSolid(c) && hazards[c]?.kind !== 'pit' && !floors[c]?.rail; }, rnd);
    if (fl?.foul) { foul(out, x, y, rnd); fumes.push([cx, cy]); }
    if (fl?.deep) water.push([cx, cy]);
    if (layer === 'under' && ch === 'x' && tile(x - 1, y) !== 'x' && tile(x, y - 1) !== 'x') { let h = 1; while (tile(x, y + h) === 'x') h++; lights.push({ x: cx, y: y + h / 2, z: 1.9, r: 4.6, c: [.55, .95, 1.15], up: true }); shafts.push({ x: cx, y: y + h / 2, r: .5 + h * .22, top: 3.4, c: [.5, .85, 1] }); }
    if (layer === 'under' && ch === 'o' && tile(x - 1, y) !== 'o' && tile(x, y - 1) !== 'o') lights.push({ x: cx, y: cy, z: .8, r: 2.2, c: [.12, .42, .62], air: true });
  }));
  for (const q of G.crystals) { const g = gates[tile(Math.floor(q.x), Math.floor(q.y))]; if (!g?.topples) crystal(out, q, map, tileSolid, F, tan, g?.carry ? DULL : GEMS); } G.halls.forEach(h => pipes(out, h, (a, b) => tileSolid(tile(a, b)), L.biome?.geode));
  for (const q of G.gems.turners) shafts.push({ x: q.x, y: q.y, r: .34, top: 4.2, c: F.gemLight.map(k => k * 1.6), day: true }); // what a beam crystal throws on falls from a crack above it
  if (layer === 'surf') for (const e of runs(map, 'E')) { // the way out, in a shaft of daylight
    const mx = e.x + e.w / 2, my = e.y + e.h / 2, reach = ([dx, dy]) => { let n = 1; while (n < 6 && !tileSolid(tile(Math.floor(mx + dx * (n + .01)), Math.floor(my + dy * (n + .01))))) n++; return n; }, [dx, dy] = DIRS.map((d, i) => [d, reach(d) + i * .4]).sort((a, b) => a[1] - b[1])[0][0];
    const wide = dx ? e.h : e.w, deep = dx ? e.w : e.h; const fork = wayOut(L, mx, my); way(out, (fork?.way || L.exit)?.look || 'steps', mx, my, dx, dy, wide, deep, true);
    const tx = mx + dx * .6, ty = my + dy * .6, hue = fork?.place?.tint || fork?.glow, c = hue ? F.dayLight.map((q, i) => q * hue[i] ** 2) : F.dayLight; lights.push({ x: tx, y: ty, z: 2.3, r: F.dayRange, c, day: true, to: fork?.place }); shafts.push({ x: tx - dx * .3, y: ty - dy * .3, r: .55 + wide * .24, top: 4.6, c, day: true }); // at a fork, in the colours of what lies beyond
  }
  if (layer === 'surf' && L.enter && G.startPos) { // the other end of the way out of the level before, against the nearest rock
    const x = Math.floor(G.startPos[0]), y = Math.floor(G.startPos[1]), to = DIRS.map(([dx, dy]) => { let n = 0; while (n < 6 && tile(x + dx * (n + 1), y + dy * (n + 1)) === '.') n++; return { dx, dy, n: tile(x + dx * (n + 1), y + dy * (n + 1)) === '#' ? n + (dx + dy > 0 ? .5 : 0) : 99 }; }).sort((a, b) => a.n - b.n)[0];
    if (to.n < 7) { const n = Math.floor(to.n), ex = x + .5 + to.dx * n, ey = y + .5 + to.dy * n; way(out, L.enter.look, ex, ey, to.dx, to.dy, 1, 1.1, false); }
  }
  if (layer === 'surf') for (const l of L.lights || []) { let ox = 0, oy = 0; for (const [dx, dy] of DIRS) if (!ox && !oy && tile(Math.floor(l.x) + dx, Math.floor(l.y) + dy) === '#') { ox = dx * .42; oy = dy * .42; } if (l.gem) { GM.torch(out, l, ox, oy); lights.push({ x: l.x + ox * .7, y: l.y + oy * .7, z: 1.1, r: l.r * 1.25, c: F.gemLight, gem: true }); continue; } tube(out, [l.x + ox * 1.15, l.y + oy * 1.15, .86], [l.x + ox * .8, l.y + oy * .8, 1.16], .028, .038, WOOD); tube(out, [l.x + ox * .82, l.y + oy * .82, 1.12], [l.x + ox * .78, l.y + oy * .78, 1.24], .05, .065, IRON); lights.push({ x: l.x + ox * .78, y: l.y + oy * .78, z: 1.32, r: l.r * 1.25, c: [1.5, .72, .26], fire: true }); }
  const mouths = layer === 'surf' ? buildWet(out, { G, map, solid: tileSolid, floors, wet: L.biome?.wet, rate: F.wet }) : [];
  return { verts: new Float32Array(out), lights, beams, shafts, water, fumes, mouths, faces };
}

// ---- things that move or change: doors, grates, plates, objects, items ----
export function door(out, r, axis, open) { // two leaves of planks; open 0..1 swings them back against the rock
  const n = axis === 'y' ? r.h : r.w, cx = r.x + r.w / 2, cy = r.y + r.h / 2, Y = axis === 'y', at = (s, d) => (Y ? [cx + d, cy + s] : [cx + s, cy + d]), leaf = n / 2;
  for (const q of [-1, 1]) {
    const [px, py] = at(q * (leaf + .02), 0); box(out, px, py, .82, .11, .11, .84, WOOD, 0, 2); const a = open * 1.75, dir = Math.cos(a), off = Math.sin(a), base = Y ? Math.atan2(-q * dir, off) : Math.atan2(off, -q * dir);
    const put1 = (along, z, hl, hz, mat, thick, grain, bump = 0) => { const X = q * (leaf - .06) - q * dir * along, D = off * along, [x, y] = at(X, D); box(out, x + Math.sin(base) * bump, y - Math.cos(base) * bump, z, hl, thick, hz, mat, base, grain); };
    for (let i = 0; i < 4; i++) { const w = (leaf - .08) / 4; put1(w * (i + .5), .76, w / 2 - .008, .74 - .02 * (i % 2), WOOD, .045, 2); }
    for (const z of [.3, 1.2]) put1((leaf - .08) / 2, z, (leaf - .08) / 2, .045, IRON, .06, 0);
    if (!open && q === 1) { put1(leaf - .06, .78, .1, .1, BRASS, .08, 0); }
  }
  const [bx, by] = at(0, 0); box(out, bx, by, 1.68, Y ? .13 : leaf + .16, Y ? leaf + .16 : .13, .1, WOOD, 0, Y ? 1 : 0);
}
export function grate(out, r, axis, open) { // iron bars that sink into the floor
  const n = axis === 'y' ? r.h : r.w, cx = r.x + r.w / 2, cy = r.y + r.h / 2, Y = axis === 'y', dz = -1.42 * open, at = s => (Y ? [cx, cy + s] : [cx + s, cy]);
  for (const q of [-1, 1]) { const [x, y] = at(q * (n / 2 + .02)); box(out, x, y, .78, .12, .12, .8, STONE, 0, 2); }
  for (let i = 0, m = n * 5; i < m; i++) { const [x, y] = at((i + .5) / m * n - n / 2); if (dz > -1.4) tube(out, [x, y, dz], [x, y, 1.42 + dz], .03, .03, RUST, { n: 5 }); tube(out, [x, y, 1.42 + dz], [x, y, 1.56 + dz], .035, .003, RUST, { n: 5, tip: [.6, .58, .55], cap: false }); }
  if (open < .95) for (const z of [.35, 1.1]) if (z + dz > 0) { const [x, y] = at(0); box(out, x, y, z + dz, Y ? .028 : n / 2, Y ? n / 2 : .028, .035, IRON); }
}
export function rubble(out, tiles, whole) { // a wall of loose stones. whole: 1 untouched, towards 0 as it is shoved
  for (const { x, y } of tiles) for (let i = 0; i < 27; i++) {
    const layer = Math.floor(i / 9), k = hash(x * 31 + i, y * 17, 5), gone = layer === 2 && k > whole || layer === 1 && k > whole * 2; if (gone) continue; const loose = (1 - whole) * .12;
    blob(out, x + 1 / 6 + (i % 3) / 3 + (hash(x, y, i) - .5) * (.12 + loose), y + 1 / 6 + Math.floor(i % 9 / 3) / 3 + (hash(x, y, i + 30) - .5) * (.12 + loose), .24 + layer * .44, .27 + .06 * hash(x, y, i + 60), STONE, { flat: .95, seed: i + x * 3 + y, n: 4, rough: .5 });
  }
}
export function cracked(out, tiles) { // one solid face of rock, split by a black crack from top to bottom
  for (const { x, y } of tiles) {
    for (const z of [.36, 1.08]) blob(out, x + .5, y + .5, z, .62, STONE, { flat: .72, seed: x * 5 + y + z * 3, n: 7, rough: .16 });
    for (const [a, b] of DIRS) { let p = null; for (let i = 0; i <= 6; i++) { const s = (hash(x * 7 + i, y * 5, a + b * 2 + 9) - .5) * .42, q = [x + .5 + a * .6 + (a ? 0 : s), y + .5 + b * .6 + (b ? 0 : s), .06 + i * .24]; if (p) tube(out, p, q, .035 + .02 * (i % 2), .03, CRACK, { n: 4, cap: false }); if (p && i % 2) tube(out, q, [q[0] + (a ? 0 : s * .8), q[1] + (b ? 0 : s * .8), q[2] + .2], .02, .004, CRACK, { n: 3, cap: false }); p = q; } }
  }
}
export function pierced(out, tiles) { // a wall with holes at the height of your chest
  for (const { x, y } of tiles) { blob(out, x + .5, y + .5, .26, .62, STONE, { flat: .5, seed: x + y * 3, n: 7, rough: .2 }); blob(out, x + .5, y + .5, 1.42, .6, STONE, { flat: .3, seed: x * 3 + y, n: 7, rough: .2 }); for (const [a, b] of [[.04, .04], [.96, .04], [.04, .96], [.96, .96], [.5, .5]]) tube(out, [x + a, y + b, .4], [x + a, y + b, 1.4], .1 + .05 * hash(x, y, a * 9 + b), .12, STONE, { n: 6, cap: false }); }
}
export function gap(out, x, y, along) { // two leaning slabs with a black slit between them. along: which way you go through, 'x' or 'y'
  for (const s of [-1, 1]) for (const z of [.4, 1.05]) blob(out, x + .5 + (along === 'x' ? 0 : s * .46), y + .5 + (along === 'x' ? s * .46 : 0), z, .34, STONE, { flat: 1.1, seed: x + y * 2 + s + z, n: 6, rough: .24, long: 1.35, rot: along === 'x' ? 0 : Math.PI / 2 });
}
export function planks(out, br, still) { // a footbridge: two beams, posts at the ends and boards across. still(x, y): is that tile up? Worn, it sags and gapes
  const X = br.along === 'x', at = (s, d) => (X ? [s, d] : [d, s]), S = br.tiles.map(q => (X ? q.x : q.y)), D = br.tiles.map(q => (X ? q.y : q.x)), s0 = Math.min(...S), s1 = Math.max(...S) + 1, d0 = Math.min(...D), d1 = Math.max(...D) + 1, up = (s, d) => still(...at(Math.floor(s), Math.floor(d))), sag = s => (br.worn ? -.1 : -.03) * Math.sin((s - s0) / (s1 - s0) * Math.PI);
  for (const d of [d0 + .14, d1 - .14]) {
    for (let s = s0; s < s1; s++) if (up(s, d)) tube(out, [...at(s, d), -.02 + sag(s)], [...at(s + 1, d), -.02 + sag(s + 1)], .05, .05, WOOD, { n: 5 });
    for (const s of [s0 - .06, s1 + .06]) tube(out, [...at(s, d), -.1], [...at(s, d), .5 + .1 * hash(s | 0, d | 0, 3)], .07, .055, WOOD, { n: 6 });
  }
  for (let i = 0, n = Math.round((s1 - s0) * 4.2); i < n; i++) for (let d = d0; d < d1; d++) {
    const s = s0 + (i + .5) / n * (s1 - s0), k = hash(i, d, 11), split = hash(i, 0, 5) > .55; if (!up(s, d) || k < (br.worn ? .3 : .07)) continue; // a missing board shows the water
    const tilt = (hash(i, split ? d : 0, 7) - .5) * (br.worn ? .32 : .1), [x, y] = at(s, d + .5), half = split ? .46 : .5; box(out, x, y, .045 + sag(s) + (br.worn ? .03 * (k - .5) : 0), X ? .1 : half, X ? half : .1, .022, WOOD, tilt, X ? 1 : 0);
  }
}
// Rails over one tile, joined to the ones next to it. sides: which ways they go on
function rails(out, x, y, sides, rnd, torn) {
  const cx = x + .5, cy = y + .5, [a, b] = sides.length > 1 ? sides : [sides[0] || [1, 0], (sides[0] || [1, 0]).map(q => -q)], end = sides.length < 2, k1 = end ? .42 : .5;
  const at = t => { const p = (1 - t) * (1 - t) * .5, q = t * t * k1; return [cx + a[0] * p + b[0] * q, cy + a[1] * p + b[1] * q]; }, way = t => Math.atan2(at(t + .01)[1] - at(t - .01)[1], at(t + .01)[0] - at(t - .01)[0]);
  const side = (t, d) => { const [px, py] = at(t), w = way(t); return [px - Math.sin(w) * d, py + Math.cos(w) * d]; }, n = a[0] === -b[0] && a[1] === -b[1] ? 1 : 6;
  for (const t of [.17, .5, .83]) { const [px, py] = at(t); box(out, px, py, .025, .07, .43, .03, WOOD, way(t) + (rnd(x, y, t * 90 | 0) - .5) * .14, 1); }
  for (const d of [-.29, .29]) for (let i = 0; i < n; i++) tube(out, [...side(i / n, d), .085], [...side((i + 1) / n, d), .085], .032, .032, RAIL, { n: 6, cap: i === 0 || i === n - 1 });
  if (end && torn) { const w = way(1), dx = Math.cos(w), dy = Math.sin(w); for (const d of [-.29, .29]) { const [qx, qy] = side(1, d), k = rnd(x, y, d > 0 ? 71 : 72); tube(out, [qx, qy, .085], [qx + dx * .28 - dy * .14 * (k - .3), qy + dy * .28 + dx * .14 * (k - .3), .2 + .4 * k], .032, .02, RAIL, { n: 6 }); } return; } // torn off, and bent up
  if (end) { const w = way(1), [px, py] = at(1); for (const d of [-.29, .29]) { const [qx, qy] = side(1, d); box(out, qx, qy, .16, .05, .05, .17, WOOD, w, 2); } box(out, px, py, .3, .05, .4, .06, WOOD, w, 1); } // a stop, so you can see where it ends
}
export function prop(out, x, y, down) { // a standing beam: one leaning post with a wedge on top, or what is left of it
  const cx = x + .5, cy = y + .5, a = hash(x, y, 7) * TAU, c = Math.cos(a), s = Math.sin(a);
  if (!down) { box(out, cx, cy, .04, .2, .2, .04, WOOD, a, 0); tube(out, [cx - c * .05, cy - s * .05, 0], [cx + c * .07, cy + s * .07, 1.62], .085, .075, WOOD, { n: 7 }); box(out, cx + c * .07, cy + s * .07, 1.68, .34, .1, .06, WOOD, a + .25, 0); for (let i = 0; i < 3; i++) blob(out, cx + .28 * Math.cos(a + i * 2.1), cy + .28 * Math.sin(a + i * 2.1), .03, .07, STONE, { flat: .6, seed: i + x, n: 3 }); return; }
  tube(out, [cx - c * .15, cy - s * .15, .08], [cx + c * .62, cy + s * .62, .1], .085, .075, WOOD, { n: 7 }); tube(out, [cx - c * .3 + s * .2, cy - s * .3 - c * .2, .05], [cx + s * .34, cy - c * .34, .07], .07, .01, WOOD, { n: 5 }); box(out, cx + c * .4 - s * .25, cy + s * .4 + c * .25, .06, .3, .09, .05, WOOD, a + 1.1, 0); for (let i = 0; i < 6; i++) blob(out, cx + (hash(x, i, 3) - .5) * .9, cy + (hash(y, i, 4) - .5) * .9, .03, .04 + .06 * hash(x, y, i), STONE, { flat: .6, seed: i + x, n: 3 });
}
function shore(out, x, y, open, rnd) { // rock that somebody propped up long ago: posts, a stub of ceiling beam and a brace here, a fall of rubble there. Only on walls up the screen, where it hides nothing
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    if (!open(dx, dy)) continue; const k = rnd(x, y, dx + 3), cx = x + .5 + dx * .52, cy = y + .5 + dy * .52, rot = dx ? 0 : Math.PI / 2, at = (o, a) => [cx + dx * o - dy * a, cy + dy * o + dx * a];
    if (k < .24) { const len = .34 + .5 * rnd(x, y, 5), tip = 1.5 - .12 * rnd(x, y, 6); tube(out, [...at(.06, 0), 0], [...at(.04, 0), 1.62], .085, .075, WOOD, { n: 7 }); tube(out, [...at(-.1, 0), 1.6], [...at(len, 0), tip], .08, .07, WOOD, { n: 7 }); tube(out, [...at(.07, 0), 1.08], [...at(len * .62, 0), 1.5], .045, .04, WOOD, { n: 5 }); if (rnd(x, y, 8) > .5) box(out, ...at(.05, .28), .95, .03, .3, .07, WOOD, rot + .12, 1); }
    else if (k > .84) for (let i = 0; i < 8; i++) { const [px, py] = at(.02 + .3 * rnd(x, y, i + 10) ** 2, (rnd(x, y, i + 20) - .5) * .95); blob(out, px, py, .06, .08 + .13 * rnd(x, y, i + 30), STONE, { flat: .8, seed: i + x, n: 4, rough: .5 }); }
  }
}
function foul(out, x, y, rnd) { // cracks in the floor with yellow crusts, where the bad air seeps out
  for (let i = 0; i < 3; i++) { let px = x + .15 + .7 * rnd(x, y, i), py = y + .15 + .7 * rnd(x, y, i + 9), a = rnd(x, y, i + 18) * TAU; for (let j = 0; j < 3; j++) { const l = .13 + .1 * rnd(x, y, i * 3 + j + 27), qx = px + Math.cos(a) * l, qy = py + Math.sin(a) * l; tube(out, [px, py, .012], [qx, qy, .012], .02, .014, paint([.03, .03, .015], .1), { n: 4, cap: false }); px = qx; py = qy; a += (rnd(x, y, i * 3 + j + 40) - .5) * 1.6; } }
  for (let i = 0; i < 9; i++) blob(out, x + rnd(x, y, i + 50), y + rnd(x, y, i + 60), .01, .03 + .05 * rnd(x, y, i + 70), paint(i % 3 ? [.62, .56, .12] : [.78, .74, .3], .3), { flat: .5, seed: i + x, n: 3, rough: .6 });
}
export function cart(out, x, y, rot) { // an iron tub on four wheels, open at the top
  const c = Math.cos(rot), s = Math.sin(rot), at = (a, b, z) => [x + a * c - b * s, y + a * s + b * c, z], part = (a, b, z, hx, hy, hz, m) => { const p = at(a, b, z); box(out, p[0], p[1], z, hx, hy, hz, m, rot, 0); };
  part(0, 0, .26, .4, .3, .035, WOOD); part(0, 0, .36, .38, .33, .03, TUB); for (const q of [-1, 1]) { part(0, q * .36, .56, .42, .03, .22, TUB); part(q * .42, 0, .56, .03, .38, .22, TUB); part(0, q * .38, .79, .46, .035, .025, IRON); part(q * .44, 0, .79, .035, .4, .025, IRON); part(q * .22, .395, .56, .025, .012, .22, IRON); part(q * .22, -.395, .56, .025, .012, .22, IRON); part(q * .5, 0, .28, .06, .05, .04, IRON); }
  for (const q of [-1, 1]) for (const w of [-1, 1]) tube(out, at(q * .25, w * .25, .2), at(q * .25, w * .33, .2), .12, .12, IRON, { n: 10 });
}
export function device(out, x, y, use, on, turn, color) { // levers, locks, winches and valves, each on its own post, in the metal of the biome. on: 0..1
  box(out, x, y, .05, .26, .26, .05, STONE); const metal = paint(color, 1.1); box(out, x, y, .115, .2, .2, .02, metal); const lit = paint([.95, .72, .3], 2);
  if (use === 'lever') { box(out, x, y, .36, .14, .2, .28, metal); const a = .75 - 1.5 * on, tx = x + Math.sin(a) * .42 * Q2, ty = y - Math.sin(a) * .42 * Q2, tz = .6 + Math.cos(a) * .5; tube(out, [x, y, .58], [tx, ty, tz], .035, .03, RUST); blob(out, tx, ty, tz + .03, .08, on ? lit : paint([.55, .12, .08], .6), { n: 5, rough: .05 }); }
  else if (use === 'lock') { box(out, x, y, .5, .2, .2, .42, WOOD, 0, 2); box(out, x, y, .72, .22, .22, .17, on ? lit : metal); for (const [dx, dy] of [[1, 0], [0, 1]]) box(out, x + dx * .225, y + dy * .225, .71, dx ? .01 : .03, dy ? .01 : .03, .07, paint([.05, .04, .03], .1)); }
  else if (use === 'socket') { tube(out, [x, y, 0], [x, y, .8], .26, .2, STONE, { n: 8 }); tube(out, [x, y, .8], [x, y, .88], .27, .27, metal, { n: 12 }); if (on) { tube(out, [x, y, .88], [x, y, .97], .2, .18, paint([.5, .47, .4], .7), { n: 12 }); glyph(out, 1, (u, v) => [x + u * .13, y + v * .13, .98], .016, lit); } else tube(out, [x, y, .87], [x, y, .885], .19, .19, CRACK, { n: 12 }); }
  else if (use === 'rune') { box(out, x, y, .5, .24, .24, .5, STONE, 0, 2); box(out, x, y, 1.02, .27, .27, .05, metal); for (const side of [0, 1]) glyph(out, turn, (u, v) => (side ? [x + u * .16, y + .25, .6 - v * .2] : [x + .25, y - u * .16, .6 - v * .2]), .022, on ? lit : paint([.62, .78, .86], 1.6)); }
  else if (use === 'sluice') { // a wheel as big as your arms, on a pipe that goes down into the rock
    tube(out, [x - .3, y + .3, .06], [x - .3, y + .3, .62], .1, .1, IRON, { n: 9 }); tube(out, [x - .3, y + .3, .62], [x + .3, y - .3, .62], .12, .12, IRON, { n: 9 }); tube(out, [x + .3, y - .3, .62], [x + .3, y - .3, .02], .1, .1, IRON, { n: 9 }); for (const s of [-.3, 0, .3]) tube(out, [x + s - .03, y - s + .03, .62], [x + s + .03, y - s - .03, .62], .16, .16, RUST, { n: 9 });
    const cx = x + .24, cy = y + .24, h = .8, R = .46, at = (a, k = R) => [cx + Math.cos(a) * k * Q2, cy - Math.cos(a) * k * Q2, h + Math.sin(a) * k]; tube(out, [x, y, .62], [cx + .05, cy + .05, h], .06, .05, IRON); for (let i = 0; i < 14; i++) tube(out, at(i / 14 * TAU + turn), at((i + 1) / 14 * TAU + turn), .042, .042, on ? lit : metal, { n: 6, cap: false });
    for (let i = 0; i < 6; i++) { tube(out, [cx, cy, h], at(i / 6 * TAU + turn), .026, .026, metal, { n: 5, cap: false }); blob(out, ...at(i / 6 * TAU + turn, R + .05), .055, i ? metal : lit, { n: 4, rough: .05 }); }
  }
  else if (use === 'seal') { tube(out, [x, y, 0], [x, y, .62], .3, .24, STONE, { n: 8 }); tube(out, [x, y, .62], [x, y, on ? .66 : .74], .2, .18, on ? lit : metal, { n: 12 }); }
  else { const h = use === 'winch' ? .72 : .85, r = use === 'winch' ? .3 : .24, mat = metal; if (use === 'winch') { box(out, x - .22, y + .22, .4, .06, .06, .4, WOOD, 0, 2); box(out, x + .22, y - .22, .4, .06, .06, .4, WOOD, 0, 2); tube(out, [x - .26, y + .26, h], [x + .26, y - .26, h], .13, .13, WOOD, { n: 10 }); } else tube(out, [x, y, .05], [x, y, h], .09, .07, IRON, { n: 8 });
    const cx = x + .2, cy = y + .2, at = a => [cx + Math.cos(a) * r * Q2, cy - Math.cos(a) * r * Q2, h + Math.sin(a) * r]; tube(out, [x, y, h], [cx, cy, h], .04, .04, IRON); for (let i = 0; i < 10; i++) tube(out, at(i / 10 * TAU + turn), at((i + 1) / 10 * TAU + turn), .028, .028, on ? lit : mat, { n: 5, cap: false }); for (let i = 0; i < 4; i++) tube(out, [cx, cy, h], at(i / 4 * TAU + turn), .02, .02, mat, { n: 4, cap: false }); }
}
const RUNES = [[[[0, -1], [0, 1]], [[0, -.2], [-.9, -.8], [-.8, .3], [0, .1]], [[0, -.2], [.9, -.8], [.8, .3], [0, .1]]], [[[-1, 0], [0, -.7], [1, 0], [0, .7], [-1, 0]], [[0, -.25], [0, .25]]], [[[-1, -.4], [-.5, -.8], [0, -.4], [.5, -.8], [1, -.4]], [[-1, .4], [-.5, 0], [0, .4], [.5, 0], [1, .4]]], [[[0, 1], [0, -1]], [[0, .3], [.7, -.3]], [[0, -.1], [-.7, -.7]], [[0, .8], [-.6, .3]]]]; // moth, eye, tide, thorn: `runes` in text.json
const skull = (out, px, py, z, a) => { blob(out, px, py, z, .1, BONE, { flat: .85, n: 6, rough: .08 }); for (const q of [-1, 1]) blob(out, px + Math.cos(a) * .08 - Math.sin(a) * .04 * q, py + Math.sin(a) * .08 + Math.cos(a) * .04 * q, z + .01, .028, paint([.02, .01, .01]), { n: 4 }); };
export function trapSpikes(out, x, y, k) { for (let i = 0; i < 9; i++) { const px = x + .25 + .25 * (i % 3), py = y + .25 + .25 * Math.floor(i / 3); tube(out, [px, py, 0], [px, py, .55 * k], .05, .004, IRON, { n: 5, tip: [.75, .72, .68], cap: false }); } }
export function glyph(out, n, at, r, mat) { for (const line of RUNES[n % RUNES.length]) for (let i = 1; i < line.length; i++) tube(out, at(...line[i - 1]), at(...line[i]), r, r, mat, { n: 4, cap: false }); } // at(u, v): where -1..1 lands on the face
export function sign(out, x, y, n, nth) { // a flat stone on the floor with a rune cut into it, and as many notches as its place in the row
  const c = .5 * Q2, at = (u, v) => [x + (u + v) * c * .55, y + (-u + v) * c * .55, .115]; blob(out, x, y, .02, .44, STONE, { flat: .22, seed: x + y, n: 7, rough: .12 }); box(out, x, y, .07, .3, .3, .035, STONE, Math.PI / 4); const cut = paint([.62, .78, .86], 1.6);
  glyph(out, n, (u, v) => at(u * .62, v * .62 - .18), .016, cut); for (let i = 0; i <= nth; i++) tube(out, at((i - nth / 2) * .32, .62), at((i - nth / 2) * .32, .86), .018, .018, cut, { n: 4, cap: false });
}
export function slab(out, r, axis, open) { // a stone door in one piece, which sinks into the floor
  const n = axis === 'y' ? r.h : r.w, cx = r.x + r.w / 2, cy = r.y + r.h / 2, Y = axis === 'y', dz = -1.62 * open; for (const q of [-1, 1]) { const s = q * (n / 2 + .02); box(out, cx + (Y ? 0 : s), cy + (Y ? s : 0), .84, .15, .15, .86, STONE, 0, 2); }
  if (open > .98) return; box(out, cx, cy, .78 + dz, Y ? .16 : n / 2, Y ? n / 2 : .16, .78, STONE); const ring = (R, z0) => { for (const side of [-1, 1]) for (let i = 0; i < 14; i++) { const p = t => { const a = t / 14 * TAU, s = Math.cos(a) * R, z = z0 + Math.sin(a) * R + dz; return Y ? [cx + side * .165, cy + s, z] : [cx + s, cy + side * .165, z]; }; tube(out, p(i), p(i + 1), .02, .02, BRASS, { n: 4, cap: false }); } }; ring(.5, .82); ring(.3, .82);
}
// A way out or in, against the rock at the end of (dx, dy). wide, deep: the floor it stands on. lit: daylight comes through it
export function way(out, look, mx, my, dx, dy, wide, deep, lit) {
  const at = (f, s) => [mx + dx * f + (dx ? 0 : s), my + dy * f + (dx ? s : 0)], slabAt = (f, s, z, hf, hs, hz, mat, rot = 0, g = 0) => { const [x, y] = at(f, s); box(out, x, y, z, dx ? hf : hs, dx ? hs : hf, hz, mat, rot, g); }, hw = wide === 1 ? .62 : wide / 2, end = deep / 2, sky = lit ? paint([.75, .9, 1], 2.6) : paint([.02, .02, .025], .1), wob = i => hash(mx * 3 | 0, my * 3 | 0, i) - .5, rock = (f, s, z, r, o = {}) => { const [x, y] = at(f, s); blob(out, x, y, z, r, STONE, { flat: .8, n: 6, rough: .3, seed: f * 7 + s * 3 + z, ...o }); };
  if (look === 'steps') for (let i = 0; i < 7; i++) { const h = .085 * (i + 1); slabAt(-end + .16 + i * .27, 0, h, .16, hw, h, STONE, wob(i) * .03, dx ? 1 : 0); }
  else if (look === 'spiral') { const [px, py] = at(end - .55, 0); tube(out, [px, py, 0], [px, py, 2.1], .13, .1, STONE, { n: 8 }); for (let i = 0; i < 12; i++) { const a = Math.atan2(-dy, -dx) + i * .52, h = .1 + i * .15; box(out, px + Math.cos(a) * .42, py + Math.sin(a) * .42, h, .4, .17, .06, STONE, a, 0); if (i < 5) box(out, px + Math.cos(a) * .42, py + Math.sin(a) * .42, h / 2, .32, .12, h / 2, STONE, a, 0); } }
  else if (look === 'hole') { slabAt(end + .02, 0, .82, .05, .52, .5, sky); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; rock(end - .02, Math.cos(a) * .68, .82 + Math.sin(a) * .64, .26); } for (let i = 0; i < 6; i++) rock(end - .3 - .22 * (i % 3), wob(i) * 1.3, .08, .16 + .08 * (i % 2)); }
  else if (look === 'path') { slabAt(end + .02, 0, .85, .05, hw * .8, .85, sky); for (const q of [-1, 1]) { for (const z of [.3, .8, 1.3]) rock(end - .1, q * (hw * .8 + .16), z, .32); } for (let i = -2; i <= 2; i++) rock(end - .08, i * hw * .42, 1.78 - .05 * i * i, .32); for (let i = 0; i < 5; i++) rock(-end + .2 + i * deep / 5, wob(i) * .7, .015, .24, { flat: .2, rough: .15 }); }
  else if (look === 'slope') { for (let i = 0; i < 6; i++) for (const s of [-1, 0, 1]) rock(-end + .25 + i * (deep + .5) / 6, s * hw * .62 + wob(i * 3 + s) * .2, .02 + i * .2, .36 + .03 * i, { flat: .6 }); slabAt(end + .08, 0, 1.42, .05, .45, .3, sky); }
  else { for (const q of [-1, 1]) { const [a, b] = at(end - .42, q * .27), [c, d] = at(end - .12, q * .27); tube(out, [a, b, 0], [c, d, 2.5], .05, .045, WOOD, { n: 6 }); } for (let i = 0; i < 9; i++) { const k = (i + .6) / 9.4, f = end - .42 + .3 * k; tube(out, [...at(f, -.33), 2.5 * k], [...at(f, .33), 2.5 * k], .032, .032, WOOD, { n: 5 }); } }
}
export function crankLamp(out, x, y, lit, turn) { // a lamp on an iron post, with a handle at the side
  tube(out, [x, y, 0], [x, y, .1], .3, .26, IRON, { n: 10 }); tube(out, [x, y, .1], [x, y, 1.15], .055, .045, IRON); box(out, x, y, .62, .13, .13, .15, RUST);
  const a = turn * TAU, hx = x + .2, hy = y + .2, px = Math.cos(a) * .17, pz = .62 + Math.sin(a) * .17; tube(out, [x, y, .62], [hx, hy, .62], .025, .025, BRASS); tube(out, [hx, hy, .62], [hx + px * Q2, hy - px * Q2, pz], .022, .022, BRASS); tube(out, [hx + px * Q2, hy - px * Q2, pz], [hx + px * Q2 + .1, hy - px * Q2 + .1, pz], .032, .032, WOOD);
  tube(out, [x, y, 1.15], [x, y, 1.45], .17, .17, paint(lit ? [1, .86, .55] : [.36, .33, .27], lit ? 3 : 1.6), { n: 10 }); tube(out, [x, y, 1.45], [x, y, 1.62], .23, .05, IRON, { n: 10 }); for (let i = 0; i < 4; i++) { const k = i * TAU / 4 + .4; tube(out, [x + Math.cos(k) * .19, y + Math.sin(k) * .19, 1.13], [x + Math.cos(k) * .19, y + Math.sin(k) * .19, 1.47], .015, .015, IRON, { n: 4, cap: false }); }
}
export function plate(out, x, y, down, lit, color) { box(out, x, y, .02, .44, .44, .03, paint([.13, .12, .11], .2)); box(out, x, y, .075 - .055 * down, .36, .36, .03, STONE); for (const q of [-1, 1]) for (const v of [0, 1]) box(out, x + (v ? 0 : q * .33), y + (v ? q * .33 : 0), .1 - .055 * down, v ? .36 : .03, v ? .03 : .36, .014, lit ? paint([.35, .62, .36], .6) : paint(color, 1.1)); }
export function thing(out, o, turn) { // boulder, crate or log
  const { id, w, h } = o.def;
  if (o.def.wood) return FO.log(out, o); if (GM.thing(out, o)) return;
  if (id === 'cart') cart(out, o.x, o.y, turn);
  else if (id === 'boulder') blob(out, o.x, o.y, w * .46, w * .49, STONE, { rough: .26, n: 11, seed: 4.2, turn });
  else if (id === 'log') { const v = h > w, l = Math.max(w, h) / 2, r = Math.min(w, h) * .44, e = v ? [0, 1] : [1, 0]; tube(out, [o.x - e[0] * l, o.y - e[1] * l, r], [o.x + e[0] * l, o.y + e[1] * l, r], r * 1.04, r * .94, WOOD, { n: 12 }); for (const [k, s] of [[-.4, 1], [.35, -1]]) tube(out, [o.x + e[0] * l * k, o.y + e[1] * l * k, r * 1.6], [o.x + e[0] * l * (k + .2) + e[1] * .16 * s, o.y + e[1] * l * (k + .2) + e[0] * .16 * s, r * 2.7], .05, .02, WOOD, { n: 5 }); }
  else { box(out, o.x, o.y, .42, w / 2, h / 2, .42, WOOD, 0, h > w ? 1 : 0); for (const q of [-1, 1]) box(out, o.x + q * (w / 2 - .07), o.y, .44, .075, h / 2 + .025, .435, WOOD, 0, 1); }
}
const ITEMS = { // drawn a little larger than life, so they can be found by torchlight
  battery(o, x, y, z, a) { const c = Math.cos(a) * .15, s = Math.sin(a) * .15, g = paint([.12, .42, .2], 1.1), k = paint([.07, .07, .08], .9); tube(o, [x - c, y - s, z + .1], [x + c * .3, y + s * .3, z + .1], .1, .1, k, { n: 10 }); tube(o, [x + c * .3, y + s * .3, z + .1], [x + c, y + s, z + .1], .1, .1, g, { n: 10 }); tube(o, [x + c, y + s, z + .1], [x + c * 1.3, y + s * 1.3, z + .1], .035, .035, IRON); },
  diary(o, x, y, z, a) { box(o, x, y, z + .035, .17, .22, .03, paint([.3, .16, .09], .25), a); box(o, x, y, z + .075, .155, .205, .018, PAPER, a); },
  slip(o, x, y, z, a) { box(o, x, y, z + .02, .13, .17, .012, paint([.62, .47, .2], .9), a); box(o, x + .07, y + .05, z + .035, .06, .08, .012, paint([.55, .4, .16], .9), a + .7); }, // yellowed parchment, folded once
  stone(o, x, y, z) { blob(o, x, y, z + .08, .13, STONE, { flat: .75, seed: 2, n: 5 }); },
  flare(o, x, y, z, a) { const c = Math.cos(a), s = Math.sin(a); tube(o, [x - c * .22, y - s * .22, z + .05], [x + c * .14, y + s * .14, z + .05], .048, .048, paint([.68, .14, .1], .5)); tube(o, [x + c * .14, y + s * .14, z + .05], [x + c * .22, y + s * .22, z + .05], .052, .04, paint([.85, .68, .34], .4)); },
  bait(o, x, y, z, a) { const c = Math.cos(a), s = Math.sin(a); blob(o, x, y, z + .08, .14, FLESH, { flat: .7, seed: 7, n: 6, rough: .3 }); tube(o, [x, y, z + .09], [x + c * .3, y + s * .3, z + .1], .032, .028, BONE); blob(o, x + c * .31, y + s * .31, z + .1, .05, BONE, { n: 4 }); },
  tonic(o, x, y, z) { const g = paint([.3, .58, .42], 2.2); tube(o, [x, y, z], [x, y, z + .2], .1, .1, g, { n: 10 }); tube(o, [x, y, z + .2], [x, y, z + .27], .1, .035, g, { n: 10 }); tube(o, [x, y, z + .27], [x, y, z + .36], .035, .035, g); tube(o, [x, y, z + .35], [x, y, z + .41], .04, .036, paint([.45, .32, .19])); },
  airsack(o, x, y, z, a) { blob(o, x, y, z + .13, .16, paint([.5, .66, .7], 1.3), { flat: .85, seed: 3, n: 7, rough: .12 }); tube(o, [x, y, z + .24], [x + Math.cos(a) * .08, y + Math.sin(a) * .08, z + .36], .04, .032, paint([.28, .22, .16], .4)); },
  bandage(o, x, y, z, a) { const c = Math.cos(a) * .1, s = Math.sin(a) * .1; tube(o, [x - c, y - s, z + .1], [x + c, y + s, z + .1], .1, .1, paint([.82, .77, .67]), { n: 12 }); tube(o, [x - c * .3, y - s * .3, z + .1], [x + c * .3, y + s * .3, z + .1], .104, .104, paint([.62, .1, .09]), { n: 12, cap: false }); },
  sigil(o, x, y, z, a) { tube(o, [x, y, z + .01], [x, y, z + .09], .2, .18, paint([.5, .47, .4], .7), { n: 12 }); glyph(o, 1, (u, v) => [x + u * .13, y + v * .13, z + .1], .014, BRASS); },
  key(o, x, y, z, a) { const c = Math.cos(a), s = Math.sin(a), n = 10; for (let i = 0; i < n; i++) { const p = i / n * TAU, q = (i + 1) / n * TAU, f = t => [x - c * .16 + Math.cos(t) * .09, y - s * .16 + Math.sin(t) * .09, z + .05]; tube(o, f(p), f(q), .024, .024, BRASS, { n: 5, cap: false }); } tube(o, [x - c * .07, y - s * .07, z + .05], [x + c * .26, y + s * .26, z + .05], .024, .024, BRASS, { n: 6 }); for (const k of [.17, .24]) box(o, x + c * k - s * .05, y + s * k + c * .05, z + .05, .016, .05, .016, BRASS, a); },
  chunk(o, x, y, z) { blob(o, x, y, z + .07, .13, FLESH, { flat: .6, seed: 9, n: 6, rough: .5 }); }
};
// What the Weaver spits: web, or glue when Arachnophobia is on (`glue`)
const SILK = paint([.78, .78, .74], .5), GLUE = paint([.86, .56, .14], 2);
export const gob = (out, x, y, z, glue, t) => { blob(out, x, y, z, .17, glue ? GLUE : SILK, { seed: 3 + Math.floor(t * 12) % 5, n: 6, rough: .7 }); };
const NEEDLE = paint([.95, .86, .62], 2.4);
export const needle = (out, x, y, z, a) => { const c = Math.cos(a) * .26, s = Math.sin(a) * .26; tube(out, [x - c, y - s, z], [x + c, y + s, z], .034, .006, NEEDLE); }; // thicker than life, so it can be seen coming on a phone
export function wrapped(out, x, y, glue, t) { // stuck to someone: strands round the body, or glue round the legs
  if (glue) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, h = .1 + .5 * hash(i, 3); blob(out, x + Math.cos(a) * .2, y + Math.sin(a) * .2, h * .6, .1 + .05 * hash(i, 5), GLUE, { seed: i, n: 4, flat: 1.4 }); } return; }
  for (let k = 0; k < 6; k++) { const z = .2 + k * .19, r = .25 + .03 * Math.sin(k * 2.3), tilt = .13 * Math.sin(k * 1.9 + 1), at = i => { const a = i / 9 * TAU + k; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + tilt * Math.cos(a) + .012 * Math.sin(t * 9 + i)]; }; for (let i = 0; i < 9; i++) tube(out, at(i), at(i + 1), .02, .02, SILK, { n: 4, cap: false }); }
}
export const ITEM_IDS = Object.keys(ITEMS);
export const item = (out, id, x, y, z = 0, a = hash(x * 7 | 0, y * 5 | 0) * 6) => (ITEMS[id] || ITEMS.stone)(out, x, y, z, a);
