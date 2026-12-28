// Every walkable tile must sit inside a fully clear 2x2 block, so player and monster can always squeeze past.
// Spikes (^), sharp rock (v) and solid rock (#) count as blocked. Run: node scripts/check-levels.mjs
import { readFileSync } from 'node:fs';
import { checkMine } from './lib/mine-check.mjs';
const levels = JSON.parse(readFileSync('data/levels.json', 'utf8'));
const blocked = new Set(['#', 'v', '^', '*', '@', '(', ')', '{', '?', 'y', '0', 'q']), slim = '|'; // slim passages are the exception: one tile wide, and you cannot run in them
const errors = [];
// A flood room drains on its own beat: any water it can cut off must hold an air pocket (o) or a way up (x), so whoever is in it can wait.
const floods = (map, x, y) => map[y][x] === 'z' || !'.#'.includes(map[y][x]) && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => map[y + b]?.[x + a] === 'z').length > 2; // something standing in a flood room, as sim.js reads it
function checkAir(name, map, under) {
  if (!map.some(r => r.includes('z'))) return; const seen = new Set(), open = (x, y) => under[y]?.[x] && under[y][x] !== '#' && !floods(map, x, y);
  under.forEach((r, y0) => [...r].forEach((_, x0) => { if (!open(x0, y0) || seen.has(x0 + ',' + y0)) return; const q = [[x0, y0]]; seen.add(x0 + ',' + y0); let air = false; for (const [x, y] of q) { air ||= 'xo'.includes(under[y][x]); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (open(a, b) && !seen.has(a + ',' + b)) { seen.add(a + ',' + b); q.push([a, b]); } } if (!air) errors.push(`${name}: the water at (${x0},${y0}) is cut off with no air when the room drains`); }));
}
function check(name, rows) {
  const H = rows.length, W = rows[0].length, ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !blocked.has(rows[y][x]);
  for (let y = 0; y < H; y++) {
    if (rows[y].length !== W) errors.push(`${name}: row ${y} has length ${rows[y].length}, expected ${W}`);
    for (let x = 0; x < W; x++) {
      if (!ok(x, y) || rows[y][x] === slim) continue;
      let clear = false;
      for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (ok(x + ox, y + oy) && ok(x + ox + 1, y + oy) && ok(x + ox, y + oy + 1) && ok(x + ox + 1, y + oy + 1)) clear = true;
      if (!clear) errors.push(`${name}: tile (${x},${y}) '${rows[y][x]}' is in a gap narrower than 2 tiles`);
    }
  }
}
for (const l of levels) { check(l.name, l.map); checkMine(l.name, l, errors); if (l.under) { check(l.name + ' (under)', l.under); checkAir(l.name, l.map, l.under); } }
for (const l of levels) for (const n of [1, 2]) { const count = [l.map, l.under || []].flat().join('').split('K').length - 1 + (l.with?.[n] || []).filter(q => q[2] === 'K').length; if (count > 1) errors.push(`${l.name}: ${count} Snatchers. One is enough: it follows you everywhere`); }
if (errors.length) { console.error(errors.slice(0, 25).join('\n')); if (errors.length > 25) console.error(`...and ${errors.length - 25} more`); process.exit(1); }
console.log(`levels OK: ${levels.length} levels, all passages at least 2 tiles wide, or marked slim`);
