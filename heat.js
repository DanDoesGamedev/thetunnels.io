// How hard a level is, and where: a bot plays it many times and every tile remembers what happened on it. No drawing or DOM.
// Three maps, never mixed: danger (hunted up close, or hurt within the next seconds), fear, and torch charge.
// The numbers behind the score: tunables.json `heat`. It compares levels with each other; it does not replace playing them.
import { play } from './bot.js';
import { dist } from './sim.js';

export const MAPS = ['danger', 'fear', 'torch'];
export function onePlay(data, level, seed, { phone = false } = {}) { // plays once. Plain numbers, so a worker can send them
  const H = data.T.heat, L = data.levels[level], tiles = {}, track = [], bites = {}; let n = 0, hp = null, t = 0, hits = 0, hunted = 0, secs = 0;
  const r = play(data, { level, seed: seed + 500, policy: 'person', maxSecs: H.maxSecs, phone: phone && { lag: H.phoneLag, help: true }, each: G => {
    t += 1 / 30; const near = G.creatures.filter(c => c.def.touch === 'kill').map(c => ({ c, d: Math.min(dist(c, G.p), ...(c.segs || []).map(s => dist(s, G.p))) })).sort((a, b) => a.d - b.d);
    if (hp !== null && G.hp < hp) { hits++; const who = near[0]?.d < 1.8 ? near[0].c.def.id : 'hazard'; bites[who] = (bites[who] || 0) + 1; for (const q of track) if (t - q.t < H.beforeSecs) q.hurt = 1; } hp = G.hp;
    if (n++ % 6) return; // five times a second is enough
    const k = near.reduce((m, { c, d }) => (c.go && !(c.stun > 0) ? Math.max(m, 1 - d / H.nearTiles) : m), 0); secs += .2; if (k > .4) hunted += .2;
    track.push({ t, at: `${G.layer === 'under' ? 'u' : 's'},${Math.floor(G.p.x)},${Math.floor(G.p.y)}`, k, fear: G.fear, torch: G.battery, hurt: 0 });
  } });
  for (const q of track) { const a = tiles[q.at] ??= [0, 0, 0, 0, 0]; a[0]++; a[1] += Math.min(1, q.k + q.hurt); a[2] += q.fear; a[3] += q.torch; a[4] += q.hurt; }
  return { name: L.name, won: !!r.won, cause: r.won ? '' : r.cause, time: r.time, hits, hunted, secs, bites, tiles };
}
export function together(plays) { // many plays as one: { plays, won, hits, ..., tiles: 's,x,y' -> [visits, danger, fear, torch, hurt] }
  const sum = { plays: plays.length, won: 0, hits: 0, hunted: 0, secs: 0, time: 0, bites: {}, tiles: {} };
  for (const p of plays) { sum.won += p.won; for (const k of ['hits', 'hunted', 'secs', 'time']) sum[k] += p[k]; for (const [k, v] of Object.entries(p.bites)) sum.bites[k] = (sum.bites[k] || 0) + v; for (const [k, v] of Object.entries(p.tiles)) { const a = sum.tiles[k] ??= [0, 0, 0, 0, 0]; v.forEach((q, i) => { a[i] += q; }); } }
  return sum;
}
export function scoreOf(data, s) { // 0 to 100: how often it is lost, how often it hurts, how long you are hunted
  const [lost, hurt, hunted] = data.T.heat.weights; if (!s.plays) return 0;
  return Math.round(lost * (1 - s.won / s.plays) + hurt * Math.min(1, s.hits / s.plays / data.T.healthMax) + hunted * Math.min(1, s.hunted / Math.max(1, s.secs) * 2));
}
export function valueAt(s, map, x, y, layer = 's') { // 0 to 1, smoothed over the neighbours, or null where hardly anyone goes
  if (!s.tiles[`${layer},${x},${y}`]) return null; let n = 0, v = 0; const i = MAPS.indexOf(map) + 1;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = s.tiles[`${layer},${x + a},${y + b}`], w = a || b ? .4 : 1; if (q) { n += q[0] * w; v += q[i] * w; } }
  return n < s.plays * .15 ? null : v / n / (i === 3 ? 100 : 1);
}
export function roomsOf(map) { // [{ tiles, x, y, ways }]: the wide places, and the passages counted to the nearest one. ways: how many other rooms it opens on
  const W = map[0].length, H = map.length, open = (x, y) => !!map[y]?.[x] && !'#v/8'.includes(map[y][x]), id = new Map(), rooms = [], key = (x, y) => y * W + x, sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const wide = (x, y) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (!open(x + a, y + b)) return false; return true; };
  let edge = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!id.has(key(x, y)) && wide(x, y)) { const q = [[x, y]]; id.set(key(x, y), rooms.length); for (const [a, b] of q) for (const [i, j] of sides) if (wide(a + i, b + j) && !id.has(key(a + i, b + j))) { id.set(key(a + i, b + j), rooms.length); q.push([a + i, b + j]); } edge.push(...q); rooms.push({ tiles: [], next: new Set() }); }
  for (const [x, y] of edge) for (const [i, j] of sides) if (open(x + i, y + j) && !id.has(key(x + i, y + j))) { id.set(key(x + i, y + j), id.get(key(x, y))); edge.push([x + i, y + j]); }
  for (const [k, r] of id) { const x = k % W, y = (k - x) / W; rooms[r].tiles.push([x, y]); for (const [i, j] of sides) { const o = id.get(key(x + i, y + j)); if (o !== undefined && o !== r) rooms[r].next.add(o); } }
  return rooms.map(r => ({ tiles: r.tiles, ways: r.next.size, x: r.tiles.reduce((s, q) => s + q[0], 0) / r.tiles.length + .5, y: r.tiles.reduce((s, q) => s + q[1], 0) / r.tiles.length + .5 }));
}
export function roomScore(s, room) { // 0 to 100: the danger on its tiles, by how long people are on them
  let n = 0, v = 0; for (const [x, y] of room.tiles) { const q = s.tiles[`s,${x},${y}`]; if (q) { n += q[0]; v += q[1]; } } return n ? Math.round(v / n * 100) : 0;
}

