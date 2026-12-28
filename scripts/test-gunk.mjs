// Gunksprayers and the smell of bait: one test per rule, on tiny maps. Run: node --test scripts/test-gunk.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] });
const door = (row, extra = {}) => ['#'.repeat(W), '#'.repeat(W), '#' + row.padEnd(W - 2, '.') + '#', '#'.repeat(W), '#'.repeat(W)];

test('a Gunksprayer sprays whoever comes past, and is empty for 3 seconds', () => {
  const { G, run, log } = scene(door('S...§')); run(.3); assert.equal(G.players[0].gunk, 0, 'too far away'); run(1.2, { ix: 1 }); assert.equal(G.players[0].gunk, 1); assert.equal(fires(log, 'sprayed'), 1); const o = G.pods[0]; assert.ok(o.open && o.rest > 1.5); run(2.9); assert.ok(!o.open || o.rest > 2.5);
});
test('a crate sets it off, takes the smell, and you walk through clean behind it', () => {
  const { G, run, log } = scene(door('S.c..§')); let past = false; for (let i = 0; i < 60 * 12 && !past; i++) { run(1 / 60, { ix: 1 }); past = G.p.x > 7.9; } assert.ok(past, `at ${G.p.x}`); assert.ok(G.objects[0].gunk > 0); assert.equal(G.players[0].gunk, 0); assert.ok(fires(log, 'sprayed') >= 1);
});
test('a stone thrown through it carries the smell to where it lands, and what eats goes there', () => {
  const { G, run, log } = scene(hall(3, '', 'S..§', '............H')); const h = G.creatures[0]; put(h, 13.5, 3.5); G.torchOn = false; G.held = Object.keys(scene(hall(1, 'S')).data.items).find(k => scene(hall(1, 'S')).data.items[k].name === 'stone'); G.p.x = 1.5; G.p.y = 2.5;
  run(.1, { aim: 0, act: true, aimDist: 7 }); run(1); const s = G.items.find(q => q.gunk > 0); assert.ok(s, 'the stone smells'); assert.equal(G.players[0].gunk, 0); assert.equal(fires(log, 'sprayed'), 1); h.def = { ...h.def, hearMult: 0 }; h.target = null; G.p.x = 1.5; run(4); assert.ok(dist(h, s) < 1, `at ${h.x}, ${h.y}`);
});
test('to whatever eats you are bait: a Weeper that cannot see you comes from round the corner', () => {
  for (const gunk of [0, 1]) { const { G, run } = scene(['#'.repeat(W), '#S...................#'.padEnd(W, '#'), '#####.###############'.padEnd(W, '#'), '#####W###############'.padEnd(W, '#'), '#'.repeat(W)]), w = G.creatures[0]; w.def = { ...w.def, lightSight: 1, darkSight: 1, wanders: false }; G.torchOn = false; G.players[0].gunk = gunk; run(1.2); assert.equal(w.y < 3, !!gunk); }
});
test('the smell covers blood: what comes for the bleeding does not find you', () => {
  for (const gunk of [0, 1]) { const { G, run } = scene(hall(3, '', 'S.....L')), l = G.creatures[0]; put(l, 7.5, 2.5); G.hp = 1; G.torchOn = false; G.graceT = 99; G.players[0].gunk = gunk; run(1); assert.equal(l.go, !gunk); }
});
test('it hangs in the air behind you for a while, and something that eats follows it', () => {
  const { G, run } = scene(hall(1, 'S...................W')), w = G.creatures[0]; put(w, 21.5, 1.5); w.def = { ...w.def, lightSight: 1, darkSight: 1 }; G.torchOn = false; G.p.x = 19.5; G.players[0].gunk = 1; w.stun = 2.4; run(3.4, { ix: -1, sprint: true }); assert.ok(dist(w, G.p) > 8); const x = w.x; run(1.2); assert.ok(w.x < x - 1, 'it follows the trail'); assert.ok(G.scent.length > 3); G.players[0].gunk = 0; run(9); assert.equal(G.scent.length, 0);
});
test('water takes it off: a puddle, or a dive', () => {
  const { G, run, log } = scene(hall(1, 'S..~~')); G.players[0].gunk = 1; run(.4); assert.equal(G.players[0].gunk, 1); run(1.4, { ix: 1 }); assert.equal(G.players[0].gunk, 0); assert.equal(fires(log, 'washed'), 1);
});
test('of two players close together only the first is sprayed', () => {
  const { sim, G } = scene(door('S...§')); sim.setPlayers(2); sim.load(0); const [a, b] = G.players; a.p = { x: 3.2, y: 2.5 }; b.p = { x: 2, y: 2.5 }; for (let i = 0; i < 150; i++) sim.step(1 / 60, [{ ix: 1 }, { ix: 1 }]); assert.ok(b.p.x > 7); assert.deepEqual([a.gunk, b.gunk], [1, 0]);
});
