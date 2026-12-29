const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SLOW_PLANTS = { chemshroom: 9, verdantsmoker: 3, beam: 6, sondebulb: 1.5, sondeclutch: 6 }; // plants a route would rather go round
// Cheapest route over both layers (surface and under water) to any tile where goal(layer, x, y) is true.
// solved: treat grates and the spikes a boulder is meant to flatten as open; keys: doors too, walls: through crumbling walls as well (for checking a level without playing it)
export function route(sim, data, { goal, danger = () => 0, layer: fromLayer, solved = false, keys = false, walls = false, water, from = null }) { // water: the two maps as they would be with other rooms flooded (see sluices). from: another place to start
 
  const { G } = sim, maps = {}; maps[G.layer] = G.map;
  for (const l of ['surf', 'under']) if (l !== G.layer && G.layers[l]) maps[l] = G.layers[l].map;
  if (water) Object.assign(maps, water); const at = from || G.p;
  const H = G.map.length, W = G.map[0].length, N = W * H, names = ['surf', 'under'];
  const cost = new Float64Array(N * 2).fill(Infinity), prev = new Int32Array(N * 2).fill(-1);
  const li = names.indexOf(fromLayer ?? G.layer), start = li * N + Math.floor(at.y) * W + Math.floor(at.x);
  const buckets = [[start]]; cost[start] = 0;
  const plate = c => data.gates[c]?.plate, selfHeld = plate(G.map[Math.floor(G.p.y)]?.[Math.floor(G.p.x)]) && !G.objects.some(o => plate(G.map[Math.floor(o.y)]?.[Math.floor(o.x)]));
  const held = G.gateOpen && !selfHeld; // a grate you hold open by standing on its plate shuts when you leave
  const hasKey = data.items[G.held]?.use === 'key', gate = c => data.gates[c]?.solid && !(data.gates[c].tight ? !hasKey : data.gates[c].opens === 'blast' || data.gates[c].opens === 'mantrap' || data.gates[c].opens === 'glare' ? solved : data.gates[c].opens === 'plate' ? held || solved : data.gates[c].opens === 'shove' ? walls : data.gates[c].opens === 'wire' ? solved : data.gates[c].opens === 'key' && (hasKey || keys));
  const cleared = solved ? (G.L.solve || []).filter(s => s.clears).map(s => s.clears) : [];
  const things = l => names[l] === G.layer ? G.objects : G.layers[names[l]]?.objects || [];
  const open = (l, x, y) => { const c = maps[names[l]]?.[y]?.[x]; return c !== undefined && c !== '#' && (!data.hazards[c] || data.hazards[c].trap || cleared.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)) && !gate(c) && !things(l).some(o => o.def.rides && Math.floor(o.x) === x && Math.floor(o.y) === y); }; // a cart does not budge for someone walking
  const tileCost = (l, x, y) => {
    const c = maps[names[l]][y][x], f = data.floors[c]; let k = 1 + (f?.noise > 1 ? 1 : 0) + (f?.snap ? 2 : 0) + (SLOW_PLANTS[f?.plant] || 0);
    if (l === 1) k += .4; if (data.gates[c]?.tight) k += 4;
    for (const [dx, dy] of STEPS) if (data.hazards[maps[names[l]][y + dy]?.[x + dx]]) k += 1.5;
    if (things(l).some(o => Math.abs(x + .5 - o.x) < o.def.w / 2 + .2 && Math.abs(y + .5 - o.y) < o.def.h / 2 + .2)) k += 14; // can be pushed, but go round if possible
    return k + danger(names[l], x + .5, y + .5);
  };
  // Nothing moves while a route is being found, so each tile is only weighed once: its neighbours all ask about it
  const opened = new Int8Array(N * 2), weighed = new Float64Array(N * 2).fill(NaN);
  const isOpen = (l, x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return open(l, x, y); const n = l * N + y * W + x; return (opened[n] ||= open(l, x, y) ? 1 : -1) > 0; };
  const costOf = (l, x, y) => { const n = l * N + y * W + x; let v = weighed[n]; if (v !== v) v = weighed[n] = tileCost(l, x, y); return v; };
  for (let b = 0; b < buckets.length; b++) for (let qi = 0; buckets[b] && qi < buckets[b].length; qi++) {
    const n = buckets[b][qi]; if (Math.floor(cost[n]) !== b) continue;
    const l = n >= N ? 1 : 0, i = n - l * N, x = i % W, y = (i - x) / W;
    if (goal(names[l], x, y)) { const path = []; for (let c = n; c >= 0; c = prev[c]) { const L = c >= N ? 1 : 0, k = c - L * N; path.push({ layer: names[L], x: k % W + .5, y: Math.floor(k / W) + .5 }); } return { cost: cost[n], path: path.reverse() }; }
    const push = (m, c) => { if (c < cost[m] - 1e-4) { cost[m] = c; prev[m] = n; (buckets[Math.floor(c)] ??= []).push(m); } };
    const here = maps[names[l]][y][x];
    if (l === 0 && data.floors[here]?.deep && maps.under) { if (open(1, x, y)) push(n + N, cost[n] + 1); continue; }
    if (l === 1 && here === 'x') { if (open(0, x, y)) push(n - N, cost[n] + 1); continue; }
    for (const [dx, dy] of STEPS) if (isOpen(l, x + dx, y + dy)) push(n + dx + dy * W, cost[n] + costOf(l, x + dx, y + dy));
  }
  return null;
}

