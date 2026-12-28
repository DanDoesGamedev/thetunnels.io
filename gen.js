// Level generator. Every choice comes from data/generator.json and one seed, so the same depth and seed always give the same level.
// generateLevel(data, { depth, seed }) -> a level row like those in levels.json, already checked to be solvable.
import { createSim, seededRng } from './sim.js';
import { combine } from './content.js';
import { route } from './route.js';
import { grid, toRows, carveRoom, carveTunnel, fillNarrow, narrowTiles } from './mapkit.js';

export function generateLevel(data, { depth = 1, seed = 1 } = {}) {
  for (let i = 0; i < 80; i++) {
    const L = attempt(data, depth, seededRng((seed * 1009 + depth * 7919 + i * 104729) >>> 0));
    if (L && solvable(data, L)) return { ...L, tries: i + 1 };
  }
  throw new Error(`no solvable level for depth ${depth}, seed ${seed}`);
}

// Can the exit be reached, and the key without going through its own door?
export function solvable(data, L) {
  if (narrowTiles(L.map).length || (L.under && narrowTiles(L.under).length)) return false;
  const sim = createSim({ ...data, levels: [L] }); sim.load(0); const surf = sim.G.map, at = ch => (l, x, y) => l === 'surf' && (ch === 'E' ? surf[y][x] === 'E' : L.map[y][x] === ch);
  if (!route(sim, data, { goal: at('E'), solved: true, keys: true })) return false;
  if (sim.G.bridges.length) { const bare = createSim({ ...data, levels: [{ ...L, map: L.map.map(r => [...r].map(c => (data.floors[c]?.spans ? 'w' : c)).join('')) }] }); bare.load(0); if (!route(bare, data, { goal: at('E'), solved: true, keys: true })) return false;
    for (const [y, row] of L.under.entries()) for (let x = 0; x < row.length; x++) if (row[x] === 'x') { bare.G.p = { x: x + .5, y: y + .5 }; if (!route(bare, data, { goal: at('E'), solved: true, keys: true }) || (L.map.some(r => r.includes('k')) && !route(bare, data, { goal: at('k'), solved: true }))) return false; } } // and with every bridge down, from wherever you climb out
  return !L.map.some(r => r.includes('d')) || !!route(sim, data, { goal: at('k'), solved: true });
}

