// The old mines: rails a cart rides on, and pockets of bad air. Only shapes on the map here, no rules and no drawing.
// What a cart or a blast does to you is in sim.js (search for "old mines"). Numbers: tunables.json `cart` and `badAir`.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Which sides of this tile the rails go on to
export const railSides = (map, x, y, rail) => SIDES.filter(([a, b]) => map[y + b]?.[x + a] === rail);

// The way a cart takes when it is pushed towards (px, py): tile by tile to the end of its rails. At an end there is only one way to go
export function ride(map, o, px, py, rail) {
  let x = Math.floor(o.x), y = Math.floor(o.y); const sides = railSides(map, x, y, rail); if (!sides.length) return [];
  let [a, b] = sides.reduce((p, q) => (q[0] * px + q[1] * py > p[0] * px + p[1] * py ? q : p)); const path = [], seen = new Set([x + ',' + y]);
  if ((a ? Math.abs(o.y - y - .5) : Math.abs(o.x - x - .5)) > .01) path.push({ x: x + .5, y: y + .5 }); // it stopped halfway round a corner
  for (;;) {
    x += a; y += b; if (seen.has(x + ',' + y)) return path; seen.add(x + ',' + y); path.push({ x: x + .5, y: y + .5 });
    const on = railSides(map, x, y, rail).filter(([c, d]) => c !== -a || d !== -b); if (!on.length) return path; [a, b] = on.find(([c, d]) => c === a && d === b) || on[0];
  }
}

// Tiles of bad air that touch are one pocket, and go off together
export function pockets(map, foul) {
  const out = [], seen = new Set();
  map.forEach((row, y) => row.forEach((c, x) => {
    if (!foul(c) || seen.has(x + ',' + y)) return; const tiles = [{ x, y }]; seen.add(x + ',' + y);
    for (const q of tiles) for (const [a, b] of SIDES) { const n = { x: q.x + a, y: q.y + b }, k = n.x + ',' + n.y; if (map[n.y]?.[n.x] !== undefined && foul(map[n.y][n.x]) && !seen.has(k)) { seen.add(k); tiles.push(n); } }
    out.push({ tiles, fire: null });
  }));
  return out;
}
