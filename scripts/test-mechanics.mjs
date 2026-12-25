// One test per rule, on tiny maps. Run: node --test scripts/test-mechanics.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
import { createSim } from '../sim.js';
import { gaitFor } from '../stick.js';
import { combine, traitConflicts, applyDifficulty } from '../content.js';
import { loadData } from './lib/bot.mjs';
const room = (...rows) => ['############', ...rows.map(r => '#' + r.padEnd(10, '.') + '#'), '############'];

test('one item at a time: pick up, swap, drop', () => {
  const { G, run } = scene(room('S.s..f....', '..........'));
  run(.8, { ix: 1 }); assert.equal(G.held, 's');
  run(.65, { ix: 1 }); assert.equal(G.held, 's', 'hand is full'); assert.equal(G.near?.ch, 'f');
  run(.05, { drop: true }); assert.equal(G.held, 'f'); assert.ok(G.items.some(i => i.ch === 's'));
  run(.05, { drop: true, ix: 0 }); assert.ok(G.held === 's' || G.held === null);
});
test('a thrown stone lands loudly and can be picked up again; a hit staggers', () => {
  const { G, run } = scene(room('S.........', '..........')); G.held = 's';
  run(.05, { act: true, aim: 0, aimDist: 4 }); assert.equal(G.held, null); assert.equal(G.shots.length, 1);
  run(.5); assert.equal(G.shots.length, 0); assert.ok(G.items.some(i => i.ch === 's' && i.x > 5));
  const b = scene(room('S....X....', '..........')); b.G.held = 's'; b.run(.6, { act: true, aim: 0, torch: true }); assert.ok(b.G.creatures[0].stun > 0);
});
test('a Hound goes to a thrown stone, not to you', () => {
  const { G, run } = scene(room('S...H....s', '..........')); G.items = []; G.held = 's'; const h = G.creatures[0];
  run(.05, { act: true, aim: 0, aimDist: 6 }); run(2); assert.ok(h.x > 5.5, `hound at ${h.x}`);
});
test('shove costs stamina, staggers, and cannot be chained', () => {
  const { G, run, T } = scene(room('SX........', '..........')); const c = G.creatures[0];
  run(.05, { act: true, aim: 0 }); assert.ok(c.stun > 0 && G.stamina < T.staminaMax); assert.equal(G.hp, T.healthMax);
  run(1.4); const before = c.stun; run(.05, { act: true, aim: 0 }); assert.ok(!(c.stun > before));
});
test('flares light monsters: Weepers freeze', () => {
  const { G, run } = scene(room('S......W..', '..........')); G.torchOn = false; G.flares.push({ x: 8.5, y: 1.5, r: 3.6, t: 9 }); const x = G.creatures[0].x;
  run(1); assert.ok(Math.abs(G.creatures[0].x - x) < .01);
});
test('bait distracts eaters', () => {
  const { G, run } = scene(room('S........X', '..........', '..........')); G.torchOn = false; G.held = 'm';
  run(.05, { act: true, aim: 0, aimDist: 5 }); run(3); assert.ok(G.creatures[0].feed); assert.equal(G.hp, 2);
});
test('a boulder pushes along a tunnel, flattens spikes and blocks monsters', () => {
  const { G, run } = scene(['############', '#S..O...^..#', '#.......^..#', '############']);
  run(6, { ix: 1 }); const b = G.objects[0]; assert.ok(b.x > 8, `boulder at ${b.x}`); assert.equal(G.map[1][8], '.'); assert.equal(G.hp, 2);
});
test('dragging pulls a crate out of a corner', () => {
  const { G, run } = scene(room('S........c', '..........')); G.p.x = 9.5; const x = G.objects[0].x;
  run(.1, { act: true, hold: true, aim: 0 }); assert.ok(G.grab); run(1, { ix: -1, hold: true }); assert.ok(G.objects[0].x < x - 1, `crate at ${G.objects[0].x}`);
});
test('a crate on the plate holds the grate open', () => {
  const { G, run } = scene(room('S.c.p...g.', '........g.'));
  assert.ok(!G.gateOpen); run(1.15, { ix: 1 }); assert.ok(G.gateOpen, `crate at ${G.objects[0].x}`); run(.1); assert.ok(G.gateOpen);
});
test('a locked door opens only with the key in hand', () => {
  const { G, run } = scene(room('S..d......', '...d......'));
  run(1.5, { ix: 1 }); assert.equal(G.map[1][4], 'd'); G.held = 'k'; run(.2, { ix: 1 }); assert.equal(G.map[1][4], '.'); assert.equal(G.map[2][4], '.'); assert.equal(G.held, null);
});
test('tonic kills fear; air sack refills air under water only', () => {
  const { G, run } = scene(room('S.........', '..........')); G.fear = 1; G.held = 't'; run(.05, { act: true }); assert.equal(G.fear, 0);
  G.held = 'a'; run(.05, { act: true }); assert.equal(G.held, 'a'); G.layer = 'under'; G.o2 = 10; run(.05, { act: true }); assert.ok(G.o2 > 80); assert.equal(G.held, null);
});
test('a bandage heals a wound, stops the bleeding, and is not wasted when healthy', () => {
  const { G, run, T } = scene(room('S.........', '..........')); G.held = 'b'; run(.05, { act: true }); assert.equal(G.held, 'b');
  G.hp = 1; run(.1); assert.ok(G.blood.length > 0); run(.05, { act: true }); assert.equal(G.hp, T.healthMax); const n = G.blood.length; run(2); assert.equal(G.blood.length, n);
});
test('bandage count follows the difficulty', () => {
  const map = room('S...b...n.', '..........'), count = t => { const s = scene(map); Object.assign(s.T, t); s.sim.load(0); return s.G.items.filter(i => i.ch === 'b').length; };
  assert.equal(count({}), 1); assert.equal(count({ bandagesPerLevel: 2 }), 2);
});
test('a hunting monster calls: hearers come, others wake and search, some never answer', () => {
  const { G, run, log } = scene(['##############', '#S...X#..H..W#', '#.....#.....M#', '#............#', '#............#', '##############']); G.torchOn = false; const at = id => G.creatures.find(c => c.def.id === id), h = at('H'), w = at('W');
  G.creatures.forEach(c => { if (c !== at('X')) c.stun = 0; }); run(.1); const call = log.find(e => e[0] === 'call'); assert.ok(call); assert.ok(G.rings.some(r => r.call));
  assert.ok(h.target, 'the Hound heard it'); assert.ok(!at('M').search, 'Mothrit never answers'); assert.ok(dist(w, at('X')) > at('X').def.call || w.search || w.go);
});
test('a woken monster gives up after a while', () => {
  const { G, run } = scene(['##############', '#S#.........X#', '#.#..........#', '#.#..........#', '##############']); const c = G.creatures[0]; c.search = { t: 2, x: 5.5, y: 2.5, f: null };
  c.search.f = new Int16Array(14 * 5).fill(0); run(.5); assert.ok(c.search); run(2); assert.equal(c.search, null);
});
test('loud steps leave a trail a Hound follows; soft steps leave none', () => {
  const map = ['################', '#S.............#', '#..............#', '#H.............#', '#..............#', '################'];
  const a = scene(map); a.G.creatures[0].stun = 1; a.run(1.2, { ix: 1, sprint: true }); assert.ok(a.G.trail.length > 3); a.G.p.y = 4.4; a.run(2.5); assert.ok(a.G.creatures[0].x > 4, `hound at ${a.G.creatures[0].x}`);
  const b = scene(map); b.G.creatures = []; b.run(2, { ix: 1 }); assert.equal(b.G.trail.length, 0);
});
test('monsters combine only when their traits do not fight', () => {
  const d = loadData(), by = id => d.creatures.find(c => c.id === id);
  assert.equal(combine(by('W'), by('X'), d.traits), null, 'freeze + flee'); assert.equal(combine(by('H'), by('Z'), d.traits), null, 'hearing + aimless');
  const m = by('2'); assert.deepEqual(m.parts, ['W', 'G']); assert.ok(m.traits.includes('freezeWhenLit') && m.traits.includes('dimsTorch')); assert.equal(traitConflicts(m.traits, d.traits).length, 0);
});
// How far a monster comes towards you (tiles, minus is away) and what it does to the torch, in two seconds. You stand still.
const watch = (id, set = {}, secs = 2) => {
  const { G, run } = scene(room('S......' + id + '..', '..........', '..........')); G.creatures[0].cool = 0; const m = G.creatures[0], x0 = m.x, y0 = m.y, d0 = dist(m, G.p), b = G.battery;
  for (let t = 0; t < secs && G.state === 'play' && dist(m, G.p) > 1; t += .1) { Object.assign(G, set); run(.1); }
  return { closer: d0 - dist(m, G.p), moved: Math.hypot(m.x - x0, m.y - y0), drained: b - G.battery, dim: G.torchDim };
};
const DARK = { torchOn: false }, LIT = { torchOn: true, battery: 100 };
test('every monster keeps its one rule', () => {
  assert.ok(watch('W', DARK).closer > 2 && watch('W', LIT).moved < .1, 'Weeper: comes in the dark, stops in the light');
  assert.ok(watch('H', DARK).moved < .1, 'Hound: a quiet person is not heard'); assert.ok(watch('C', DARK).moved < .1, 'Clicker: the same');
  for (const id of ['H', 'C']) { const { G, run } = scene(room('S......' + id + '..', '..........')); G.torchOn = false; const x = G.creatures[0].x; G.events.push({ x: 2.5, y: 1.5, r: 9, t: .5 }); run(.6); assert.ok(G.creatures[0].x < x - .5, id + ' goes to a noise'); }
  assert.ok(watch('X', DARK).closer > 2 && watch('X', LIT).closer < 0, 'Shade: hunts in the dark, backs away from light');
  const away = (id, on) => { // how far off it stays, averaged over 24 runs
     let sum = 0; for (let s = 1; s <= 24; s++) { const { G, run } = scene(room('S......' + id + '..', '..........', '..........'), {}, s); G.torchOn = on; for (let i = 0; i < 10; i++) { run(.3); sum += dist(G.creatures[0], G.p) / 240; } } return sum; };
  assert.ok(watch('M', DARK).moved > .3 && away('M', true) < away('M', false) - .8, 'Mothrit: never stops, and only a lit torch draws it');
  assert.ok(watch('G', LIT).dim > watch('W', LIT).dim, 'Gloom: weakens the torch');
  assert.ok(watch('Z', DARK).moved > .5 && away('Z', false) > away('W', false) + 1.5, 'Serpent: wanders, but does not hunt you');
  assert.ok(watch('F', { ...DARK, fear: 0 }).moved < .1 && watch('F', { ...DARK, fear: 1 }).closer > 2, 'Dread: only comes when you are scared');
  assert.ok(watch('L', { ...DARK, hp: 2 }).moved < .1 && watch('L', { ...DARK, hp: 1 }).closer > 1.5, 'Bloodgill: only comes for the bleeding');
  assert.ok(watch('2', DARK).closer > 1 && watch('2', DARK).dim > .1 && watch('2', LIT).moved < .1, 'Mourner: stops in the light, and weakens the torch when close');
});
test('a Wick drinks from a lit torch, and only a lit one', () => {
  const drink = on => { const { G, run } = scene(room('S..U......', '..........')); G.torchOn = on; const b = G.battery; run(1); return b - G.battery; }; assert.ok(drink(true) > 10); assert.ok(drink(false) < 1);
});
test('a Mothrit takes torch charge and never health', () => {
  const { G, run } = scene(room('S.M.......', '..........')), m = G.creatures[0]; m.x = G.p.x + .2; m.y = G.p.y; run(.1); assert.ok(G.battery < 70, `torch at ${G.battery}`); const b = G.battery; run(.5); assert.equal(G.hp, 2); assert.ok(G.battery > b - 5, 'not twice in a row');
});
test('Patience comes from any distance, which nothing else does', () => {
  const far = id => { const m = '#S' + '.'.repeat(38) + id + '#', { G, run } = scene(['#'.repeat(42), m, '#' + '.'.repeat(40) + '#', '#'.repeat(42)]), x = G.creatures[0].x; G.torchOn = false; run(2); return x - G.creatures[0].x; };
  assert.ok(far('T') > .5); assert.ok(far('W') < .1);
});
test('Patience arrives late, and comes whatever you do', () => {
  const d = loadData(), n = d.levels.findIndex(L => L.timed), sim = createSim(d, { rng: () => .5 }), { G } = sim; sim.load(n); const after = d.levels[n].timed[0].after; G.creatures = [];
  const run = s => { for (let t = 0; t < s && G.state === 'play'; t += .05) sim.step(.05, {}); }, it = () => G.creatures.find(c => c.def.id === 'T');
  run(after - 2); assert.ok(!it()); run(4); assert.ok(it(), 'it is here'); assert.ok(G.torchOn && G.hp === 1, 'light does not stop it: it bit');
});
test('a Lamplicker both hears you and drains the torch', () => {
  const { G, run } = scene(room('S....1....', '..........')); G.events.push({ x: 2.5, y: 1.5, r: 9, t: .5 }); const x = G.creatures[0].x, b = G.battery; run(.6); assert.ok(G.creatures[0].x < x - .3);
  const a = scene(room('S..1......', '..........')); a.run(1); const c = scene(room('S..H......', '..........')); c.run(1); assert.ok(a.G.battery < c.G.battery - 5);
});
test('a saved run comes back with its level, torch, item and stats', () => {
  const { G, sim, run } = scene(room('S.........', '..........')); G.battery = 60; G.held = 's'; sim.load(1); const saved = JSON.parse(JSON.stringify(sim.saveRun()));
  assert.equal(saved.level, 1); sim.load(0); assert.equal(G.held, null); sim.restore(saved); assert.equal(G.level, 1); assert.equal(G.held, 's'); assert.equal(Math.round(G.battery), 60);
  sim.restore({ level: 99, battery: 'x', held: 'nope' }); assert.equal(G.level, 1); assert.equal(G.held, null);
});
test('retrying does not count a page twice', () => {
  const { G, sim, run } = scene(room('S.D.......', '..........')); run(1, { ix: 1 }); assert.equal(G.run.pages, 1); sim.load(0, true); assert.equal(G.run.pages, 0); run(1, { ix: 1 }); assert.equal(G.run.pages, 1);
});
test('difficulty changes tunables and changes them back', () => {
  const d = loadData(), base = d.T.batteryDrainPerSec; applyDifficulty(d, 'hard'); assert.ok(d.T.batteryDrainPerSec > base && d.T.monsterSpeedMult > 1); applyDifficulty(d, 'normal'); assert.equal(d.T.batteryDrainPerSec, base); assert.ok(!(d.T.monsterSpeedMult > 1));
});
test('endless mode goes deeper after each exit and never runs out', () => {
  const d = loadData(), depths = []; let wins = 0; const sim = createSim(d, { emit: t => { if (t === 'win') wins++; } }); sim.setSource(n => { depths.push(n + 1); return { ...d.levels[0], name: 'depth ' + (n + 1) }; }); sim.load(0);
  for (let i = 0; i < 12; i++) { sim.G.map[Math.floor(sim.G.p.y)][Math.floor(sim.G.p.x)] = 'E'; sim.step(1 / 30, {}); }
  assert.deepEqual(depths, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]); assert.equal(wins, 0); sim.setSource(null); sim.load(0); assert.equal(sim.G.L.name, d.levels[0].name);
});
test('running turns you the way you go; walking and throwing keep your aim', () => {
  const { G, run } = scene(room('....S.....', '..........')), back = Math.PI;
  run(.3, { ix: 1, aim: back }); assert.ok(Math.abs(Math.abs(G.face) - back) < .01, 'walking backwards keeps the aim');
  run(.3, { ix: 1, aim: back, sprint: true }); assert.ok(Math.abs(G.face) < .01, `facing ${G.face} while running`);
  G.held = 's'; run(.02, { ix: 1, aim: back, aimDist: 4, sprint: true, act: true }); assert.ok(G.shots[0].vx < 0, 'thrown behind you');
  run(.3, { ix: 1, aim: back, sprint: true }); assert.ok(Math.abs(G.face) < .01); run(.1, { aim: back }); assert.ok(Math.abs(Math.abs(G.face) - back) < .01, 'back to your aim');
});
test('sneaking is slow and quiet, on the surface and under water; running wins if you ask for both', () => {
  const map = room('S.........', '..........'), go = input => { const s = scene(map), x = s.G.p.x; s.run(1, { ix: 1, ...input }); return { far: s.G.p.x - x, loud: Math.max(0, ...s.G.events.map(e => e.r)), G: s.G }; };
  const sneak = go({ sneak: true }), walk = go({}), both = go({ sneak: true, sprint: true }); assert.ok(sneak.far < walk.far * .6 && sneak.far > .5); assert.ok(sneak.loud > 0 && sneak.loud < walk.loud / 2); assert.ok(both.far > walk.far && !both.G.sneaking);
  const dive = input => { const s = scene(map); s.G.layers.under = { ...s.G.layers.surf }; s.G.layer = 'under'; const x = s.G.p.x; s.run(.5, { ix: 1, ...input }); return s.G.p.x - x; }; assert.ok(dive({ sneak: true }) < dive({}) * .6);
});
test('a Hound hears you walk past, not sneak past', () => {
  const pass = sneak => { const s = scene(room('S.........', '..........', '..H.......')); s.G.torchOn = false; s.run(1, { ix: 1, sneak }); return !!s.G.creatures[0].target; };
  assert.equal(pass(true), false); assert.equal(pass(false), true);
});
test('sneaking lowers the torch: shorter, narrower, the same drain, and up again after', () => {
  const lit = sneak => { const s = scene(room('S.........', '..........')); s.run(1, { aim: 0, sneak }); return s; }, a = lit(true), b = lit(false), x = a.G.p.x, y = a.G.p.y;
  assert.ok(b.sim.inBeam(x + 6, y) && !a.sim.inBeam(x + 6, y) && a.sim.inBeam(x + 2, y)); assert.ok(a.sim.coneHalf() < b.sim.coneHalf()); assert.equal(a.G.battery, b.G.battery);
  a.run(1, { aim: 0 }); assert.ok(a.sim.inBeam(x + 6, y));
});
test('the touch stick: middle sneaks, ring walks, past it runs, and a thumb on a border does not flicker', () => {
  const S = loadData().T.stick, at = (k, was, edge) => gaitFor(S, was, k * S.radius, edge); assert.equal(at(0), undefined); assert.equal(at(.3), 'sneak'); assert.equal(at(0, 'walk'), 'sneak'); assert.equal(at(.8), 'walk'); assert.equal(at(1), 'walk', 'on the ring itself'); assert.equal(at(1.4), 'run');
  assert.equal(at(S.run - .02, 'run'), 'run'); assert.equal(at(S.run - .02, 'walk'), 'walk'); assert.equal(at(S.sneak + .02, 'sneak'), 'sneak'); assert.equal(at(S.sneak + .02, 'walk'), 'walk'); assert.equal(at(.7, 'walk', true), 'run', 'no room to drag further');
});
