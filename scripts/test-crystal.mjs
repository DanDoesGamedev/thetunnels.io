// The crystal caves (#129, #130): beam crystals, thorns, chiming stones, percussionite, rolling logs, pillars, magnets, glass, and the monsters
// that live there. One test per rule, on tiny maps. Run: node --test scripts/test-crystal.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { createSim, dist, seededRng } from '../sim.js';
import { loadData } from './lib/bot.mjs';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, at = (G, x, y, face = 0) => { G.p.x = x; G.p.y = y; G.face = face; }, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] }), one = (s, id) => s.G.creatures.find(c => c.def.id === id), obj = (G, id) => G.objects.find(o => o.def.id === id);
const two = (map, extra) => { const data = loadData(); data.levels = [{ name: 'test', map, music: {}, ...extra }, { name: 'next', map: ['####', '#S.#', '####'], music: {} }]; const sim = createSim(data, { rng: seededRng(1) }); sim.setPlayers(2); sim.load(0); return { sim, G: sim.G, run: (secs, a = {}, b = {}) => { for (let t = 0; t < secs; t += 1 / 60) sim.step(1 / 60, [a, b]); } }; };
const PI = Math.PI;

// ---- beam crystals ----
test('a shove turns a beam crystal a quarter, and its line reaches a light seal, which opens the way for good', () => {
  const s = scene(hall(5, '.........#[', '.........##', 'S..ζ......ρ', '...........', ''), { wires: [{ by: [[11, 3]], opens: [[11, 1]], stays: true }], rays: [[4, 3, 1]] }), { G, run } = s;
  run(.2); assert.equal(G.map[1][11], '['); at(G, 3.4, 3.5); run(.1, { act: true }); run(.3); run(.1, { act: true }); run(.3); run(.1, { act: true }); run(.3); assert.equal(G.map[1][11], ']', 'south, west, north, east'); run(.1, { act: true }); run(3); assert.equal(G.map[1][11], ']', 'and it stays open');
});
test('mirror crystal in a corner turns the line round the bend, a flat face stops it, a crate does not', () => {
  const map = ['##########', '#S.ζ.c..@#', '#######..#', '#######..#', '########ρ#', '##########'], { sim, G, run } = scene(map, { wires: [{ by: [[8, 4]], stays: true }] }); run(.1); const [r] = sim.rays(); assert.equal(r.hit, 'ρ'); assert.ok(G.wires[0].devs[0].t > 0);
  const flat = scene(hall(3, 'S.ζ....@', '........', '')); assert.equal(flat.sim.rays()[0].hit, '@');
});
test('no monster sees the line of a beam crystal', () => { const s = scene(hall(3, 'S.ζ...W..', '', '')); s.G.torchOn = false; s.run(.2); assert.ok(!one(s, 'W').lit); });
test('a crystal thorn pulls in for the beam, or for a torch and a flare together, never for a torch alone', () => {
  const map = hall(3, 'S......γ...', '.......γ...', '########...'), a = scene(map); at(a.G, 4.5, 1.5); a.run(4); assert.equal(a.G.map[1][8], 'γ'); a.G.flares.push({ x: 6.5, y: 2, r: 5, t: 20 }); a.run(1.6); assert.equal(a.G.map[1][8], '.'); assert.equal(a.G.map[2][8], '.', 'all of it');
  const b = scene(hall(3, 'S..ζ...γ...', '.......γ...', '########...')); b.G.torchOn = false; b.run(1.7); assert.equal(b.G.map[1][8], '.');
});

// ---- things that make noise ----
test('a chiming stone rings louder and louder for eight seconds, then stops until it is shoved again', () => {
  const { G, run, log } = scene(hall(3, 'S.χ', '', '')); at(G, 2.4, 1.5); run(.1, { act: true }); const loud = []; for (let i = 0; i < 60; i++) { run(.2); loud.push(Math.max(0, ...G.events.map(e => e.r))); } const n = fires(log, 'chime'); assert.ok(n === 10 || n === 11); assert.ok(loud[38] > loud[2] * 2); run(5); assert.equal(fires(log, 'chime'), n); run(.1, { act: true }); run(1); assert.ok(fires(log, 'chime') > n);
});
test('a thrown stone sets a chiming stone ringing and lights percussionite', () => {
  const { G, run, log } = scene(hall(3, 'S......χ', '', '')); G.held = 's'; at(G, 3.5, 1.5); run(1.2, { act: true, aim: 0, aimDist: 6 }); assert.ok(fires(log, 'chime') > 0);
  const p = scene(hall(3, 'S......φ', '', '')); p.G.held = 's'; at(p.G, 3.5, 1.5); p.run(1.2, { act: true, aim: 0, aimDist: 6 }); assert.ok(p.G.lamps[0].t > 0); assert.ok(p.sim.lights().length === 1); p.run(7); assert.equal(p.sim.lights().length, 0);
});
test('synaestheacite chimes while a torch is on it, and stops when the light goes', () => {
  const { G, run, log } = scene(hall(3, 'S....ν', '', '')); at(G, 3.5, 1.5); run(4); const n = fires(log, 'gemRings'); assert.ok(n >= 2); G.torchOn = false; run(.5); const m = fires(log, 'gemRings'); run(4); assert.equal(fires(log, 'gemRings'), m);
});

