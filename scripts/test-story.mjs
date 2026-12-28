// The road through the story and its forks (story.js, data/route.json). Run: node --test scripts/test-story.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../sim.js';
import { forkAfter, levelBefore, nextLevel, openLevels, roads, routes } from '../story.js';
import { loadData } from './lib/bot.mjs';
const data = loadData(), { levels } = data, named = n => levels.findIndex(L => L.name === n), last = b => levels.findLastIndex(L => L.biome.id === b), first = b => levels.findIndex(L => L.biome.id === b), fork = last('tunnels');
const leave = (sim, to) => { const { G } = sim, f = G.L.forks?.find(q => q.to === to); let at = f?.at; if (!at) G.map.forEach((r, y) => r.forEach((c, x) => { if (c === 'E') at = [x, y]; })); G.creatures = []; for (const P of G.players) P.p = { x: at[0] + .5, y: at[1] + .5 }; sim.step(1 / 30, G.players.map(() => ({}))); };

test('every way through starts and ends together, and is in order', () => {
  const all = routes(data); assert.equal(all.length, 4, 'two choices of two'); for (const w of all) { assert.equal(w[0], 0); assert.equal(w.at(-1), levels.length - 1); assert.deepEqual([...w].sort((a, b) => a - b), w); }
  assert.equal(new Set(all.flat()).size, levels.length); assert.ok(roads(data).every(s => s.length), 'a place with no levels is passed over');
});
test('the numbers of the levels', () => { assert.equal(levels[0].no, '1.1'); assert.equal(levels[first('mines')].no, '2A.1'); assert.equal(levels[first('flooded')].no, '2B.1'); assert.equal(levels[first('crystal')].no, '3.1'); assert.equal(new Set(levels.map(L => L.no)).size, levels.length); });
test('a level before a choice has a way out for each, and no other level has', () => levels.forEach((L, i) => {
  const steps = data.route.steps, unbuilt = levels[i + 1]?.biome !== L.biome ? (steps[steps.findIndex(s => s.includes(L.biome.id)) + 1] || []) : [], built = unbuilt.filter(b => levels.some(q => q.biome.id === b)), later = unbuilt.length > 1 && built.length < 2 ? unbuilt : []; // places that are still to be built: the ways out are there, and lead on together until then
  assert.deepEqual((L.forks || []).map(f => f.to), forkAfter(data, i) || later, L.name); for (const f of L.forks || []) { assert.equal(L.map[f.at[1]][f.at[0]], 'E', L.name); if (later.length) assert.equal(levels[nextLevel(data, i, f.to)].biome.id, built[0] || 'blackstone'); else assert.ok(data.biomes.rows.find(b => b.id === f.to).beyond); assert.ok(data.exits.rows.some(e => e.id === f.exit)); }
}));
test('the way out you take is the place you go to, and the next way in is its other end', () => {
  for (const to of ['mines', 'flooded']) {
    const sim = createSim(data), { G } = sim; sim.restore({ name: levels[fork].name }); leave(sim, to); assert.equal(G.level, first(to)); assert.deepEqual(G.run.took, [to]); assert.equal(G.L.enter.id, levels[fork].forks.find(f => f.to === to).exit);
    const saved = JSON.parse(JSON.stringify(sim.saveRun())), later = createSim(data); later.restore(saved); assert.equal(later.G.level, first(to)); assert.deepEqual(later.G.run.took, [to], 'the save remembers the way');
    sim.load(last(to)); leave(sim); assert.equal(G.L.biome.id, 'crystal'); assert.equal(levelBefore(data, G.level, G.run.took), last(to));
  }
});
test('two players: the first one out chooses, and the other way out is shut', () => {
  const said = [], sim = createSim(data, { emit: (t, v) => t === 'say' && said.push(v) }), { G } = sim; sim.setPlayers(2); sim.load(fork); G.creatures = []; const [a, b] = G.players, [m, f] = G.L.forks, at = q => ({ x: q.at[0] + .5, y: q.at[1] + .5 }), step = () => sim.step(1 / 30, [{}, {}]);
  a.p = at(f); step(); assert.equal(a.layer, 'out'); b.p = at(m); step(); assert.equal(G.level, fork, 'not that way'); b.p = at(f); step(); assert.equal(G.level, first(f.to));
});
test('the story ends once', () => { assert.equal(nextLevel(data, levels.length - 1), -1); for (const w of routes(data)) { const been = []; for (let i = 0; i >= 0; i = nextLevel(data, i, levels[w[been.length]]?.biome.id)) been.push(i); assert.deepEqual(been, w); } });
test('where you may start: as far as you have been, and the other side of a fork', () => {
  const open = (...n) => openLevels(data, new Set(n)), mines = first('mines'), flooded = first('flooded');
  assert.deepEqual([...open()], [0]); const early = open(levels[2].name); assert.ok(early.has(1) && early.has(2) && !early.has(3));
  const inMines = open(levels[mines + 1].name); assert.ok(inMines.has(fork) && inMines.has(mines + 1) && !inMines.has(mines + 2)); assert.ok(inMines.has(flooded) && !inMines.has(flooded + 1), 'only the first level of the way not taken');
  assert.ok(open(levels[first('crystal')].name).has(flooded)); assert.ok(open(undefined, 'a level that is gone').has(0));
});
