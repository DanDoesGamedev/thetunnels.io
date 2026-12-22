// Headless player for the playtest and difficulty tests. It drives the real rules (sim.js).
// Policies: person (careful, but only knows what it has seen or heard, reacts late, aims badly and gets lost: used for difficulty),
// careful (uses the monsters' rules and sees everything: used to prove a level can be finished), torch (just points the torch at the nearest monster), rush (sprints for the exit).
import { readFileSync } from 'node:fs';
import { createSim, seededRng, dist } from '../../sim.js';
import { prepareData } from '../../content.js';

const J = n => JSON.parse(readFileSync(new URL(`../../data/${n}.json`, import.meta.url), 'utf8'));
export function loadData(difficulty) {
  const d = Object.fromEntries(['tunables', 'levels', 'creatures', 'diary', 'floors', 'hazards', 'props', 'items', 'objects', 'gates', 'traits', 'difficulty'].map(n => [n, J(n)]));
  return prepareData(d, difficulty);
}

// Cheapest route over both layers (surface and under water) to any tile where goal(layer, x, y) is true.
// solved: treat grates and the spikes a boulder is meant to flatten as open; keys: doors too (for checking a level without playing it)
export function route(sim, data, { goal, danger = () => 0, layer: fromLayer, solved = false, keys = false }) {
  const { G } = sim, maps = {}; maps[G.layer] = G.map;
  for (const l of ['surf', 'under']) if (l !== G.layer && G.layers[l]) maps[l] = G.layers[l].map;
  const H = G.map.length, W = G.map[0].length, N = W * H, names = ['surf', 'under'];
  const cost = new Float64Array(N * 2).fill(Infinity), prev = new Int32Array(N * 2).fill(-1);
  const li = names.indexOf(fromLayer ?? G.layer), start = li * N + Math.floor(G.p.y) * W + Math.floor(G.p.x);
  const buckets = [[start]]; cost[start] = 0;
  const hasKey = data.items[G.held]?.use === 'key', gate = c => data.gates[c]?.solid && !(data.gates[c].opens === 'plate' ? G.gateOpen || solved : hasKey || keys);
  const cleared = solved ? (G.L.solve || []).filter(s => s.clears).map(s => s.clears) : [];
  const open = (l, x, y) => { const c = maps[names[l]]?.[y]?.[x]; return c !== undefined && c !== '#' && (!data.hazards[c] || cleared.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)) && !gate(c); };
  const things = l => names[l] === G.layer ? G.objects : G.layers[names[l]]?.objects || [];
  const tileCost = (l, x, y) => {
    const c = maps[names[l]][y][x], f = data.floors[c]; let k = 1 + (f?.noise > 1 ? 1 : 0) + (f?.snap ? 2 : 0);
    if (l === 1) k += .4;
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

export function play(data, { level, seed = 1, policy = 'careful', maxSecs = 420, dt = 1 / 30, battery = 100, trace, person } = {}) {
  const rng = seededRng(seed * 7919 + level * 101), T = data.T, log = [];
  let finished = false;
  const levels = data.levels, sim = createSim(data, { rng, emit: (t, v) => { if (trace) log.push([sim?.G.levelTime.toFixed(1), t, v?.t || v]); if (t === 'win') finished = true; } });
  const { G } = sim; G.battery = battery; sim.load(level); if (level === 0) G.battery = battery;
  const human = policy === 'person', care = human || policy === 'careful', H = human && { react: .3, sight: 6.5, hear: 3.5, sway: .28, turn: 5, ...person }, seen = new Map(), res = { hits: 0 }; let solving = false; let path = null, planT = 0, stuckT = 0, actT = 0, lastPos = { x: 0, y: 0 }, aimT = 0, face = 0, minB = 100;
  const lightRule = c => c.def.traits.includes('freezeWhenLit') || c.def.traits.includes('fleeWhenLit');
  const sway = rng() * 6, detours = [];
  if (human) { // rooms looked into before finding the way
    const floor = []; G.map.forEach((r, y) => r.forEach((c, x) => { if (c === '.') floor.push([x, y]); }));
    for (let i = 0; i < (H.detours ?? Math.round(floor.length / 110)); i++) detours.push({ at: floor[Math.floor(rng() * floor.length)], secs: 14 });
  }
  let t = 0, hp = G.hp;
  for (; t < maxSecs && G.state === 'play' && G.level === level && !finished; t += dt) {
    const p = G.p; let near = G.creatures.map(c => ({ c, d: dist(c, p) })).sort((a, b) => a.d - b.d);
    if (human) near = near.filter(({ c, d }) => { // noticed after a moment, remembered for a few seconds
      const now = d < H.hear || (d < H.sight && (c.lit || d < H.sight * .6) && sim.hasLOS(p.x, p.y, c.x, c.y)), m = seen.get(c) || { t: 0, last: -9 };
      if (now) { m.t += dt; m.last = t; } else if (t - m.last > 3) m.t = 0; seen.set(c, m); return m.t > H.react;
    });
    if ((planT -= dt) <= 0 || !path) {
      planT = care ? .3 : .6;
      const danger = !care ? undefined : (l, x, y) => { if (l !== G.layer) return 0; let k = 0; for (const { c, d } of near) { if (d > 11) break; const q = Math.hypot(c.x - x, c.y - y); if (q < 3.2) k += (c.def.touch === 'drain' ? 3 : 10) * (3.2 - q) * (lightRule(c) && c.lit ? .5 : 1); } return k; };
      path = null;
      if (care && G.battery < 60 && G.layer === 'surf') { const r = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && G.items.some(i => i.kind === 'battery' && Math.floor(i.x) === x && Math.floor(i.y) === y) }); if (r && r.cost < 14) path = r.path; }
      if (!path && detours.length && G.layer === 'surf') { const [tx, ty] = detours[0].at; path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && x === tx && y === ty })?.path; if (!path || path.length > 45 || Math.hypot(tx + .5 - p.x, ty + .5 - p.y) < 1 || (detours[0].secs -= planT) < 0) { detours.shift(); path = null; } }
      path ??= route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && (G.layer === 'surf' ? G.map : G.layers.surf.map)[y][x] === 'E' })?.path;
      if (!path && !(data.items[G.held]?.use === 'key')) { // locked in: fetch the key
        const list = G.layer === 'surf' ? G.items : G.layers.surf.items;
        path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && list.some(i => i.def?.use === 'key' && Math.floor(i.x) === x && Math.floor(i.y) === y) })?.path;
      }
      if (!path) { // something heavy has to move: do the level's first unfinished `solve` step
        const surfMap = G.layer === 'surf' ? G.map : G.layers.surf.map, st = (G.L.solve || []).find(q => q.clears ? surfMap.slice(q.clears[1], q.clears[1] + q.clears[3]).some(r => r.slice(q.clears[0], q.clears[0] + q.clears[2]).some(c => data.hazards[c])) : !G.gateOpen), o = st && G.layer === 'surf' && G.objects.find(q => q.def.id === (st.push || 'crate'));
        if (st && G.layer === 'under') path = route(sim, data, { danger, goal: l => l === 'surf' })?.path;
        if (o) { const [vx, vy] = st.dir, bx = o.x - vx * (o.def.w / 2 + .5), by = o.y - vy * (o.def.h / 2 + .5); if (Math.hypot(bx - p.x, by - p.y) < .35 || solving === st) { solving = st; path = [{ layer: 'surf', x: p.x + vx, y: vy ? p.y + vy : o.y }, { layer: 'surf', x: p.x + vx, y: vy ? p.y + vy : o.y }]; planT = .05; }
          else path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && Math.floor(bx) === x && Math.floor(by) === y })?.path.concat({ layer: 'surf', x: bx, y: by }); }
      } else solving = false;
      if (!path) { res.stuck = 'no route to the exit'; break; }
    }
    // follow: aim for the furthest visible point of the path
    while (!solving && path.length > 1 && path[0].layer === G.layer && Math.hypot(path[0].x - p.x, path[0].y - p.y) < .3) path.shift();
    let k = 0; while (k + 1 < path.length && k < 4 && path[k + 1].layer === G.layer && safeLine(sim, data, p, path[k + 1])) k++;
    if (k === 0 && path[1]?.layer === G.layer && Math.abs(path[1].y === path[0].y ? path[0].y - p.y : path[0].x - p.x) < .25) k = 1; // lined up with the next tile, and the next one is right behind something heavy: lean on it
    const wp = path[path[0].layer === G.layer ? k : 0], dx = wp.x - p.x, dy = wp.y - p.y, d = Math.hypot(dx, dy) || 1;
    let ix = dx / d, iy = dy / d; if (d < .12) ix = iy = 0;
    if (dist(p, lastPos) < .01 && !G.pushing) stuckT += dt; else stuckT = 0; lastPos = { x: p.x, y: p.y };
    if (stuckT > .6) { const a = rng() * 6.28; ix = Math.cos(a); iy = Math.sin(a); if (stuckT > .9) { stuckT = 0; planT = 0; } }
    // torch
    let want = true, aimAt = null; const threat = near.find(n => n.d < 8 && (care ? lightRule(n.c) : true));
    if (care) {
      const moth = near.find(n => n.d < 6 && n.c.def.traits.includes('drawnToLight'));
      want = !!threat || (G.battery > 45 && !moth); if (threat && threat.d < 8) aimAt = threat.c;
    } else if (policy === 'torch') aimAt = near[0]?.d < 9 ? near[0].c : null;
    const target = aimAt ? Math.atan2(aimAt.y - p.y, aimAt.x - p.x) : Math.atan2(iy, ix) + (human ? Math.sin(t * 1.9 + sway) * H.sway : 0); // turn like a hand on a mouse, not instantly
    const turn = Math.atan2(Math.sin(target - face), Math.cos(target - face)); face += Math.sign(turn) * Math.min(Math.abs(turn), (human ? H.turn : 7) * dt);
    const chased = near.find(n => n.c.go && n.d < 3.2 && n.c.def.touch !== 'drain' && !(lightRule(n.c) && n.c.lit));
    const sprint = policy === 'rush' || (care && !!chased && G.stamina > 5);
    // the free hand
    let act = false, drop = false, aim = face; const foe = near.find(n => n.c.def.touch !== 'drain' && !(n.c.stun > 0) && !n.c.feed), use = data.items[G.held]?.use;
    if (G.near?.def.use === 'key' && use !== 'key') drop = true;
    if (care && (actT -= dt) <= 0) {
      if (!G.held && foe && foe.d < 1.15 && !foe.c.def.heavy && !(foe.c.shoveCd > 0) && G.stamina >= T.shoveCost && !G.tired) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if (G.held === 's' && foe && foe.d < 3.5 && !(lightRule(foe.c) && foe.c.lit)) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if ((G.held === 'f' || G.held === 'm') && foe?.c.go && foe.d < 4) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if (use === 'heal' && G.hp < T.healthMax) act = true;
      else if (use === 'drink' && G.fear > .5 && foe?.d < 6) act = true;
      else if (use === 'breathe' && G.layer === 'under' && G.o2 < 30) act = true;
    }
    sim.step(dt, { ix, iy, aim, sprint, torch: want !== G.torchOn, act, drop, hold: false });
    if (G.hp < hp) res.hits++; if (G.level === level) { hp = G.hp; minB = Math.min(minB, G.battery); }
  }
  res.won = finished || G.level !== level; res.time = t; res.cause = res.won ? null : res.stuck || (G.state === 'dead' ? G.killer : 'time'); res.minBattery = minB; res.battery = G.battery; if (trace) res.log = log, res.at = [G.layer, G.p.x.toFixed(1), G.p.y.toFixed(1)];
  return res;
}
function safeLine(sim, data, a, b) { // straight walk that also keeps clear of spikes and sharp rock
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
  for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    for (const [ox, oy] of [[-.42, -.42], [.42, -.42], [-.42, .42], [.42, .42]]) { const c = sim.tile(x + ox, y + oy); if (i > 1 && sim.objectAt(x + ox, y + oy) || sim.tileSolid(c) && data.items[sim.G.held]?.use !== 'key' || c === undefined || c === '#' || data.hazards[c] || (sim.G.layer === 'surf' && data.floors[c]?.deep)) return false; } }
  return true;
}
