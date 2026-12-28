// One test per plant (plants.js). Run: node --test scripts/test-plants.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { mossHides } from '../plants.js';
const room = (...rows) => ['##############', ...rows.map(r => '#' + r.padEnd(12, '.') + '#'), '##############'], fires = (log, id) => log.filter(e => e[0] === id).length;

test('a Verdantsmoker breathes out once when you touch it, then has to fill up again; its smoke chokes like a Nightsmog', () => {
  const { G, run, log, T } = scene(room('', 'S.-.......', '')); run(.7, { ix: 1 }); assert.equal(fires(log, 'puff'), 1); run(1); assert.equal(G.smoke.length, 1); assert.ok(G.choke > .9); assert.ok(G.smoke[0].r > 1.5);
  run(2.5); G.p.x = 9.5;  assert.ok(fires(log, 'cough') >= 1); assert.equal(fires(log, 'puff'), 1); run(T.smoke.secs); assert.equal(G.smoke.length, 0); assert.equal(G.hp, T.healthMax);
  run(T.smoke.restSecs); G.p.x = 3.5; run(.1); assert.equal(fires(log, 'puff'), 2);
});
test('a Chemshroom wounds and stuns who steps on it, stuns monsters, and is gone', () => {
  const { G, run, T } = scene(room('', 'S..;.X....', '')), c = G.creatures[0]; G.torchOn = false; c.idle = 9; G.p.x = 4.5; run(.45); assert.equal(G.hp, T.healthMax - 1); assert.ok(G.shock > 0 && c.stun > 0); assert.equal(G.map[2][4], '.'); run(2); assert.equal(G.hp, T.healthMax - 1);
});
test('a stone sets a Chemshroom off from a distance, and it takes cracked walls, bad air and its neighbours with it', () => {
  const { G, run, log, T } = scene(room('........y.', 'S.....;;..', '......$$..')); G.p.y = 2.5; G.held = 's'; run(.05, { act: true, aim: 0, aimDist: 6 }); run(1.6); assert.equal(G.hp, T.healthMax); assert.ok(!G.pods.length, 'both went off'); assert.ok(fires(log, 'blast') >= 3, 'and the air'); assert.notEqual(G.map[1][9], 'y');
});
const gate = ['##########', '#........#', '#...S....#', '####}#####', '#........#', '##########'];
test('a Mantrap Door stays shut, unless you bleed or are afraid', () => {
  const { G, run } = scene(gate); G.p.y = 2.4; run(2); assert.equal(G.map[3][4], '}'); assert.ok(G.p.y < 3); G.hp = 1; run(1); assert.equal(G.map[3][4], '<');
  const b = scene(gate); b.G.p.y = 2.4; for (let i = 0; i < 60; i++) { b.G.fear = .8; b.run(1 / 60); } assert.equal(b.G.map[3][4], '<');
});
test('walk through a Mantrap Door and it bites; run and it does not', () => {
  const go = q => { const { G, run, T } = scene(gate); T.healthMax = 5; G.hp = 4; G.p.y = 2.2; run(1); G.graceT = 0; run(.9, { iy: 1, ...q }); return G; };
  const slow = go({}), fast = go({ sprint: true }); assert.equal(slow.hp, 3); assert.equal(fast.hp, 4); assert.ok(fast.p.y > 4); for (const G of [slow, fast]) assert.ok(G.p.y < 3 || G.p.y > 4, 'nobody is left inside it');
});
test('Faerie Moss hides a thing until a torch is on it, or until somebody treads on it and it lights up tile by tile', () => {
  const { G, run, T } = scene(room('....', "S....'...", '....')); G.torchOn = false; G.items.push({ kind: 'battery', x: 6.5, y: 2.5 }); assert.ok(mossHides(G.moss, 6.5, 2.5)); G.torchOn = true; run(.2, { aim: 0 }); assert.ok(!mossHides(G.moss, 6.5, 2.5));
  G.torchOn = false; run(1, { aim: 0 }); assert.ok(mossHides(G.moss, 6.5, 2.5)); G.p.x = 5.5; run(.05); const one = G.moss.glow.size; run(T.moss.everySecs * 2); assert.equal(one, 1); assert.equal(G.moss.glow.size, 3); run(2); assert.ok(G.moss.light.length === 1 && G.moss.light[0].r > 1.2);
});
test('Faerie Moss creeps over thorns, a stone lights it, and it stays within reach of where it began', () => {
  const { G, run, T } = scene(room('....!!!', "S...!'!..", '....!!!')); G.torchOn = false; run(200); assert.ok(G.moss.cells.size > 9); assert.ok([...G.moss.cells.values()].every(c => c.d <= T.moss.reach)); assert.ok(mossHides(G.moss, 5.5, 1.5), 'over a thorn'); assert.equal(G.map[1][5], '!');
  G.held = 's'; run(.05, { act: true, aim: 0, aimDist: 4 }); run(1); assert.ok(G.moss.glow.size > 1);
});
const wall = ['##############', '#S...........#', '#............#', '#....888.....#'.replace(/\./g, '.'), '#............#', '##############'];
test('a Wallcreeper takes hold, pulls harder each time, and only running tears it', () => {
  const held = run => { const s = scene(['##############', '#............#', '#...S........#', '####888#######', '##############']); s.G.p.x = 5.5; s.G.p.y = 2.5; s.run(.1); return s; };
  const a = held(); assert.equal(a.G.vineN, 1); a.run(3.7); assert.equal(a.G.vineN, 4); const y = a.G.p.y; a.run(.5, { iy: -1 }); assert.ok(a.G.p.y >= y - .02, 'you cannot walk away from the last one'); a.run(1.1, { iy: -1, sprint: true }); assert.equal(a.G.vineN, 0); assert.ok(a.G.p.y < y); assert.equal(a.G.hp, a.T.healthMax);
  const b = held(); b.run(.9, { iy: -1 }); assert.equal(b.G.vineN, 1); b.run(1, { iy: -1 }); assert.ok(b.G.p.y < 2, 'early on you still can');
});
test('a Wallcreeper spreads along the rock only, and fire burns it back', () => {
  const { G, run } = scene(wall.map(r => r)); G.torchOn = false; G.p.y = 1.4; const n = G.vines.cells.size; run(120); assert.ok(G.vines.cells.size > n || G.vines.cells.size === 3); assert.ok([...G.vines.cells.values()].every(c => G.map[c.y][c.x] === '#'));
  const e = scene(['##############', '#S...........#', '#............#', '#######8######', '##############']); e.G.torchOn = false; e.run(60); const m = e.G.vines.cells.size; assert.ok(m > 4); e.G.flares.push({ x: 7.5, y: 2.6, r: 3, t: 4 }); e.run(2); assert.ok(e.G.vines.cells.size < m);
});
test('smoke slows by 20%, and in a Nightsmog as well the thicker of the two counts', () => {
  const { G, run, T } = scene(room('', 'S.........', '')); G.smoke.push({ x: 4, y: 2.5, r: 3, most: 3, t: 9 }); G.p.x = 3; run(1); const pace = () => { const x = G.p.x; run(.3, { ix: 1 }); return (G.p.x - x) / .3 / T.playerSpeed; }; assert.ok(Math.abs(pace() - .8) < .02);
  const s = scene(room('', 'S....P....', '')); Object.assign(s.G.creatures[0], { x: 3, y: 2.5 }); s.G.smoke.push({ x: 3, y: 2.5, r: 1.9, most: 1.9, t: 9 }); s.G.p.x = 3; s.run(1); assert.equal(s.G.thick, .3);
});
test('a Reedling stays quiet in the dark, thrashes in any light, and calls what hears it to itself (#125)', () => {
  const { G, run, log, T } = scene(room('........C.', 'S....9....', '..........')), c = G.creatures[0]; G.torchOn = false; run(2, { aim: 0 }); assert.equal(fires(log, 'flit'), 0, 'its own glow does nothing');
  c.x = 11.5; c.idle = 99; G.torchOn = true; run(T.reedling.startSecs + .1, { aim: 0 }); assert.equal(fires(log, 'flit'), 1); assert.ok(G.pods[0].open); run(1.6, { aim: 0 }); assert.ok(Math.hypot(c.x - 6.5, c.y - 2.5) < 2.5, `came to the reeds: ${c.x}, ${c.y}`); assert.ok(G.pods[0].x === 6.5);
  G.torchOn = false; run(.6, { aim: 0 }); assert.ok(!G.pods[0].open); const n = fires(log, 'flit'); run(2, { aim: 0 }); assert.equal(fires(log, 'flit'), n);
  G.flares.push({ x: 5.5, y: 2.5, r: 4, t: 9 }); run(.6, { aim: 0 }); assert.ok(G.pods[0].open, 'a flare does it with nobody there');
});
