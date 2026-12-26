// Plays every level headlessly and fails if one cannot be finished. Run: node scripts/playtest.mjs [runs per level]
// 1) A route from the start to the exit exists, through water if needed. 2) From every tile and corner of every pool,
// diving leaves the player free to move, and a surfacing tile is in reach. 3) No bot run gets lost or runs out of time.
import { createSim } from '../sim.js';
import { loadData, play, route } from './lib/bot.mjs';
const data = loadData(), runs = +process.argv[2] || 6, errors = [];
const isExit = (sim) => (l, x, y) => l === 'surf' && (sim.G.layer === 'surf' ? sim.G.map : sim.G.layers.surf.map)[y][x] === 'E';
data.levels.forEach((L, level) => {
  const sim = createSim(data); sim.load(level); const { G } = sim;
  const open = { solved: true, keys: true, walls: !!L.solve?.some(q => q.send) }; // a level whose way out has to be blown open
  if (!route(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: no route from start to exit`);
  if (L.map.some(r => r.includes('d')) && !route(sim, data, { solved: true, goal: (l, x, y) => (l === 'surf' ? L.map : L.under)[y][x] === 'k' })) errors.push(`${L.name}: the key cannot be reached without opening its door`);
  if (L.under) L.map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!data.floors[ch]?.deep) return;
    for (const [ox, oy] of [[.5, .5], [.05, .5], [.95, .5], [.5, .05], [.5, .95], [.05, .05], [.95, .95]]) {
      sim.load(level); if (sim.solid(x + ox - .28, y + oy) || sim.solid(x + ox + .28, y + oy) || sim.solid(x + ox, y + oy - .28) || sim.solid(x + ox, y + oy + .28)) continue;
      G.creatures = []; G.layers.under.creatures = []; G.p.x = x + ox; G.p.y = y + oy; sim.step(1 / 30, {});
      if (G.layer !== 'under') { errors.push(`${L.name}: stepping into the pool at (${x},${y}) does not dive`); return; }
      const at = { ...G.p }; let moved = false;
      for (const [ix, iy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { sim.step(1 / 30, { ix, iy }); if (Math.hypot(G.p.x - at.x, G.p.y - at.y) > .02) moved = true; }
      if (!moved) errors.push(`${L.name}: diving at (${x + ox},${y + oy}) wedges the player in rock`);
      if (!route(sim, data, { goal: isExit(sim), ...open })) errors.push(`${L.name}: diving at (${x},${y}) leaves no way to the exit`);
    }
  }));
  let won = 0, time = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const r = play(data, { level, seed }); won += r.won; time += r.time;
    if (r.stuck || r.cause === 'time') errors.push(`${L.name} (seed ${seed}): bot gave up: ${r.stuck || 'out of time'}`);
  }
  console.log(`${String(level + 1).padStart(2)} ${L.name.padEnd(18)} careful bot: ${won}/${runs} won, ${(time / runs).toFixed(0)}s average`);
});
if (errors.length) { console.error([...new Set(errors)].slice(0, 20).map(e => 'playtest: ' + e).join('\n')); process.exit(1); }
console.log('playtest OK: every level can be finished');