function attempt(data, depth, rng) {
  const R = data.generator, int = (a, b) => a + Math.floor(rng() * (b - a + 1)), pick = a => a[Math.floor(rng() * a.length)];
  const weighted = rows => { let t = rng() * rows.reduce((s, r) => s + r[1], 0); for (const [v, w] of rows) if ((t -= w) <= 0) return v; return rows[0]?.[0]; };

  // ---- what kind of place, and who lives here: some prefer it, none is shut out ----
  const biome = weighted(data.biomes.rows.filter(b => b.from <= depth).map(b => [b, b.weight])), likes = k => biome.prefers[k] ?? 1;
  const want = Math.round(R.count.base + depth * R.count.perDepth), nRooms = Math.min(R.rooms.max, Math.round(R.rooms.base + depth * R.rooms.perDepth));
  const cast = [], made = [], count = {}, total = Math.min(want, Math.floor(nRooms * R.count.maxPerRoom)), base = Object.fromEntries(data.creatures.filter(c => !c.parts).map(c => [c.id, c]));
  if (depth >= R.mixes.from) for (let i = 0; i < R.mixes.max; i++) if (rng() < R.mixes.chance) { // two monsters in one body
    const ids = Object.keys(R.monsters).filter(k => !R.monsters[k].timed && !R.monsters[k].water), a = pick(ids), b = pick(ids), m = a !== b && combine(base[a], base[b], data.traits, { id: 'αβγ'[made.length], name: data.t('endless.mixName', { a: base[a].name, b: base[b].name }), lore: data.t('endless.mixLore', { a: base[a].name, b: base[b].name }) });
    if (m && !made.some(q => q.name === m.name)) { made.push(m); cast.push({ id: m.id, rule: { ...R.monsters[a], floors: R.monsters[a].floors || R.monsters[b].floors, lights: R.monsters[a].lights || R.monsters[b].lights } }); }
  }
  const kinds = Math.min(R.kinds.max, Math.floor(R.kinds.base + depth * R.kinds.perDepth)), repeats = () => cast.length - new Set(cast.map(q => q.id)).size; // few kinds, so a level can be read; more of each as it gets deeper
  for (let i = 0; cast.length < total && i < 60; i++) {
    const id = weighted(Object.entries(R.monsters).filter(([k, r]) => r.from <= depth && (count[k] ? count[k] < (r.max ?? 4) : cast.length - repeats() < kinds)).map(([k, r]) => [k, r.weight * likes(k)]));
    if (!id) break; count[id] = (count[id] || 0) + 1; cast.push({ id, rule: R.monsters[id] });
    for (const [k, n] of Object.entries(R.monsters[id].brings || {})) while ((count[k] || 0) < n) { count[k] = (count[k] || 0) + 1; cast.push({ id: k, rule: R.monsters[k] }); } // some never come alone
  }
  for (const { rule } of [...cast]) if (rule.company) { // one that brings others needs others to bring
    const { of, least } = rule.company, all = of.filter(k => R.monsters[k].from <= depth); while (cast.filter(q => of.includes(q.id)).length < least) { const known = all.filter(k => count[k]), id = pick(known.length ? known : all); count[id] = (count[id] || 0) + 1; cast.push({ id, rule: R.monsters[id] }); }
  }
  const swim = cast.some(c => c.rule.water) || (depth >= R.swim.from && rng() < R.swim.chance * (biome.swim ?? 1));

  // ---- rooms: a random walk over a loose grid, so most neighbours stay unconnected ----
  const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(nRooms * 1.5)))), rows = Math.ceil(nRooms / cols) + 1, X = [1], Y = [1];
  for (let i = 0; i < cols; i++) X.push(X[i] + int(8, 11) + 2 + (biome.space || 0)); for (let i = 0; i < rows; i++) Y.push(Y[i] + int(7, 9) + 2 + (biome.space || 0));
  const W = X[cols], H = Y[rows], g = grid(W, H), cells = new Map(), stack = [], key = (c, r) => c + ',' + r;
  const add = (c, r, from) => {
    const a = int(0, 1), b = int(0, 1), d = int(0, 1), e = int(0, 1), q = { c, r, x: X[c] + a, y: Y[r] + b, w: X[c + 1] - X[c] - 2 - a - d, h: Y[r + 1] - Y[r] - 2 - b - e, links: [], dist: from ? from.dist + 1 : 0, from, n: 0 };
    cells.set(key(c, r), q); stack.push(q); if (from) { from.links.push(q); q.links.push(from); } return q;
  };
  const near = q => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [q.c + a, q.r + b]).filter(([c, r]) => c >= 0 && r >= 0 && c < cols && r < rows);
  const start = add(rng() < .5 ? 0 : cols - 1, int(0, rows - 1));
  while (cells.size < nRooms && stack.length) {
    const q = rng() < .75 ? stack.at(-1) : pick(stack), free = near(q).filter(([c, r]) => !cells.has(key(c, r)));
    if (!free.length) { stack.splice(stack.indexOf(q), 1); continue; } add(...pick(free), q);
  }
  const rooms = [...cells.values()], leaves = rooms.filter(q => q !== start && q.links.length === 1), exit = rooms.reduce((a, b) => (b.dist > a.dist ? b : a));
  if (exit.dist < 3) return null;
  const edges = rooms.filter(q => q.from).map(q => ({ a: q.from, b: q }));
  const wet = swim && pick(edges.filter(e => e.a.r === e.b.r && e.b !== exit && e.a.w >= 7 && e.b.w >= 7)); if (swim && !wet) return null;
  for (const q of rooms) for (const [c, r] of near(q)) { const o = cells.get(key(c, r)); if (o && q !== exit && o !== exit && !q.links.includes(o) && rng() < R.loopChance / 2) { edges.push({ a: q, b: o }); q.links.push(o); o.links.push(q); } }

  const gate = depth >= R.gates.plateFrom && exit.from.w >= 8 && exit.from !== start ? weighted([['key', R.gates.key], ['plate', R.gates.plate]]) : 'key', puzzle = gate === 'plate' ? exit.from : null;
  for (const q of rooms) carveRoom(g, q, rng, { pillar: q !== start && q !== exit && q !== puzzle && q !== wet?.a && q !== wet?.b });
  for (const e of edges) if (e !== wet) { e.t = carveTunnel(g, e.a, e.b, rng() < .3 ? 3 : 2, rng()); if (!e.t) return null; }
  let under = null;
  if (wet) { // two pools and the flooded passage between them
    const [l, r] = wet.a.x < wet.b.x ? [wet.a, wet.b] : [wet.b, wet.a], top = Math.max(l.y, r.y) + 1, bottom = Math.min(l.y + l.h, r.y + r.h) - 3; if (bottom < top) return null;
    const y = int(top, bottom), pa = l.x + l.w - 4, pb = r.x + 2; under = grid(W, H);
    for (let j = y - 1; j <= y + 2; j++) for (let i = pa - 2; i <= pb + 3; i++) under[j][i] = '.';
    for (const j of [y, y + 1]) { for (const p of [pa, pb]) g[j][p] = g[j][p + 1] = 'w'; for (const x of [pa - 1, pb + 2]) { g[j][x] = '.'; under[j][x] = 'x'; } }
    if (rng() < R.bridge.chance) for (const j of [y, y + 1]) for (let i = pa; i <= pb + 1; i++) g[j][i] = i >= l.x + l.w && i < r.x ? '&' : '.'; // or planks over the top of it, through the rock only: a fallen bridge must not cut a room in two
    wet.mid = [Math.floor((pa + pb) / 2) + 1, y + 2];
  }
  fillNarrow(g);
  const low = depth >= R.flood.from && rng() < R.flood.chance * (biome.tide ?? 1) && pick(rooms.filter(q => ![start, exit, exit.from, wet?.a, wet?.b].includes(q))); // a room that floods, with a way up in the mouth of every tunnel
  if (low) {
    under ||= grid(W, H); for (let y = low.y; y < low.y + low.h; y++) for (let x = low.x; x < low.x + low.w; x++) if (g[y][x] === '.') under[y][x] = '.';
    for (const { a, b, t } of edges) if (t && (a === low || b === low)) for (let i = 0; i < (t.horiz ? t.h : t.w); i++) { const x = t.horiz ? (t.x > low.x ? t.x : t.x + t.w - 1) : t.x + i, y = t.horiz ? t.y + i : t.y > low.y ? t.y : t.y + t.h - 1; if (g[y][x] === '.') under[y][x] = 'x'; }
  }

  // ---- things ----
  const spot = (q, ok = () => true) => { const s = []; for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (g[y][x] === '.' && under?.[y][x] !== 'x' && ok(x, y)) s.push([x, y]); return s.length ? pick(s) : null; };
  const put = (q, ch, ok) => { const s = spot(q, ok); if (s) g[s[1]][s[0]] = ch; return !!s; };
  const place = data.t('endless.place', { first: pick(R.names.first), second: pick(R.names.second) }), L = { biome, name: place, title: place, lights: [], timed: [], music: { root: int(36, 52), notes: [1, pick([1.067, 1.125, 1.2]), pick([1.333, 1.4, 1.5])], pingSecs: [4, 8] } };
  if (!put(start, 'S') || !put(exit, 'E')) return null;
  { const t = edges.find(e => e.b === exit).t, ch = gate === 'key' ? 'd' : 'g'; for (let i = 0; i < (t.horiz ? t.h : t.w); i++) { const x = t.horiz ? t.x + 1 : t.x + i, y = t.horiz ? t.y + i : t.y + 1; if (g[y][x] !== '.') return null; g[y][x] = ch; } }
  if (puzzle) { // a straight free row: plate, a gap, crate, room to stand behind it
    const free = []; for (let y = puzzle.y + 1; y < puzzle.y + puzzle.h - 1; y++) for (let x = puzzle.x; x + 6 < puzzle.x + puzzle.w; x++) if (g[y].slice(x, x + 7).every(c => c === '.')) free.push([x, y]);
    if (!free.length) return null; const [x, y] = pick(free); g[y][x + 1] = 'p'; g[y][x + 4] = 'c'; L.solve = [{ push: 'crate', dir: [-1, 0] }];
  } else { const far = leaves.filter(q => q !== exit), q = far.length ? pick(far) : pick(rooms.filter(q => q !== exit && q !== start)); if (!put(q, 'k')) return null; q.key = true; }

  for (const { id, rule } of cast) {
    if (rule.timed) { const A = R.patienceAfter; L.timed.push({ id, after: Math.max(A.min, A.base + depth * A.perDepth) }); continue; }
    const clear = (x, y) => Math.hypot(x - start.x - start.w / 2, y - start.y - start.h / 2) > 7;
    if (rule.water && rng() < (rule.land || 0) && put(pick([wet.a, wet.b]), id, clear)) continue;
    if (rule.water) { const [mx, my] = wet.mid, free = under.flatMap((r, y) => r.flatMap((c, x) => (c === '.' ? [[x, y]] : []))), gap = ([x, y]) => Math.hypot(x - mx, y - my), apart = ([x, y]) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => !data.creatures.some(c => c.id === under[y + b]?.[x + a]))), [x, y] = (free.filter(apart).length ? free.filter(apart) : free).sort((a, b) => gap(a) - gap(b))[0]; under[y][x] = id; continue; }
    const pool = rooms.filter(q => q !== start && (rule.room !== 'leaf' || q.links.length === 1)), list = (pool.length ? pool : rooms.filter(q => q !== start)).sort((a, b) => a.n - b.n || (rule.room === 'big' ? b.w * b.h - a.w * a.h : 0) || a.dist - b.dist);
    const q = rule.room === 'big' ? list[Math.min(list.length - 1, int(0, 1))] : pick(list.filter(o => o.n === list[0].n));
    for (const f of rule.floors || []) { const s = spot(q); if (s) for (let y = s[1]; y < s[1] + 2; y++) for (let x = s[0]; x < s[0] + 3; x++) if (g[y]?.[x] === '.' && under?.[y][x] !== 'x') g[y][x] = f; }
    for (let i = L.lights.filter(l => l.room === q).length; i < (rule.lights || 0); i++) L.lights.push({ room: q, x: i ? q.x + q.w - .5 : q.x + .5, y: q.y + .5, r: 3.2 });
    if (!put(q, id, clear)) return null;
    q.n++;
  }
  const others = rooms.filter(q => q !== exit), helps = [...new Set(cast.map(c => c.rule.help).filter(Boolean))];
  for (let i = 0; i < Math.round(rooms.length * R.batteryPerRoom); i++) put(pick(others), 'B');
  put(pick(leaves.filter(q => q !== exit).concat(others.slice(1, 2))), 'b'); put(pick(others), 'n'); put(pick(others), 'D');
  for (const h of helps) if (rng() < .7) put(pick(others), h);
  for (let i = 0, n = depth < R.sharpRock.from ? 0 : Math.min(R.sharpRock.max, Math.round(depth * R.sharpRock.perDepth)); i < n; i++) { // edges of rock, so passages never get narrower
    const q = pick(rooms.filter(o => o !== start)), s = []; for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (g[y][x] === '#' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g[y + b][x + a] === '.')) s.push([x, y]);
    if (s.length) { const [x, y] = pick(s); g[y][x] = 'v'; }
  }
  if (!wet) for (const [id, r] of Object.entries(R.monsters)) if (r.stray && r.from <= depth && rng() < r.stray) { const s = spot(pick(rooms.filter(q => q !== start)), (x, y) => Math.hypot(x - start.x, y - start.y) > 9); if (s) (L.strays ??= []).push({ id, x: s[0], y: s[1], chance: 1 }); } // far from any water, once in a long while
  for (let i = 0; i < Math.round(rooms.length * R.stonesPerRoom * (biome.stones ?? 1)); i++) { const s = spot(pick(rooms.filter(q => q !== start && q !== puzzle))), f = rng() < .7 ? ':' : ','; if (s) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (g[s[1] + b]?.[s[0] + a] === '.' && under?.[s[1] + b][s[0] + a] !== 'x') g[s[1] + b][s[0] + a] = f; }
  if (depth >= R.crank.from && rng() < R.crank.chance) { const s = spot(pick(rooms.filter(q => q !== start && q !== exit && q !== puzzle)), (x, y) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => g[y + b]?.[x + a] === '.')) && [-2, 2].every(k => g[y][x + k] === '.' && g[y + k]?.[x] === '.')); if (s) g[s[1]][s[0]] = '*'; } // in the open, so nobody is shut in
  const often = q => rng() < (q.chance[biome.id] ?? q.other), bare = (x, y) => g[y]?.[x] === '.';
  if (depth >= R.crystal.from && often(R.crystal)) { // mirror crystal in place of rock, so no passage gets narrower: corners first, where it is cut slantwise and turns a beam, then flat in a wall
    const sites = [], set = [], most = biome.id in R.crystal.chance ? int(2, R.crystal.max) : 1;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (g[y][x] === '#') { const open = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => bare(x + a, y + b)), n = open.filter(Boolean).length; if (n === 1 || n === 2 && open[0] !== open[2]) sites.push({ x, y, k: rng() + n / 2 }); }
    for (const q of sites.sort((a, b) => b.k - a.k)) if (set.length < most && set.every(o => Math.hypot(o.x - q.x, o.y - q.y) > 5)) { g[q.y][q.x] = '@'; set.push(q); }
  }
  const hall = depth >= R.echo.from && often(R.echo) && pick(rooms.filter(q => q !== start && q !== exit && q !== puzzle && q !== wet?.a && q !== wet?.b && Math.max(q.w, q.h) >= R.echo.least)); // one whole room that gives sounds back
  if (hall) for (let y = hall.y; y < hall.y + hall.h; y++) for (let x = hall.x; x < hall.x + hall.w; x++) if (bare(x, y)) g[y][x] = 'h';
  if (low) for (let y = low.y; y < low.y + low.h; y++) for (let x = low.x; x < low.x + low.w; x++) if (g[y][x] === '.') g[y][x] = 'z';
  if (depth >= R.cart.from && rng() < R.cart.chance * (biome.carts ?? 1)) { // rails down the middle of a room, with floor on both sides, so a cart shuts nobody in
    const runs = [], ok = (x, y) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => g[y + b]?.[x + a] === '.' && under?.[y + b][x + a] !== 'x'));
    for (const q of rooms.filter(q => q !== start && q !== exit && q !== puzzle)) for (const [a, b] of [[1, 0], [0, 1]]) for (let i = 0; i < (a ? q.h : q.w); i++) { let n = 0; for (let k = 0; k <= (a ? q.w : q.h); k++) { const x = q.x + (a ? k : i), y = q.y + (a ? i : k); if (k < (a ? q.w : q.h) && ok(x, y)) { n++; continue; } if (n >= R.cart.rails[0]) runs.push({ x: x - a * n, y: y - b * n, a, b, n: Math.min(n, R.cart.rails[1]) }); n = 0; } }
    if (runs.length) { const { x, y, a, b, n } = pick(runs); for (let k = 0; k < n; k++) g[y + b * k][x + a * k] = '_'; const k = rng() < .5 ? 0 : n - 1; g[y + b * k][x + a * k] = 'j'; }
  }
  if (depth >= R.badAir.from && rng() < R.badAir.chance * (biome.foul ?? 1)) { // a pocket away from any fire on the wall
    const w = int(2, 4), h = int(2, 3), s = spot(pick(rooms.filter(q => q !== start && q !== exit && q !== puzzle)), (x, y) => !L.lights.some(l => Math.hypot(l.x - x - w / 2, l.y - y - h / 2) < w + 2));
    if (s) { for (let y = s[1]; y < s[1] + h; y++) for (let x = s[0]; x < s[0] + w; x++) if (g[y]?.[x] === '.' && under?.[y][x] !== 'x') g[y][x] = '$'; if (rng() < R.badAir.help) put(pick(others), 'f'); }
  }
  if (depth >= R.rot.from && rng() < R.rot.chance) for (let i = int(1, R.rot.patches); i > 0; i--) { // barnacle rot, away from the way in and out
    const s = spot(pick(rooms.filter(q => q !== start && q !== exit && q !== puzzle))); if (s) g[s[1]][s[0]] = '%';
  }
  for (let i = Math.round(rooms.length * R.trees.perRoom * (biome.trees ?? 0)); i > 0; i--) { const s = spot(pick(rooms.filter(q => q !== puzzle)), (x, y) => [-2, -1, 0, 1, 2].every(a => [-2, -1, 0, 1, 2].every(b => bare(x + a, y + b) && under?.[y + b][x + a] !== 'x'))); if (s) g[s[1]][s[0]] = 'Щ'; } // two tiles clear all round, so there is always a way past
  for (const [ch, r] of Object.entries(R.plants)) { // patches with bare floor all round, so nobody is shut in
    const n = rooms.length * r.perRoom * (biome.plants?.[ch] ?? 0); if (!n || depth < r.from) continue;
    for (let i = Math.floor(n) + (rng() < n % 1 ? 1 : 0); i > 0; i--) {
      const q = pick(rooms.filter(q => q !== start && q !== exit && q !== puzzle)), room = (x, y) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => [ch, '.'].includes(g[y + b]?.[x + a]) && under?.[y + b][x + a] !== 'x')); let left = int(...r.group);
      if (r.wall) { const faces = []; for (let y = q.y - 1; y <= q.y + q.h; y++) for (let x = q.x - 1; x <= q.x + q.w; x++) if (g[y]?.[x] === '#' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => bare(x + a, y + b))) faces.push([x, y]); if (faces.length) { const [x, y] = pick(faces); g[y][x] = ch; } continue; }
      const s = spot(q, room); if (!s) continue; const todo = [s]; for (const [x, y] of todo) if (left && room(x, y)) { g[y][x] = ch; left--; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (bare(x + a, y + b)) todo.push([x + a, y + b]); }
      if (r.moss && rng() < r.moss) g[s[1]][s[0]] = "'";
    }
  }
  if (made.length) { const s = g.flatMap((r, y) => r.flatMap((c, x) => (c === 'S' ? [[x, y]] : [])))[0]; L.creatures = made; L.hints = [{ x: s[0] + .5, y: s[1] + .5, r: 2, text: data.t('endless.mixes', { list: made.map(m => `${m.name}: ${m.rule}`).join(' ') }) }]; }
  // cut away empty rock around the edges
  const solidRow = y => g[y].every(c => c === '#') && (!under || under[y].every(c => c === '#')), solidCol = x => g.every((r, y) => r[x] === '#' && (!under || under[y][x] === '#'));
  let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1; while (solidRow(y0 + 1)) y0++; while (solidRow(y1 - 1)) y1--; while (solidCol(x0 + 1)) x0++; while (solidCol(x1 - 1)) x1--;
  const crop = m => toRows(m.slice(y0, y1 + 1).map(r => r.slice(x0, x1 + 1))), move = o => ({ ...o, x: o.x - x0, y: o.y - y0 });
  L.lights = L.lights.map(({ room, ...l }) => move(l)); if (L.hints) L.hints = L.hints.map(move); if (L.strays) L.strays = L.strays.map(move); L.map = crop(g); if (under) L.under = crop(under);
  return L;
}