// ---- logs, pillars, magnets ----
test('a tap rolls a crystal log until it hits something; held, it is only dragged', () => {
  const { G, run, log } = scene(['##########', ...Array.from({ length: 9 }, (_, i) => (i === 2 ? '#..λ.....#' : i === 0 ? '#S.......#' : '#........#')), '##########']), o = obj(G, 'crystalLog'); at(G, o.x, o.y - .8, PI / 2); const y = o.y; run(.1, { act: true }); run(3); assert.ok(o.y > y + 2.5, `rolled ${o.y - y}`); assert.ok(o.x === 4);
  at(G, o.x, o.y - .8, PI / 2); const y1 = o.y; run(1, { act: true, hold: true }); run(.1, {}); assert.ok(Math.abs(o.y - y1) < .1, 'a hold does not send it off');
  assert.ok(fires(log, 'logRolls') > 0);
});
test('a rolling log knocks over what is in front of it', () => {
  const s = scene(['##########', '#S.......#', '#........#', '#..λ.....#', '#........#', '#........#', '#...H....#', '#........#', '##########']), { G, run } = s, o = obj(G, 'crystalLog'), c = one(s, 'H'); G.torchOn = false; put(c, 4, 5.6, PI / 2); at(G, o.x, o.y - .8, PI / 2); run(.1, { act: true }); let hit = false; for (let i = 0; i < 40; i++) { run(.05); hit ||= c.stun > 0; } assert.ok(hit);
});
test('a rolling log never runs over your partner', () => {
  const s = two(['##########', '#S.......#', '#........#', '#..λ.....#', '#........#', '#........#', '#........#', '#........#', '##########']), { G, run } = s, [a, b] = G.players, o = obj(G, 'crystalLog'); a.p = { x: o.x, y: o.y - .8 }; b.p = { x: 4, y: 5.5 }; run(1 / 60, { act: true }); run(3); assert.ok(Math.abs(b.p.y - 5.5) < .01); assert.ok(o.y < 5.2);
});
test('a pillar falls away from you, leaves shards, throws no more light, and flattens whatever it lands on', () => {
  const s = scene(hall(3, '', 'S...π...', '')), { G, run, log } = s; G.creatures = []; s.sim.spawn('H', 7.4, 2.5); const c = one(s, 'H'); c.stun = 99; assert.equal(G.crystals.length, 1); at(G, 4.4, 2.5); for (let i = 0; i < 3; i++) { run(.1, { act: true, aim: 0 }); run(.35, { aim: 0 }); }
  assert.equal(fires(log, 'pillar'), 1); assert.equal(G.crystals.length, 0); assert.equal(G.map[2][5], 'α'); assert.equal(G.map[2][7], 'α'); assert.equal(G.map[2][8], '.'); assert.ok(c.struck);
});
test('a pillar throws a beam back while it stands', () => { const { sim, G, run } = scene(hall(3, '', 'S...π...', '')); at(G, 3.5, 2.5); run(.1, { aim: 0 }); assert.ok(sim.allThrown().length > 0); });
test('move one magnet and the other comes, and with your hand on it you can pull them apart', () => {
  const { G, run } = scene(hall(3, '', 'S...μ....η', '')), r = obj(G, 'magnetRed'), b = obj(G, 'magnetBlue'), x = b.x; at(G, 4.7, 2.5); run(3, { ix: 1 }); assert.ok(b.x < x + .2 && r.x > 6); assert.ok(b.x - r.x < 1.1, `touching ${b.x - r.x}`);
  at(G, r.x - .8, 2.5); const bx = b.x; run(.05, { act: true, hold: true, aim: 0 }); run(2, { ix: -1, hold: true, aim: 0 }); assert.ok(b.x - r.x > 1.6, `apart ${b.x - r.x}`); assert.ok(Math.abs(b.x - bx) < .1);
});
test('a magnet draws the other one up to a lattice, onto a plate', () => {
  const map = ['############', '#S.........#', '#...μ......#', '#ββββββββββ#', '#..........#', '#..........#', '#......η...#', '############'], { G, run } = scene(map), r = obj(G, 'magnetRed'), b = obj(G, 'magnetBlue'); at(G, 3.7, 2.5); const y = b.y; run(4, { ix: 1 }); assert.ok(r.x > 6); assert.ok(b.y < y - 1.5, `came to ${b.y}`); assert.ok(b.y > 4.3, 'it does not go through');
});
test('rock between them and nothing happens', () => { const { G, run } = scene(['############', '#S.........#', '#...μ......#', '############', '#...η......#', '#..........#', '############']), b = obj(G, 'magnetBlue'), x = b.x; at(G, 3.7, 2.5); run(3, { ix: 1 }); assert.equal(b.x, x); });

// ---- shed glass ----
test('glass cuts you once when you walk on it, breaks, and then leaves you alone for five seconds. Sneak and it only crunches', () => {
  const { G, run, log } = scene(hall(3, 'S..ςςςςςςςς', '...ςςςςςςςς', '')); G.p.y = 1.5; run(2.4, { ix: 1, sneak: true }); assert.equal(G.hp, 2); assert.ok(fires(log, 'crunch') > 0); const n = G.gems.glass.length; run(1.2, { ix: 1 }); assert.equal(G.hp, 1); assert.equal(G.gems.glass.length, n - 1); G.hp = 2; run(1, { ix: .5 }); assert.equal(G.hp, 2);
});
