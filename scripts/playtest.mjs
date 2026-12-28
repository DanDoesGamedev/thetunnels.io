// Plays every level headlessly and fails if one cannot be finished. Run: node scripts/playtest.mjs [runs per level]
// 1) A route from the start to the exit exists, through water if needed. 2) From every tile and corner of every pool,
// diving leaves the player free to move, and a surfacing tile is in reach. 3) No bot run gets lost or runs out of time.
import { createSim } from '../sim.js';
import { loadData, play, route } from './lib/bot.mjs';
import { turnFor } from '../route.js';
const data = loadData(), runs = +process.argv[2] || 6, errors = [];
const reach = (sim, data, how) => route(sim, data, how) || turnFor(sim, data, how); // as the water stands now, or after turning sluice wheels
const isExit = (sim) => (l, x, y) => l === 'surf' && (sim.G.layer === 'surf' ? sim.G.map : sim.G.layers.surf.map)[y][x] === 'E';
data.levels.forEach((L, level) => {
  const sim = createSim(data); sim.load(level); const { G } = sim;
  const open = { solved: true, keys: true, walls: !!L.solve?.some(q => q.send) || L.map.some(r => [...r].some(c => data.gates[c]?.topples || data.gates[c]?.opens === 'shove')) }; // a level whose way out has to be blown open, or has a loose wall or a crystal pillar in it that a few shoves bring down
  if (!reach(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: no route from start to exit`);
  if (L.map.some(r => r.includes('d')) && !reach(sim, data, { solved: true, goal: (l, x, y) => (l === 'surf' ? L.map : L.under)[y][x] === 'k' })) errors.push(`${L.name}: the key cannot be reached without opening its door`);
  if (L.under) L.map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!data.floors[ch]?.deep) return;
    for (const [ox, oy] of [[.5, .5], [.05, .5], [.95, .5], [.5, .05], [.5, .95], [.05, .05], [.95, .95]]) {
      sim.load(level); if (sim.solid(x + ox - .28, y + oy) || sim.solid(x + ox + .28, y + oy) || sim.solid(x + ox, y + oy - .28) || sim.solid(x + ox, y + oy + .28)) continue;
      G.creatures = []; G.layers.under.creatures = []; G.p.x = x + ox; G.p.y = y + oy; sim.step(1 / 30, {});
      if (G.layer !== 'under') { errors.push(`${L.name}: stepping into the pool at (${x},${y}) does not dive`); return; }
      const at = { ...G.p }; let moved = false;
      for (const [ix, iy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { sim.step(1 / 30, { ix, iy }); if (Math.hypot(G.p.x - at.x, G.p.y - at.y) > .02) moved = true; }
      if (!moved) errors.push(`${L.name}: diving at (${x + ox},${y + oy}) wedges the player in rock`);
      if (!reach(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: diving at (${x},${y}) leaves no way to the exit`);
    }
  }));
  if (L.map.join('').includes('&')) { // with the planks gone there is still a way: from the start to the key and the exit, and back from the far side
    sim.load(level); for (const br of G.bridges) for (const q of br.tiles) G.map[q.y][q.x] = 'w';
    if (!reach(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: with the bridge down there is no way to the exit`);
    if (L.map.some(r => r.includes('k'))) { const k = G.items.find(i => i.ch === 'k'); if (!reach(sim, data, { solved: true, goal: (l, x, y) => l === 'surf' && L.map[y][x] === 'k' })) errors.push(`${L.name}: with the bridge down the key is out of reach`); else { G.p = { x: k.x, y: k.y }; if (!reach(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: with the bridge down there is no way back with the key`); } }
  }
  if (L.under) L.under.forEach((row, y) => [...row].forEach((ch, x) => { // no way up may leave you shut in, whatever has fallen by then
    if (ch !== 'x') return; sim.load(level); for (const br of G.bridges) for (const q of br.tiles) G.map[q.y][q.x] = 'w'; if (sim.tileSolid(G.map[y][x])) return; G.p = { x: x + .5, y: y + .5 }; if (!reach(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: climbing out at (${x},${y}) leaves no way to the exit`);
  }));
  sim.load(level); if (G.flood) { // wherever the water catches you, there is a way up near enough to reach on one breath and before it is gone
    const F = G.flood, T = data.T; for (const q of F.tiles) { if (q.below === '#' || q.below === 'x') errors.push(`${L.name}: under the flood room, (${q.x},${q.y}) must be open water`); G.map[q.y][q.x] = 'w'; G.layers.under.map[q.y][q.x] = q.below; }
    for (const q of F.tiles) { G.p = { x: q.x + .5, y: q.y + .5 }; const up = route(sim, data, { layer: 'under', goal: (l, x, y) => l === 'under' && G.layers.under.map[y][x] === 'x' }); if (!up || up.path.length / (T.playerSpeed * T.swimMult) > T.flood.fullSecs) errors.push(`${L.name}: no way up near (${q.x},${q.y})`); }
  }
  let won = 0, time = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const r = play(data, { level, seed }); won += r.won; time += r.time;
    if (r.stuck || r.cause === 'time') errors.push(`${L.name} (seed ${seed}): bot gave up: ${r.stuck || 'out of time'}`);
  }
  console.log(`${String(level + 1).padStart(2)} ${L.name.padEnd(18)} careful bot: ${won}/${runs} won, ${(time / runs).toFixed(0)}s average`);
});
if (errors.length) { console.error([...new Set(errors)].slice(0, 20).map(e => 'playtest: ' + e).join('\n')); process.exit(1); }
console.log('playtest OK: every level can be finished');
