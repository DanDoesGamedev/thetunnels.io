// The Fungal Creep: each step from a sound to a hound, and the Clickers that dart. Run: node --test scripts/test-fungal.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './lib/bot.mjs';
import { scene } from './lib/scene.mjs';
import { createSim, seededRng } from '../sim.js';
const room = (...rows) => { const w = Math.max(...rows.map(r => r.length)), W = '#'.repeat(w + 2); return [W, ...rows.map(r => '#' + r.padEnd(w, '.') + '#'), W]; }, fires = (log, k) => log.filter(([t]) => t === k).length, E = ''.padEnd(16, '.');
const noise = (q, x, y, r = 5) => q.G.events.push({ x, y, r, t: q.T.noiseEventSecs, at: q.G.now }), empty = n => Array(n).fill(E), bulbs = room(...empty(2), 'S...Б..Б..Б..Б.', ...empty(2));

test('a bulb repeats a sound, and the next ones repeat that, once each and quieter', () => {
  const q = scene(bulbs), { G, T, log, run } = q; noise(q, 4, 3.5); run(T.sondebulb.afterSecs + .1); assert.equal(fires(log, 'sondeEcho'), 1); assert.ok(G.pods[0].open); run(3);
  const said = log.filter(([t]) => t === 'sondeEcho').map(([, v]) => v); assert.equal(said.length, 4); assert.equal(new Set(said.map(v => v.x)).size, 4); for (let i = 1; i < 4; i++) assert.ok(said[i].r < said[i - 1].r); });
test('one sound wakes two more at a time at most', () => { const q = scene(room('S....ББББББ', '.....ББББББ')); noise(q, 4, 1.5, 3); q.run(.45); assert.equal(fires(q.log, 'sondeEcho'), 1); q.run(.4); assert.equal(fires(q.log, 'sondeEcho'), 3); });
test('somebody who sneaks crosses a field and nothing answers', () => { const q = scene(room('S...ББ.ББ.ББ....', '....ББ.ББ.ББ....')); q.run(9, { ix: 1, sneak: true }); assert.ok(q.G.p.x > 13, q.G.p.x); assert.equal(fires(q.log, 'sondeEcho'), 0); const w = scene(room('S...ББ.ББ.ББ....', '....ББ.ББ.ББ....')); w.run(3, { ix: 1 }); assert.ok(fires(w.log, 'sondeEcho') > 3); });
const loud = (q, n, gap = 2.2) => { for (let i = 0; i < n; i++) { noise(q, 5, 3.5); q.run(gap); } };
test('after four different sounds a bulb may bloom. Footsteps are one sound', () => {
  const q = scene(bulbs); q.T.sondebulb.chance = 1; loud(q, 4); assert.equal(q.G.pods.filter(o => o.plant === 'sondebloom').length, 0); loud(q, 1); const b = q.G.pods.find(o => o.plant === 'sondebloom'); assert.ok(b); assert.equal(fires(q.log, 'blooms'), 1);
  assert.equal(q.G.map.flat().filter(c => c === 'Д').length, 4); assert.ok(q.sim.solid(b.x, b.y)); loud(q, 6, 2.1); assert.equal(fires(q.log, 'blooms'), 1, 'one on the screen at a time'); const s = scene(bulbs, { grows: 1 }); s.T.sondebulb.chance = 1; loud(s, 9); assert.equal(fires(s.log, 'blooms'), 0); });
test('it pushes aside whoever stands there', () => { const q = scene(bulbs); q.T.sondebulb.chance = 1; loud(q, 4); const b = q.G.pods[0]; q.G.p.x = b.x; q.G.p.y = b.y; loud(q, 1, 1); assert.equal(fires(q.log, 'blooms'), 1); assert.ok(!q.sim.solid(q.G.p.x, q.G.p.y)); });
test('it never grows where it would shut a way', () => { const q = scene(['##################', '#S......Б........#', '#................#', '##################']); q.T.sondebulb.chance = 1; loud(q, 9); assert.equal(fires(q.log, 'blooms'), 0); });
const bloom = room(...empty(2), 'S......ДД', '.......ДД', ...empty(2));
test('noise makes a bloom drop sap that things eat, and then it wilts into eggs', () => {
  const q = scene(bloom), { G, T, log, run } = q; assert.equal(G.pods.length, 1); assert.deepEqual([G.pods[0].x, G.pods[0].y], [9, 4]); run(1); assert.equal(G.remains.length, 0); for (let i = 0; i < 6; i++) { noise(q, 6, 3.5, 7); run(.2); } const sap = G.remains[0]; assert.ok(sap?.sap); assert.ok(sap.x > 9, 'on the far side'); assert.ok(!q.sim.solid(sap.x, sap.y));
  run(T.sondebloom.wiltSecs + .5); assert.equal(fires(log, 'wilts'), 1); assert.equal(G.pods[0].plant, 'sondeclutch'); assert.equal(G.map.flat().filter(c => c === 'Д').length, 0); });
