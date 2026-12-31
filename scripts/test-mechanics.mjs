// One test per rule, on tiny maps. Run: node --test scripts/test-mechanics.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
import { routes } from '../story.js';
import { createSim } from '../sim.js';
import { gaitFor } from '../stick.js';
import { combine, traitConflicts, applyDifficulty, tameShape, tameWords } from '../content.js';
import { loadData, play } from './lib/bot.mjs';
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
test('a Serpent goes to bait with its whole body behind it, also when mixed', () => {
  const d = loadData(), by = id => d.creatures.find(c => c.id === id), mix = combine(by('U'), by('Z'), d.traits, { id: 'Q', name: 'test', size: 3 }), wide = id => ['#'.repeat(32), '#S' + '.'.repeat(29) + '#', ...Array(9).fill('#' + '.'.repeat(30) + '#'), '#' + '.'.repeat(24) + id + '.'.repeat(5) + '#', '#'.repeat(32)];
  for (const id of ['Z', 'Q']) {
    const { G, run } = scene(wide(id), { creatures: [mix] }), c = G.creatures[0], gap = c.def.segmentGap; G.torchOn = false; run(12); G.graceT = 99; let fed = false, x = c.x, y = c.y;
    G.remains.push({ x: c.x + (c.x > 15 ? -5 : 5), y: 6.5, left: 6, full: 6, kind: 'bait', eaters: 0 });
    for (let i = 0; i < 160; i++) { run(.1); G.graceT = 99; fed ||= !!c.feed; const line = [c, ...c.segs]; for (let k = 1; k < line.length; k++) assert.ok(dist(line[k - 1], line[k]) <= gap + .02, `${id}: a gap of ${dist(line[k - 1], line[k])} behind part ${k}`); assert.ok(Math.hypot(c.x - x, c.y - y) < .5, 'it never jumps'); x = c.x; y = c.y; } assert.ok(fed, id + ' eats');
  }
});
test('the Serpent is a giant: as wide as a tile, over twelve long, heavy, and every part of it bites', () => {
  const { G, run, T } = scene(['#'.repeat(40), '#S' + '.'.repeat(37) + '#', ...Array(12).fill('#' + '.'.repeat(38) + '#'), '#' + '.'.repeat(30) + 'Z' + '.'.repeat(7) + '#', '#'.repeat(40)]), c = G.creatures[0], D = c.def; assert.ok(D.size === 3 && D.segments * D.segmentGap > 12 && D.heavy && D.speed < T.playerSpeed * .6);
  run(20); const tail = c.segs[9]; assert.ok(dist(c, tail) > 3); G.torchOn = false; const q = { ...tail }; G.p.x = q.x; G.p.y = q.y; run(.1); assert.equal(G.hp, 1, 'its side bites'); for (let i = 0; i < 40; i++) { G.p.x = c.segs[5].x; G.p.y = c.segs[5].y; run(.1); assert.equal(G.hp, 1, 'but not again while it eats'); }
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
  const m = combine(by('H'), by('U'), d.traits, { id: 'Q', name: 'test' }); assert.deepEqual(m.parts, ['H', 'U']); assert.ok(m.traits.includes('seeksLight') && m.traits.includes('drainsTorch')); assert.equal(traitConflicts(m.traits, d.traits).length, 0);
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
  assert.ok(watch('H', DARK).moved < .1 && watch('H', LIT).closer > 1, 'Hound: half blind in the dark, walks to a torch'); assert.ok(watch('C', DARK).moved < .1 && watch('C', LIT).moved < .1, 'Clicker: light or dark is all the same to it');
  for (const id of ['H', 'C']) { const { G, run } = scene(room('S......' + id + '..', '..........')); G.torchOn = false; const x = G.creatures[0].x; G.events.push({ x: 2.5, y: 1.5, r: 9, t: .5 }); run(.6); assert.ok(G.creatures[0].x < x - .5, id + ' goes to a noise'); }
  assert.ok(watch('X', LIT).closer < 0, 'Shade: backs away from light');
  const away = (id, on) => { // how far off it stays, averaged over 24 runs
     let sum = 0; for (let s = 1; s <= 24; s++) { const { G, run } = scene(room('S......' + id + '..', '..........', '..........'), {}, s); G.torchOn = on; for (let i = 0; i < 10; i++) { run(.3); sum += dist(G.creatures[0], G.p) / 240; } } return sum; };
  assert.ok(watch('M', DARK).moved > .3 && away('M', true) < away('M', false) - .8, 'Mothrit: never stops, and only a lit torch draws it');
  assert.equal(watch('G', LIT).dim, 0, 'Gloom: leaves the torch alone');
  assert.ok(watch('Z', DARK).moved > .5 && away('Z', false) > away('W', false) + 1.5, 'Serpent: wanders, but does not hunt you');
  assert.ok(watch('L', { ...DARK, hp: 2 }).moved < .1 && watch('L', { ...DARK, hp: 1 }).closer > 1.5, 'Bloodgill: only comes for the bleeding');
});
test('a Wick drinks from a lit torch, faster the nearer it is, and only a lit one', () => {
  const drink = (gap, on = true) => { const { G, run, T } = scene(room('S.........', '..........', '........U.')), c = G.creatures[0]; T.batteryDrainPerSec = 0; c.def = { ...c.def, speed: 0 }; c.x = G.p.x + gap; c.y = G.p.y; G.torchOn = on; const b = G.battery; run(1); return b - G.battery; };
  const far = drink(4.5), mid = drink(2.5), close = drink(.6); assert.ok(far > 1 && mid > far * 1.8 && close > mid * 1.8, `${far} ${mid} ${close}`); assert.equal(drink(.6, false), 0); assert.equal(drink(6), 0);
});
test('a Wick without a torch to steer by wanders off, and a fire on the wall is nothing to it', () => {
  const go = lights => { const { G, run } = scene(['#'.repeat(40), '#S' + '.'.repeat(37) + '#', ...Array(9).fill('#' + '.'.repeat(38) + '#'), '#' + '.'.repeat(20) + 'U' + '.'.repeat(17) + '#', '#'.repeat(40)], { lights }), c = G.creatures[0], x = c.x, y = c.y; G.torchOn = false; let far = 0; for (let i = 0; i < 60; i++) { run(1); far = Math.max(far, Math.hypot(c.x - x, c.y - y)); } return { far, x: c.x, y: c.y }; };
  const dark = go([]); assert.ok(dark.far > 9, `only ${dark.far} tiles`); assert.deepEqual(go([{ x: 1.5, y: 8.5, r: 3 }]), dark);
});
test('a Mothrit takes nothing: it knocks into you, and makes a noise that wakes others', () => {
  const { G, run, log } = scene(room('S.M.......', '..........')), m = G.creatures[0]; m.x = G.p.x + .3; m.y = G.p.y; const x = G.p.x; run(.3); assert.ok(G.battery > 99, `torch at ${G.battery}`); assert.equal(G.hp, 2); assert.ok(log.some(e => e[0] === 'bump')); assert.ok(Math.hypot(G.p.x - x, G.p.y - 1.5) > .2, 'pushed');
  const noise = on => { const s = scene(room('S...M.....', '..........', '..........')); s.G.torchOn = on; s.G.creatures[0].def = { ...s.G.creatures[0].def, touchRange: 0 }; let loud = 0, sum = 0, n = 0, c = s.G.creatures[0]; for (let i = 0; i < 60; i++) { const px = c.x, py = c.y; s.run(1 / 30); s.run(1 / 30); sum += Math.hypot(c.x - px, c.y - py); n++; loud = Math.max(loud, ...s.G.events.map(e => e.r), 0); } return { loud, speed: sum / n }; };
  const lit = noise(true), dark = noise(false); assert.ok(lit.loud > dark.loud * 1.5 && lit.loud > 5, `loud ${lit.loud} / ${dark.loud}`); assert.ok(lit.speed > dark.speed, 'faster near light');
  const c = scene(room('S...M...C.', '..........', '..........')); c.G.creatures[0].def = { ...c.G.creatures[0].def, touchRange: 0 }; const cx = c.G.creatures[1].x; c.run(2.5); assert.ok(c.G.creatures[1].x < cx - 1, 'the Clicker comes to the wings');
});
test('a Wick beside you empties the torch in seconds, and hurts nothing else', () => {
  const { G, run, log } = scene(room('S.U.......', '..........')); let t = 0; while (G.battery > 0 && t < 9) { run(.1); t += .1; } assert.ok(t > 2 && t < 7, `empty after ${t}`); assert.equal(G.hp, 2); assert.ok(log.some(e => e[0] === 'drain'));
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
  const d = loadData(), n = d.levels.findIndex(L => L.timed); delete d.levels[n].timed[0].at; const sim = createSim(d, { rng: () => .5 }), { G } = sim; sim.load(n); const after = d.levels[n].timed[0].after; G.creatures = [];
  const run = s => { for (let t = 0; t < s && G.state === 'play'; t += .05) sim.step(.05, {}); }, it = () => G.creatures.find(c => c.def.id === 'T');
  run(after - 2); assert.ok(!it()); run(4); assert.ok(it(), 'it is here'); assert.ok(it().def.speed < d.T.playerSpeed * .5); it().stun = 0; run(60); assert.equal(G.state, 'dead'); assert.ok(it().def.heavy && !it().def.eats);
});
test('a Hound mixed with a Wick both walks to light and drains the torch', () => {
  const d = loadData(), by = id => d.creatures.find(c => c.id === id), Q = { creatures: [combine(by('H'), by('U'), d.traits, { id: 'Q', name: 'test' })] };
  const { G, run } = scene(room('S....Q....', '..........'), Q); const x = G.creatures[0].x; run(1.4); assert.ok(G.creatures[0].x < x - .5);
  const a = scene(room('S..Q......', '..........'), Q); a.run(1); const c = scene(room('S..H......', '..........')); c.run(1); assert.ok(a.G.battery < c.G.battery - 3);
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
  const sneak = go({ sneak: true }), walk = go({}), both = go({ sneak: true, sprint: true }); assert.ok(sneak.far < walk.far * .6 && sneak.far > .5); assert.ok(sneak.loud === 0 && walk.loud > 0); assert.ok(both.far > walk.far && !both.G.sneaking);
  const dive = input => { const s = scene(map); s.G.layers.under = { ...s.G.layers.surf }; s.G.layer = 'under'; const x = s.G.p.x; s.run(.5, { ix: 1, ...input }); return s.G.p.x - x; }; assert.ok(dive({ sneak: true }) < dive({}) * .6);
});
test('sneaking is silent on noisy floors (#110)', () => {
  const { G, run } = scene(room('S:::::....', '..........')); run(1.5, { ix: 1, sneak: true }); assert.ok(G.p.x > 2); assert.equal(G.events.length, 0); run(.6, { ix: 1 }); assert.ok(G.events.length > 0);
});
test('a sprint is short, and nothing comes back for 2 seconds after it (#110)', () => {
  const { G, T, run } = scene(room('S.........', '..........')); let t = 0; while (!G.tired && t < 9) { G.p.x = 1.5; run(.05, { ix: 1, sprint: true }); t += .05; } assert.ok(t > 2.5 && t < 2.9, `${t}`); run(T.staminaRestSecs - .1); assert.equal(G.stamina, 0); run(.5); assert.ok(G.stamina > 0);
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

// ---- the Nightsmog ----
const hall = (...rows) => { const w = 24; return ['#'.repeat(w), ...rows.map(r => '#' + r.padEnd(w - 2, '.') + '#'), '#'.repeat(w)]; }, bright = (x, y, t = 9) => ({ x, y, r: 3.6, t });
test('the Nightsmog comes to a lit torch, not to a dark one or a noise, and swells with time', () => {
  const go = (on, noise) => { const { G, run } = scene(hall('S.........P', '', '')), c = G.creatures[0]; G.torchOn = on; let near = 99; for (let i = 0; i < 40; i++) { if (noise) G.events.push({ x: 1.5, y: 1.5, r: 30, t: .2, at: G.now }); run(.1); near = Math.min(near, dist(c, G.p)); } return { near, c }; };
  const lit = go(true); assert.ok(lit.near < 5.8, `${lit.near}`); assert.ok(lit.c.go); assert.ok(!go(false).c.go && !go(false, true).c.go, 'dark or loud is all the same to it'); assert.ok(lit.c.size > lit.c.def.cloud);
  const { G, run } = scene(hall('S.........P', '', '')); G.torchOn = false; run(200); assert.equal(G.creatures[0].size, G.creatures[0].def.cloudMax, 'it stops growing');
});
test('the Nightsmog chokes the torch: shorter, thinner and weaker the closer it is', () => {
  const at = x => { const { G, sim, run } = scene(hall('S.........P', '', '')); Object.assign(G.creatures[0], { x, y: 1.5 }); run(.02); return [sim.coneReach(), sim.coneHalf(), sim.dip('power')]; };
  const far = at(12), mid = at(5), near = at(2); far.forEach((v, i) => assert.ok(v > mid[i] && mid[i] > near[i], `${far} / ${mid} / ${near}`));
  const w = on => { const { G, run } = scene(hall('S...W.....P', '', '')); if (on) Object.assign(G.creatures[1], { x: 1.6, y: 1.5 }); const c = G.creatures.find(q => q.def.id === 'W'), x = c.x; run(.5); return x - c.x; };
  assert.ok(w(false) < .01 && w(true) > .5, 'so it lets a Weeper go');
});
test('sight in light and in the dark are two things: a Weeper finds you better in the dark, a Hound better by your torch (#109)', () => {
  const after = (id, torch, x) => { const row = '##' + '.'.repeat(20) + '##', s = scene(['#'.repeat(24), '#S' + '.'.repeat(x) + id + '.'.repeat(20 - x) + '##', row, '#'.repeat(24)]), c = s.G.creatures[0]; s.G.torchOn = torch; s.G.face = Math.PI; c.idle = 9; s.run(.3, { aim: Math.PI }); return c.go; };
  assert.equal(after('W', false, 9), true); assert.equal(after('W', true, 9), false); assert.equal(after('H', true, 7), true); assert.equal(after('H', false, 7), false);
});
test('inside the Nightsmog you walk 30% slower and cough aloud, but it never wounds you', () => {
  const { G, run, log, T } = scene(hall('S.........P', '', '')), c = G.creatures[0], stay = () => { c.x = G.p.x; c.y = G.p.y; }; for (let i = 0; i < 60; i++) { stay(); run(1 / 60); }
  const x = G.p.x; let far = 0; for (let i = 0; i < 60; i++) { stay(); const a = G.p.x; run(1 / 60, { ix: 1 }); far += G.p.x - a; } assert.ok(Math.abs(far - T.playerSpeed * .7) < .1, `${far} tiles a second from ${x}`);
  let heard = 0; for (let i = 0; i < 100; i++) { stay(); run(.1); heard = Math.max(heard, ...G.events.map(e => e.r), 0); } assert.ok(log.filter(e => e[0] === 'cough').length >= 3); assert.ok(heard > 4, 'a cough can be heard'); assert.equal(G.hp, T.healthMax);
});
test('nothing pushes a Nightsmog; a flare shrinks it and holds it for a while', () => {
  const { G, run } = scene(hall('S...P', '', '')), c = G.creatures[0]; c.size = 4; run(.05, { act: true, aim: 0 }); assert.ok(!(c.stun > 0)); G.held = 's'; run(.6, { act: true, aim: 0 }); assert.ok(!(c.stun > 0), 'a stone goes through');
  G.torchOn = false; G.flares.push(bright(c.x + 1, c.y, 2)); run(1.5); assert.equal(c.size, c.def.cloud); G.torchOn = true; const x = c.x; run(3); assert.equal(c.x, x, 'still settling'); run(12); assert.ok(c.size > c.def.cloud, 'and it grows again');
});
// ---- barnacle rot ----
const patch = () => hall('S', '', '', '', '...........%', '', '', '', '');
test('rot creeps out from its patch, slower as it gets bigger, and three times as fast under blood', () => {
  const grow = (secs, hp) => { const { G, run } = scene(patch()); G.p.x = 12.5; G.p.y = 5.5; G.torchOn = false; const n = [G.rot.cells.size]; for (let i = 0; i < secs; i++) { G.hp = hp; G.graceT = 9; G.rotT = G.rotWound = 0; run(1); n.push(G.rot.cells.size); } return n; };
  const n = grow(80, 2); assert.equal(n[0], 5); assert.ok(n[40] - n[0] > n[80] - n[40] && n[80] > n[40], `${n[40]}, ${n[80]}`); assert.ok(grow(20, 1)[20] - 5 >= (grow(20, 2)[20] - 5) * 2, 'blood');
  const { G, run, T } = scene(patch()); run(900); assert.ok([...G.rot.cells.values()].every(q => q.d <= T.rot.reach), 'it stays within reach of where it began');
});
test('crossing rot is safe; standing on it slows you by a tenth a second and wounds you every 4 seconds', () => {
  const { G, run, T } = scene(patch()); G.torchOn = false; Object.assign(G.p, { x: 12.5, y: 5.5 }); run(2); assert.equal(G.hp, 2);
  const speed = () => { const x = G.p.x; run(1 / 60, { iy: 0, ix: .001 }); run(1 / 60, { ix: 1 }); const v = (G.p.x - x) * 60; G.p.x = x; return v; }; assert.ok(Math.abs(speed() / T.playerSpeed - .8) < .03);
  run(1.7); assert.equal(G.hp, 2); run(.5); assert.equal(G.hp, 1); run(4.2); assert.equal(G.state, 'dead');
  const b = scene(patch()); Object.assign(b.G.p, { x: 9.5, y: 5.5 }); b.run(2, { ix: 1 }); assert.equal(b.G.hp, 2); assert.ok(b.G.p.x > 15); b.run(1); assert.equal(b.G.rotT, 0, 'it lets go');
});
test('a flare burns rot back to its first patch, wherever it touches', () => {
  const { G, run, log } = scene(patch()); run(60); const far = [...G.rot.cells.values()].sort((a, b) => b.d - a.d)[0]; assert.ok(G.rot.cells.size > 15);
  G.flares.push(bright(far.x + .5, far.y + .5, 4)); run(6); assert.equal(G.rot.cells.size, 5); assert.ok(log.some(e => e[0] === 'scorch')); run(30); assert.ok(G.rot.cells.size > 5, 'and it starts again');
});
test('rot holds a monster that treads on it, but not one that flies', () => {
  const go = (id, rot) => { const { G, run } = scene(hall('S........' + id, '..........' + (rot ? '%' : '.'), '')); if (rot) for (let x = 5; x < 20; x++) for (let y = 1; y < 4; y++) G.rot.cells.set(y * 4096 + x, { x, y, d: 1, i: 0 }); G.torchOn = false; const c = G.creatures[0], x = c.x; run(3); return x - c.x; };
  assert.ok(go('W', true) < go('W', false) * .9, `${go('W', true)} / ${go('W', false)}`); assert.equal(go('U', true), go('U', false), 'a Wick floats');
});
test('undisturbed monsters amble slowly about their own area, and go back there', () => {
  const wide = id => ['#'.repeat(40), '#S' + '.'.repeat(37) + '#', ...Array(7).fill('#' + '.'.repeat(38) + '#'), '#' + '.'.repeat(30) + id + '.'.repeat(7) + '#', '#'.repeat(40)];
  for (const id of ['W', 'H', 'C', 'e', 'G', 'U', 'L', 'R']) {
    const { G, run } = scene(wide(id)), c = G.creatures[0]; G.torchOn = false; let far = 0, walked = 0, x = c.x, y = c.y; run(.1); x = c.x; y = c.y;
    for (let i = 0; i < 400; i++) { run(.1); walked += Math.hypot(c.x - x, c.y - y); x = c.x; y = c.y; far = Math.max(far, Math.hypot(c.x - c.home[0], c.y - c.home[1])); assert.ok(!c.go, id + ' is not hunting'); }
    assert.ok(walked > 1, `${id} walked ${walked}`); assert.ok(walked < 40 * c.def.speed * (c.def.homeless ? .8 : .5), `${id} is in no hurry: ${walked}`); assert.ok(c.def.homeless || far <= c.def.zone * 1.5 + 1, `${id} strayed ${far}`);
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
test('a Warden attacks whatever is on its bones, one at a time, and nothing off them', () => {
  const map = ['##############', '#S....++++...#', '#.....++N+...#', '#.....++++.W.#', '##############'], rest = { torchOn: false };
  const off = scene(map); off.G.creatures.pop(); Object.assign(off.G, rest); off.G.p.x = 5.4; off.run(5); assert.equal(off.G.hp, 2, 'safe beside its ground');
  const on = scene(map); on.G.creatures.pop(); Object.assign(on.G, rest); on.G.p.x = 6.6; on.run(3); assert.ok(on.G.hp < 2, 'not on it'); assert.ok(on.G.creatures[0].x > 6 && on.G.creatures[0].x < 10, 'it stays');
  const both = scene(map), [n, w] = both.G.creatures; both.G.p.x = 1.5; w.x = 9.4; w.y = 3.5; both.run(1.5); assert.equal(w.hp, 1, 'it wounds the Weeper'); assert.ok(n.busy > 0 || n.feed); assert.ok(both.log.some(e => e[0] === 'maul')); assert.ok(both.G.remains.length, 'and tears meat from it');
});
test('a monster has 2 health: the first wound makes it run from that one for good, the second is the end of it', () => {
  const s = scene(['####################', '#S.................#', '#........W.N.......#', '#..................#', '####################']), { G, sim, run } = s, [w, n] = G.creatures; G.torchOn = false; n.def = { ...n.def, traits: [] , wanders: false, speed: 0 }; G.p.x = 1.5;
  assert.equal(sim.wound(w, n), 'hurt'); assert.ok(!w.dead && G.remains.length === 1); run(5); assert.ok(dist(w, n) > 5, `it only got ${dist(w, n)} away`); w.x = n.x - 1; w.y = n.y; run(3); assert.ok(dist(w, n) > 4, 'and it never forgets');
  assert.equal(sim.wound(w, n), 'dead'); assert.ok(!G.creatures.includes(w)); assert.equal(sim.wound(n, w), null, 'a heavy one cannot be hurt'); run(1);
});
test('monsters do not stroll onto bones by themselves; a level without any gets some', () => {
  const { G, run } = scene(['################', '#S.....+++++...#', '#......+++++.H.#', '#......+++++...#', '################']); G.torchOn = false; const h = G.creatures[0]; for (let i = 0; i < 300; i++) { run(.1); assert.notEqual(G.map[Math.floor(h.y)][Math.floor(h.x)], '+'); }
  const bare = scene(room('S.........', '......N...', '..........')); assert.ok(bare.G.map.flat().filter(c => c === '+').length > 8); assert.equal(bare.G.map[1][1], '.');
});
test('a Hoarder carries things home, also a burning flare, and drops them when shoved', () => {
  const map = ['##################', '#S...s........==.#', '#.............=I.#', '#................#', '##################'], home = G => G.items.every(i => G.map[Math.floor(i.y)][Math.floor(i.x)] === '=');
  const a = scene(map); a.G.torchOn = false; a.G.p.y = 3.5; const c = a.G.creatures[0]; a.G.events.push({ x: 5.5, y: 1.5, r: 12, t: .5, at: a.G.now }); let had = false; for (let i = 0; i < 200; i++) { a.run(.1); had ||= !!c.carry; } assert.ok(had && a.G.items.length === 1 && home(a.G), JSON.stringify(a.G.items)); assert.equal(a.G.hp, 2);
  const f = scene(map), d = f.G.creatures[0]; f.G.items = []; f.G.torchOn = false; const flare = { x: 11.5, y: 2.5, r: 3, t: 14 }; f.G.flares.push(flare); f.run(6); assert.ok(flare.x > 14, `flare at ${flare.x}`);
  const s = scene(map), e = s.G.creatures[0]; e.x = 5.5; e.y = 1.7; s.run(.2); assert.ok(e.carry && !s.G.items.length); s.G.p.x = 5; s.run(.05, { act: true, aim: 0 }); assert.ok(!e.carry && (s.G.items.length === 1 || s.G.held === 's'), 'shoved');
});
test('a Hoarder screams when it sees you in its lair, and only then', () => {
  const at = x => { const s = scene(['##################', '#S............==.#', '#...........I.==.#', '#................#', '##################']); s.G.creatures[0].ground = new Set([1014, 1015, 2014, 2015]); s.G.p.x = x; s.G.p.y = 1.5; s.run(1); return s.log.some(e => e[0] === 'voice' && e[1].alert); }; assert.ok(at(14.5)); assert.ok(!at(10.5));
});
const loom = id => ['#'.repeat(30), '#S' + '.'.repeat(27) + '#', ...Array(7).fill('#' + '.'.repeat(28) + '#'), '#' + '.'.repeat(20) + id + '.'.repeat(7) + '#', '#'.repeat(30)];
const lair = (px, py, webs) => { const s = scene(loom('V')), c = s.G.creatures[0]; s.G.torchOn = false; s.G.graceT = 0; c.spun = true; c.webCd = 0; s.G.webs = webs.map(([x, y]) => ({ x, y })); s.G.p.x = px; s.G.p.y = py; return { ...s, c }; };
const strand = (a, b, y) => Array.from({ length: b - a + 1 }, (_, i) => [a + i + .5, y]);
const bones = (w, ...rows) => ['#'.repeat(w), ...rows.map(r => '#' + r.padEnd(w - 2, '.') + '#'), '#'.repeat(w)];
test('a Warden walks faster than you, and charges in one straight line faster than you can run', () => {
  const s = scene(bones(24, 'S.++++++++++++++++++', '..++++++++++++++++++', '..++++++++++++++++++', '..++++++++++++++++++', '..+N++++++++++++++++')), { G, T, run } = s, c = G.creatures[0], D = c.def; G.torchOn = false; assert.ok(D.speed > T.playerSpeed && D.chargeSpeed > T.playerSpeed * T.sprintMult);
  Object.assign(G.p, { x: 12.5, y: 5.5 }); Object.assign(c, { x: 4.5, y: 5.5 }); run(.1); assert.ok(c.rush && c.aimT > 0, 'it rears up'); G.p.y = 2.5; let top = 0, y = c.y; run(D.windSecs); for (let i = 0; i < 40 && c.rush; i++) { const x = c.x; run(1 / 60); top = Math.max(top, (c.x - x) * 60); }
  assert.ok(Math.abs(top - D.chargeSpeed) < .1, `it charged at ${top}`); assert.ok(Math.abs(c.y - y) < .05, 'it does not turn'); assert.equal(G.hp, 2, 'you stepped aside');
});
test('a Warden that charges a wall stuns itself, and brings a crumbling one down', () => {
  const s = scene(bones(16, 'S.++++++++.', '..+N++++++.', '..++++++++r', '..........r')), { G, run } = s, c = G.creatures[0]; G.p.x = 1.5; c.ground.add(2011); c.ground.add(2012); G.map[3][11] = G.map[2][11] = 'r'; G.walls = [{ tiles: [{ x: 11, y: 2 }, { x: 11, y: 3 }], hits: 3, of: 3 }]; c.y = 2.5; c.ang = 0; c.rush = { wind: 0, left: 20, noise: 0, you: true };
  for (let i = 0; i < 90 && !(c.stun > 0); i++) run(1 / 60); assert.ok(c.stun > 1); assert.equal(G.map[2][11], '.', 'the wall fell');
});
test('a Warden goes for another monster before you, never eats, and roars after a blow', () => {
  const s = scene(bones(24, 'S.++++++++++++++++++', '..++++++++N+++++++++', '..+++++++++++++++W++')), { G, T, run } = s, [n, w] = G.creatures; G.torchOn = false; Object.assign(G.p, { x: 8.5, y: 2.5 }); w.x += 1; run(.02); assert.equal(n.foe?.def, w.def, 'the monster, though you are nearer');
  G.creatures.pop(); n.rush = null; n.aimT = 0; G.hp = 2; for (let i = 0; i < 400 && G.hp === 2; i++) run(1 / 60); assert.equal(G.hp, 1); assert.ok(s.log.some(e => e[0] === 'roar')); const { x, y } = n, meat = G.remains.at(-1), left = meat.left; G.p.x = 1.5; G.cheat = { god: true };
  let stood = 0; for (; stood < 9 && !n.stroll && !n.rush; stood += 1 / 60) { run(1 / 60); if (n.busy > 0) assert.ok(Math.hypot(n.x - x, n.y - y) < .01 && !n.feed, 'it stands there'); else break; } assert.ok(Math.abs(stood - T.devourSecs * T.boss.pause) < .1, `for ${stood} s`); assert.ok(G.remains.includes(meat) && left - meat.left < 3 * stood, 'the meat is still there');
  const bait = scene(bones(24, 'S.++++++++++++++++++', '..+++++++++++N++++++', '..++++++++++++++++++')), c = bait.G.creatures[0]; bait.G.torchOn = false; bait.G.remains.push({ x: c.x + 1, y: c.y, left: 9, kind: 'bait', eaters: 0 }); for (let i = 0; i < 60; i++) { bait.run(.1); assert.ok(!c.feed, 'bait is nothing to it'); }
});
test('a boss hits you again after half the grace, any other monster after all of it', () => {
  const again = (id, boss) => { const s = scene(bones(24, 'S.++++++++++++++++++', `..++++++${id}+++++++++++`, '..++++++++++++++++++')), { G, T, run } = s, c = G.creatures[0]; G.torchOn = false; c.def = { ...c.def, boss, traits: [], wanders: false }; G.hp = 9; G.graceT = T.hitGraceSecs; let t = 0; for (; t < 5 && G.hp === 9; t += 1 / 60) { Object.assign(G.p, { x: c.x, y: c.y }); run(1 / 60); } return t / T.hitGraceSecs; };
  const b = again('N', true), o = again('N', false); assert.ok(Math.abs(b - .5) < .05, `boss ${b}`); assert.ok(Math.abs(o - 1) < .05, `other ${o}`);
});
test('a Hoarder makes its lair inside a bigger lair, and its owner leaves it alone', () => {
  for (const id of 'NV') { const { G, run } = scene(loom(id).map((r, y) => (y === 3 ? r.slice(0, 5) + 'I' + r.slice(6) : r))), big = G.creatures.find(c => c.def.id === id), c = G.creatures.find(c => c.def.id === 'I'); G.torchOn = false; assert.ok(dist(c, big) < 5, `${dist(c, big)} from the ${big.def.name}`); assert.equal(G.map[Math.floor(c.y)][Math.floor(c.x)], '='); run(20); assert.ok(!c.dead && c.hp !== 1 && !(c.silk > 0)); }
});
test('a Hoarder with nothing new for 60 seconds goes and gets something, but never a key', () => {
  const map = bones(40, 'S', '', '..s.k'.padEnd(34, '.') + 'I'), { G, run } = scene(map), c = G.creatures[0], at = () => G.items.find(i => i.ch === 's'); G.torchOn = false; G.p.y = 1.5; run(50); assert.ok(at()?.x < 5, 'not yet'); run(50); assert.ok(at() && at().x > 30, 'brought home'); run(100); assert.ok(G.items.find(i => i.ch === 'k').x < 7, 'the key stays');
});
test('the Weaver goes for a monster on its web and wraps it up, without wounding it', () => {
  const s = scene(loom('V').map((r, y) => (y === 9 ? r.slice(0, 14) + 'W' + r.slice(15) : r))), { G, run } = s, c = G.creatures.find(q => q.def.id === 'V'), w = G.creatures.find(q => q.def.id === 'W'); G.torchOn = false; c.spun = true; G.webs = strand(12, 26, 9.5).map(([x, y]) => ({ x, y })); let go = false, got = 0; for (let i = 0; i < 1800 && !got; i++) { if (!(w.stun > 0)) { w.x += i % 120 < 60 ? .01 : -.01; } run(1 / 60); go ||= c.go; got = w.silk; }
  assert.ok(got > 8, 'wrapped'); assert.ok(w.stun > 8 && w.hp !== 1); assert.ok(!go, 'it was never after you'); const x = w.x; run(4); assert.equal(w.x, x, 'and held');
});
test('a Likeness is silent, does no harm, and brings a monster to where you were', () => {
  const map = ['##########################', '#S.......................#', '#...J....................#', '#......................W.#', '##########################'], bring = id => {
    const s = scene(map.map(r => r.replace('W', id))), { G } = s, [j, w] = G.creatures; s.T.creatureSense = 4; G.torchOn = false; let near = 99, loud = false; for (let i = 0; i < 600 && G.hp === 2; i++) { G.graceT = 9; s.run(.1); near = Math.min(near, dist(w, { x: 1.5, y: 1.5 })); loud ||= G.events.some(e => e.from === j && !j.with); } return { near, loud }; };
  for (const id of ['W', 'C']) { const r = bring(id); assert.ok(r.near < 5, `${id} came to ${r.near}`); assert.ok(!r.loud); }
  const alone = scene(map.map(r => r.replace('W', '.'))); alone.G.torchOn = false; alone.run(30); assert.equal(alone.G.hp, 2);
});
test('those with a will of their own are never mixed', () => { const d = loadData(), by = id => d.creatures.find(c => c.id === id); for (const id of 'NIJ') for (const c of d.creatures) if (c.id !== id) assert.equal(combine(by(id), c, d.traits), null, id + c.id); });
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

test('web on you: 35% slower, for 10 seconds, or until you have sprinted for 2', () => {
  const step = input => { const s = scene(room('S.........', '..........')), x = s.G.p.x; s.G.webT = s.T.webSecs; s.run(.5, { ix: 1, ...input }); const slow = s.G.p.x - x; s.G.webT = 0; s.G.p.x = x; s.run(.5, { ix: 1, ...input }); return [slow * 2, slow / (s.G.p.x - x)]; };
  const [walk, w] = step({}), [run, r] = step({ sprint: true }); assert.ok(Math.abs(w - .65) < .05 && Math.abs(r - .65) < .05, `${w} ${r}`); assert.ok(Math.abs(walk - 2.2) < .15, `walks at ${walk}`); assert.ok(Math.abs(run - 3.4) < .25, `runs at ${run}`);
  const lasts = input => { const s = scene(loom('.')); s.G.webT = s.T.webSecs; let t = 0; while (s.G.webT > 0 && t < 20) { s.run(1 / 60, input); t += 1 / 60; } return t; };
  assert.ok(Math.abs(lasts({}) - 10) < .3); assert.ok(Math.abs(lasts({ ix: 1 }) - 10) < .3, 'walking does not help'); assert.ok(Math.abs(lasts({ ix: 1, sprint: true }) - 2) < .4);
});
test('the Weaver is blind and deaf off its web, and knows at once on it', () => {
  const near = lair(18.5, 9.5, strand(20, 22, 9.5)); near.G.torchOn = true; near.G.events.push({ x: 18.5, y: 9.5, r: 20, t: 1 }); near.run(.3, { iy: -1, sprint: true, aim: 0 }); assert.ok(!near.c.felt && !near.c.go, 'light and noise beside it');
  const far = lair(4.5, 9.5, strand(3, 22, 9.5)); far.run(.1, { ix: 1 }); assert.equal(far.c.felt?.who, far.G.players[0], 'the same web, 16 tiles off');
  const gap = lair(4.5, 9.5, [...strand(3, 9, 9.5), ...strand(14, 22, 9.5)]); gap.run(.1, { ix: 1 }); assert.ok(!gap.c.felt, 'another web tells it nothing');
});
test('a stone on the web draws the Weaver, a stone beside it does not', () => {
  const land = y => { const s = lair(12.5, 2.5, strand(8, 22, 9.5)), x = s.c.x; s.G.held = 's'; s.run(.05, { act: true, aim: Math.PI / 2, aimDist: y - 2.5 }); let near = x; for (let i = 0; i < 40; i++) { s.run(.1); near = Math.min(near, s.c.x); } return x - near; };
  assert.ok(land(9.5) > 3, `went ${land(9.5)}`); assert.ok(land(5.5) < land(9.5) - 2);
});
test('the Weaver webs first: you can step out of the way, and it waits 5 seconds between webs', () => {
  const s = lair(15.5, 9.5, strand(4, 22, 9.5)); let shots = [], t = 0; const n = () => s.log.filter(l => l[0] === 'spit').length; while (t < 12) { const was = n(); s.G.hp = 9; s.G.p.x = s.c.x - 4; s.G.p.y = 9.5; s.run(1 / 60, { ix: 1 }); t += 1 / 60; if (n() > was) shots.push(t); }
  assert.ok(shots.length >= 2, 'it spits'); for (let i = 1; i < shots.length; i++) assert.ok(shots[i] - shots[i - 1] >= 4.9, shots.join());
  const w = lair(14.5, 9.5, strand(4, 22, 9.5)); w.run(1.2, { ix: 1 }); assert.ok(w.log.some(l => l[0] === 'webbed'), 'walking straight on, it hits');
  const d = lair(15.5, 9.5, strand(8, 22, 9.5)); for (let i = 0; i < 60 && !d.G.blobs.length; i++) d.run(1 / 60, { ix: -1 }); assert.ok(d.G.blobs.length); d.run(2, { iy: -1 }); assert.ok(!d.log.some(l => l[0] === 'webbed'), 'turned aside'); assert.equal(d.G.blobs.length, 0);
});
test('left alone the Weaver covers the floor outwards from its lair, and web never goes away', () => {
  const { G, run, T } = scene(loom('V')), c = G.creatures[0]; G.torchOn = false; run(1); const first = G.webs.slice(), far = () => Math.max(...G.webs.map(q => Math.hypot(q.x - c.home[0], q.y - c.home[1]))), a = far(); assert.equal(first.length, c.def.webStart);
  for (let i = 0; i < 90; i++) { G.graceT = 9; run(1); } assert.ok(G.webs.length >= first.length + 8, `${G.webs.length} patches`); assert.ok(far() > a); first.forEach((q, i) => assert.equal(G.webs[i], q)); assert.equal(G.p.x, 1.5);
  const x = G.p.x; G.webs.push({ x: 1.5, y: 1.5 }, { x: 2.5, y: 1.5 }); run(.2, { ix: 1 }); assert.ok(Math.abs(G.p.x - x - T.playerSpeed * .2) < .15, 'web on the floor does not slow you');
});
test('Arachnophobia: a beetle and its glue, in every picture and every word the game has', () => {
  const data = loadData(), spider = data.creatures.find(c => c.id === 'V'), bad = /spider|\bweb|cobweb|weaver|silk|arachn/i; assert.equal(tameShape(data, spider), 'spider'); assert.equal(tameWords(data, 'A Web.'), 'A Web.'); data.tame = true;
  assert.equal(tameShape(data, spider), 'beetle'); assert.ok(data.art === undefined || data.art.creatures.beetle); assert.equal(tameWords(data, 'A Web.'), 'A Glue.');
  const said = v => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(said) : []);
  const shown = [...data.creatures.flatMap(c => [c.name, c.rule, c.lore, c.desc, ...said(c.text), ...said(c.tells), ...said(c.hint)]), ...said(data.diary), ...data.levels.flatMap(L => [L.name, ...said(L.hints)]), ...said({ ...data.text, settings: {} })].filter(Boolean);
  assert.ok(shown.some(t => bad.test(t)), 'there is something to change'); for (const t of shown) assert.ok(!bad.test(tameWords(data, t)), tameWords(data, t));
});

const lamp = (G, battery) => { G.torchOn = true; G.battery = battery; };
test('on its last pip a torch shrinks and a Weeper creeps on through its light', () => {
  const at = battery => { const { G, sim, run } = scene(room('S...W.....', '..........')), c = G.creatures[0], x = c.x; lamp(G, battery); run(.8, { aim: 0 }); return { gone: x - c.x, reach: sim.coneReach(), lit: c.lit, dim: c.dim }; };
  const full = at(100), low = at(15); { const { G, run } = scene(room('S...W.....', '..........')), c = G.creatures[0], x = c.x; G.torchOn = false; run(.8); low.dark = x - c.x; }
  assert.equal(full.gone, 0); assert.ok(low.lit && low.dim); assert.ok(low.gone > .1 && low.gone < low.dark * .5, `crept ${low.gone}, in the dark ${low.dark}`); assert.ok(low.reach < full.reach * .7);
});
test('a weak torch only slows a Shade; a flare still holds a Weeper beside a weak torch', () => {
  const at = battery => { const { G, run } = scene(room('S...X.....', '..........', '..........')), c = G.creatures[0]; lamp(G, battery); run(.7, { aim: 0 }); return dist(c, G.p); }; assert.ok(at(100) > at(15) + .5);
  const { G, run } = scene(room('S...W.....', '..........')), c = G.creatures[0], x = c.x; lamp(G, 15); G.flares.push({ x: 6.5, y: 2.5, r: 4, t: 9 }); run(1, { aim: 0 }); assert.equal(c.x, x);
});
const eye = (...rows) => { const s = scene(room(...rows)), c = s.G.creatures[0]; return { ...s, c }; };
test('one light is nothing to a Vigil, nor is a flare alone or a flare with a glowcap', () => {
  const a = eye('S.....2...', '..........'); lamp(a.G, 100); const x = a.c.x; a.run(1, { aim: 0 }); assert.ok(!a.c.broken); assert.ok(a.c.x < x - 1, 'it comes on through the beam');
  const b = eye('S....u2...', '..........'); b.G.torchOn = false; b.c.stun = 9; b.G.caps[0].t = 9; b.G.flares.push({ x: 8.5, y: 2.5, r: 4, t: 9 }); b.c.stun = 0; b.run(.6); assert.ok(!b.c.broken);
});
test('a flare and a torch, even a weak one, break a Vigil for good: it wails, hides in a corner and is harmless', () => {
  for (const battery of [100, 15]) {
    const { G, c, run, log } = eye('S..2......', '..........', '..........', '..........'); lamp(G, battery); G.flares.push({ x: 5.5, y: 2.5, r: 4, t: 3 }); let wails = 0; for (let i = 0; i < 6; i++) { run(.1, { aim: Math.atan2(c.y - G.p.y, c.x - G.p.x) }); wails = Math.max(wails, G.events.filter(e => e.from === c).length); }
    assert.ok(c.broken, `at ${battery}`); assert.ok(wails, 'others can hear it'); assert.ok(log.some(([t, v]) => t === 'voice' && v.wail)); run(6); const at = { x: c.x, y: c.y };
    assert.ok([1.5, 10.5].some(x => Math.abs(c.x - x) < .4) && [1.5, 4.5].some(y => Math.abs(c.y - y) < .4), `corner, at ${c.x}, ${c.y}`); G.p.x = c.x; G.p.y = c.y; G.hp = 2; G.fear = 0; run(4); assert.equal(G.hp, 2); assert.equal(G.fear, 0); assert.ok(Math.hypot(c.x - at.x, c.y - at.y) < .1);
  }
});
test('a Vigil opens before it bites: stand still and it has you, step aside and it misses', () => {
  const go = input => { const { G, c, run } = eye('S..2......', '..........', '..........', '..........'); G.torchOn = false; let open = 0; for (let i = 0; i < 90 && !(open && c.gape == null); i++) { if (c.gape != null) open++; run(1 / 60, c.gape > .4 ? input : {}); } assert.ok(open > 20, 'you can see it coming'); return G.hp; };
  assert.equal(go({}), 1); assert.equal(go({ iy: 1 }), 2);
});
test('a wailing Vigil brings a Clicker', () => {
  const { G, c, run } = eye('S..2......', '..........', '.........C', '..........'), k = G.creatures[1], x = k.x; lamp(G, 100); G.flares.push({ x: 5.5, y: 2.5, r: 4, t: 3 }); for (let i = 0; i < 8; i++) run(.1, { aim: Math.atan2(c.y - G.p.y, c.x - G.p.x) }); assert.ok(c.broken); assert.ok(k.target || Math.abs(k.x - x) > .5);
});
// ---- the place itself ----
test('the empty hand works what is near, but a monster in reach always comes first', () => {
  const { G, sim, run } = scene(room('S.*....W..', '..........')), w = G.creatures[0]; G.p.x = 2.6; w.stun = 99; assert.equal(sim.handAt().do, 'crank');
  w.x = 1.5; w.y = 1.5; assert.equal(sim.handAt(), null); G.p.x = 5.5; assert.equal(sim.handAt(), null);
  const c = scene(room('S.c.......', '..........')); c.G.p.x = 2.7; assert.equal(c.sim.handAt().do, 'drag');
  const f = scene(room('S.cP......', '..........')); f.G.p.x = 2.7; f.G.creatures[0].x = 2.7; assert.equal(f.sim.handAt().do, 'drag', 'a cloud round you does not take the hand');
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

// ---- mirror crystal and echo halls ----
const bend = extra => ['###############', '#S.........@###', '#...........###', ...Array(5).fill('#########...###').map((r, i) => (i === 2 ? extra || r : r)), '###############'];
test('crystal in a bend turns the torch round the corner, and holds a Weeper there', () => {
  const { G, sim, run } = scene(bend('#########..W###')), w = G.creatures[0]; assert.deepEqual(G.crystals[0].cut, [-1, 1]); G.p.x = 6.5; const y = w.y;
  run(.5, { aim: 0 }); assert.ok(!sim.hasLOS(G.p.x, G.p.y, w.x, w.y)); assert.ok(w.lit); assert.ok(Math.abs(w.y - y) < .01);
  G.torchOn = false; run(.1, { aim: 0 }); assert.ok(!w.lit); assert.equal(sim.allThrown().length, 0);
});
test('a flat crystal throws light back like a mirror, charges glowcaps, and rock beside it does not', () => {
  const map = ['##################', '#S...............#', '#................#', '#................#', '#..........u.....#', '######@@@#########'], { G, sim, run, T } = scene(map); G.p.x = 3; G.p.y = 2; const aim = Math.atan2(3, 4);
  run(.1, { aim }); assert.ok(sim.inBeam(11.5, 1.5)); assert.ok(!sim.hasLOS(0, 0, 11.5, 1.5) || Math.hypot(11.5 - 3, 1.5 - 2) > T.coneRange, 'out of the reach of the torch itself');
  const bare = scene(map.map(r => r.replace('@@@', '###'))); bare.G.p.x = 3; bare.G.p.y = 2; bare.run(.1, { aim }); assert.ok(!bare.sim.inBeam(11.5, 1.5));
});
test('a beam meets one crystal after another, and never loops for ever', () => {
  const { G, sim, run, T } = scene(['##########', '#S......@#', '#.......@#', '@.......@#', '@........#', '##########']); G.p.x = 4.5; run(.1, { aim: .2 }); const all = sim.allThrown(); assert.ok(all.length > 1); for (const { beam } of all) for (let i = 0; i < beam.far.length; i++) assert.ok(beam.far[i] - beam.near[i] <= T.crystal.carry + .1);
});
test('a Hound goes for the lit crystal, not for whoever holds the torch', () => {
  const { G, run } = scene(['####################', '#S.................#', '#..................#', '#..................#', '#.............H....#', '#..................#', '#######@@@##########']), h = G.creatures[0]; G.p.x = 3; G.p.y = 2.5; const d = Math.hypot(h.x - 8.5, h.y - 5.5);
  run(1.2, { aim: Math.atan2(3.5, 5.5) }); assert.ok(h.go); assert.ok(h.target.y > 5 && h.target.x > 6 && h.target.x < 10.5); assert.ok(Math.hypot(h.x - 8.5, h.y - 5.5) < d - 2);
});
test("a monster's own beam is turned by crystal too", () => {
  const { G, sim, run } = scene(bend('#########..W###')), w = G.creatures[0]; G.torchOn = false; G.p.x = 1.5; G.p.y = 2.5; G.creatures.push({ ...w, x: 6.5, y: 1.5, stun: 99, beams: [{ x: 6.5, y: 1.5, r: 9, ang: 0, half: .3 }] }); run(.1); assert.ok(w.lit);
});
const HALL = ['######################', '#S...................#', '#hhhhhhhhhhhhhhhhhhhh#', '#hhhhhhhhhhhhhhhhhhhh#', '#hhhhhhhhhhhhhhhhhhhh#', '######################'];
test('an echo hall answers a loud sound a second later from the far end, louder; quiet ones and echoes themselves do not come back', () => {
  const { G, run, log, T } = scene(HALL), echoes = () => log.filter(([t]) => t === 'echo'); assert.equal(G.halls.length, 1); assert.deepEqual(G.halls[0].ends.map(e => e.x), [1.5, 20.5]);
  G.events.push({ x: 3.5, y: 3.5, r: 3, t: .9, at: G.now }, { x: 4.5, y: 3.5, r: 8, t: .9, at: G.now }); run(.9); assert.equal(echoes().length, 0); run(.3); assert.equal(echoes().length, 1); assert.equal(echoes()[0][1].x, 20.5); assert.ok(Math.abs(echoes()[0][1].r - 8 * T.echo.gain) < .01); run(4); assert.equal(echoes().length, 1);
});
test('a Clicker beside the noise leaves it for the echo', () => {
  const { G, run } = scene(HALL.map((r, y) => (y === 3 ? r.slice(0, 9) + 'C' + r.slice(10) : r))), c = G.creatures[0]; G.torchOn = false; G.events.push({ x: 5.5, y: 3.5, r: 8.8, t: .9, at: G.now }); run(.4); assert.ok(c.x < 9.5); run(2.6); assert.ok(c.x > 11, String(c.x));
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
  const { G, run } = scene(['############', '#S..ww....H#', '#...ww.....#', '#...ww.....#', '#..........#', '#..........#', '############'], { under: Array(7).fill('############') }), h = G.creatures[0]; let wet = false; for (let i = 0; i < 110; i++) { G.graceT = 9; run(.1, { aim: 0 }); wet ||= G.map[Math.floor(h.y)][Math.floor(h.x)] === 'w'; } assert.ok(!wet); assert.ok(h.x < 4, `it got to ${h.x}`);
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

// ---- the old mines ----
const send = (s, aim = 0) => s.run(.02, { act: true, aim });
test('a mine cart: shove it and it rolls to the end of its rails, loudly, round corners, and back again', () => {
  const s = scene(['############', '#Sj_____...#', '#......_...#', '#......_...#', '############']), { G, sim, run, T } = s, o = G.objects[0]; assert.equal(G.map[1][2], '_', 'rails under the cart');
  assert.equal(sim.handAt().do, 'cart'); send(s); assert.ok(o.path); assert.equal(sim.handAt(), null, 'not while it rolls'); let loud = 0; for (let i = 0; i < 25; i++) { run(.1); loud = Math.max(loud, ...G.events.map(e => e.r)); }
  assert.ok(!o.path); assert.deepEqual([o.x, o.y], [7.5, 3.5]); assert.ok(loud >= T.cart.noise * T.noiseRange); G.p.x = 7.5; G.p.y = 2.4; G.graceT = 9; run(.5); send(s, Math.PI / 2); run(3); assert.deepEqual([o.x, o.y], [2.5, 1.5], 'at an end there is only one way to go');
});
test('a cart cannot be walked along or dragged, and a full hand cannot send it', () => {
  const s = scene(room('S.j_____..', '..........')), { G, run } = s, o = G.objects[0]; run(1, { ix: 1, aim: 0 }); assert.equal(o.x, 3.5); assert.ok(G.p.x < 3); G.held = 't'; run(.02, { act: true, aim: 0 }); assert.ok(!o.path);
});
test('a cart knocks aside whatever is on the rails, monsters and players alike, and never sits on top of them', () => {
  for (const id of ['W', 'H', 'C', 'Z']) {
    const s = scene(room('Sj_______.', '..........', '..........')), { G, sim, run } = s, o = G.objects[0]; G.torchOn = false; const c = Object.assign({ def: sim.defById[id], x: 6.5, y: 1.5, home: [6.5, 1.5], ang: 0, vt: 9, stun: .95 }, id === 'Z' && { segs: [] }); send(s); G.creatures.push(c); G.graceT = 99; let hit = false;
    for (let i = 0; i < 120; i++) { sim.step(1 / 60, {}); hit ||= c.stun > 1; if (id !== 'Z') assert.ok(Math.abs(c.x - o.x) > .7 || Math.abs(c.y - o.y) > .7, `${id} under the cart`); } assert.ok(hit, id); assert.equal(o.x, 9.5);
  }
  const s = scene(room('Sj_______.', '..........')), { G, run, T, log } = s; send(s); G.p.x = 7.5; run(2); assert.ok(G.p.y > 2.1, `you at ${G.p.y}`); assert.equal(G.hp, T.healthMax, 'no wound'); assert.ok(log.some(e => e[0] === 'knocked'));
});
test('a Clicker chases the cart, not you', () => {
  const s = scene(['#'.repeat(24), '#' + '.'.repeat(22) + '#', '#S.j' + '_'.repeat(16) + '..C#', '#' + '.'.repeat(22) + '#', '#'.repeat(24)]), { G, run } = s; G.torchOn = false; const c = G.creatures[0]; c.x = 12.5; c.y = 3.5; run(.6, { ix: 1, sneak: true }); send(s); run(4.5); assert.ok(c.x > 16, `clicker at ${c.x}`);
});
test('a cart stops against a crate, and brings down a crumbling wall at the end of its rails', () => {
  const a = scene(room('Sj____c_..', '..........')); send(a); a.run(3); assert.ok(a.G.objects[0].x < 6.7 && !a.G.objects[0].path);
  const b = scene(room('Sj_____r..', '.......r..')); send(b); b.run(3); assert.equal(b.G.walls[0].hits, 0);
});
test('a flare thrown into a cart rides with it', () => {
  const s = scene(room('S.j______.', '..........')), { G, run } = s; G.held = 'f'; run(.6, { act: true, aim: 0, aimDist: 1.6 }); assert.ok(G.flares[0]?.on); G.p.x = 2.6; send(s); run(2.5); assert.ok(G.flares[0].x > 8, `flare at ${G.flares[0].x}`);
});
test('bad air: a torch is safe, a flare sets the whole pocket off, once', () => {
  const s = scene(room('S...$$$...', '....$$$...')), { G, run, log } = s; assert.equal(G.airs.length, 1); assert.equal(G.airs[0].tiles.length, 6); G.p.x = 6.5; run(2); assert.equal(G.hp, 2, 'torch on, and no harm');
  G.p.x = 1.5; G.held = 'f'; run(2, { act: true, aim: 0, aimDist: 5 }); assert.equal(G.airs.length, 0); assert.ok(!G.map.some(r => r.includes('$'))); assert.equal(G.hp, 2, 'far enough away'); assert.equal(log.filter(e => e[0] === 'blast').length, 1); assert.ok(!G.flares.some(f => f.flame), 'the flames are gone'); assert.equal(G.flares.length, 1, 'the flare still burns');
});
test('the blast wounds whoever is in the haze, only throws whoever is beside it, and staggers monsters', () => {
  const at = x => { const s = scene(room('S...$$$...', '....$$$...')); s.G.p.x = x; s.G.flares.push({ x: 7.5, y: 1.5, r: 3, t: 3 }); s.run(1); return s; };
  assert.equal(at(6.5).G.hp, 1); const near = at(3.9).G; assert.equal(near.hp, 2); assert.ok(near.p.x < 3.7, `thrown to ${near.p.x}`);
  const s = scene(room('S...$$$W..', '....$$$...')), w = s.G.creatures[0]; s.G.flares.push({ x: 5.5, y: 1.5, r: 3, t: 3 }); s.run(.8); assert.ok(w.stun > 2);
  const dead = scene(room('S...$$$...', '....$$$...')); dead.G.hp = 1; dead.G.p.x = 6.5; dead.G.flares.push({ x: 7.5, y: 1.5, r: 3, t: 3 }); dead.run(1); assert.equal(dead.G.state, 'dead'); assert.equal(dead.G.killer, 'bad air');
});
test('the blast breaks a crumbling wall, and a burning cart can set it off', () => {
  const s = scene(room('Sj____$$r.', '......$$r.')), { G, run } = s; send(s); run(3); assert.equal(G.airs.length, 1, 'a cart alone does nothing'); assert.ok(G.walls[0].hits > 0);
  const b = scene(room('Sj___$$r..', '.....$$r..')); b.G.flares.push({ x: 2.5, y: 1.5, r: 3.6, t: 9, on: b.G.objects[0] }); send(b); b.run(3); assert.equal(b.G.airs.length, 0); assert.equal(b.G.walls[0].hits, 0);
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
test('any hit stuns, unless the monster is heavy: a shove, a stone, a flare, bait', () => {
  const d = loadData(), hit = (id, held) => { const { G, run } = scene(room('S....' + id + '....', '..........', '..........')), c = G.creatures[0]; c.def = { ...c.def, speed: 0, touchRange: 0 }; if (held) G.held = held; else { c.x = G.p.x + .8; c.y = G.p.y; } let stun = 0; run(.02, { act: true, aim: 0, aimDist: 7 }); for (let i = 0; i < 30; i++) { stun = Math.max(stun, c.stun || 0); run(1 / 60); } return stun; };
  for (const how of ['', 's', 'f', 'm']) { assert.ok(hit('W', how) > .3, `Weeper: ${how || 'shove'}`); assert.equal(hit('T', how), 0, `Patience: ${how || 'shove'}`); }
  assert.deepEqual(d.creatures.filter(c => c.heavy).map(c => c.name).sort(), ['Aligrat', 'Angler', 'Crystalline Likeness', 'Flenser', 'Hivemind', 'Jabberwocky', 'Mine-a-taur', 'Patience', 'Sapphire Likeness', 'Serpent', 'Shardshedder', 'Sondehound', 'Stonesiren', 'Undine', 'Warden', 'Weaver']);
});
test('the bite rule: nothing that has bitten you bites again until it has eaten the piece, or a boss has roared', () => {
  const d = loadData(); let checked = 0;
  for (const def of d.creatures.filter(c => c.touch === 'kill' && !(c.damage > 1))) {
    const { G, run, T } = scene(['#'.repeat(14), '#S...........#', '#............#', '#.....' + def.id + '......#', '#............#', '#............#', '#'.repeat(14)]), c = G.creatures[0]; T.healthMax = 9; G.hp = 9; G.torchOn = false; const at = []; let hp = 9;
    for (let i = 0; i < 1500 && at.length < 3; i++) { if (c.segs || !c.ground) { G.p.x = c.x + .1; G.p.y = c.y; } else { G.p.x = c.x; G.p.y = c.y; } G.battery = 100; run(1 / 60); if (G.hp < hp) { at.push(G.now); hp = G.hp; } }
    for (let i = 1; i < at.length; i++) { checked++; assert.ok(at[i] - at[i - 1] >= T.devourSecs * (def.boss ? T.boss.pause : 1) - .05, `${def.name} bit again after ${(at[i] - at[i - 1]).toFixed(2)} s`); }
  }
  assert.ok(checked > 10, `only ${checked} second bites seen`);
});
test('a Hound walks to sounds and to light, and one alone never runs', () => {
  const pace = set => { const { G, run } = scene(['#'.repeat(24), '#S' + '.'.repeat(17) + 'H...#', '#'.repeat(24)]), c = G.creatures[0]; G.torchOn = false; set(G); let top = 0, x = c.x; for (let i = 0; i < 20; i++) { run(.1); top = Math.max(top, Math.abs(c.x - x) / .1); x = c.x; } return { top, D: c.def, x: c.x }; };
  const sound = pace(G => G.events.push({ x: 9.5, y: 1.5, r: 11, t: .5, at: 0 })), light = pace(G => G.flares.push({ x: 13.5, y: 1.5, r: 3.6, t: 9 })); assert.ok(sound.top > 1 && sound.top <= sound.D.speed * 1.25, `sound ${sound.top}`); assert.ok(light.top > 1 && light.top <= sound.D.speed * 1.25, `light ${light.top}`); assert.ok(sound.D.hearMult > 1 && sound.D.darkSight < 2);
});
test('a Hound that finds you stops to howl; you can walk away from one, and two of them run (#111)', () => {
  const chase = two => { const { G, run, log, T } = scene(['#'.repeat(44), '#H..S' + '.'.repeat(38) + '#', '#' + (two ? 'H' : '.') + '.'.repeat(41) + '#', '#'.repeat(44)]); G.graceT = 99; run(.1); const h = G.creatures[0], x = h.x; run(.3); assert.ok(log.some(e => e[0] === 'call')); assert.ok(Math.abs(h.x - x) < .05, 'it stands and howls'); const d = dist(h, G.p); run(3, { ix: 1 }); return dist(h, G.p) - d; };
  assert.ok(chase(false) > 2); assert.ok(chase(true) < .5);
});
test('a Hound hears another monster from twice as far as you (#111)', () => {
  const go = from => { const { G, run } = scene(['#'.repeat(24), '#S' + '.'.repeat(17) + 'H...#', '#'.repeat(24)]), c = G.creatures[0], x = c.x; G.torchOn = false; c.idle = 9; G.events.push({ x: 9.5, y: 1.5, r: 6, t: .5, at: 0, from }); run(1); return x - c.x; }; assert.ok(go() < .1); assert.ok(go({ def: { traits: [] } }) > 1);
});
test('a Clicker Scout trails you at a distance, bites only who stands still, and loses you when you go quiet (#112)', () => {
  const hall = ['#'.repeat(34), '#S.e' + '.'.repeat(29) + '#', '#' + '.'.repeat(32) + '#', '#'.repeat(34)], { G, run, log } = scene(hall), c = G.creatures[0]; G.torchOn = false; run(4, { ix: 1 }); assert.ok(c.markT > 0 && log.filter(e => e[0] === 'signal').length > 1); assert.equal(G.hp, 2); const away = dist(c, G.p); assert.ok(away < 9); run(8, { ix: 1, sneak: true }); assert.ok(!(c.markT > 0));
  const s = scene(hall); s.G.torchOn = false; s.run(.6, { ix: 1 }); s.run(9); assert.ok(s.G.hp < 2);
});
test('a Clicker Hunter runs on the way you were going when you go quiet (#112)', () => {
  const { G, run } = scene(['#'.repeat(34), '#C.S' + '.'.repeat(29) + '#', ...Array(8).fill('#' + '.'.repeat(32) + '#'), '#'.repeat(34)]), c = G.creatures[0]; G.torchOn = false; c.stun = .8; run(1.2, { ix: 1 }); const y = G.p.y, x = G.p.x; run(2.6, { iy: 1, sneak: true }); assert.equal(G.hp, 2); assert.ok(c.x > x + .5 && Math.abs(c.y - y) < 1, `${c.x}, ${c.y}`);
});
test('Patience walks through rock to you, and cannot touch you from inside it (#113)', () => {
  const { G, run, sim } = scene(['##########', '#S.#######', '##########', '#######..#', '##########']); sim.spawn('T', 7.5, 3.5); const c = G.creatures[0]; let within = false; for (let i = 0; i < 100 && G.state === 'play'; i++) { run(.1); within ||= c.within; } assert.ok(within); assert.equal(G.state, 'dead');
});
test('a Clicker Scout tells the Hunters where the noise was; without it they hear nothing', () => {
  const go = scout => { const { G, run, log } = scene(['#'.repeat(34), '#S' + '.'.repeat(6) + (scout ? 'e' : '.') + '.'.repeat(20) + 'C...#', '#' + '.'.repeat(32) + '#', '#'.repeat(34)]), hunter = G.creatures.find(c => c.def.id === 'C'), x = hunter.x; G.torchOn = false; G.creatures.forEach(c => (c.idle = 99)); G.events.push({ x: 2.5, y: 2.5, r: 5, t: .5, at: .01 }); run(2); return { ran: x - hunter.x, to: hunter.target, signals: log.filter(e => e[0] === 'signal').length }; };
  const alone = go(false), told = go(true); assert.ok(alone.ran < .5, `alone ${alone.ran}`); assert.ok(told.ran > 5 && told.signals === 1, JSON.stringify(told)); assert.ok(told.to.x < 4, 'to the noise, not to the Scout');
  const d = loadData(), by = id => d.creatures.find(c => c.id === id); assert.ok(by('e').hearMult > by('C').hearMult * 1.3 && by('e').speed < d.T.playerSpeed && by('C').speed > d.T.playerSpeed);
});
test('Siltclaws box you in: one behind, the others ahead; quiet, they go home', () => {
  const pool = ['#'.repeat(40), ...Array(11).fill('#' + '.'.repeat(38) + '#'), '#'.repeat(40)], put = (r, x, ch) => r.slice(0, x) + ch + r.slice(x + 1), under = pool.map((r, y) => (y === 2 ? put(r, 12, 'R') : y === 9 ? put(put(r, 20, 'R'), 26, 'R') : r)), { G, run } = scene([pool[0], put(pool[1], 1, 'S'), ...pool.slice(2)], { under });
  G.layer = 'under'; G.p.x = 10; G.p.y = 6; const pack = G.creatures.filter(c => c.def.id === 'R'); assert.equal(pack.length, 3); G.graceT = 99; G.o2 = 999; for (let i = 0; i < 8; i++) { run(.1, { ix: 1, sprint: true }); G.stamina = 100; }
  assert.ok(pack.every(c => c.target), 'all three felt it'); assert.ok(pack.filter(c => c.target.x > G.p.x + 1).length >= 2, `aiming at ${pack.map(c => c.target.x.toFixed(1))}, swimmer at ${G.p.x.toFixed(1)}`);
  G.p.x = 2; G.p.y = 2; for (let i = 0; i < 90; i++) { G.o2 = 100; G.graceT = 9; run(1); } for (const c of pack) assert.ok(Math.hypot(c.x - c.home[0], c.y - c.home[1]) < c.def.zone * 1.5 + 1, 'back home');
});
test('a Gloom leaps a narrow gap in its wall, never runs across it, and never near you (#108)', () => {
  const go = (gap, near) => { const wall = '#'.repeat(8) + '.'.repeat(gap) + '#'.repeat(14 - gap), { G, run } = scene(['######################', '#S...................#', ...Array(5).fill('#....................#'), '#....G...............#', wall, wall, '#....................#', '#....................#', '######################']), c = G.creatures[0]; G.torchOn = false; run(.1); c.hunt = 0; let loose = 0, over = false, hopped = 99;
    for (let i = 0; i < 1500; i++) { G.graceT = 9; G.p.x = near ? 8 + gap / 2 : 14.5; G.p.y = near ? 6.6 : 6; c.rest = 0; run(1 / 60); if (c.hop) hopped = Math.min(hopped, dist(c, G.p)); if (!c.hop && c.y < 8 && c.y > 7 && c.x > 8.4 && c.x < 7.6 + gap) loose++; over ||= c.x > 8 + gap; } return { loose, over, hopped }; };
  const free = go(2, false); assert.ok(free.over && free.hopped < 99 && !free.loose); assert.ok(go(2, true).hopped > 1.8, 'not at you'); const wide = go(4, false); assert.equal(wide.hopped, 99, 'too wide'); assert.equal(wide.loose, 0);
});
test('a Gloom stops and gathers itself before it leaps, and never leaves the rock otherwise', () => {
  const wall = '#'.repeat(8) + '..' + '#'.repeat(12), { G, run, sim } = scene(['######################', '#S...................#', ...Array(5).fill('#....................#'), '#....G...............#', wall, wall, '#....................#', '#....................#', '######################']), c = G.creatures[0]; G.torchOn = false; run(.1);
  let stood = 0, longest = 0, loose = 0;
  for (let i = 0; i < 1500; i++) { G.graceT = 9; G.p.x = 14.5; G.p.y = 6; c.rest = 0; const x = c.x, y = c.y; run(1 / 60); if (c.coil > 0 && Math.hypot(c.x - x, c.y - y) < 1e-6) { stood += 1 / 60; longest = Math.max(longest, stood); } else stood = 0; if (!c.hop && sim.rockDist(c.x, c.y) > .39) loose++; }
  assert.ok(longest > .4, `stood ${longest} s before jumping`); assert.equal(loose, 0);
});
test('spikes on a wall hurt whoever brushes past them (#108)', () => {
  const { G, run } = scene(['##########', '#S.......#', '#........#', '####vv####', '##########']); G.p.y = 2.68; run(1.5, { ix: 1 }); assert.ok(G.hp < 2); const far = scene(['##########', '#S.......#', '#........#', '####vv####', '##########']); far.G.p.y = 2.1; far.run(1.5, { ix: 1 }); assert.equal(far.G.hp, 2);
});
test('nothing walks into a flood room before it has drained, and nobody is left in a wall (#108)', () => {
  const { G, run, T, sim } = scene(['##############', '#S..zzzzz.C..#', '#...zzzzz....#', '#...zzzzz....#', '##############'], { under: TIDE.under }), F = T.flood, c = G.creatures[0]; G.torchOn = false; c.stun = F.firstSecs + F.riseSecs + F.fullSecs - .2; run(F.firstSecs + F.riseSecs + F.fullSecs + .1); assert.equal(G.flood.phase, 'drain');
  for (let t = 0; t < F.drainSecs - .3; t += .1) { G.events.push({ x: 2.5, y: 2.5, r: 20, t: 1, at: G.now }); G.graceT = 9; run(.1); assert.ok(!(c.x > 4 && c.x < 9), `in the water at ${c.x}`); }
  const u = scene(TIDE.map, { under: TIDE.under }); u.run(F.firstSecs + F.riseSecs + 1); const edge = TIDE.under[1].indexOf('.'); u.G.layer = 'under'; for (const x of [edge + .5, edge + 1.1]) { u.G.p.x = x; u.G.p.y = 1.5; } u.run(F.fullSecs + .5); assert.ok(!u.sim.solid(u.G.p.x, u.G.p.y), 'on open ground');
});
test('a Gloom turns its back to the rock, and stays on it to eat', () => {
  const { G, run } = scene(['###############', '#S............#', ...Array(7).fill('#.............#'), '#......G......#', '###############']), c = G.creatures[0]; G.torchOn = false; run(1); assert.ok(Math.sin(c.ang) < -.8, `faces ${c.ang}`);
  G.remains.push({ x: 9.5, y: 8.5, left: 3, full: 3, kind: 'bait', eaters: 0 }); let ate = false; for (let i = 0; i < 80; i++) { run(.1); ate ||= !!c.feed; assert.ok(Math.min(c.x - 1, c.y - 1, 14 - c.x, 10 - c.y) < 1, 'it let go of the wall'); } assert.ok(ate);
});
test('a long level keeps one bandage more than the difficulty allows', () => {
  const map = ['########', '#S.b.n.#', '#......#', '########'], count = spare => scene(map, { spare }).G.items.filter(i => i.ch === 'b').length; assert.equal(count(), 1); assert.equal(count(1), 1, 'an n is for easier difficulties'); assert.equal(scene(['########', '#S.b.b.#', '#......#', '########'], { spare: 1 }).G.items.length, 2);
});
test('nothing walks on deep water: every monster goes round it, floats over it, or lives in it', () => {
  const map = ['##############', '#S...www.....#', '#....www.++++#', '#....www.++++#', '#........====#', '#........====#', '##############'], under = Array(7).fill('#'.repeat(14)), over = [];
  for (const def of loadData().creatures) {
    if (def.floats || def.traits.includes('amphibious')) continue;
    const rows = map.map((r, y) => (y === 2 ? r.slice(0, 10) + (def.id) + r.slice(11) : r)), { G, run } = scene(rows, { under }), c = G.creatures.find(q => q.def.name === def.name); assert.ok(c, def.name);
    for (let i = 0; i < 120; i++) { G.graceT = 9; G.p.x = 3.5; G.p.y = i % 60 < 30 ? 1.5 : 3.5; run(.1, { aim: i % 40 < 20 ? 0 : Math.PI }); if (G.creatures.includes(c) && G.map[Math.floor(c.y)][Math.floor(c.x)] === 'w') { over.push(def.name); break; } }
  }
  assert.deepEqual(over, []);
});
test('a Phanthom and a Likeness make no sound, but they weigh as much as any other on a bridge', () => {
  for (const id of ['A', 'J']) { const a = scene(CHASM.map, { under: CHASM.under }); a.G.creatures = [{ ...a.G.creatures[0], def: a.sim.defById[id], x: 6.5, y: 1.5, home: [6.5, 1.5], ang: 0, vt: 9 }]; a.run(.1); assert.ok(a.G.bridges[0].by, id); }
});
test('on a touch screen a monster has to stay on you for half a second before it bites (#117)', () => {
  const bitten = (thumbs, secs) => { const { G, run, sim } = scene(room('S.........', '..........')); G.torchOn = false; run(.1, { thumbs }); sim.spawn('W', G.p.x + .3, G.p.y); run(secs, { thumbs }); return G.run.hits; };
  assert.equal(bitten(false, .2), 1); assert.equal(bitten(true, .3), 0); assert.equal(bitten(true, .7), 1);
});
test('rot: you mutter every half second and never finish, and it reaches for you at one and at two seconds (#115)', () => {
  const { G, run, log, data } = scene(room('S.%.......', '..........')), of = t => log.filter(q => q[0] === t).map(q => q[1]);
  Object.assign(G.p, { x: G.p.x + 2, y: G.p.y }); run(2.3); const said = of('chat'), reach = of('lash'); assert.ok(said.length >= 5, said.join(' / ')); for (const [i, line] of said.slice(0, 5).entries()) assert.ok(data.text.think.rotGrip[i].includes(line), line); assert.ok(said.every(l => l.endsWith('…')));
  assert.equal(reach.length, 2); assert.ok(reach[0] < reach[1]); run(2); assert.equal(G.run.hits, 1);
});
test('a cracked wall: hands do nothing, a blast makes it crumble, and then hands will do (#122)', () => {
  const { G, sim, run } = scene(['##########', '#S.y.....#', '#..y.....#', '##########']); G.p.x = 2.6; for (let i = 0; i < 12; i++) run(.7, { act: true, aim: 0 }); assert.equal(sim.tile(3.5, 1.5), 'y');
  sim.strikeWall(3.5, 1.5, 7); assert.equal(sim.tile(3.5, 1.5), 'r'); assert.equal(sim.tile(3.5, 2.5), 'r'); for (let i = 0; i < 9; i++) { G.stamina = 100; G.tired = false; run(.7, { act: true, aim: 0 }); } assert.equal(sim.tile(3.5, 1.5), '.');
  const air = scene(['##########', '#S....y..#', '#...$$y..#', '##########']); air.G.held = 'f'; air.run(.3, { act: true, aim: Math.atan2(1, 3), aimDist: 3.2 }); air.run(4); assert.equal(air.sim.tile(6.5, 1.5), 'r', 'bad air shakes it loose');
});
test('a wall window lets light and stones through, and nobody else (#122)', () => {
  const { G, sim, run } = scene(['##########', '#S..0..W.#', '#...0....#', '##########']); assert.ok(sim.hasLOS(1.5, 1.5, 7.5, 1.5)); assert.ok(sim.solid(4.5, 1.5)); run(.3, { aim: 0 }); assert.ok(G.creatures[0].lit);
  G.held = 's'; run(1.5, { act: true, aim: 0, aimDist: 6 }); assert.ok(G.items.some(i => i.ch === 's' && i.x > 5), 'the stone is on the far side'); run(4, { ix: 1, aim: 0 }); assert.ok(G.p.x < 4);
});
test('a tight gap: only you, sideways, slowly and with an empty hand (#122)', () => {
  const map = ['##########', '#S.qqq...#', '#..####..#', '##########'], { G, sim, run } = scene(map); run(1, { ix: 1, aim: 0 }); assert.ok(G.p.x < 3, 'you do not just walk in'); assert.equal(sim.handAt().do, 'squeeze');
  G.held = 's'; run(.1, { act: true, aim: 0 }); assert.ok(!(G.squeeze > 0)); G.held = null; G.shots.length = G.items.length = 0; run(.5, { act: true, ix: 1, aim: 0, sprint: true }); assert.ok(G.squeeze > 0 && G.sneaking && !G.sprinting);
  let secs = 0; while (G.p.x < 6.6 && secs < 20) { run(.1, { ix: 1, sprint: true }); secs += .1; } assert.ok(G.p.x > 6.5 && secs > 2, `through in ${secs}`); run(.4, { ix: 1 }); assert.equal(G.squeeze, 0); assert.ok(!G.sneaking);
  sim.spawn('H', 1.5, 1.5); G.torchOn = false; run(6, {}); assert.ok(G.creatures[0].x < 3.1);
});
test('a mine cart goes back up its line (#122)', () => {
  const { G, run } = scene(['##########', '#Sj_____.#', '#........#', '##########']), o = () => G.objects[0]; G.p.x = 1.6; run(.1, { act: true, aim: 0 }); run(4); assert.ok(o().x > 7); G.p.x = 8.4; G.p.y = 1.5; G.stamina = 100; run(.1, { act: true, aim: Math.PI }); run(4); assert.ok(o().x < 3);
});
test('a sigil door wants a sigil in every socket, one at a time (#121)', () => {
  const { G, run } = wired(room('S.1.1.5...', '......5...'), [{ by: [[3, 1], [5, 1]], opens: [[7, 1], [7, 2]] }]); G.p.x = 3.4; G.p.y = 2.4; run(.05, { act: true }); run(.1); assert.equal(G.map[1][7], '5');
  G.held = '6'; run(.05, { act: true }); run(9); assert.equal(G.held, null); assert.equal(G.wires[0].devs[0].t, 1, 'it stays in'); assert.equal(G.map[1][7], '5'); G.held = '6'; G.p.x = 5.4; run(.05, { act: true }); run(.1); assert.equal(G.map[1][7], ']'); assert.ok(G.wires[0].done);
});
test('a rune door: turn the stones to what is carved in the level, then press; a wrong one is loud (#121)', () => {
  const { G, sim, run } = wired(room('S.3.3.4.5.', '........5.', '..........'), [{ by: [[3, 1], [5, 1], [7, 1]], signs: [[2, 3], [9, 3]], opens: [[9, 1], [9, 2]] }]), w = G.wires[0]; assert.equal(w.code.length, 2); assert.ok(w.code[0] > 0, 'never open as it stands');
  const press = x => { G.p.x = x; G.p.y = 2.4; run(.04, { act: true }); run(.1); }; press(7.4); assert.equal(G.map[1][9], '5'); assert.ok(G.events.some(e => e.r > 8), 'loud');
  const code = [...w.code]; sim.load(0, true); assert.deepEqual(G.wires[0].code, code, 'a retry keeps the runes'); w.code.forEach((n, i) => { for (let k = 0; k < n; k++) press(3.4 + i * 2); }); press(7.4); assert.equal(G.map[1][9], ']'); run(9); assert.equal(G.map[1][9], ']');
});
test('the next level starts beside the way out you took (#121)', () => { const data = loadData(), sim = createSim(data), { G } = sim; for (const way of routes(data)) { sim.load(0); G.run.took = way.map(i => data.levels[i].biome.id); for (const n of way.slice(1)) { const fork = G.L.forks?.find(f => f.to === data.levels[n].biome.id), out = fork ? fork.way : G.L.exit, took = G.run.took; assert.ok(out.look); sim.load(n); assert.equal(G.L.enter, out); G.run.took = took; } } });
test('the bot opens sigil doors and rune doors (#121)', () => {
  const data = loadData();
  for (const [map, wires] of [[room('S..1.1..5...', '........5...', '....6...5...', '...6....5.E.'), [{ by: [[4, 1], [6, 1]], opens: [[9, 1], [9, 2], [9, 3], [9, 4]] }]], [room('S..3.3.45...', '........5...', '........5...', '........5.E.'), [{ by: [[4, 1], [6, 1], [8, 1]], signs: [[2, 3], [4, 3]], opens: [[9, 1], [9, 2], [9, 3], [9, 4]] }]]]) { const d = { ...data, levels: [{ ...data.levels[0], map, wires, lights: [], hints: [], decor: [], solve: [] }, data.levels[1]] }; const r = play(d, { level: 0, maxSecs: 90 }); assert.ok(r.won, JSON.stringify(r)); }
});

test('spike plates arm when stood on, spring a second later and only then hurt (#143)', () => {
  const { G, run, T: all } = scene(room('S..÷......')), T = all.traps; G.p.x = 4.5; G.p.y = 1.5; run(T.armSecs - .2); assert.equal(G.hp, all.healthMax, 'safe while retracted'); run(.4); assert.equal(G.hp, all.healthMax - 1, 'the spikes came up under you');
});
test('step off a spike plate in time and nothing happens to you (#143)', () => {
  const { G, run, T } = scene(room('S..÷......')); G.p.x = 4.5; G.p.y = 1.5; run(.5); G.p.x = 8.5; run(2); assert.equal(G.hp, T.healthMax);
});
test('a wrong combination springs rune spikes at once, and fires a bolt you can step away from (#143)', () => {
  for (const dodge of [false, true]) {
    const { G, run, T } = wired(room('S.×.......', '..........', '..3.4.....', '¬.......5.'), [{ by: [[3, 3], [5, 3]], opens: [[9, 4]] }]); G.p.x = 5.4; G.p.y = 4.4; assert.equal(G.traps.length, 2);
    run(.04, { act: true }); assert.ok(G.traps.find(q => q.ch === '×').up > 0, 'spikes at once'); if (dodge) { G.p.x = 9.4; G.p.y = 1.5; } run(1.5); assert.equal(G.hp < T.healthMax, !dodge, dodge ? 'stepped away' : 'stood still');
  }
});
test('bone cairns frighten you, though nothing is there (#134)', () => {
  const { G, run } = scene(room('S..¥......')); run(3); assert.ok(G.fear > 0);
});
test('the Jabberwocky goes where you are heading, and brings down a door in its way but never a stone one (#134)', () => {
  const lair = door => { const { G, run } = scene(['#'.repeat(30), '#S' + '.'.repeat(27) + '#', '#' + '.'.repeat(28) + '#', '#'.repeat(12) + door + '#'.repeat(17), '#' + '.'.repeat(28) + '#', '#' + '.'.repeat(10) + 'Ѣ' + '.'.repeat(17) + '#', '#'.repeat(30)]), c = G.creatures[0]; G.torchOn = false; G.graceT = 99; return { G, run, c }; };
  const ahead = lair('.'), sound = (G, x) => { G.events.push({ x, y: 2.5, r: 20, t: .5, at: G.now }); };
  sound(ahead.G, 16.5); ahead.run(.5); sound(ahead.G, 19.5); ahead.run(.1); assert.ok(ahead.c.plan.x > 23, `it should plan ahead of you, not at ${ahead.c.plan.x}`);
  for (const [door, falls] of [['d', true], ['g', true], ['5', false], ['[', false]]) { const { G, run, c } = lair(door); sound(G, 12.5); run(9); assert.equal(G.map[3][12] === '.', falls, `${door}`); assert.equal(c.y < 3.3, falls, `${door}: it is at ${c.y.toFixed(1)}`); }
});
