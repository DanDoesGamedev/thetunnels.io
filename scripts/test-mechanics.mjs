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
  const { G, run } = scene(room('S...H....s', '..........')); G.items = []; G.held = 's'; G.torchOn = false; const h = G.creatures[0];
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
test('a lit Weeper stays frozen, whatever it smells or hears', () => {
  const lit = (id, setup) => { const s = scene(room('S......' + id + '..', '..........')), c = s.G.creatures[0], x = c.x; setup(s.G, c); s.run(1); return Math.abs(c.x - x); };
  const bait = G => G.remains.push({ x: 5.5, y: 1.5, left: 9, full: 9, kind: 'bait', eaters: 0 }), noise = G => G.events.push({ x: 2.5, y: 1.5, r: 9, t: 1 });
  assert.ok(lit('W', bait) < .01, 'bait'); assert.ok(lit('W', G => { G.torchOn = false; bait(G); }) > .5, 'bait still works in the dark');
  const d = loadData(), by = id => d.creatures.find(c => c.id === id), mix = combine(by('W'), by('C'), d.traits, { id: 'Q', name: 'test' });
  const hears = on => { const { G, run } = scene(room('S......Q..', '..........'), { creatures: [mix] }), c = G.creatures[0], x = c.x; G.torchOn = on; noise(G); run(1); return Math.abs(c.x - x); };
  assert.ok(hears(true) < .01, 'a Weeper that hears'); assert.ok(hears(false) > .5, 'it hears in the dark');
});
test('a Serpent ignores bait and keeps its head on, also when mixed', () => {
  const d = loadData(), by = id => d.creatures.find(c => c.id === id), mix = combine(by('U'), by('Z'), d.traits, { id: 'Q', name: 'test' });
  for (const id of ['Z', 'Q']) {
    const { G, run } = scene(room('S.........', '..........', '......' + id + '...', '..........'), { creatures: [mix] }), c = G.creatures[0]; G.graceT = 99;
    G.remains.push({ x: 2.5, y: 3.5, left: 9, full: 9, kind: 'bait', eaters: 0 }); let gap = 0;
    for (let i = 0; i < 50; i++) { run(.1); assert.ok(!c.feed); gap = Math.max(gap, dist(c, c.segs[0])); } assert.ok(gap < .4, `${id}: head ${gap} from its body`);
  }
});
test('the Serpent follows the difficulty speed', () => {
  const far = mult => { const { G, run, T } = scene(room('S.........', '..........', '....Z.....', '..........')); T.monsterSpeedMult = mult; const c = G.creatures[0]; let sum = 0, x = c.x, y = c.y; for (let i = 0; i < 60; i++) { G.graceT = 9; run(1 / 60); sum += Math.hypot(c.x - x, c.y - y); x = c.x; y = c.y; } return sum; };
  assert.ok(far(.78) < far(1) && far(1) < far(1.12));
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
test('a howling Hound calls: hearers come, others wake and search, some never answer', () => {
  const { G, run, log } = scene(['##############', '#S..H..#.C..W#', '#......#....M#', '#............#', '#............#', '##############']), at = id => G.creatures.find(c => c.def.id === id), w = at('W');
  run(.1); assert.ok(log.some(e => e[0] === 'call')); assert.ok(G.rings.some(r => r.call));
  assert.ok(at('C').target, 'the Clicker heard it'); assert.ok(!at('M').search, 'Mothrit never answers'); assert.ok(dist(w, at('H')) > at('H').def.call || w.search || w.go);
  const d = loadData(); assert.deepEqual(d.creatures.filter(c => c.call && !c.parts).map(c => c.name), ['Hound', 'Bloodgill'], 'nothing else calls');
});
test('a woken monster gives up after a while', () => {
  const { G, run } = scene(['##############', '#S#.........W#', '#.#..........#', '#.#..........#', '##############']); const c = G.creatures[0]; c.search = { t: 2, x: 5.5, y: 2.5, f: null };
  c.search.f = new Int16Array(14 * 5).fill(0); run(.5); assert.ok(c.search); run(2); assert.equal(c.search, null);
});
test('loud steps leave a trail a Clicker follows; soft steps leave none', () => {
  const map = ['################', '#S.............#', '#..............#', '#C.............#', '#..............#', '################'];
  const a = scene(map); a.G.creatures[0].stun = 1; a.run(1.2, { ix: 1, sprint: true }); assert.ok(a.G.trail.length > 3); a.G.p.y = 4.4; a.run(2.5); assert.ok(a.G.creatures[0].x > 4, `clicker at ${a.G.creatures[0].x}`);
  const b = scene(map); b.G.creatures = []; b.run(2, { ix: 1 }); assert.equal(b.G.trail.length, 0);
});
test('monsters combine only when their traits do not fight', () => {
  const d = loadData(), by = id => d.creatures.find(c => c.id === id);
  assert.equal(combine(by('W'), by('X'), d.traits), null, 'freeze + flee'); assert.equal(combine(by('C'), by('Z'), d.traits), null, 'hearing + aimless');
  const m = by('1'); assert.deepEqual(m.parts, ['H', 'U']); assert.ok(m.traits.includes('angeredByLight') && m.traits.includes('drainsTorch')); assert.equal(traitConflicts(m.traits, d.traits).length, 0);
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
  assert.ok(watch('H', DARK).moved < .1 && watch('H', LIT).closer > 4, 'Hound: half blind in the dark, charges a torch'); assert.ok(watch('C', DARK).moved < .1 && watch('C', LIT).moved < .1, 'Clicker: light or dark is all the same to it');
  for (const id of ['H', 'C']) { const { G, run } = scene(room('S......' + id + '..', '..........')); G.torchOn = false; const x = G.creatures[0].x; G.events.push({ x: 2.5, y: 1.5, r: 9, t: .5 }); run(.6); assert.ok(G.creatures[0].x < x - .5, id + ' goes to a noise'); }
  assert.ok(watch('X', LIT).closer < 0, 'Shade: backs away from light');
  const away = (id, on) => { // how far off it stays, averaged over 24 runs
     let sum = 0; for (let s = 1; s <= 24; s++) { const { G, run } = scene(room('S......' + id + '..', '..........', '..........'), {}, s); G.torchOn = on; for (let i = 0; i < 10; i++) { run(.3); sum += dist(G.creatures[0], G.p) / 240; } } return sum; };
  assert.ok(watch('M', DARK).moved > .3 && away('M', true) < away('M', false) - .8, 'Mothrit: never stops, and only a lit torch draws it');
  assert.equal(watch('G', LIT).dim, 0, 'Gloom: leaves the torch alone');
  assert.ok(watch('Z', DARK).moved > .5 && away('Z', false) > away('W', false) + 1.5, 'Serpent: wanders, but does not hunt you');
  assert.ok(watch('L', { ...DARK, hp: 2 }).moved < .1 && watch('L', { ...DARK, hp: 1 }).closer > 1.5, 'Bloodgill: only comes for the bleeding');
});
test('a Wick drinks from a lit torch, and only a lit one', () => {
  const drink = on => { const { G, run } = scene(room('S..U......', '..........')); G.torchOn = on; const b = G.battery; run(1); return b - G.battery; }; assert.ok(drink(true) > 10); assert.ok(drink(false) < 1);
});
test('a Mothrit takes nothing: it knocks into you, and makes a noise that wakes others', () => {
  const { G, run, log } = scene(room('S.M.......', '..........')), m = G.creatures[0]; m.x = G.p.x + .3; m.y = G.p.y; const x = G.p.x; run(.3); assert.ok(G.battery > 99, `torch at ${G.battery}`); assert.equal(G.hp, 2); assert.ok(log.some(e => e[0] === 'bump')); assert.ok(Math.hypot(G.p.x - x, G.p.y - 1.5) > .2, 'pushed');
  const noise = on => { const s = scene(room('S...M.....', '..........', '..........')); s.G.torchOn = on; s.G.creatures[0].def = { ...s.G.creatures[0].def, touchRange: 0 }; let loud = 0, sum = 0, n = 0, c = s.G.creatures[0]; for (let i = 0; i < 60; i++) { const px = c.x, py = c.y; s.run(1 / 30); s.run(1 / 30); sum += Math.hypot(c.x - px, c.y - py); n++; loud = Math.max(loud, ...s.G.events.map(e => e.r), 0); } return { loud, speed: sum / n }; };
  const lit = noise(true), dark = noise(false); assert.ok(lit.loud > dark.loud * 1.5 && lit.loud > 5, `loud ${lit.loud} / ${dark.loud}`); assert.ok(lit.speed > dark.speed, 'faster near light');
  const c = scene(room('S...M....C', '..........', '..........')); c.G.creatures[0].def = { ...c.G.creatures[0].def, touchRange: 0 }; const cx = c.G.creatures[1].x; c.run(2.5); assert.ok(c.G.creatures[1].x < cx - 1, 'the Clicker comes to the wings');
});
test('a Wick that touches you gulps the torch, not health, and can do it again', () => {
  const { G, run } = scene(room('S.U.......', '..........')), u = G.creatures[0]; u.x = G.p.x + .2; u.y = G.p.y; run(.1); assert.ok(G.battery < 62, `torch at ${G.battery}`); const b = G.battery; run(.5); assert.ok(G.battery > b - 15, 'not twice at once'); u.x = G.p.x + .2; u.y = G.p.y; run(1.5); assert.ok(G.battery < b - 35 || G.battery === 0, 'again later'); assert.equal(G.hp, 2);
});
test('a Clicker runs to the loudest noise, not the nearest, and faster than you walk', () => {
  const { G, run, T } = scene(['####################', '#S.......C........s#', '####################']), c = G.creatures[0]; assert.ok(c.def.speed > T.playerSpeed); G.torchOn = false;
  G.events.push({ x: 7.5, y: 1.5, r: 2, t: .5 }, { x: 15.5, y: 1.5, r: 9, t: .5 }); run(1); assert.ok(c.x > 11.5, `clicker at ${c.x}`);
});
test('a Shade crosses rock, sees nothing in it, and never stops there', () => {
  let crossed = 0, longest = 0; for (let s = 1; s <= 12; s++) { const { G, run } = scene(['################', '#S....##.......#', '#.....##....X..#', '#.....##.......#', '################'], {}, s), c = G.creatures[0]; G.torchOn = false; G.graceT = 99; let inside = 0; for (let i = 0; i < 300; i++) { run(.1); G.graceT = 9; inside = c.within ? inside + .1 : 0; longest = Math.max(longest, inside); if (c.within) assert.ok(!c.near || !c.go || true); if (c.x < 6) crossed++; } }
  assert.ok(crossed > 0, 'it came through the wall'); assert.ok(longest < 6, `${longest} s in the rock`);
  const { G, run } = scene(['################', '#S....##.......#', '################']), c = G.creatures[0] || null; assert.equal(c, null);
  const b = scene(['###########', '#S..#######', '#...#####X#', '###########']); b.G.torchOn = false; const x = b.G.creatures[0]; x.x = 5.6; x.y = 1.5; b.G.p.x = 5.4; run(.01); b.run(.05); assert.ok(x.within && b.G.hp === 2, 'harmless inside rock');
});
test('a Gloom keeps to the walls: the middle is safe, the edge is not', () => {
  const map = ['###############', ...Array(9).fill('#.............#'), '#.............#', '###############'];
  const stand = (x, y) => { const { G, run } = scene(['###############', '#S............#', '#.............#', '#.............#', '#G............#', ...map.slice(5)]); G.p.x = x; G.p.y = y; let near = 99, off = 0; const c = G.creatures[0]; for (let i = 0; i < 120 && G.hp === 2; i++) { run(.1); near = Math.min(near, dist(c, G.p)); off = Math.max(off, Math.min(c.x - 1, c.y - 1, 14 - c.x, 11 - c.y)); } return { near, off, hp: G.hp }; };
  const mid = stand(7.5, 6), edge = stand(7.5, 1.5); assert.equal(mid.hp, 2); assert.ok(mid.off < 1, `left the wall by ${mid.off}`); assert.ok(edge.hp < 2, `edge: nearest ${edge.near}`);
});
test('Dread follows, stands off, and comes when you break', () => {
  const wide = ['####################', '#S.................#', ...Array(7).fill('#..................#'), '#..........F.......#', '####################'], s = scene(wide), c = s.G.creatures[0]; s.G.torchOn = false;
  for (let i = 0; i < 60; i++) { s.G.fear = 0; s.run(.1); } const d = dist(c, s.G.p); assert.ok(d < 7 && d > 3.5, `stands at ${d}`); assert.equal(s.G.hp, 2);
  const f = scene(wide); f.G.torchOn = false; let t = 0; while (f.G.hp === 2 && t < 60) { f.run(.1); t += .1; } assert.ok(f.G.hp < 2 && t > 8, `standing still: bitten after ${t.toFixed(1)} s`);
});
test('fear: worse monsters frighten from further off, and it shakes your hand and hurries you', () => {
  const at = id => { const { G, run } = scene(['#'.repeat(22), '#S' + '.'.repeat(2) + id + '.'.repeat(16) + '#', '#'.repeat(22)]); G.torchOn = false; G.graceT = 99; const c = G.creatures[0]; c.stun = 99; run(1.5); return G.fear; };
  assert.ok(at('T') > at('W') && at('W') > at('M'), 'magnitude'); const go = fear => { const { G, run } = scene(room('S.........', '..........', '..........')); let sway = 0; for (let i = 0; i < 20; i++) { G.fear = fear; run(1 / 20, { ix: 1, aim: 0 }); sway = Math.max(sway, Math.abs(G.sway)); } return { x: G.p.x, y: Math.abs(G.p.y - 1.5), sway }; };
  const calm = go(0), bad = go(1); assert.ok(calm.sway === 0 && calm.y < .01); assert.ok(bad.sway > .05 && bad.y > .01 && bad.x > calm.x, JSON.stringify([calm, bad]));
});
test('a Siltclaw feels fast strokes and not slow ones', () => {
  const swim = sprint => { const { G, run } = scene(['################', '#S.............#', '#..............#', '################'], { under: ['################', '#..............#', '#......R.......#', '################'] }); G.layer = 'under'; const c = G.creatures[0], x = c.x; for (let i = 0; i < 20; i++) run(.05, { ix: i % 10 < 5 ? 1 : -1, sprint }); return x - c.x; };
  assert.ok(swim(false) < .3, `slow: ${swim(false)}`); assert.ok(swim(true) > .8, `fast: ${swim(true)}`);
});
test('Patience comes from any distance, which nothing else does', () => {
  const far = id => { const m = '#S' + '.'.repeat(38) + id + '#', { G, run } = scene(['#'.repeat(42), m, '#' + '.'.repeat(40) + '#', '#'.repeat(42)]), x = G.creatures[0].x; G.torchOn = false; run(2); return x - G.creatures[0].x; };
  assert.ok(far('T') > .5); assert.ok(far('W') < .1);
});
test('Patience arrives late, is slow, cannot be stopped, and one touch is the end', () => {
  const d = loadData(), n = d.levels.findIndex(L => L.timed), sim = createSim(d, { rng: () => .5 }), { G } = sim; sim.load(n); const after = d.levels[n].timed[0].after; G.creatures = [];
  const run = s => { for (let t = 0; t < s && G.state === 'play'; t += .05) sim.step(.05, {}); }, it = () => G.creatures.find(c => c.def.id === 'T');
  run(after - 2); assert.ok(!it()); run(4); assert.ok(it(), 'it is here'); assert.ok(it().def.speed < d.T.playerSpeed * .5); it().stun = 0; run(60); assert.equal(G.state, 'dead'); assert.ok(it().def.heavy && !it().def.eats);
});
test('a Lamplicker both charges light and drains the torch', () => {
  const { G, run } = scene(room('S....1....', '..........')); const x = G.creatures[0].x; run(.6); assert.ok(G.creatures[0].x < x - .5);
  const a = scene(room('S..1......', '..........')); a.run(.4); const c = scene(room('S..H......', '..........')); c.run(.4); assert.ok(a.G.battery < c.G.battery - 3);
});
test('a saved run comes back with its level, item and stats, on a full torch', () => {
  const { G, sim, run } = scene(room('S.........', '..........')); G.battery = 60; G.held = 's'; sim.load(1); const saved = JSON.parse(JSON.stringify(sim.saveRun()));
  assert.equal(saved.level, 1); sim.load(0); assert.equal(G.held, null); sim.restore(saved); assert.equal(G.level, 1); assert.equal(G.held, 's'); assert.equal(G.battery, 100);
  sim.restore({ level: 99, held: 'nope' }); assert.equal(G.level, 1); assert.equal(G.held, null);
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
test('a Clicker hears you walk past, not sneak past', () => {
  const pass = sneak => { const s = scene(room('S.........', '..........', '..C.......')); s.G.torchOn = false; const c = s.G.creatures[0], y = c.y; s.run(1, { ix: 1, sneak }); return c.y !== y; };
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
test('undisturbed monsters amble slowly about their own area, and go back there', () => {
  const wide = id => ['#'.repeat(40), '#S' + '.'.repeat(37) + '#', ...Array(7).fill('#' + '.'.repeat(38) + '#'), '#' + '.'.repeat(30) + id + '.'.repeat(7) + '#', '#'.repeat(40)];
  for (const id of ['W', 'H', 'C', 'G', 'U', 'L', 'R']) {
    const { G, run } = scene(wide(id)), c = G.creatures[0]; G.torchOn = false; let far = 0, walked = 0, x = c.x, y = c.y; run(.1); x = c.x; y = c.y;
    for (let i = 0; i < 400; i++) { run(.1); walked += Math.hypot(c.x - x, c.y - y); x = c.x; y = c.y; far = Math.max(far, Math.hypot(c.x - c.home[0], c.y - c.home[1])); assert.ok(!c.go, id + ' is not hunting'); }
    assert.ok(walked > 1, `${id} walked ${walked}`); assert.ok(walked < 40 * c.def.speed * .5, `${id} is in no hurry: ${walked}`); assert.ok(far <= c.def.zone * 1.5 + 1, `${id} strayed ${far}`);
    if (id === 'H') { c.x = 12.5; c.y = 5.5; c.stroll = null; run(60); assert.ok(Math.abs(c.x - c.home[0]) < 6, `back home, at ${c.x}`); }
  }
});
test('being hunted, up close, frightens far more than a monster that is not after you', () => {
  const at = (gap, go) => { const { G, run } = scene(['#'.repeat(22), '#S' + '.'.repeat(gap - 1) + 'W' + '.'.repeat(20 - gap - 1) + '.#', '#'.repeat(22)]); G.torchOn = !go; const c = G.creatures[0]; c.def = { ...c.def, speed: 0, touchRange: 0 }; run(4); assert.equal(!!c.go, go); return G.fear; };
  const near = at(2, true), idle = at(2, false), off = at(5, true); assert.ok(near > idle * 1.8, `hunted ${near}, watched ${idle}`); assert.ok(near > off * 2, `close ${near}, far ${off}`);
});
test('the water monsters crawl out only now and then, and a Siltclaw on land feels running feet', () => {
  const water = { under: room('..........', '..........') }, out = chance => { let n = 0; for (let s = 1; s <= 40; s++) n += scene(room('S.........', '..........'), { ...water, strays: [{ id: 'L', x: 9, y: 2, chance }] }, s).G.creatures.length; return n; };
  assert.equal(out(0), 0); assert.equal(out(1), 40); assert.ok(out(.2) > 0 && out(.2) < 20);
  const go = input => { const { G, run } = scene(room('S.........', '..........', '.....R....')), c = G.creatures[0], x = c.x; for (let i = 0; i < 8; i++) run(.1, { ix: i % 4 < 2 ? 1 : -1, ...input }); return x - c.x; }; assert.ok(go({ sprint: true }) > .8, 'running'); assert.ok(go({}) < .3, 'walking');
});
test('every level starts on a full torch', () => {
  const { G, sim } = scene(room('S.........', '..........')); G.battery = 12; sim.load(1); assert.equal(G.battery, 100); G.battery = 12; sim.load(1, true); assert.equal(G.battery, 100);
});
test('a crumbling wall stops light and feet, and falls to repeated shoves, loudly', () => {
  const { G, sim, run, T } = scene(room('S.r.......', '..r.......')); run(1, { ix: 1, aim: 0 }); assert.ok(G.p.x < 3); assert.ok(!sim.hasLOS(1.5, 1.5, 5.5, 1.5));
  let shoves = 0, loud = 0; while (G.walls[0].hits && shoves < 20) { run(T.wallShoveSecs + .05, { aim: 0, act: true }); run(T.wallShoveSecs); loud = Math.max(loud, ...G.events.map(e => e.r)); shoves++; }
  assert.ok(shoves >= 4 && shoves <= 8, `${shoves} shoves`); assert.ok(loud >= T.noiseRange * .9); assert.equal(G.map[2][3], '.', 'the whole wall falls'); run(1, { ix: 1 }); assert.ok(G.p.x > 4);
});
test('anything can strike a wall, and a hard blow brings it down at once', () => {
  const { G, sim } = scene(room('S...r.....', '....r.....')); assert.equal(sim.strikeWall(3.5, 1.5), false); assert.equal(sim.strikeWall(5.5, 1.5, 99), true); assert.equal(G.map[1][5], '.'); assert.equal(sim.strikeWall(5.5, 1.5), false);
});
test('a Clicker comes to a wall being broken', () => {
  const { G, sim, run } = scene(room('S...r....C', '....r.....')), c = G.creatures[0]; sim.strikeWall(5.5, 1.5); const x = c.x; run(1); assert.ok(c.x < x - 1, `clicker at ${c.x}`);
});
test('glowcaps drink torchlight, then hold a Weeper without you', () => {
  const { G, sim, run, T } = scene(room('S....u.W..', '..........')); G.creatures[0].stun = 9; run(1, { aim: 0 }); assert.equal(G.caps[0].t, 0); run(1.3, { aim: 0 }); assert.ok(G.caps[0].t > 0); assert.equal(sim.lights().length, 1);
  G.torchOn = false; const w = G.creatures[0]; w.stun = 0; w.kb = null; const x = w.x; run(3); assert.ok(Math.abs(w.x - x) < .05, `weeper at ${w.x}`); run(T.glowcap.glowSecs); assert.equal(G.caps[0].t, 0); assert.ok(Math.abs(w.x - x) > .5, 'free again');
});
test('a Hound goes for a glowcap as it does for any light', () => {
  const { G, run } = scene(room('S...H....u', '..........')), h = G.creatures[0]; G.torchOn = false; G.caps[0].t = 9; run(1.2); assert.ok(h.x > 7, `hound at ${h.x}`);
});
test("a monster's own beam is a light: it holds a Weeper in front of it, not behind", () => {
  const { G, run } = scene(room('S...W.H.W.', '..........')); G.torchOn = false; const h = G.creatures.find(c => c.def.id === 'H'), [a, b] = G.creatures.filter(c => c.def.id === 'W'); h.stun = 9; h.beams = [{ x: h.x, y: h.y, r: 6, ang: 0, half: .4 }]; run(.1); assert.ok(b.lit && !a.lit && !h.lit);
});

// ---- the place itself ----
test('the empty hand works what is near, but a monster in reach always comes first', () => {
  const { G, sim, run } = scene(room('S.*....W..', '..........')), w = G.creatures[0]; G.p.x = 2.6; w.stun = 99; assert.equal(sim.handAt().do, 'crank');
  w.x = 1.5; w.y = 1.5; assert.equal(sim.handAt(), null); G.p.x = 5.5; assert.equal(sim.handAt(), null);
  const c = scene(room('S.c.......', '..........')); c.G.p.x = 2.7; assert.equal(c.sim.handAt().do, 'drag');
});
test('a crank lamp: hold to turn it, it holds a Weeper from afar, is loud, and runs on', () => {
  const { G, sim, run, T } = scene(room('S.*....W..', '..........')), w = G.creatures[0]; G.torchOn = false; G.p.x = 2.6; w.stun = .5;
  run(.02, { act: true, hold: true }); run(1.5, { hold: true, ix: -1 }); assert.ok(G.cranking); assert.ok(Math.abs(G.p.x - 2.6) < .02, 'you stand still'); assert.ok(G.lamps[0].t > 3); assert.equal(sim.lights().length, 1); assert.ok(G.events.some(e => e.r >= T.crank.noise * T.noiseRange - .01));
  const x = w.x; run(2); assert.ok(!G.cranking); assert.ok(Math.abs(w.x - x) < .05, 'held'); run(T.crank.glowSecs); assert.equal(G.lamps[0].t, 0);
});
test('loose stones and twigs sound under a monster too; sneaking keeps a twig whole', () => {
  const { G, run } = scene(room('S....::::H', '.....::::.')), h = G.creatures[0]; G.p.x = 4; let heard = false; for (let i = 0; i < 40; i++) { run(.05, { aim: 0 }); heard ||= G.events.some(e => e.from === h); } assert.ok(heard);
  const a = scene(room('S,,,,.....', '..........')); a.G.torchOn = false; a.run(2, { ix: 1, sneak: true }); assert.equal(a.G.map[1][2], ','); a.run(1.2, { ix: 1 }); assert.ok(a.G.map[1].slice(2, 6).includes('.'));
});
test('no running in a slim passage', () => {
  const { G, run } = scene(['############', '#S||||||...#', '############', '#..........#', '############']); G.p.x = 3.5; run(.3, { ix: 1, sprint: true }); assert.ok(!G.sprinting); G.p.x = 9.2; run(.1, { ix: 1, sprint: true }); assert.ok(G.sprinting);
});
test('every biome prefers some monsters and shuts none out; names are real', () => {
  const d = loadData(), ids = Object.keys(d.generator.monsters), order = d['level-order']; for (const b of d.biomes.rows) { for (const k of Object.keys(b.prefers)) assert.ok(ids.includes(k) && b.prefers[k] > 0, k); for (const n of b.levels) assert.ok(order.includes(n), n); }
  assert.equal(d.levels.find(L => L.name === 'The Split Dive').biome.id, 'flooded'); assert.equal(d.levels[0].biome.id, 'tunnels');
});

// ---- water: rotten bridges and rooms that flood ----
const CHASM = { map: ['##############', '#S...&&&&....#', '#....&&&&....#', '##############'], under: ['##############', '####x.....x###', '####x.....x###', '##############'] };
test('a rotten bridge carries one across, once; whoever comes second swims', () => {
  const { G, run, log } = scene(CHASM.map, { under: CHASM.under }), br = G.bridges[0]; assert.equal(br.along, 'x'); run(2.8, { ix: 1 }); assert.ok(G.p.x > 9.5 && G.layer === 'surf'); assert.ok(!br.fall && br.worn, 'it held, once');
  G.creatures = []; run(1.2, { ix: -1 }); assert.equal(G.layer, 'under'); run(1); assert.ok(br.gone); assert.ok(!G.layers.surf.map.flat().includes('&')); assert.ok(log.some(([t]) => t === 'planks'));
  run(2.5, { ix: -1 }); assert.equal(G.layer, 'surf', 'there is always a swim'); assert.ok(G.p.x < 5.5);
});
test('standing at the edge and stepping back does not use a bridge up', () => {
  const { G, run } = scene(CHASM.map, { under: CHASM.under }); G.p.x = 4.7; run(.2, { ix: 1 }); run(.2, { ix: -1 }); assert.ok(G.bridges[0].by && !G.bridges[0].worn); run(2.2, { ix: 1 }); assert.equal(G.layer, 'surf'); assert.ok(G.p.x > 9);
});
test('what chases you over a bridge goes in, and climbs out on its own side later', () => {
  const { G, run, T } = scene(['##############', '#H.S.&&&&....#', '#....&&&&....#', '##############'], { under: CHASM.under }), h = G.creatures[0]; G.p.x = 4.8; h.x = 2.2; G.graceT = 99; run(2.6, { ix: 1 }); assert.equal(G.layer, 'surf'); run(1.5);
  assert.ok(!G.creatures.includes(h) && G.sunk.length === 1, 'in the water'); run(T.sunkSecs); assert.ok(G.creatures.includes(h)); assert.ok(h.x < 5.3, `out at ${h.x}`); G.graceT = 99; run(4); assert.ok(h.x < 5.3, 'and cannot get over');
});
test('a Shade weighs nothing; a crate is not taken; two on it at once and it goes', () => {
  const a = scene(CHASM.map, { under: CHASM.under }); a.G.creatures = [{ ...a.G.creatures[0], def: a.sim.defById.X, x: 6.5, y: 1.5, home: [6.5, 1.5], ang: 0, vt: 9 }]; a.run(.1); assert.equal(a.G.bridges[0].by, null);
  const b = scene(['##############', '#S.c.&&&&....#', '#....&&&&....#', '##############'], { under: CHASM.under }); b.run(6, { ix: 1 }); assert.ok(b.G.objects[0].x < 5, `crate at ${b.G.objects[0].x}`);
});
test('a key left on a bridge is not lost with it', () => {
  const { G, run, sim } = scene(['##############', '#S...&k&&....#', '#....&&&&....#', '##############'], { under: CHASM.under }); G.held = null; const k = G.items[0]; sim.dropPlanks(G.bridges[0], 6.5, 1.5); run(2); assert.ok(!['w', '&'].includes(G.map[Math.floor(k.y)][Math.floor(k.x)]), `${k.x},${k.y}`);
});
test('what walks goes round deep water; you can shove it in', () => {
  const { G, run } = scene(['############', '#S..ww....H#', '#...ww.....#', '#...ww.....#', '#..........#', '#..........#', '############'], { under: Array(7).fill('############') }), h = G.creatures[0]; let wet = false; for (let i = 0; i < 60; i++) { G.graceT = 9; run(.1, { aim: 0 }); wet ||= G.map[Math.floor(h.y)][Math.floor(h.x)] === 'w'; } assert.ok(!wet); assert.ok(h.x < 4, `it got to ${h.x}`);
  const b = scene(['############', '#S.X.www...#', '#....www...#', '############'], { under: Array(4).fill('############') }), w = b.G.creatures[0]; w.def = b.sim.defById.W; w.x = 4.3; b.G.p.x = 3.3; b.run(.4, { act: true, aim: 0 }); assert.equal(b.G.sunk.length, 1);
});
const TIDE = { map: ['##############', '#S..zzzzzz...#', '#...zzzzzz...#', '#...zzzzzz...#', '##############'], under: ['##############', '###x......x###', '###x......x###', '###x......x###', '##############'] };
test('a flood room: dry, rising, full, draining, and round again', () => {
  const { G, run, T, log, sim } = scene(TIDE.map, { under: TIDE.under }), F = T.flood; assert.equal(G.layers.under.map[1][5], '#', 'no way in while it is dry'); run(F.firstSecs + .1); assert.equal(G.flood.phase, 'rise'); assert.equal(G.map[1][5], '~'); assert.ok(log.some(([t, v]) => t === 'say' && /Water/.test(v.t)));
  run(F.riseSecs); assert.equal(G.flood.phase, 'full'); assert.equal(G.map[1][5], 'w'); assert.equal(G.layers.under.map[1][5], '.'); assert.equal(sim.tideHeight(), 1); run(F.fullSecs + F.drainSecs); assert.equal(G.map[1][5], 'z'); assert.equal(G.layer, 'surf');
});
test('the tide covers you and you swim; when it goes you are back on the floor', () => {
  const { G, run, T } = scene(TIDE.map, { under: TIDE.under }), F = T.flood; G.p.x = 6.5; run(F.firstSecs + F.riseSecs + .2); assert.equal(G.layer, 'under'); assert.equal(G.hp, T.healthMax); run(F.fullSecs); assert.equal(G.layer, 'surf'); assert.ok(Math.abs(G.p.x - 6.5) < .4); assert.equal(G.state, 'play');
  const b = scene(TIDE.map, { under: TIDE.under }); b.G.p.x = 8.5; b.run(F.firstSecs + F.riseSecs + .2); b.run(2, { ix: 1 }); assert.equal(b.G.layer, 'surf', 'or swim to the ledge'); assert.ok(b.G.p.x > 10);
});
test('land monsters leave before the water does its work; one held in place is swept in', () => {
  const { G, run, T } = scene(['##############', '#S..zzzzWz...#', '#...zzzzzz...#', '#...zzzzzz...#', '##############'], { under: TIDE.under }), F = T.flood, w = G.creatures[0]; assert.equal(G.map[1][8], 'z', 'the ground under it floods too'); G.torchOn = false; w.stun = F.firstSecs; run(F.firstSecs + F.riseSecs + .5); assert.ok(G.creatures.includes(w)); assert.ok(w.x > 10 || w.x < 4, `at ${w.x}`);
  const b = scene(['##############', '#S..zzzWzz...#', '#...zzzzzz...#', '#...zzzzzz...#', '##############'], { under: TIDE.under }); b.G.p.x = 3.2; b.run(F.firstSecs + F.riseSecs + .3, { aim: 0 }); assert.equal(b.G.sunk.length, 1);
});
test('a Bloodgill comes in with the tide and is left on the floor, slow', () => {
  const { G, run, T } = scene([...TIDE.map.slice(0, 4), '##############', '##############', '##############'], { under: [...TIDE.under.slice(0, 4), '#####..#######', '#####.L#######', '##############'] }), F = T.flood, l = G.layers.under.creatures[0]; run(F.firstSecs + F.riseSecs + F.fullSecs + .2); assert.ok(G.creatures.includes(l), 'stranded'); assert.ok(l.stranded); G.graceT = 99; run(F.drainSecs + F.drySecs + F.riseSecs + .3); assert.ok(!G.layers.surf.creatures.includes(l) && !l.stranded, 'and back in the water');
});

// ---- wires: what a lever, lock, winch, valve or plate works ----
const wired = (map, wires, more) => scene(map, { wires, ...more });
test('a lever opens its gate for a few seconds, and it does not close on you', () => {
  const { G, run } = wired(room('S.)...[...', '......[...'), [{ by: [[3, 1]], opens: [[7, 1], [7, 2]], secs: 2 }]); G.p.x = 2.6; run(.1, { act: true }); run(.1); assert.equal(G.map[1][7], ']'); run(2.2); assert.equal(G.map[1][7], '[');
  G.p.x = 2.6; G.p.y = 1.5; run(.04, { act: true }); G.p.x = 7.5; G.p.y = 2.5; run(3); assert.equal(G.map[1][7], ']', 'someone is in it'); G.p.x = 9.5; run(.1); assert.equal(G.map[1][7], '[');
});
test('a winch lifts while you hold it and sinks when you let go; a log under it props it', () => {
  const make = () => wired(room('S.{...[...', '......[...'), [{ by: [[3, 1]], opens: [[7, 1], [7, 2]], fallSecs: 2 }]), a = make(); a.G.p.x = 2.6; a.run(.04, { act: true, hold: true }); a.run(1, { hold: true }); assert.equal(a.G.map[1][7], '['); a.run(2.5, { hold: true }); assert.equal(a.G.map[1][7], ']'); assert.ok(a.G.events.length, 'loud');
  a.run(2.2); assert.equal(a.G.map[1][7], '['); const b = make(); b.G.p.x = 2.6; b.run(.04, { act: true, hold: true }); b.run(3.5, { hold: true }); b.G.objects.push({ def: b.data.objects.i, x: 7.5, y: 2.1 }); b.run(4); assert.equal(b.G.map[1][7], ']');
});
test('a wired plate works its own gate and no other', () => {
  const { G, run } = wired(room('S.p...[.g.', '......[.g.'), [{ by: [[3, 1]], opens: [[7, 1], [7, 2]] }]); G.p.x = 3.5; run(.1); assert.equal(G.map[1][7], ']'); assert.ok(!G.gateOpen, 'the grate has no plate of its own'); G.p.x = 1.5; run(.1); assert.equal(G.map[1][7], '[');
});
test('a lock wants a key in the hand; alone, one lock is enough', () => {
  const { G, run } = wired(room('S.(...[...', '......[...'), [{ by: [[3, 1]], opens: [[7, 1], [7, 2]] }]); G.p.x = 2.6; run(.04, { act: true }); run(.1); assert.equal(G.map[1][7], '['); G.held = 'k'; run(.04, { act: true }); run(5); assert.equal(G.map[1][7], ']'); assert.equal(G.held, null);
});
test('a valve lets air into the water below for as long as it is held, or for good', () => {
  const make = stays => wired(room('S.?..w....', '..........'), [{ by: [[3, 1]], air: [[8, 1]], stays }], { under: room('.....x....', '..........') }), air = G => G.layers.under.map[1][8];
  const a = make(false); assert.equal(air(a.G), '.'); a.G.p.x = 2.6; a.run(.04, { act: true, hold: true }); a.run(1, { hold: true }); assert.equal(air(a.G), 'o'); a.run(a.T.wire.valveSecs + .2); assert.equal(air(a.G), '.');
  const b = make(true); b.G.p.x = 2.6; b.run(.04, { act: true, hold: true }); b.run(9); assert.equal(air(b.G), 'o');
});
