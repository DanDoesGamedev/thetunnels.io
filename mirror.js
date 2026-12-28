// Light off mirror crystal. The rules (sim.js) and both views (iso.js, render.js) read the same answer, so what you see lit is lit.
// A flat face throws a beam back like a mirror. Crystal that fills the corner of a bend is cut slantwise, and turns it round the corner.
// The light that leaves a crystal seems to come from a copy of the torch behind the glass. That copy is what bounce() returns:
//   { x, y, ang, half, side, near, far, glint }   ray i leaves (x, y) and is light from near[i] to far[i] tiles away. glint: where the crystal shines
export const RAYS = 128, STEP = .08;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// The crystals of a map: { x, y (centre), cut }. cut [sx, sy]: open on just those two sides, so it is sliced across and faces between them
export function findCrystals(map, isCrystal, isSolid, carryOf = () => undefined) { // carryOf: how far light goes on from it, if that is not the usual
  const out = [], shut = (x, y) => isSolid(map[y]?.[x]);
  map.forEach((r, y) => r.forEach((c, x) => { if (!isCrystal(c)) return; const l = shut(x - 1, y), g = shut(x + 1, y), u = shut(x, y - 1), d = shut(x, y + 1); out.push({ x: x + .5, y: y + .5, cut: l !== g && u !== d ? [l ? 1 : -1, u ? 1 : -1] : null, carry: carryOf(c) }); }));
  return out;
}
export const inGlass = (q, x, y) => !q.cut || (x - q.x) * q.cut[0] + (y - q.y) * q.cut[1] <= 0; // the half that is stone, for a tile that is cut

// The face a ray meets between two points close together, the first in the open and the second in the crystal q:
// { t (how far along, 0 to 1), nx, ny, c } where the face is the line nx * x + ny * y = c. null: it slipped in past plain rock
function faceHit(q, x0, y0, x1, y1, opaque, crystalAt) {
  if (q.cut) { const [nx, ny] = q.cut.map(k => k * Math.SQRT1_2), c = nx * q.x + ny * q.y, a = nx * x0 + ny * y0 - c, b = nx * x1 + ny * y1 - c; return a <= 0 ? null : { t: Math.min(1, a / (a - b)), nx, ny, c }; }
  const X = Math.floor(x0) !== Math.floor(x1), Y = Math.floor(y0) !== Math.floor(y1), cx = q.x + (x0 < q.x ? -.5 : .5), cy = q.y + (y0 < q.y ? -.5 : .5), tx = X ? (cx - x0) / (x1 - x0) : 2, ty = Y ? (cy - y0) / (y1 - y0) : 2;
  const across = { t: tx, nx: Math.sign(x0 - q.x), ny: 0, c: Math.sign(x0 - q.x) * cx }, down = { t: ty, nx: 0, ny: Math.sign(y0 - q.y), c: Math.sign(y0 - q.y) * cy };
  if (!(X && Y)) return X ? across : Y ? down : null;
  const [first, last] = tx < ty ? [across, down] : [down, across], t = (first.t + last.t) / 2; // over the corner of a tile: what is in between?
  const mx = x0 + (x1 - x0) * t, my = y0 + (y1 - y0) * t; return !opaque(mx, my) ? last : crystalAt(mx, my) ? first : null; // the seam between two crystals is still glass
}

// src: { x, y, ang, half, reach }. carry: how far light goes on from a crystal. bounces: how many crystals it may meet, one after another
export function bounce({ x, y, ang, half, reach }, { opaque, crystalAt }, { carry, bounces }) {
  const found = new Map();
  for (let i = 0; i < RAYS; i++) {
    const a = ang + (i / (RAYS - 1) * 2 - 1) * half; let px = x, py = y, ux = Math.cos(a), uy = Math.sin(a), d = 0, end = reach, id = '', beam = null, at = { x, y, ang, side: 1 };
    for (let n = 0; ;) {
      const qx = px + ux * STEP, qy = py + uy * STEP; if (d >= end) break;
      if (!opaque(qx, qy)) { px = qx; py = qy; d += STEP; continue; }
      const q = n < bounces && crystalAt(qx, qy), f = q && faceHit(q, px, py, qx, qy, opaque, crystalAt); if (!f) break;
      px += ux * STEP * f.t; py += uy * STEP * f.t; d += STEP * f.t; if (beam) beam.far[i] = d;
      const k = 2 * (ux * f.nx + uy * f.ny), m = 2 * (at.x * f.nx + at.y * f.ny - f.c), line = Math.atan2(f.nx, -f.ny); ux -= k * f.nx; uy -= k * f.ny;
      at = { x: at.x - m * f.nx, y: at.y - m * f.ny, ang: wrap(2 * line - at.ang), side: -at.side }; id += `${f.nx.toFixed(1)},${f.ny.toFixed(1)},${f.c.toFixed(2)};`; n++;
      beam = found.get(id); if (!beam) found.set(id, beam = { ...at, half, carry: q.carry ?? carry, near: new Float32Array(RAYS), far: new Float32Array(RAYS), sum: [0, 0, 0], n: [f.nx, f.ny], out: q.cut ? 1 : .4 }); // out: far enough from the glass to stand there
      beam.near[i] = d; end = d + (q.carry ?? carry); beam.sum[0] += px; beam.sum[1] += py; beam.sum[2]++; px += f.nx * 1e-4; py += f.ny * 1e-4; // a hair off the glass, or it would meet it again
    }
    if (beam) beam.far[i] = Math.min(d, end);
  }
  return [...found.values()].map(({ sum: [a, b, n], n: [nx, ny], out, ...q }) => ({ ...q, rays: n, glint: { x: a / n + nx * out, y: b / n + ny * out } })).sort((a, b) => b.rays - a.rays);
}
export function litBy(b, x, y) { // is this point in the thrown light?
  const a = wrap(Math.atan2(y - b.y, x - b.x) - b.ang) * b.side; if (Math.abs(a) > b.half) return false;
  const i = Math.round((a / b.half * .5 + .5) * (RAYS - 1)), d = Math.hypot(x - b.x, y - b.y); return d > b.near[i] && d < b.far[i];
}
export const rayOf = (b, i) => b.ang + b.side * (i / (RAYS - 1) * 2 - 1) * b.half; // the way ray i goes
