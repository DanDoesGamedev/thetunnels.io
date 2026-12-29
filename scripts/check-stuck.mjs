// Nobody may ever be shut in: wherever the players can get to, alone or together, every one of them can still reach the way out.
// Goes through every state the gates of a level allow, for one and for two players. Run: node scripts/check-stuck.mjs [level name]
import { loadData } from './lib/bot.mjs';
import { floodedMaps, sluiceWires } from '../route.js';
import { createSim, seededRng } from '../sim.js';
const data = loadData(), { gates, floors, T } = data, WALK = T.playerSpeed, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], errors = [], only = process.argv[2];
const OPENS = new Set(['key', 'shove', 'blast', 'mantrap', 'glare']); // once open, or for whoever stands there, these do not shut anybody in

function study(n, players) {
  const sim = createSim(data, { rng: seededRng(1) }), G = sim.G; sim.setPlayers(players); sim.load(n); const surf = G.layers.surf.map, under = G.layers.under?.map, W = surf[0].length, H = surf.length, name = `${G.L.name}, ${players} player${players > 1 ? 's' : ''}`;
  // the places: ground that hangs together while every gate is shut. A rotten bridge counts as the water it falls into
  const wet = c => floors[c]?.deep || floors[c]?.spans || floors[c]?.floods, gate = new Map(); G.wires.forEach((w, i) => (w.opens || []).forEach(([x, y]) => gate.set(y * W + x, i))); const plates = [], grate = G.wires.length; let held = 0;
  const wired = new Set(G.wires.flatMap(w => w.by.map(String))); surf.forEach((r, y) => r.forEach((c, x) => { if (gates[c]?.opens === 'plate') { gate.set(y * W + x, grate); held = 1; } if (gates[c]?.plate && !wired.has(`${x},${y}`)) plates.push([x, y]); }));
  const free = (l, x, y) => { const m = l ? under : surf, c = m?.[y]?.[x]; if (!c || c === '#') return false; if (!l && gate.has(y * W + x)) return false; const g = gates[c]; return g ? g.plate || g.tight || OPENS.has(g.opens) || !g.solid : !sim.tileSolid(c) && c !== 'Ø'; };
  const near = (l, x, y) => { const out = DIRS.map(([a, b]) => [l, x + a, y + b]); if (!l && wet(surf[y][x]) && under) out.push([1, x, y]); if (l && (under[y][x] === 'x' || wet(surf[y]?.[x]))) out.push([0, x, y]); return out; };
  const id = (l, x, y) => (l * H + y) * W + x, place = new Map(); let places = 0;
  for (const l of under ? [0, 1] : [0]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (free(l, x, y) && !place.has(id(l, x, y))) { const me = places++, todo = [[l, x, y]]; place.set(id(l, x, y), me); for (const q of todo) for (const [a, b, c] of near(...q)) if (free(a, b, c) && !place.has(id(a, b, c))) { place.set(id(a, b, c), me); todo.push([a, b, c]); } }
  const beside = (x, y) => [...new Set([[0, 0], ...DIRS].map(([a, b]) => place.get(id(0, x + a, y + b))).filter(v => v !== undefined))];
  const steps = (from, to, open) => { const seen = new Map([[from.join(), 0]]), todo = [from]; for (const [x, y] of todo) for (const [a, b] of DIRS) { const q = [x + a, y + b], k = q.join(); if (seen.has(k) || !free(0, ...q) && gate.get(q[1] * W + q[0]) !== open) continue; seen.set(k, seen.get([x, y].join()) + 1); if (to(...q)) return seen.get(k); todo.push(q); } return Infinity; };
  const start = place.get(id(0, Math.floor(G.players[0].p.x), Math.floor(G.players[0].p.y)));
  const poles = G.objects.filter(o => o.def.pole), drawn = q => { const [cell] = beside(q.x - .5, q.y - .5), mine = poles.find(o => beside(Math.floor(o.x), Math.floor(o.y)).includes(cell)); return mine && cell !== start && poles.filter(o => o.def.pole !== mine.def.pole).flatMap(o => beside(Math.floor(o.x), Math.floor(o.y))).filter(v => v !== cell); }; // a plate that a magnet lies next to, in a cell of its own: whoever has the other magnet works it
  const crates = G.objects.filter(o => !o.def.rides).length, ways = [...G.wires.filter(w => w.opens).map((w, _, __, i = G.wires.indexOf(w)) => ({ i, w, sides: [...new Set(w.opens.flatMap(([x, y]) => DIRS.map(([a, b]) => place.get(id(0, x + a, y + b)))).filter(v => v !== undefined))], devs: w.devs.map(q => ({ use: q.use, at: q.use === 'receptor' ? [...new Set(G.gems.turners.flatMap(o => beside(o.x - .5, o.y - .5)))] : q.use === 'plate' && drawn(q) || beside(q.x - .5, q.y - .5), x: q.x - .5, y: q.y - .5, keeps: w.keeps?.some(([x, y]) => x === q.x - .5 && y === q.y - .5) })) })),
    ...(held ? [{ i: grate, w: {}, sides: [...new Set([...gate].filter(([, i]) => i === grate).flatMap(([k]) => DIRS.map(([a, b]) => place.get(id(0, k % W + a, Math.floor(k / W) + b)))).filter(v => v !== undefined))], devs: plates.map(([x, y]) => ({ use: 'plate', at: beside(x, y), x, y })) }] : [])];
  const exits = new Set(); surf.forEach((r, y) => r.forEach((c, x) => { if (c === 'E') exits.add(place.get(id(0, x, y))); }));
  // a state: where everybody is (-1: gone), and which gates are open for good
  const key = s => s.at.join() + '|' + s.done.join(), out = s => s.at.includes(-1);
  function next(s) {
    const to = [], go = (at, done = s.done) => to.push({ at, done }), open = w => out(s) || s.done.includes(w.i); s.at.forEach((p, me) => { if (exits.has(p)) go(s.at.map((q, i) => (i === me ? -1 : q))); });
    for (const w of ways) {
      const who = d => s.at.flatMap((p, i) => (d.at.includes(p) ? [i] : [])), any = w.w.any || w.devs.every(d => d.use === 'winch'), cross = (movers, d) => { for (const from of w.sides) for (const over of w.sides) if (over !== from) { const them = movers.filter(i => s.at[i] === from); for (const i of them) go(s.at.map((q, j) => (j === i ? over : q))); if (them.length > 1) go(s.at.map((q, j) => (them.includes(j) ? over : q))); } };
      const all = s.at.map((_, i) => i).filter(i => s.at[i] >= 0); if (open(w)) { cross(all); continue; } const forGood = () => go(s.at, [...s.done, w.i].sort());
      if (w.devs.some(d => d.use === 'lock' || d.use === 'socket' || d.use === 'seal')) { if (w.devs.every(d => who(d).length) && (w.devs.length < 2 || w.devs[0].use !== 'lock' || new Set(w.devs.map(d => who(d)[0])).size > 1 || all.length > 1 && w.devs.every(d => who(d).length > 1))) forGood(); continue; }
      if (w.w.stays && w.devs.every(d => who(d).length)) { forGood(); continue; }
      if (w.devs.some(d => d.keeps && who(d).length)) { forGood(); continue; }
      if (w.devs.every(d => d.use === 'plate') && w.devs.some(d => who(d).length)) { const boxes = Math.max(0, crates); if (boxes >= w.devs.length && w.devs.every(d => who(d).length)) { forGood(); continue; } if (w.devs.length - boxes <= 1) for (const d of w.devs) for (const h of who(d)) cross(all.filter(i => i !== h)); if (w.devs.length > 1 && w.devs.length - boxes > 1) for (const a of who(w.devs[0])) for (const b of who(w.devs[1])) if (a !== b) cross(all.filter(i => i !== a && i !== b)); continue; }
      if (any || w.devs.length === 1) for (const d of w.devs) for (const h of who(d)) { cross(all.filter(i => i !== h)); const secs = d.use === 'winch' ? (w.w.fallSecs ?? T.wire.fallSecs) * (1 - T.wire.passAt) : w.w.secs; if (!secs) { if (d.use === 'lever') cross(all); continue; } const side = DIRS.map(([a, b]) => [d.x + a, d.y + b]).find(([x, y]) => free(0, x, y)); if (side && steps(side, (x, y) => gate.get(y * W + x) === w.i, w.i) / WALK < secs * .8) cross(all); }
    }
    return to;
  }
  const first = { at: Array(players).fill(start), done: [] }, seen = new Map([[key(first), first]]), back = new Map(), todo = [first]; for (const s of todo) for (const q of next(s)) { const k = key(q); (back.get(k) || back.set(k, new Set()).get(k)).add(key(s)); if (!seen.has(k)) { seen.set(k, q); todo.push(q); } if (seen.size > 20000) throw new Error(name + ': too many states'); }
  const good = new Set([...seen].filter(([, s]) => s.at.every(p => p === -1)).map(([k]) => k)); if (!good.size) { errors.push(`${name}: no way out at all`); return; } for (const k of good) for (const b of back.get(k) || []) good.add(b);
  const spot = p => { if (p < 0) return 'out'; const [k] = [...place].find(([, v]) => v === p), y = Math.floor(k / W); return `the part at ${k % W},${y % H}${y >= H ? ' below' : ''}`; };
  const bad = [...seen].filter(([k]) => !good.has(k)); if (bad.length) errors.push(`${name}: ${bad.length} of ${seen.size} states have no way on, such as players in ${bad[0][1].at.map(spot).join(' and ')}`); return seen.size;
}
// The same for the water. Every way the sluice wheels can stand, and every place a player can be when somebody else turns one. Gates count as open here: the search above is about those.
function studyWater(n, players) {
  const sim = createSim(data, { rng: seededRng(1) }), G = sim.G; sim.setPlayers(players); sim.load(n); if (!G.basins.length) return 0; const surf = G.layers.surf.map, under = G.layers.under.map, W = surf[0].length, H = surf.length, N = W * H, name = `${G.L.name}, ${players} player${players > 1 ? 's' : ''}`;
  const wires = sluiceWires(G), clocks = G.basins.flatMap((F, i) => (F.after === undefined ? [] : [i])), cache = new Map(), ruleOf = i => wires.findIndex(({ w }) => [...w.fills || [], ...w.drains || []].includes(i));
  G.basins.forEach((F, i) => { if (F.after === undefined && ruleOf(i) < 0) errors.push(`${name}: nothing ever moves the water at ${F.tiles[0].x},${F.tiles[0].y}`); });
  const world = on => { // on: a bit for each wheel's wire, then one for each basin that fills by the clock. Places are parts you can walk and swim round in and come back to
    const k = on.join(''); if (cache.has(k)) return cache.get(k); const { surf: S, under: U } = floodedMaps(sim, data, on.slice(0, wires.length)); clocks.forEach((b, i) => { if (on[wires.length + i]) for (const q of G.basins[b].tiles) { S[q.y][q.x] = 'w'; U[q.y][q.x] = q.below; } });
    const free = (l, x, y) => { const c = (l ? U : S)[y]?.[x]; return !!c && c !== '#' && c !== 'Ø' && (!data.gates[c]?.solid || !!data.gates[c].opens || !!data.gates[c].tight) && (l === 1 || !data.hazards[c] || !!data.hazards[c].trap); }, out = Array.from({ length: N * 2 }, () => null);
    for (const l of [0, 1]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (free(l, x, y)) { const c = (l ? U : S)[y][x], list = out[l * N + y * W + x] = []; if (!l && floors[c]?.deep) { if (free(1, x, y)) list.push(N + y * W + x); continue; } if (l && c === 'x' && free(0, x, y)) list.push(y * W + x); for (const [a, b] of DIRS) if (free(l, x + a, y + b)) list.push(l * N + (y + b) * W + x + a); }
    const into = out.map(() => []); out.forEach((v, i) => v?.forEach(j => into[j].push(i))); const seen = new Uint8Array(N * 2), order = [], place = new Int32Array(N * 2).fill(-1), links = [], beside = []; let parts = 0;
    out.forEach((v, i) => { if (!v || seen[i]) return; const todo = [[i, 0]]; seen[i] = 1; while (todo.length) { const t = todo.at(-1), j = out[t[0]][t[1]++]; if (j === undefined) { order.push(t[0]); todo.pop(); } else if (!seen[j]) { seen[j] = 1; todo.push([j, 0]); } } });
    for (const i of order.reverse()) if (place[i] < 0) { const todo = [i], me = parts++; place[i] = me; for (const q of todo) for (const j of into[q]) if (place[j] < 0) { place[j] = me; todo.push(j); } }
    for (let i = 0; i < parts; i++) { links.push(new Set()); beside.push(new Set()); } const exits = new Set(); out.forEach((v, i) => v?.forEach(j => { if (place[j] !== place[i]) links[place[i]].add(place[j]); })); S.forEach((r, y) => r.forEach((c, x) => { if (c === 'E' && place[y * W + x] >= 0) exits.add(place[y * W + x]); }));
    wires.forEach(({ w }, i) => { for (const q of w.devs) if (q.use === 'sluice') for (const [a, b] of DIRS) { const t = (Math.floor(q.y) + b) * W + Math.floor(q.x) + a; if (place[t] >= 0) beside[place[t]].add(i); } });
    const onward = links.map((v, i) => (v.size === 1 && !beside[i].size && !exits.has(i) ? [...v][0] : i)), end = p => { while (onward[p] !== p) p = onward[p]; return p; }; for (let i = 0; i < place.length; i++) if (place[i] >= 0) place[i] = end(place[i]); links.forEach((v, i) => { links[i] = new Set([...v].map(end)); }); // a place with one way on is as good as the next one
    const v = { place, links, beside, exits, S, U }; cache.set(k, v); return v;
  };
  const move = (from, to, p) => { const A = world(from), B = world(to), out = new Set(); A.place.forEach((v, i) => { if (v !== p) return; let j = i; const t = i % N, x = t % W, y = Math.floor(t / W); if (i >= N && B.U[y][x] === '#') j = t; const q = B.place[j]; if (q >= 0) out.add(q); }); return [...out]; }, moved = new Map();
  const shift = (from, to, p) => { if (p < 0) return [p]; const k = [from.join(''), to.join(''), p].join(); if (!moved.has(k)) moved.set(k, move(from, to, p)); return moved.get(k); };
  const zero = [...wires.map(() => false), ...clocks.map(() => false)], start = world(zero).place[Math.floor(G.players[0].p.y) * W + Math.floor(G.players[0].p.x)], key = s => s.on.map(Number).join('') + '|' + s.at.join(), first = { on: zero, at: Array(players).fill(start) };
  const seen = new Map([[key(first), first]]), back = new Map(), todo = [first]; for (const s of todo) {
    const w = world(s.on), to = [], flip = i => { const on = s.on.map((v, k) => (k === i ? !v : v)); let all = [[]]; for (const p of s.at) all = all.flatMap(q => shift(s.on, on, p).map(v => [...q, v])); for (const at of all) to.push({ on, at }); };
    s.at.forEach((p, i) => { if (p < 0) return; const put = v => to.push({ on: s.on, at: s.at.map((q, k) => (k === i ? v : q)) }); if (w.exits.has(p)) put(-1); w.links[p].forEach(put); w.beside[p].forEach(flip); }); clocks.forEach((_, i) => { if (!s.on[wires.length + i]) flip(wires.length + i); });
    for (const q of to) { const k = key(q); (back.get(k) || back.set(k, new Set()).get(k)).add(key(s)); if (!seen.has(k)) { seen.set(k, q); todo.push(q); } } if (seen.size > 200000) throw new Error(name + ': too many states of the water');
  }
  const good = new Set([...seen].filter(([, s]) => s.at.every(p => p < 0)).map(([k]) => k)); for (const k of good) for (const b of back.get(k) || []) good.add(b);
  const bad = [...seen].filter(([k]) => !good.has(k)); if (bad.length) { const s = bad[0][1], w = world(s.on), spot = p => { if (p < 0) return 'out'; const i = w.place.indexOf(p); return `${i % N % W},${Math.floor(i % N / W)}${i >= N ? ' below' : ''}`; }; errors.push(`${name}: with the water at ${s.on.map(Number).join('')}, ${bad.length} of ${seen.size} states have no way on, such as players at ${s.at.map(spot).join(' and ')}`); } return seen.size;
}
let states = 0; data.levels.forEach((l, n) => { if (!only || l.name === only) for (const p of [1, 2]) states += (study(n, p) || 0) + studyWater(n, p); });
if (errors.length) { console.error(errors.join('\n')); process.exit(1); } console.log(`stuck: nobody can be shut in, in ${data.levels.length} levels (${states} states)`);
