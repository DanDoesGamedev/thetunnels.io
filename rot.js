// Barnacle rot: a crust that creeps over the floor from its starter patches (`%` on a map). No drawing or DOM.
// One simple rule each way: it grows on its own, faster while it is small, and faster still under someone who bleeds;
// a bright flame (anything in `flares` at least `brightAt` wide) burns the whole patch back to where it started.
// Numbers: tunables.json `rot`. What it does to you is in sim.js (search for "rot").
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => y * 4096 + x;

// cells: tile -> { x, y, d: steps from the seed, i: which patch }. v goes up whenever the shape changes
export const newRot = () => ({ cells: new Map(), patches: [], v: 0 });
export const rotAt = (rot, x, y) => rot?.cells.get(key(Math.floor(x), Math.floor(y)));

export function plant(rot, x, y, open) { // a starter patch: the seed and the open tiles round it
  const i = rot.patches.length; rot.patches.push({ x, y, acc: 0, burning: false, rest: 0 });
  for (const [a, b] of [[0, 0], ...SIDES]) if (open(x + a, y + b) && !rot.cells.has(key(x + a, y + b))) rot.cells.set(key(x + a, y + b), { x: x + a, y: y + b, d: a || b ? 1 : 0, i });
  rot.v++;
}

const mine = (rot, i) => [...rot.cells.values()].filter(q => q.i === i);
export function rate(R, n, bled) { return Math.min(R.most, R.rate / (1 + n / R.half) * (bled ? R.bleedMult : 1)); } // tiles a second for a patch of n tiles

function creep(rot, i, R, open, rng) { // one more tile. It likes thin ends, so it reaches out in tendrils
  const edge = new Map(); let sum = 0;
  for (const q of mine(rot, i)) if (q.d < R.reach) for (const [a, b] of SIDES) {
    const x = q.x + a, y = q.y + b, k = key(x, y); if (rot.cells.has(k) || !open(x, y)) continue;
    const e = edge.get(k); if (e) { e.n++; e.d = Math.min(e.d, q.d + 1); } else edge.set(k, { x, y, d: q.d + 1, n: 1, i });
  }
  for (const e of edge.values()) sum += 1 / (e.n * e.n);
  let at = rng() * sum; for (const [k, e] of edge) if ((at -= 1 / (e.n * e.n)) <= 0) { rot.cells.set(k, { x: e.x, y: e.y, d: e.d, i }); rot.v++; return true; }
  return false;
}

// bled: which patches a bleeding player stands on. Returns the patches that have just caught fire
export function stepRot(rot, dt, { R, open, rng, flares, bled }) {
  const lit = [];
  rot.patches.forEach((p, i) => {
    const cells = mine(rot, i), touched = flares.some(f => f.r >= R.brightAt && cells.some(q => Math.hypot(q.x + .5 - f.x, q.y + .5 - f.y) < R.catches));
    if (touched) { if (!p.burning && cells.some(q => q.d > 1)) { p.burning = true; p.acc = 0; lit.push(p); } p.rest = R.restSecs; }
    if (p.burning) { // from the tips inwards
      const out = cells.filter(q => q.d > 1).sort((a, b) => b.d - a.d); p.acc += R.burnRate * dt;
      while (p.acc >= 1 && out.length) { p.acc--; const q = out.shift(); rot.cells.delete(key(q.x, q.y)); rot.v++; }
      if (!out.length) { p.burning = false; p.acc = 0; } return;
    }
    if (p.rest > 0) { p.rest -= dt; return; }
    p.acc += rate(R, cells.length, bled.has(i)) * dt; if (p.acc >= 1) { p.acc--; creep(rot, i, R, open, rng); }
  });
  return lit;
}

// Two players: the shape as plain numbers, and back again
export const packRot = rot => [rot.patches.map(p => [p.x, p.y, p.burning ? 1 : 0]), [...rot.cells.values()].map(q => [q.x, q.y, q.d, q.i])];
export function unpackRot(rot, [patches, cells]) { rot.patches = patches.map(([x, y, b]) => ({ x, y, burning: !!b, acc: 0, rest: 0 })); rot.cells = new Map(cells.map(([x, y, d, i]) => [key(x, y), rot.cells.get(key(x, y)) || { x, y, d, i }])); rot.v++; }
