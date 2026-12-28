// Carving tools for tunnel maps: irregular rooms joined by short tunnels. Used by the level generator and by
// scripts that lay out hand-made levels. A grid is an array of rows, each an array of one-character tiles.

export const grid = (w, h) => Array.from({ length: h }, () => Array(w).fill('#'));
export const toRows = g => g.map(r => r.join(''));

// A room is { x, y, w, h }. Corners are gnawed off in steps and big rooms get a rock pillar, so no two look alike.
export function carveRoom(g, r, rng, { ragged = 1, pillar = true } = {}) {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y][x] = '.';
  const bite = Math.max(1, Math.floor(Math.min(r.w, r.h) / 3));
  for (const [cx, cy, sx, sy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]]) {
    let len = Math.floor(rng() * (bite + 1.6) * ragged); // staircase of rock in the corner
    for (let j = 0; len > 0 && j < bite; j++, len -= 1 + Math.floor(rng() * 2)) for (let i = 0; i < len; i++) g[cy + sy * j][cx + sx * i] = '#';
  }
  if (pillar && r.w >= 9 && r.h >= 7) {
    const pw = 1 + Math.floor(rng() * 2), ph = 1 + Math.floor(rng() * 2), px = r.x + 3 + Math.floor(rng() * (r.w - 6 - pw + 1)), py = r.y + 2 + Math.floor(rng() * (r.h - 4 - ph + 1));
    for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) g[y][x] = '#';
  }
}

// Joins two rooms that face each other with a straight tunnel `width` wide. Returns its rectangle (the rock it goes through), or null.
export function carveTunnel(g, a, b, width, at = .5) {
  const horiz = a.x + a.w <= b.x || b.x + b.w <= a.x, [p, q] = horiz ? (a.x < b.x ? [a, b] : [b, a]) : (a.y < b.y ? [a, b] : [b, a]);
  const lo = horiz ? Math.max(p.y, q.y) : Math.max(p.x, q.x), hi = horiz ? Math.min(p.y + p.h, q.y + q.h) : Math.min(p.x + p.w, q.x + q.w);
  if (hi - lo < width) return null;
  const s = lo + Math.round((hi - lo - width) * at), from = horiz ? p.x + p.w : p.y + p.h, to = horiz ? q.x : q.y;
  for (let i = s; i < s + width; i++) {
    for (let k = from; k < to; k++) horiz ? (g[i][k] = '.') : (g[k][i] = '.');
    const open = (k, d) => { for (let n = 0; n < 4; n++, k += d) { const c = horiz ? g[i]?.[k] : g[k]?.[i]; if (c === undefined) return; if (horiz) { if (g[i][k] === '#') g[i][k] = '.'; else if (n > 1) return; } else if (g[k][i] === '#') g[k][i] = '.'; else if (n > 1) return; } };
    open(from - 1, -1); open(to, 1); // cut through any gnawed corner behind the mouth
  }
  return horiz ? { x: from, y: s, w: to - from, h: width, horiz } : { x: s, y: from, w: width, h: to - from, horiz };
}

// Everything must be at least two tiles wide: fill any floor that is not part of a clear 2x2 block.
export const ROCK = new Set(['#', 'v', '/', '8', '^', '!', 'Ø', '*', '@', '(', ')', '{', '?', 'Д', 'β', 'δ', 'ζ', 'ρ', 'χ', 'φ', 'ω', 'σ', 'π']);
export function narrowTiles(g) {
  const ok = (x, y) => g[y]?.[x] !== undefined && !ROCK.has(g[y][x]), out = [];
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) if (ok(x, y) && g[y][x] !== '|' && ![[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => ok(x + a, y + b) && ok(x + a + 1, y + b) && ok(x + a, y + b + 1) && ok(x + a + 1, y + b + 1))) out.push([x, y]);
  return out;
}
export function fillNarrow(g) { for (let t = narrowTiles(g); t.length; t = narrowTiles(g)) for (const [x, y] of t) g[y][x] = '#'; }
