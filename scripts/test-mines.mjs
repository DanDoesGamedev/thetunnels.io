// The old mines (#128): mineshafts, standing beams, ore, iron fences and the Mine-a-taur. One test per rule, on tiny maps. Run: node --test scripts/test-mines.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { dist } from '../sim.js';
import { packLook, unpackLook } from '../hunters.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] });
const smelly = (map, extra) => { const s = scene(map, { gunked: true, ...extra }); s.boss = s.G.creatures.find(c => c.def.id === 'µ'); return s; };

// ---- mineshafts ----
test('walk to a mineshaft and you catch yourself; run into it and you are gone', () => {
  const { G, run, log } = scene(hall(3, '', 'S..ØØ', '')); run(2, { ix: 1 }); assert.equal(G.state, 'play'); assert.ok(G.p.x > 3.7 && G.p.x < 4, `stopped at ${G.p.x}`); assert.equal(fires(log, 'brink'), 1); assert.equal(G.hp, 2);
  run(.5, { ix: -1 }); assert.ok(G.p.x < 3, 'and you can walk away from it');
  const b = scene(hall(3, '', 'S..ØØ', '')); b.run(1.5, { ix: 1, sprint: true }); assert.equal(b.G.state, 'dead'); assert.ok(b.G.fell); assert.equal(b.G.killer, 'pit');
});
test('you slide along the edge of a shaft, and nothing throws you down it', () => {
  const { G, run } = scene(hall(4, '', 'S..ØØ', '...ØØ', '')); G.p.x = 3.8; run(1.5, { ix: .7, iy: .7 }); assert.ok(G.p.y > 4, `slid to ${G.p.y}`); assert.equal(G.state, 'play');
  const b = scene(hall(3, '', 'S..ØØ', '')); b.G.p.x = 3.8; b.G.kb = { vx: 9, vy: 0, t: .3 }; b.run(.5); assert.equal(b.G.state, 'play'); assert.ok(b.G.p.x < 4);
});
test('monsters go round a mineshaft, and a shove does not send one down it', () => {
  const { G, run } = scene(hall(5, '', '.......Ø', 'S......Ø..H', '.......Ø', '')), c = G.creatures[0]; put(c, 11.5, 3.5); G.p.x = 5.5; c.def = { ...c.def, lightSight: 20, touchRange: 0 }; let over = false; for (let i = 0; i < 300; i++) { run(1 / 60, { aim: 0 }); G.graceT = 9; if (G.map[Math.floor(c.y)][Math.floor(c.x)] === 'Ø') over = true; } assert.ok(!over); assert.ok(c.x < 8, `came round to ${c.x}`);
  const b = scene(hall(3, '', '....HØ', 'S')), h = b.G.creatures[0]; put(h, 5.6, 2.5); h.kb = { vx: 7, vy: 0, t: .3 }; h.stun = 2; b.run(.5); assert.ok(h.x < 6);
});
test('crates stop at a shaft, and a stone thrown at one is not lost', () => {
  const { G, run, sim } = scene(hall(3, '', 'S.c..ØØ', '')); run(4, { ix: 1 }); assert.ok(G.objects[0].x < 6.05, `crate at ${G.objects[0].x}`);
  const b = scene(hall(3, '', 'Ss...ØØ', '')); b.run(.4, { ix: 1 }); assert.equal(b.G.held, 's'); b.run(1.5, { act: true, aim: 0, aimDist: 4.6 }); const s = b.G.items.find(i => i.ch === 's'); assert.ok(s && b.G.map[Math.floor(s.y)][Math.floor(s.x)] !== 'Ø'); assert.ok(sim);
});
// ---- standing beams, ore, fences ----
test('a standing beam comes down if you brush it, loudly; there is room to pass', () => {
  const { G, run, log } = scene(hall(3, '', 'S..¶', '')); run(.9, { ix: 1 }); assert.equal(fires(log, 'beam'), 1); assert.ok(G.events.some(e => e.r > 10)); assert.equal(G.map[2][4], '.'); run(1, { ix: 1 }); assert.equal(fires(log, 'beam'), 1, 'only once');
  const b = scene(hall(3, '', 'S', '...¶')); b.run(2, { ix: 1 }); assert.equal(fires(b.log, 'beam'), 0);
});
test('a thrown stone knocks a beam over; a monster only does when it is after something', () => {
  const { G, run, log } = scene(hall(3, '', 'Ss...¶', '')); run(.4, { ix: 1 }); run(1, { act: true, aim: 0, aimDist: 6 }); assert.equal(fires(log, 'beam'), 1); assert.ok(G.p.x < 3);
  const b = scene(hall(3, '', 'S.......¶.H', '')), c = b.G.creatures[0]; b.G.torchOn = false; put(c, 9.5, 2.5); c.go = false; c.def = { ...c.def, lightSight: 0, darkSight: 0, hearMult: 0 }; b.run(.2); assert.equal(fires(b.log, 'beam'), 0);
});
test('ore rings out under you, but not when you sneak', () => {
  const at = q => { const { G, run } = scene(hall(3, '', 'S¤¤¤¤¤¤¤¤¤', '')); let most = 0; for (let i = 0; i < 60; i++) { run(1 / 60, { ix: 1, ...q }); most = Math.max(most, ...G.events.map(e => e.r), 0); } return most; }; assert.ok(at({}) > 4); assert.equal(at({ sneak: true }), 0);
});
test('an iron fence stops bodies, not light', () => {
  const { G, run } = scene(hall(3, '...¦......', 'S..¦.W....', '...¦......')), w = G.creatures[0]; run(2, { ix: 1, aim: 0 }); assert.ok(G.p.x < 4); assert.ok(w.lit);
});
// ---- the Mine-a-taur ----
test('it always knows where the gunked one is, and shows itself with its lantern', () => {
  const { G, run, boss, T } = smelly(['#'.repeat(24), '#S....#................#', '#.....#................#', '#.....#........µ.......#', '#.....#................#', '#......................#', '#......................#', '#'.repeat(24)]); G.torchOn = false; const d = dist(boss, G.p); run(4); assert.ok(dist(boss, G.p) < d - 4, `${d} -> ${dist(boss, G.p)}`); assert.equal(boss.beams.length, 1); assert.ok(T);
  const b = scene(hall(5, 'S', '', '', '', '....................µ')), c = b.G.creatures[0]; b.G.torchOn = false; put(c, 20.5, 5.5); b.run(4); assert.ok(dist(c, b.G.p) > 9, 'clean and quiet, you are nobody');
});
test('it lowers its head before it charges, and a wall stops it', () => {
  const { G, run, boss, log } = smelly(hall(7, '', '', '', 'S......µ')); put(boss, 8.5, 4.5, Math.PI); let warned = 0; for (let i = 0; i < 200 && !boss.charge; i++) { run(1 / 60); if (boss.rear > 0) warned += 1 / 60; } assert.ok(boss.charge, 'charges'); assert.ok(warned > .8, `warned for ${warned}`);
  G.p.y = 7.5; G.p.x = 6; for (let i = 0; i < 120 && !fires(log, 'crash'); i++) run(1 / 60); assert.equal(fires(log, 'crash'), 1); assert.equal(G.hp, 2, 'it keeps to its line'); assert.ok(boss.rest > 2);
});
test('a mineshaft between you and it stops the charge at the edge', () => {
  const { G, run, boss } = smelly(hall(7, '....Ø', '....Ø', '....Ø', 'S...Ø...µ', '....Ø', '....Ø', '....Ø')); put(boss, 9.5, 4.5, Math.PI); run(8); assert.equal(G.hp, 2); assert.ok(boss.x > 6);
});
test('the smell rubs off on a crate, and then it goes for the crate', () => {
  const { G, run, boss, log } = smelly(hall(7, '', '', '', 'S.c', '', '', '....................µ')); put(boss, 20.5, 7.5); boss.rest = 2; run(1.2, { ix: 1 }); assert.ok(G.objects[0].gunk > 0); assert.equal(fires(log, 'smear'), 1); G.p.x = 1.5; G.p.y = 1.5; G.graceT = 99; let gored = false; for (let i = 0; i < 1500 && !gored; i++) { run(1 / 60); G.graceT = 9; gored = !(G.objects[0].gunk > 0); } assert.ok(gored); assert.ok(dist(boss, G.objects[0]) < 2.6, 'by the crate'); assert.ok(boss.rest > 0); assert.ok(G.objects[0].clean > 0, 'and it takes no smell for a while');
});
test('it breaks cracked walls with its charge', () => {
  const { G, run, boss } = smelly(hall(3, 'S....y', '.....y...µ', '.....y')); assert.ok(G.walls[0].whole); put(boss, 11.5, 2.5, Math.PI); boss.charge = { left: 14, noise: 0 }; run(1.5); assert.ok(!G.walls[0].whole);
});
test('of two players one is gunked, and the picture of the charge travels to the other', () => {
  const { sim, G, boss } = smelly(hall(3, 'S......µ')); sim.setPlayers(2); sim.load(0); assert.equal(G.players.filter(P => P.gunk).length, 1); boss.beams = [{ x: 1, y: 2, r: 9, half: .3, ang: 1 }]; boss.rear = .5; const o = { x: 3, y: 4, def: boss.def }; unpackLook(o, packLook(boss)); assert.equal(o.beams[0].ang, 1); assert.equal(o.rear, .5);
});

test('Patience can wait in a level from the start, arms crossed: it wakes on its time, or when you bump into it', () => {
  const wait = extra => { const q = scene(hall(2, 'S'), { timed: [{ id: 'T', after: 6, at: [8, 1] }], ...extra }); return { ...q, it: q.G.creatures.find(c => c.def.id === 'T') }; };
  const a = wait(); const x = a.it.x; a.run(5); assert.equal(a.it.x, x); assert.ok(a.it.folded > 0); a.run(5); assert.ok(a.it.x < x - .5, 'it comes'); assert.equal(a.G.creatures.filter(c => c.def.id === 'T').length, 1);
  const b = wait(); b.G.p.x = b.it.x - .6; b.G.p.y = b.it.y; b.run(.5); assert.equal(b.G.state, 'play', 'its arms come down first'); b.G.p.x = b.it.x - 4; b.run(3); assert.ok(b.it.x < x - .5);
});
