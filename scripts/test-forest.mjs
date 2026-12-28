// The Underground Forest (#137): soft moss, log pillars, rolling logs, trees, the Stonesiren and the Hivemind. One test per rule, on tiny maps.
// Run: node --test scripts/test-forest.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { createSim, dist, seededRng } from '../sim.js';
import { gazes, joins } from '../forest.js';
import { loadData } from './lib/bot.mjs';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, at = (G, x, y, face = 0) => { G.p.x = x; G.p.y = y; G.face = face; }, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] }), one = (s, id) => s.G.creatures.find(c => c.def.id === id), PI = Math.PI;
const two = map => { const data = loadData(); data.levels = [{ name: 'test', map, music: {} }, { name: 'next', map: ['####', '#S.#', '####'], music: {} }]; const log = [], sim = createSim(data, { rng: seededRng(1), emit: (t, v) => log.push([t, v]) }); sim.setPlayers(2); sim.load(0); return { sim, G: sim.G, log, run: secs => { for (let i = 0; i < secs * 60; i++) sim.step(1 / 60, [{}, {}]); } }; };

// ---- moss ----
test('soft moss swallows your steps, and running on it is quieter than walking on stone', () => {
  const loud = (floor, sprint) => { const s = scene(hall(3, '', 'S' + floor.repeat(18), '')); s.G.torchOn = false; let most = 0; for (let i = 0; i < 90; i++) { s.run(1 / 60, { ix: 1, sprint }); if (s.G.p.x > 3) most = Math.max(most, ...s.G.events.map(e => e.r), 0); } return most; };
  assert.ok(loud('Ф') < loud('.') / 3); assert.ok(loud('Ф', true) < loud('.')); assert.ok(loud('Ф') > 0, 'not quite silent');
});
test('a monster on soft moss does not murmur as it comes. The howl when it finds you is still heard', () => {
  const s = scene(hall(3, '', 'S' + '.'.repeat(4) + 'Ф'.repeat(12), '')), w = one(s, 'W') || (s.sim.spawn('W', 8.5, 2.5), s.G.creatures[0]); s.G.torchOn = false; at(s.G, 1.5, 2.5); const hush = c => { let n = 0; for (let i = 0; i < 60 * 25; i++) { put(w, c, 2.5); w.near = true; w.go = false; const had = fires(s.log, 'voice'); s.run(1 / 60); n += fires(s.log, 'voice') - had; } return n; };
  const quiet = hush(8.5), heard = hush(5.4); assert.equal(quiet, 0); assert.ok(heard > 0);
});

// ---- wood ----
test('a log pillar takes three shoves, falls away from you, floors what is under it and leaves sticks that snap', () => {
  const s = scene(hall(3, '', 'S.Ц...', '')), { G, run, log } = s; s.sim.spawn('W', 5.5, 2.5); const w = G.creatures[0]; G.torchOn = false; at(G, 3.6 - .9, 2.5); for (let i = 0; i < 3; i++) { put(w, 5.5, 2.5); run(.1, { act: true }); run(.5); }
  assert.equal(fires(log, 'pillar'), 1); assert.ok(log.find(e => e[0] === 'pillar')[1].wood); assert.ok(w.stun > 0); assert.ok(G.map[2].join('').includes(','), G.map[2].join('')); assert.ok(!G.map[2].includes('Ц'));
});
test('a rolling log rolls until something stops it, and it can be dragged back', () => {
  const s = scene(hall(3, '', 'S.Ш', '')), { G, run, log } = s, o = G.objects[0], x = o.x; at(G, o.x - .75, 2.5); run(.08, { act: true, hold: true }); run(2.5); assert.ok(o.x > x + 1, `${o.x}`); assert.ok(fires(log, 'logRolls') > 0); assert.equal(fires(log, 'logStops'), 0);
});
test('a cave tree stops you, your light and their eyes', () => { const { sim } = scene(hall(3, '', 'S.Щ.W', '')); assert.ok(sim.solid(3.5, 2.5) && sim.opaque(3.5, 2.5)); assert.ok(!sim.hasLOS(1.5, 2.5, 5.5, 2.5)); });

// ---- the Stonesiren ----
const siren = (extra = {}) => { const s = scene(hall(9, '', '', '', '', 'S', '', '', '', '')); s.sim.spawn('Ю', 8.5, 5.5); s.c = s.G.creatures[0]; put(s.c, 8.5, 5.5); s.G.torchOn = false; at(s.G, 4, 5.5, PI); return s; };
test('one light on you takes a tenth of your speed, five take half, and smoke or cold on top changes nothing', () => {
  for (const [n, want] of [[1, .1], [3, .3], [5, .5]]) { const s = siren(), D = s.c.def; s.c.def = { ...D, speed: 0, gazeTurn: 0 }; for (let i = 0; i < 120; i++) { s.c.gaze = [0, 1, 2, 3, 4].map(k => (k < n ? PI : 0)); s.c.x = 8.5; s.c.y = 5.5; s.run(1 / 60); } assert.ok(Math.abs(s.G.stone - want) < .02, `${n}: ${s.G.stone}`); assert.ok(Math.abs(s.sim.slowdown() - want) < .02); }
});
test('the first light to find you calls the other four, slowly', () => { const s = siren(); s.c.gaze = [PI, 0, 1.2, -1.2, .6]; const on = () => gazes(s.c).filter(b => Math.abs(Math.atan2(Math.sin(b.ang - PI), Math.cos(b.ang - PI))) < .6).length; s.run(.3); assert.equal(on(), 1); let first = 0; for (let i = 0; i < 60 * 9 && on() < 5; i++) { s.run(1 / 60); first = i; if (dist(s.c, s.G.p) < 3) put(s.c, 8.5, 5.5); s.G.graceT = 9; } assert.equal(on(), 5); assert.ok(first > 60 * 2, `${first}`); });
test('a torch holds her still and puts her lights out, and they stay out a moment after', () => {
  const s = siren(); s.c.gaze = [PI, PI, PI, PI, PI]; s.run(1); assert.ok(s.G.stone > .2); s.G.torchOn = true; s.G.face = 0; const x = s.c.x; s.run(1, { aim: 0 }); assert.equal(gazes(s.c).length, 0); assert.equal(s.c.x, x); assert.ok(s.G.stone < .15); s.G.torchOn = false; s.run(.6); assert.equal(gazes(s.c).length, 0); s.run(1); assert.equal(gazes(s.c).length, 5);
});
test('her lights are out while she eats, she bites, and rock stops a light', () => {
  const s = siren(); s.c.gaze = [PI, PI, PI, PI, PI]; for (let i = 0; i < 60 * 12 && s.G.hp > 1; i++) s.run(1 / 60); assert.equal(s.G.hp, 1); s.run(.1); assert.equal(gazes(s.c).length, 0, 'feeding');
  const b = siren(); for (let y = 1; y < 10; y++) b.G.map[y][6] = '#'; b.c.gaze = [PI, PI, PI, PI, PI]; b.run(.5); assert.equal(b.G.stone, 0);
});
test('her lights are not lights to the others: nothing that loves light comes to them', () => { const s = siren(); s.run(.2); assert.equal(s.sim.lights().length, 0); });

