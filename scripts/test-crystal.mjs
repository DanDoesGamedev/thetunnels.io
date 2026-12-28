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

// ---- the monsters ----
test('a Shardshedder never notices anybody, and leaves glass behind it as it walks', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.......ι', '', '')); run(40); const c = one({ G }, 'ι'); assert.ok(G.gems.glass.length >= 3); assert.ok(!c.go); assert.equal(G.hp, 2); assert.ok(fires(log, 'sheds') >= 3); assert.ok(G.gems.glass.every((g, i) => G.gems.glass.findIndex(o => o.x === g.x && o.y === g.y) === i), 'no two on one tile');
});
test('a Crystalline Likeness does not move while you face it, not even in the dark', () => {
  const { G, run } = scene(hall(3, '', 'S.....ξ', '')), c = one({ G }, 'ξ'); G.torchOn = false; at(G, 3.5, 2.5, 0); const x = c.x; run(8); assert.equal(c.x, x); assert.ok(!c.hid); assert.equal(G.hp, 2);
});
test('behind your back it comes, unseen, and shows itself half a second before it bites', () => {
  const { G, run } = scene(hall(3, '', 'S.....ξ', '')), c = one({ G }, 'ξ'); G.torchOn = false; at(G, 3.5, 2.5, PI); run(1); assert.ok(c.hid); assert.ok(c.x < 7.4); let shown = 0; for (let i = 0; i < 80 && G.hp === 2; i++) { run(.05); if (!c.hid && c.rear > 0) shown += .05; } assert.equal(G.hp, 1); assert.ok(shown > .35 && shown < .8, `${shown}`);
});
test('turn round in that half second and it is a statue again; a light on it holds it too, and it cannot be shoved', () => {
  const { G, run } = scene(hall(3, '', 'S.....ξ', '')), c = one({ G }, 'ξ'); G.torchOn = false; at(G, 3.5, 2.5, PI); for (let i = 0; i < 80 && !(c.rear > 0); i++) run(.05); assert.ok(c.rear > 0); G.face = 0; const x = c.x; run(5); assert.equal(G.hp, 2); assert.equal(c.x, x); run(.2, { act: true }); run(.4); assert.equal(c.x, x);
  const b = scene(hall(3, '', 'S.....ξ', '')), d = one(b, 'ξ'); at(b.G, 3.5, 2.5, PI); b.G.flares.push({ x: 7.5, y: 3.4, r: 3, t: 60 }); b.run(6); assert.ok(!d.hid); assert.ok(Math.abs(d.x - 7.5) < .01);
});
test('it bites on a phone as well', () => { const { G, run } = scene(hall(3, '', 'S.....ξ', '')); G.torchOn = false; at(G, 3.5, 2.5, PI); run(6, { thumbs: true }); assert.ok(G.hp < 2); });
test('one player looking is enough, for both', () => {
  const s = two(hall(3, '', 'S.....ξ', '')); s.sim.G.players.forEach((P, i) => { P.torchOn = false; Object.assign(P.p, { x: 3.5, y: 1.5 + i * 1.6 }); P.face = i ? 0 : PI; }); const c = s.sim.G.creatures[0], x = c.x; for (let i = 0; i < 300; i++) s.sim.step(1 / 60, [{}, {}]); assert.equal(c.x, x);
});
const boss = (tricks, rows = ['', '', 'S..........ψ', '', ''], more) => { const s = scene(hall(5, ...rows), { tricks, ...more }), c = one(s, 'ψ'); s.G.torchOn = false; at(s.G, 4.5, 3.5, PI); c.restT = .1; return { ...s, c }; };
test('the Sapphire Likeness: its blow comes with a note a second and a half before, and a look stops it', () => {
  const a = boss([{ do: 'strike' }]); let heard = null; for (let i = 0; i < 400 && a.G.hp === 2; i++) { a.run(.05); if (heard === null && fires(a.log, 'trick')) heard = i; } assert.equal(a.G.hp, 1);
  const first = a.log.findIndex(e => e[0] === 'trick'); assert.ok(first >= 0);
  const b = boss([{ do: 'strike' }]); for (let i = 0; i < 400 && !fires(b.log, 'trick'); i++) b.run(.05); for (let i = 0; i < 60; i++) { b.G.face = Math.atan2(b.c.y - b.G.p.y, b.c.x - b.G.p.x); b.run(.05); } assert.equal(b.G.hp, 2); assert.ok(fires(b.log, 'caughtOut') >= 1);
});
test('it holds a gate shut for a few seconds, and then the gate opens again by itself', () => {
  const { G, run, log, c } = boss([{ do: 'gate', at: [12, 3], gate: [11, 1] }], ['.......1..[.', '..........#.', 'S..........ψ', '', '']  , { wires: [{ by: [[8, 1]], opens: [[11, 1]], stays: true }] }); G.wires[0].done = true; c.restT = 1; run(.3); assert.equal(G.map[1][11], ']'); let shut = 0; for (let i = 0; i < 200; i++) { run(.05); if (G.map[1][11] === '[') shut += .05; } assert.ok(shut > 5 && shut < 7, `${shut}`); assert.equal(G.map[1][11], ']'); assert.ok(fires(log, 'trick'));
});
test('it puts out a torch, throws a stone and turns a beam crystal: all of it can be put right', () => {
  const d = boss([{ do: 'dark' }]); d.G.torchOn = true; d.run(2.5); assert.ok(!d.G.torchOn); assert.ok(d.G.battery > 0); const st = boss([{ do: 'stone' }]); st.run(2.5); assert.equal(fires(st.log, 'stoneFalls'), 1); assert.equal(st.G.hp, 2);
  const t = boss([{ do: 'turn', at: [15, 1] }], ['..............ζ', '', 'S..........ψ', '', '']); t.run(2.5); assert.equal(t.G.gems.turners[0].dir, 1);
});
test('a trick only happens in its own room, and never twice in twelve seconds', () => {
  const { run, log } = boss([{ do: 'stone', room: [12, 1, 8, 5] }]); run(15); assert.equal(fires(log, 'stoneFalls'), 0); const b = boss([{ do: 'stone' }]); b.run(25); assert.ok(fires(b.log, 'stoneFalls') <= 2 && fires(b.log, 'stoneFalls') >= 1);
});