const RAMPS = { danger: ['#fbe9e2', '#f9bcae', '#f08f7c', '#e0604c', '#b72a1e', '#74120c'], fear: ['#efe9f6', '#d3c3e8', '#b094d4', '#8a63bb', '#643c97', '#3c1c66'], torch: ['#3b2a10', '#6f4d14', '#a3741c', '#d29d2c', '#f0c659', '#fdeeb4'] }; // light to dark is more danger or fear. The torch goes from dark to bright
export const colourOf = (map, v) => RAMPS[map][Math.max(0, Math.min(5, Math.floor((map === 'danger' ? v / .75 : v) * 6)))];
export const legend = map => RAMPS[map];
export function drawHeat(c, data, L, s, { map = 'danger', size = 14, layer = 's', rooms = null, plan = true } = {}) { // on a 2D canvas. plan: the level under the colours; the editor draws its own
  const rows = layer === 'u' ? L.under : L.map, mark = (x, y, t, dark) => { c.beginPath(); c.arc((x + .5) * size, (y + .5) * size, size * .62, 0, 7); c.fillStyle = dark ? '#1d1d1b' : '#fff'; c.fill(); c.strokeStyle = dark ? '#fff' : '#1d1d1b'; c.lineWidth = 1; c.stroke(); c.fillStyle = dark ? '#fff' : '#1d1d1b'; c.font = `700 ${size * .8}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, (x + .5) * size, (y + .56) * size); };
  if (plan) { c.fillStyle = '#4a4640'; c.fillRect(0, 0, rows[0].length * size, rows.length * size); }
  rows.forEach((r, y) => [...r].forEach((q, x) => { if (q === '#') return; const v = s && valueAt(s, map, x, y, layer); if (v == null && !plan) return; c.fillStyle = v == null ? (data.hazards[q] ? '#9a8f84' : '#d9d5cc') : colourOf(map, v); c.fillRect(x * size, y * size, size + .5, size + .5); }));
  if (!plan) return; let out = false; const beast = Object.fromEntries(data.creatures.map(d => [d.id, d]));
  rows.forEach((r, y) => [...r].forEach((q, x) => { if (q === 'S' || q === 'E' && !out || q === 'k') mark(x, y, q.toUpperCase()); if (q === 'E') out = true; if (beast[q]) mark(x, y, beast[q].name[0], true); }));
  if (rooms && s) for (const r of rooms) { c.fillStyle = '#000b'; const t = String(roomScore(s, r)); c.font = `700 ${size * 1.3}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const w = c.measureText(t).width + size * .7; c.fillRect(r.x * size - w / 2, r.y * size - size * .9, w, size * 1.8); c.fillStyle = '#fff'; c.fillText(t, r.x * size, r.y * size); }
}

// Plays in the background, a few at a time, and reports after each one. Returns stop()
export function measure({ raw, difficulty, level, L, plays, phone, on }) { // raw: the files as read. L: a level that is not in them (the editor's)
  const many = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)), done = []; let next = 1, over = false;
  const crew = Array.from({ length: Math.min(many, plays) }, () => { const w = new Worker(new URL('./heat-worker.js', import.meta.url), { type: 'module' }); const go = () => { if (next > plays) w.terminate(); else w.postMessage({ seed: next++, phone }); }; w.onmessage = e => { if (over) return; done.push(e.data); on(together(done), done.length >= plays); go(); }; w.onerror = e => { if (!over) { over = true; on(null, true, e.message); } }; w.postMessage({ raw, difficulty, level, L }); go(); return w; });
  return () => { over = true; crew.forEach(w => w.terminate()); };
}
