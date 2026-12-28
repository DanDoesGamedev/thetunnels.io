// The Flenser, the Giant Bat and the Brightseeker: one test per rule, on tiny maps. Run: node --test scripts/test-beasts.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
import { packLook, unpackLook } from '../hunters.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const loud = (G, x, y, r) => G.events.push({ x, y, r, t: .9, at: G.now }), fires = (log, id) => log.filter(e => e[0] === id).length;
const put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] });

// ---- Flenser ----
test('a Flenser does not know you are there: stand still in the dark beside it and nothing happens', () => {
  const { G, run, log } = scene(hall(5, '', '', '..S..7')), c = G.creatures[0]; put(c, 5.5, 3.5); G.torchOn = false; run(4); assert.equal(fires(log, 'swipe'), 0); assert.equal(G.hp, 2);
});
test('light on it makes it swing at that side, with a warning first; behind it you are safe', () => {
  const { G, run, log } = scene(hall(5, '', '', '..S..7')), c = G.creatures[0]; put(c, 4.9, 3.5, Math.PI); c.def = { ...c.def, missDeg: 0 }; run(.4, { aim: 0 }); assert.ok(c.rear > 0 && G.hp === 2, 'it rears up'); run(.6, { aim: 0 }); assert.equal(fires(log, 'swipe'), 1); assert.equal(G.hp, 1);
  const b = scene(hall(5, '', '', '..S..7')), d = b.G.creatures[0]; put(d, 4.9, 3.5, 0); d.def = { ...d.def, missDeg: 0 }; d.want = 0; d.fury = 1; b.G.torchOn = false; b.run(1.1); assert.equal(fires(b.log, 'swipe'), 1); assert.equal(b.G.hp, 2, 'behind it');
});
test('a stone sends a Flenser there, and it swings when it arrives', () => {
  const { G, run, log } = scene(hall(5, 'S', '', '.........7')), c = G.creatures[0]; put(c, 10.5, 3.5); G.torchOn = false; loud(G, 16.5, 3.5, 9); run(3.4); assert.ok(c.x > 15, `at ${c.x}`); run(1); assert.ok(fires(log, 'swipe') >= 1); assert.equal(G.hp, 2);
});
test('its hooks break crumbling walls, shake cracked ones, cut Wallcreepers, wound monsters and shove crates', () => {
  const { G, run } = scene(hall(5, 'S', '......y.H', '......7.c.', '......r8', '')), c = G.creatures.find(q => q.def.id === '7'), h = G.creatures.find(q => q.def.id === 'H'), box = G.objects[0]; G.torchOn = false; put(c, 7.5, 3.5, .2); c.def = { ...c.def, clawDeg: 300 }; put(h, 8.4, 2.6); h.stun = 9;
  const x = box.x, r = G.walls.find(w => !w.whole), y = G.walls.find(w => w.whole); c.want = .2; c.fury = 1; run(.9); assert.ok(r.hits < r.of, 'crumbling'); assert.ok(!y.whole, 'cracked'); assert.ok(!G.vines.cells.has(4 * 4096 + 8), 'vine'); assert.equal(h.hp, h.def.health - 1); assert.ok(box.x > x + .6, `crate at ${box.x}`);
});
// ---- Giant Bat ----
const moths = (n, extra = {}) => { const s = scene(hall(7, 'S', '', '', '.....>.' + 'M'.repeat(n)), extra), bat = s.G.creatures.find(c => c.def.id === '>'); s.G.torchOn = false; bat.singT = 99; return { ...s, bat, prey: s.G.creatures.filter(c => c.def.id === 'M') }; };
test('a Giant Bat bites a Mothrit, and never kills one while a healthier one is near', () => {
  const { G, run, bat, prey } = moths(2); G.p.x = 21.5; G.p.y = 7.5; bat.def = { ...bat.def, findRange: 2 }; prey[0].hp = 1; let t = 0; while (t++ < 900 && !(prey[1].hp === 1)) run(1 / 60); assert.equal(prey[1].hp, 1, 'the whole one first'); assert.ok(G.creatures.includes(prey[0]));
});
test('with you in range it only follows Mothrits, and leaves the meat', () => {
  const { G, run, bat, prey } = moths(1); G.p.x = 9.5; G.p.y = 5.5; bat.def = { ...bat.def, lightSight: 0, darkSight: 0, hearMult: 0, touchRange: .4 }; G.graceT = 99; G.remains.push({ x: 6.5, y: 4.5, left: 9, kind: 'chunk', eaters: 0 }); run(4); assert.equal(prey[0].hp ?? 2, 2); assert.equal(G.remains[0].left, 9);
});
test('its call finds you if you stand in the way, and nothing if you do not', () => {
  for (const [y, found] of [[4.5, true], [1.5, false]]) { const { G, run, log } = scene(hall(7, '', '', '', '.S........>')), c = G.creatures[0]; G.torchOn = false; put(c, 11.5, 4.5, Math.PI); c.def = { ...c.def, swaySpeed: 0, zone: 0 }; c.singT = 0; G.p.x = 2.5; G.p.y = y; run(1.1); assert.equal(fires(log, 'sing'), 1); assert.equal(!!c.mark?.you, found); }
});
// ---- Brightseeker ----
test('a Brightseeker comes to your torch from far off, folds back, and charges in a line', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.............`')), c = G.creatures[0]; put(c, 15.5, 3.5, Math.PI); G.graceT = 0; run(3.2, { aim: Math.PI }); assert.ok(c.rear > 0 || c.charge, `at ${c.x}`); while (!c.charge) run(1 / 60); G.p.y = 1.5; const a = c.ang; run(.6); assert.equal(G.hp, 2, 'a step aside is enough'); assert.ok(!c.charge || c.ang === a); assert.ok(fires(log, 'voice'));
  run(1.2); assert.ok(fires(log, 'crash') >= 1, 'the wall has its horn');
});
test('switch off while it folds back and it does not charge; in the dark, noise is nothing to it', () => {
  const { G, run } = scene(hall(5, '', '', 'S....`')), c = G.creatures[0]; put(c, 6.5, 3.5, Math.PI); run(.4, { aim: 0 }); assert.ok(c.rear > 0); G.torchOn = false; G.p.x = 1.5; G.p.y = 1.5; run(.7); assert.ok(!c.charge && !c.rear); const d = scene(hall(5, 'S', '', '..........`')), e = d.G.creatures[0]; d.G.torchOn = false; put(e, 11.5, 3.5); loud(d.G, 5.5, 3.5, 20); d.run(2); assert.equal(e.x, 11.5);
});
test('a flare nearer than you are keeps it busy, and it never charges a light nobody holds', () => {
  const { G, run } = scene(hall(5, 'S', '', '...........`')), c = G.creatures[0]; put(c, 12.5, 3.5); G.flares.push({ x: 15.5, y: 3.5, r: 4, t: 30 }); run(4, { aim: Math.PI }); assert.ok(dist(c, { x: 15.5, y: 3.5 }) < 1); assert.ok(!c.charge && !(c.rear > 0));
});
test('a partner sees the warning', () => { const c = { rear: .5 }, o = {}; unpackLook(o, packLook(c)); assert.equal(o.rear, .5); unpackLook(o, packLook({ rear: 0 })); assert.equal(o.rear, 0); unpackLook(o, packLook({ rear: 0, charge: { left: 3 } })); assert.ok(o.charge, 'and the charge'); unpackLook(o, 0); assert.ok(!o.charge); });