// The rooms a level's sluice wheels flood. `states`: one true or false for each wheel's wire. Which maps would that give?
export const sluiceWires = G => G.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.devs.some(q => q.use === 'sluice'));
export function floodedMaps(sim, data, on) {
  const { G } = sim, surf = G.layers.surf.map.map(r => [...r]), under = G.layers.under.map.map(r => [...r]), deep = Object.keys(data.floors).find(k => data.floors[k].deep), wires = sluiceWires(G);
  G.basins.forEach((F, b) => { const by = wires.findIndex(({ w }) => [...w.fills || [], ...w.drains || []].includes(b)); if (by < 0) return; const { w } = wires[by], full = (w.fills || []).includes(b) ? on[by] || F.full : !on[by] && F.full; for (const q of F.tiles) { surf[q.y][q.x] = full ? deep : q.ch; under[q.y][q.x] = full ? q.below : '#'; } });
  return { surf, under };
}
// Which wheel to turn first to get to a goal: tries every order of turns, few before many. Null if none of them helps
export function turnFor(sim, data, { goal, most = 6, ...how }) {
  const { G } = sim, wires = sluiceWires(G); if (!wires.length) return null; const spot = (g, w) => (l, x, y) => l === 'surf' && w.devs.some(q => q.use === 'sluice' && Math.abs(q.x - x - .5) + Math.abs(q.y - y - .5) < 1.1);
  const now = wires.map(({ w }) => w.devs.some(q => q.use === 'sluice' && q.t > 0)), seen = new Set(), queue = [{ on: now, from: { ...G.p }, layer: G.layer, first: null, n: 0 }];
  for (const s of queue) {
    const water = floodedMaps(sim, data, s.on), at = { ...how, water, from: s.from, layer: s.layer }; if (s.n && route(sim, data, { ...at, goal })) return s.first; if (s.n >= most) continue;
    wires.forEach(({ w }, i) => { for (const q of w.devs.filter(q => q.use === 'sluice')) { const r = route(sim, data, { ...at, goal: spot(0, { devs: [q] }) }); if (!r) continue; const end = r.path.at(-1), on = s.on.map((v, k) => (k === i ? !v : v)), key = on.join() + Math.floor(end.x) + ',' + Math.floor(end.y); if (seen.has(key)) continue; seen.add(key); queue.push({ on, from: { x: end.x, y: end.y }, layer: 'surf', first: s.first || { q, path: r.path }, n: s.n + 1 }); } });
  }
  return null;
}
