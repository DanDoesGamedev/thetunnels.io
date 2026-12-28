// Nobody may ever be shut in: wherever the players can get to, alone or together, every one of them can still reach the way out.
// Goes through every state the gates of a level allow, for one and for two players. Run: node scripts/check-stuck.mjs [level name]
import { loadData } from './lib/bot.mjs';
import { createSim, seededRng } from '../sim.js';
const data = loadData(), { gates, floors, T } = data, WALK = T.playerSpeed, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], errors = [], only = process.argv[2];
const OPENS = new Set(['key', 'shove', 'blast', 'mantrap']); // once open, or for whoever stands there, these do not shut anybody in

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
  const crates = G.objects.filter(o => !o.def.rides).length, ways = [...G.wires.filter(w => w.opens).map((w, _, __, i = G.wires.indexOf(w)) => ({ i, w, sides: [...new Set(w.opens.flatMap(([x, y]) => DIRS.map(([a, b]) => place.get(id(0, x + a, y + b)))).filter(v => v !== undefined))], devs: w.devs.map(q => ({ use: q.use, at: beside(q.x - .5, q.y - .5), x: q.x - .5, y: q.y - .5, keeps: w.keeps?.some(([x, y]) => x === q.x - .5 && y === q.y - .5) })) })),
    ...(held ? [{ i: grate, w: {}, sides: [...new Set([...gate].filter(([, i]) => i === grate).flatMap(([k]) => DIRS.map(([a, b]) => place.get(id(0, k % W + a, Math.floor(k / W) + b)))).filter(v => v !== undefined))], devs: plates.map(([x, y]) => ({ use: 'plate', at: beside(x, y), x, y })) }] : [])];
  const exits = new Set(); surf.forEach((r, y) => r.forEach((c, x) => { if (c === 'E') exits.add(place.get(id(0, x, y))); })); const start = place.get(id(0, Math.floor(G.players[0].p.x), Math.floor(G.players[0].p.y)));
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
let states = 0; data.levels.forEach((l, n) => { if (!only || l.name === only) for (const p of [1, 2]) states += study(n, p) || 0; });
if (errors.length) { console.error(errors.join('\n')); process.exit(1); } console.log(`stuck: nobody can be shut in, in ${data.levels.length} levels (${states} states)`);
