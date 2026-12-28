// The Razorback: one test per rule, on tiny maps. Run: node --test scripts/test-razorback.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] });
const alone = (map, extra) => { const s = scene(map, extra); s.c = s.G.creatures.find(c => c.def.id === '®'); return s; };

test('it is ready at the start: it raises its quills, then throws three needles at where you stand', () => {
  const { G, run, log, c } = alone(hall(5, '', '', '.S....®')); put(c, 7.5, 3.5, Math.PI); run(.5); assert.ok(c.rear > 0 && !G.blobs.length, 'the warning comes first'); let most = 0; for (let i = 0; i < 90; i++) { run(1 / 60); most = Math.max(most, G.blobs.length); }
  assert.equal(most, 3); assert.equal(G.hp, 1, 'only one of the three counts'); assert.ok(fires(log, 'needles') === 1); assert.equal(G.remains.length, 0, 'no meat comes off'); assert.equal(G.lost ?? null, null);
});
test('keep walking, round it and round it, and it misses every time; stand still and it does not', () => {
  for (const still of [false, true]) { const { G, run, log, c } = alone(hall(11, 'S', '', '', '', '', '.........®')); put(c, 6.5, 6.5, Math.PI); G.p.x = 6; G.p.y = 3.1; for (let i = 0; i < 60 * 26; i++) run(1 / 60, still ? { aim: 0 } : { ix: Math.cos(i / 60), iy: Math.sin(i / 60), aim: 0 }); assert.ok(still || fires(log, 'needles') >= 4); assert.equal(G.hp < 2, still); }
});
test('it throws every 6 seconds, and never bites', () => {
  const { G, run, log, c } = alone(hall(5, '', '', '.S....®')); put(c, 6.5, 3.5, Math.PI); G.graceT = 999; run(5.5); assert.equal(fires(log, 'needles'), 1); run(3); assert.equal(fires(log, 'needles'), 2);
  const b = alone(hall(5, '', '', '.S®')); b.c.reload = 99; put(b.c, 3.1, 3.5, Math.PI); b.run(4); assert.equal(b.G.hp, 2, 'standing on you');
});
test('a needle leaves no grace against a bite, but a second needle within 5 seconds does nothing; the next one after that kills', () => {
  const { G, run, c } = alone(hall(5, '', '', '.S....®')); put(c, 7.5, 3.5, Math.PI); for (let i = 0; i < 300 && G.hp === 2; i++) run(1 / 60); assert.equal(G.graceT, 0); assert.ok(G.shock > 0 && G.needleT > 4.5);
  const needle = () => G.blobs.push({ x: G.p.x + .5, y: G.p.y, vx: -6, vy: 0, left: 3, dart: 1, from: c }); c.reload = 99; needle(); run(.3); assert.equal(G.hp, 1); run(5); needle(); run(.3); assert.equal(G.state, 'dead');
});
test('a crate stops the needles, and so does another monster, who does not thank it', () => {
  const box = alone(hall(5, '', '', '.S.c...®', '')); put(box.c, 8.5, 3.5, Math.PI); box.c.rear = .01; box.c.aim = { x: 2.5, y: 3.5 }; box.G.torchOn = false; box.run(2.5); assert.equal(box.G.hp, 2); assert.ok(fires(box.log, 'stick') >= 3);
  const { G, run, c } = alone(hall(5, '', '', '.S..W..®')), w = G.creatures.find(q => q.def.id === 'W'); put(c, 8.5, 3.5, Math.PI); c.rear = .5; c.aim = { x: 2.5, y: 3.5 }; run(1.5, { aim: 0 }); assert.equal(G.hp, 2); assert.equal(w.hp, w.def.health - 1, 'wounded once by three needles');
});
test('it goes to meat, and in the dark it sees you only from near by', () => {
  const { G, run, c } = alone(hall(5, 'S', '', '', '', '..........®')); G.torchOn = false; put(c, 12.5, 5.5); G.remains.push({ x: 16.5, y: 5.5, left: 9, kind: 'chunk', eaters: 0 }); run(3); assert.ok(dist(c, G.remains[0]) < .8);
  const b = alone(hall(5, '', '', '.S....®')); b.G.torchOn = false; put(b.c, 7.5, 3.5, Math.PI); b.run(3); assert.equal(fires(b.log, 'needles'), 0); b.G.torchOn = true; b.run(2); assert.equal(fires(b.log, 'needles'), 1);
});