test('it cannot be picked up', () => { const q = scene(bloom); for (let i = 0; i < 6; i++) { noise(q, 6, 3.5, 7); q.run(.2); } const s = q.G.remains[0]; q.G.p.x = s.x; q.G.p.y = s.y; q.run(.5); assert.equal(q.G.held, null); assert.ok(q.G.remains.length); });
const eggs = room(...empty(2), 'S......ЗЗ', '.......ЗЗ', ...empty(8), 'Г');
test('noise hatches one egg after four seconds, and mist calls the Fungal Clickers, slowly', () => {
  const q = scene(eggs), { G, T, log, run } = q; G.torchOn = false; const c = G.creatures[0]; c.idle = 99; run(3); assert.equal(G.creatures.length, 1); for (let i = 0; i < 4; i++) { noise(q, 12, 2.5, 3.4); run(.1); } run(2.5); assert.equal(fires(log, 'eggShakes'), 0, 'too far from them'); for (let i = 0; i < 5; i++) { noise(q, 9, 2.5, 6); run(.05); } assert.equal(fires(log, 'eggShakes'), 1);
  c.target = null; run(T.sondeclutch.shakeSecs - .4); assert.equal(fires(log, 'hatches'), 0); run(.6); assert.equal(fires(log, 'hatches'), 1); assert.equal(G.creatures.at(-1).def.name, 'Sondehound'); assert.ok(c.bidden); const from = { x: c.x, y: c.y }; c.target = null; G.events.length = 0; run(1); assert.ok(Math.hypot(c.x - from.x, c.y - from.y) < c.def.speed * .8); });
test('eggs in a level that says so never hatch', () => { const q = scene(eggs, { grows: 2 }); for (let i = 0; i < 20; i++) { noise(q, 9, 2.5, 6); q.run(.2); } assert.equal(fires(q.log, 'eggShakes'), 0); });

test('a Fungal Clicker darts and stops, and is about as fast as a plain one', () => {
  const go = ch => { const q = scene(room(...empty(2).map(r => r + r), ch + E + E.slice(0, 13) + 'S', ...empty(2))), c = q.G.creatures[0]; q.G.torchOn = false; let t = 0, stops = 0, side = 0; q.G.events.push({ x: 26, y: 3.5, r: 40, t: 20, at: 0 }); while (c.x < 24 && t < 12) { const x = c.x, y = c.y; q.run(.05); t += .05; if (Math.hypot(c.x - x, c.y - y) < .01) stops++; side = Math.max(side, Math.abs(c.y - 3.5)); } return { t, stops, side }; };
  const a = go('C'), b = go('Г'); assert.ok(b.stops > 5); assert.ok(b.side > .3); assert.ok(Math.abs(a.t - b.t) < a.t * .3, `${a.t} ${b.t}`); });
const lever = ['####################', '#S...#######)#######', '#..................#', '#....#######....Г..#', '#[####################'].map(r => r.slice(0, 20));
test('it pulls a lever it is called to, and only then', () => { const at = { wires: [{ by: [[12, 1]], opens: [[1, 4]] }] }, q = scene(lever, at), w = q.G.wires[0]; q.G.torchOn = false; q.run(12); assert.ok(!w.up); noise(q, 12.5, 2.6, 5); let up = false; for (let i = 0; i < 60; i++) { q.run(.1); up ||= w.up; } assert.ok(up); assert.ok(fires(q.log, 'lever')); });

const den = room(...empty(9)); const hound = (map = den) => { const q = scene(map.map((r, i) => (i === 5 ? '#S' + r.slice(2) : r))); q.sim.spawn('И', 7.5, 5.5); return q; };
test('light blinds the Sondehound: it runs from it, and comes back from another side', () => {
  const q = hound(), { G, run, T } = q, c = G.creatures[0]; G.torchOn = true; G.cheat = { god: true }; for (let i = 0; i < 40 && !(c.blind > 0); i++) run(.1, { aim: 0 }); assert.ok(c.blind > 0); assert.ok(c.harmless); const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); G.torchOn = false; run(1.2, { aim: 0 }); assert.ok(Math.hypot(c.x - G.p.x, c.y - G.p.y) > d); run(3.2); assert.ok(!(c.blind > 0)); let near = 9; for (let i = 0; i < 150; i++) { run(.1); near = Math.min(near, Math.hypot(c.x - G.p.x, c.y - G.p.y)); } assert.ok(near < 1, near); });
test('in the dark it comes for you, and its mist makes no sound', () => { const q = hound(), { G, run, log } = q; G.torchOn = false; G.cheat = { god: true }; run(10); assert.ok(fires(log, 'orangeMist') > 0); assert.ok(Math.hypot(G.creatures[0].x - G.p.x, G.creatures[0].y - G.p.y) < 3); });
test('The Answer: running on the loose stones by the gate opens it, by way of the bulbs and the Clicker', () => {
  const data = loadData(), sim = createSim(data, { rng: seededRng(1) }); sim.load(data.levels.findIndex(L => L.name === 'The Answer')); const { G } = sim; let opened = 0;
  for (let t = 0; t < 12 && !opened; t += 1 / 60) { G.graceT = 9; if (!t) { G.p.x = 35.5; G.p.y = 26.5; } if (Math.abs(G.p.x - 35.5) > 1.6) G.p.x = 35.5; sim.step(1 / 60, { ix: Math.floor(t * 2) % 2 ? 1 : -1, sprint: true }); if (G.wires[0].up) opened = t; }
  assert.ok(opened > 2 && opened < 12, `opened after ${opened}`);
});