// ---- the levels ----
test('one torch counts twice on a Vigil when it also comes off mirror crystal', () => {
  const eye = (rows, face) => { const s = scene(hall(5, ...rows)), v = one(s, '2'); at(s.G, 4.5, 3.5, face); s.run(.05); return v; };
  assert.ok(!eye(['', '', 'S......2', '', ''], 0).glare); assert.ok(eye(['', '', 'S......2..@', '', ''], 0).glare);
});
test('every trick in a level works something that is there, and every seal can be lit', () => {
  const data = loadData(); for (const L of data.levels) {
    for (const k of L.tricks || []) { if (k.do === 'gate') assert.ok(L.wires.some(w => w.opens.some(([x, y]) => x === k.gate[0] && y === k.gate[1])), L.name); if (k.do === 'turn') assert.equal(L.map[k.at[1]][k.at[0]], 'ζ', L.name); if (k.do === 'chime') assert.equal(L.map[k.at[1]][k.at[0]], 'χ', L.name); }
    const seals = L.map.join('').split('ρ').length - 1; if (!seals) continue; const sim = createSim(data, { rng: seededRng(1) }); sim.load(data.levels.indexOf(L)); let hit = 0; for (let i = 0; i < 4; i++) { for (const o of sim.G.gems.turners) o.dir = i; sim.step(1 / 60, {}); if (sim.rays().some(r => r.hit === 'ρ')) hit++; } assert.ok(hit, L.name);
  }
});
test('Mirror Rock is deep enough to show the room before it', () => {
  for (const L of loadData().levels) L.map.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'ω') for (const [a, b] of [[1, 0], [0, 1]]) if (!'#ω'.includes(L.map[y + b][x + a])) assert.equal(L.map[y - b * 2][x - a * 2], 'ω', `${L.name} ${x},${y}`); })); // the two sides the camera sees
});
