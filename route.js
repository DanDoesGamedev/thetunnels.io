// Cheapest route over both layers (surface and under water) to any tile where goal(layer, x, y) is true.
// solved: treat grates and the spikes a boulder is meant to flatten as open; keys: doors too, walls: through crumbling walls as well (for checking a level without playing it)
export function route(sim, data, { goal, danger = () => 0, layer: fromLayer, solved = false, keys = false, walls = false }) {
  const { G } = sim, maps = {}; maps[G.layer] = G.map;
  for (const l of ['surf', 'under']) if (l !== G.layer && G.layers[l]) maps[l] = G.layers[l].map;
  const H = G.map.length, W = G.map[0].length, N = W * H, names = ['surf', 'under'];
  const cost = new Float64Array(N * 2).fill(Infinity), prev = new Int32Array(N * 2).fill(-1);
  const li = names.indexOf(fromLayer ?? G.layer), start = li * N + Math.floor(G.p.y) * W + Math.floor(G.p.x);
  const buckets = [[start]]; cost[start] = 0;
  const plate = c => data.gates[c]?.plate, selfHeld = plate(G.map[Math.floor(G.p.y)]?.[Math.floor(G.p.x)]) && !G.objects.some(o => plate(G.map[Math.floor(o.y)]?.[Math.floor(o.x)]));
  const held = G.gateOpen && !selfHeld; // a grate you hold open by standing on its plate shuts when you leave
  const hasKey = data.items[G.held]?.use === 'key', gate = c => data.gates[c]?.solid && !(data.gates[c].tight ? !hasKey : data.gates[c].opens === 'blast' || data.gates[c].opens === 'mantrap' ? solved : data.gates[c].opens === 'plate' ? held || solved : data.gates[c].opens === 'shove' ? walls : data.gates[c].opens === 'wire' ? solved : data.gates[c].opens === 'key' && (hasKey || keys));
  const cleared = solved ? (G.L.solve || []).filter(s => s.clears).map(s => s.clears) : [];
  const things = l => names[l] === G.layer ? G.objects : G.layers[names[l]]?.objects || [];
  const open = (l, x, y) => { const c = maps[names[l]]?.[y]?.[x]; return c !== undefined && c !== '#' && (!data.hazards[c] || cleared.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)) && !gate(c) && !things(l).some(o => o.def.rides && Math.floor(o.x) === x && Math.floor(o.y) === y); }; // a cart does not budge for someone walking
  const tileCost = (l, x, y) => {
    const c = maps[names[l]][y][x], f = data.floors[c]; let k = 1 + (f?.noise > 1 ? 1 : 0) + (f?.snap ? 2 : 0) + ({ chemshroom: 9, verdantsmoker: 3, beam: 6 }[f?.plant] || 0);
    if (l === 1) k += .4; if (data.gates[c]?.tight) k += 4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (data.hazards[maps[names[l]][y + dy]?.[x + dx]]) k += 1.5;
    if (things(l).some(o => Math.abs(x + .5 - o.x) < o.def.w / 2 + .2 && Math.abs(y + .5 - o.y) < o.def.h / 2 + .2)) k += 14; // can be pushed, but go round if possible
    return k + danger(names[l], x + .5, y + .5);
  };
  for (let b = 0; b < buckets.length; b++) for (let qi = 0; buckets[b] && qi < buckets[b].length; qi++) {
    const n = buckets[b][qi]; if (Math.floor(cost[n]) !== b) continue;
    const l = n >= N ? 1 : 0, i = n - l * N, x = i % W, y = (i - x) / W;
    if (goal(names[l], x, y)) { const path = []; for (let c = n; c >= 0; c = prev[c]) { const L = c >= N ? 1 : 0, k = c - L * N; path.push({ layer: names[L], x: k % W + .5, y: Math.floor(k / W) + .5 }); } return { cost: cost[n], path: path.reverse() }; }
    const push = (m, c) => { if (c < cost[m] - 1e-4) { cost[m] = c; prev[m] = n; (buckets[Math.floor(c)] ??= []).push(m); } };
    const here = maps[names[l]][y][x];
    if (l === 0 && data.floors[here]?.deep && maps.under) { if (open(1, x, y)) push(n + N, cost[n] + 1); continue; }
    if (l === 1 && here === 'x') { if (open(0, x, y)) push(n - N, cost[n] + 1); continue; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (open(l, x + dx, y + dy)) push(n + dx + dy * W, cost[n] + tileCost(l, x + dx, y + dy));
  }
  return null;
}