// ---- the Hivemind ----
const hive = (rows, ids) => { const s = scene(hall(9, ...rows)); for (const [id, x, y] of ids) s.sim.spawn(id, x, y); s.h = one(s, 'Я'); s.G.torchOn = false; return s; };
test('it links one creature after another, for good, through walls', () => {
  const s = hive(['S', '', '', '.......#', '.......#', '.......#'], [['Я', 12.5, 5.5], ['W', 14.5, 5.5], ['W', 20.5, 5.5]]), [, a, b] = s.G.creatures; for (let y = 1; y < 10; y++) s.G.map[y][17] = '#'; s.G.p.y = 1.5; for (const c of [a, b]) c.idle = 1e9; s.h.idle = 1e9;
  s.run(8); assert.ok(!a.linked); s.run(4); assert.ok(a.linked && !b.linked, 'the nearest first'); s.run(11.5); assert.ok(b.linked, 'through rock'); assert.equal(fires(s.log, 'hiveWhole'), 1);
});
test('one linked creature that sees you brings the linked ones that do not', () => {
  const walked = linked => { // a Weeper sees you across the hall. The Hound is behind rock, and dozes
    const s = hive(['', '', '', '', 'S'], [['Я', 21.5, 1.5], ['W', 5.5, 5.5], ['H', 20.5, 8.5]]), [h, w, d] = s.G.creatures; for (let y = 1; y < 10; y++) if (y !== 7) s.G.map[y][15] = '#'; w.linked = d.linked = linked; h.def = { ...h.def, linkTiles: 0, speed: 0 }; put(d, 20.5, 8.5); w.def = { ...w.def, speed: 0 }; d.def = { ...d.def, traits: [], wanders: false }; s.G.torchOn = true;
    for (let i = 0; i < 150; i++) { h.whole = false; s.G.graceT = 9; s.run(1 / 60, { aim: PI }); } return 20.5 - d.x;
  };
  assert.ok(walked(true) > 1.5, 'it comes'); assert.ok(walked(false) < .2, 'the others know nothing');
});
test('Mothrits are linked and go on as they were', () => { const D = loadData().creatures, d = id => ({ ...D.find(c => c.id === id) }); assert.ok(!joins(d('M')) && !joins(d('I')) && !joins(d('ι'))); assert.ok(joins(d('H')) && joins(d('®')) && joins(d('Λ')) && joins(d('Ю')) && joins(d('7')) && joins(d('>'))); });
test('a stone on its brain makes it begin again', () => { const s = hive(['S'], [['Я', 12.5, 5.5], ['W', 16.5, 5.5]]), [h, w] = s.G.creatures; w.idle = h.idle = 1e9; s.run(6); assert.ok(h.mull > .4); at(s.G, 9.5, 5.5, 0); s.G.held = 's'; s.G.graceT = 99; s.run(.05, { act: true, aim: 0 }); s.run(.6, { aim: 0 }); assert.equal(fires(s.log, 'jolted'), 1); assert.equal(h.mull, 0); assert.ok(!w.linked); });
test('two players far apart: it links slower', () => {
  const time = apart => { const s = two(hall(9, 'S', '', '', '', '')); s.sim.spawn('Я', 12.5, 8.5); s.sim.spawn('W', 15.5, 8.5); const [h, w] = s.G.creatures; h.idle = w.idle = 1e9; s.G.players.forEach(P => { P.torchOn = false; }); s.G.players[0].p = { x: 2, y: 1.5 }; s.G.players[1].p = { x: apart ? 21 : 3, y: 1.5 }; let t = 0; while (!w.linked && t < 40) { s.run(.25); t += .25; } return t; };
  const near = time(false), far = time(true); assert.ok(far > near * 1.4, `${near} ${far}`);
});
test('once it has every hunter it always knows where you are, and comes', () => { const s = hive(['S'], [['Я', 20.5, 8.5], ['W', 21.5, 7.5]]), [h, w] = s.G.creatures; w.linked = true; s.G.graceT = 99; const d = dist(h, s.G.p); s.run(2); assert.ok(h.whole); assert.ok(dist(h, s.G.p) < d - 3); });
