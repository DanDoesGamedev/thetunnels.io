// The flooded caves (#131, #132): sluices, cold, mist, the bridge you can sneak over, and the monsters of the water. One test per rule, on tiny maps.
// Run: node --test scripts/test-flooded.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { createSim, dist, seededRng } from '../sim.js';
import { loadData } from './lib/bot.mjs';
import { packLook, unpackLook } from '../hunters.js';
import { chill } from '../cold.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const fires = (log, id) => log.filter(e => e[0] === id).length, put = (c, x, y, ang = 0) => Object.assign(c, { x, y, ang, idle: 99, home: [x, y] }), one = (s, id) => s.G.creatures.find(c => c.def.id === id);
const two = (map, extra) => { const data = loadData(); data.levels = [{ name: 'test', map, music: {}, ...extra }, { name: 'next', map: ['####', '#S.#', '####'], music: {} }]; const sim = createSim(data, { rng: seededRng(1) }); sim.setPlayers(2); sim.load(0); return { sim, G: sim.G, run: (secs, a = {}, b = {}) => { for (let t = 0; t < secs; t += 1 / 60) sim.step(1 / 60, [a, b]); } }; };

// ---- basins ----
const SLUICE = { under: hall(3, '....oooo..', '....x...x.', '....oooo..'), wires: [{ by: [[3, 1]], fills: [0] }], basins: [{ at: [6, 2] }] }, basin = hall(3, '..Ω..ΘΘΘΘ.', 'S....ΘΘΘΘ.', '.....ΘΘΘΘ.');
test('a sluice wheel fills a basin and it stays full; turn it back and it drains', () => {
  const { G, run, log } = scene(basin, SLUICE); G.p.x = 3.5; G.p.y = 2.5; run(.3); assert.equal(G.map[2][7], 'Θ'); run(.1, { act: true }); run(2); assert.equal(G.map[2][7], '~', 'it rises first'); run(3); assert.equal(G.map[2][7], 'w'); run(30); assert.equal(G.map[2][7], 'w', 'and stays');
  run(.1, { act: true }); run(5); assert.equal(G.map[2][7], 'Θ'); assert.equal(fires(log, 'lever'), 2);
});
test('turned back halfway, the water goes down from where it stood', () => {
  const { G, run } = scene(basin, SLUICE); G.p.x = 3.5; G.p.y = 2.5; run(.1, { act: true }); run(2); run(.1, { act: true }); assert.equal(G.basins[0].phase, 'drain'); run(1); assert.equal(G.basins[0].phase, 'drain'); run(1.4); assert.equal(G.basins[0].phase, 'dry');
});
test('you can swim a full basin, and are left standing when it drains', () => {
  const s = two(basin, SLUICE), { G, run } = s, [a, b] = G.players; a.p = { x: 3.5, y: 2.5 }; run(.1, { act: true }); run(5); b.p = { x: 7.5, y: 2.5 }; run(.2); assert.equal(b.layer, 'under'); run(.1, { act: true }); run(.5); assert.equal(b.layer, 'surf'); assert.ok(b.p.x > 6 && b.p.x < 10);
});
test('a basin that starts full can be drained, and what lies on its floor can be dived for or walked to', () => {
  const map = hall(3, '..Ω..ΘΘΘΘ.', 'S....ΘkΘΘ.', '.....ΘΘΘΘ.'), { G, run } = scene(map, { ...SLUICE, wires: [{ by: [[3, 1]], drains: [0] }], basins: [{ at: [6, 2], full: true }] }); assert.equal(G.map[2][7], 'w'); assert.equal(G.items.length, 0); assert.equal(G.layers.under.items.length, 1);
  G.p.x = 3.5; G.p.y = 2.5; run(.1, { act: true }); run(5); assert.equal(G.map[2][7], 'Θ'); assert.equal(G.items.length, 1); assert.equal(G.layers.under.items.length, 0);
});
test('a timed flood fills once, by itself, and never drains', () => { const { G, run } = scene(basin, { ...SLUICE, basins: [{ at: [6, 2], after: 6 }] }); run(5); assert.equal(G.basins[0].phase, 'dry'); run(6); assert.equal(G.basins[0].phase, 'full'); run(60); assert.equal(G.basins[0].phase, 'full'); });
test('what walks runs from the rising water', () => { const { G, run } = scene(hall(3, '..Ω..ΘΘΘΘ.', 'S....ΘΘWΘ.', '.....ΘΘΘΘ.'), SLUICE), c = one({ G }, 'W'); put(c, 8.5, 2.5); G.torchOn = false; c.def = { ...c.def, darkSight: 0, lightSight: 0 }; G.p.x = 3.5; G.p.y = 2.5; run(.1, { act: true }); run(4.5); assert.ok(G.creatures.includes(c)); assert.ok(!'wΘ'.includes(G.map[Math.floor(c.y)][Math.floor(c.x)])); });

// ---- the bridge ----
test('sneak over a rotten bridge and it does not wear; walk over it and it does', () => {
  const map = hall(3, 'wwwwwwwwwwww', 'S.&&&&......', 'wwwwwwwwwwww'), go = sneak => { const { G, run } = scene(map, { under: hall(3) }); run(6, { ix: 1, sneak }); return G; };
  const a = go(true); assert.ok(a.p.x > 7.5, `at ${a.p.x}`); assert.ok(!a.bridges[0].worn && !a.bridges[0].by); assert.ok(go(false).bridges[0].worn);
});

// ---- cold and mist ----
test('a cold room slows you, at first a little and then more, and wears off outside it', () => {
  const { G, run, sim, log } = scene(hall(3, '', 'S', ''), { cold: [[1, 1, 6, 3]] }); run(1); assert.ok(Math.abs(sim.slowdown() - .06) < .01, `${sim.slowdown()}`); run(20); assert.ok(Math.abs(sim.slowdown() - .25) < .001); assert.equal(log.filter(e => e[0] === 'chat').length, 3); G.p.x = 12; run(8); assert.equal(sim.slowdown(), 0);
  assert.equal(chill(0, { first: .05, most: .25, secs: 20 }), 0);
});
test('cold is for people only', () => { const go = cold => { const { G, run } = scene(hall(3, '', 'S.....H', ''), { cold }); G.p.x = 2; const c = G.creatures[0]; put(c, 15, 2.5); c.def = { ...c.def, lightSight: 30 }; run(1, { aim: 0 }); return c.x; }; assert.equal(go([[1, 1, 22, 3]]), go()); });
test('smoke and cold do not add up: the worst one counts', () => { const { G, run, sim } = scene(hall(5, '', '', 'S', '', ''), { cold: [[1, 1, 22, 5]] }); run(1); G.choke = 1; G.thick = .2; assert.equal(sim.slowdown(), .2); G.coldT = 20; assert.equal(sim.slowdown(), .25); });
test('mist creeps out from deep water and cold rooms, and takes a little off the torch', () => {
  const { G, run, sim } = scene(hall(3, 'S...........wwww', '............wwww', '............wwww'), { mist: true, under: hall(3) }); const thick = x => sim.mistOver({ x, y: 2.5 }); assert.equal(thick(4.5), 0); assert.ok(thick(12.5) > 0); const was = thick(10.5); run(60); assert.ok(thick(10.5) > was); run(300); assert.equal(thick(4.5), 0, 'and it stops'); const far = sim.coneReach(); G.p.x = 11.5; assert.ok(sim.coneReach() < far && sim.coneReach() > far * .8);
});

// ---- monsters ----
test('a Wightsmog never grows, makes no one cough, and chills you', () => { const { G, run, sim, log } = scene(hall(5, '', '', 'S..Ξ', '', '')), c = one({ G }, 'Ξ'); put(c, G.p.x, G.p.y); run(2); assert.equal(fires(log, 'cough'), 0); assert.ok(Math.abs(sim.slowdown() - .2) < .001, 'smoke first'); c.def = { ...c.def, speed: 0 }; run(25); assert.equal(c.size, c.def.cloud); assert.ok(sim.slowdown() > .24, `then the cold ${sim.slowdown()}`); });
test('Mongileses keep away from you, and all come at once when you bleed', () => {
  const s = scene(hall(7, '', '', '', 'S......Λ', '.......Λ', '.......Λ', '')), { G, run } = s; G.torchOn = false; for (const c of G.creatures) c.idle = 99; G.p.x = 6; run(3, { aim: Math.PI }); for (const c of G.creatures) assert.ok(dist(c, G.p) > 2.5, `kept away: ${dist(c, G.p)}`); assert.equal(G.hp, 2);
  G.hp = 1; G.graceT = 0; run(1); assert.ok(G.creatures.every(c => c.hunt)); run(6); assert.equal(G.state, 'dead');
});
test('bandage, and Mongileses lose their nerve', () => { const { G, run } = scene(hall(5, '', '', 'S........Λ', '', '')); G.torchOn = false; G.hp = 1; run(1); const c = G.creatures[0]; assert.ok(c.hunt); G.hp = 2; run(4); assert.ok(!c.hunt); assert.equal(G.hp, 2); assert.ok(dist(c, G.p) > 2.5); });
test('an Aligrat follows you on land and does nothing', () => { const { G, run } = scene(hall(5, '', '', 'S......Δ', '', '')), c = G.creatures[0]; run(20); assert.equal(G.hp, 2); assert.ok(dist(c, G.p) < 4, `${dist(c, G.p)}`); });
const POOL = hall(5, '......wwwwwwww', '......wwwwwwww', 'S.....wwwwwwww', '......wwwwwwww', '......wwwwwwww'), BELOW = hall(5, '......xoooo..o', '......x......o', '......x......o', '......x......o', '......xoooo..o').map(r => r.replace(/\./g, '.'));
test('an Aligrat comes into the water after you, bites there, and follows you out', () => {
  const s = scene(POOL.map((r, i) => (i === 3 ? '#S..Δ..' + r.slice(8) : r)).map((r, i) => (i === 3 ? '#S..Δ..' + r.slice(7) : r)), { under: BELOW }), { G, run } = s, c = G.creatures[0]; G.p.x = 9.5; G.p.y = 3.5; run(.1); assert.equal(G.layer, 'under'); c.tail = 14; run(5); assert.ok(G.layers.under.creatures.includes(c), 'it dived'); assert.ok(G.hp < 2 || G.state === 'dead');
  const b = scene(POOL, { under: BELOW }), q = b.G; b.sim.spawn('Δ', 9.5, 3.5); const d = q.creatures.pop(); q.layers.under.creatures.push(d); d.tail = 14; q.p.x = 4; b.run(8); assert.ok(q.layers.surf.creatures.includes(d), 'and it climbs out'); b.run(5); assert.equal(q.hp, 2);
});
test('a Pearlsiren sings where you can see it written, stays in the water, and a torch silences her', () => {
  const s = scene(POOL, { under: BELOW }), { G, run, log } = s; s.sim.spawn('Ψ', 12.5, 3.5); const c = G.creatures[0]; G.torchOn = false; G.p.x = 5; run(5); assert.ok(fires(log, 'song') >= 3); assert.equal(G.map[Math.floor(c.y)][Math.floor(c.x)], 'w'); run(20); assert.ok(c.x > 7.2, `she stays in: ${c.x}`);
  G.torchOn = true; const n = fires(log, 'song'), x = c.x; run(4, { aim: Math.atan2(c.y - G.p.y, c.x - G.p.x) }); assert.equal(fires(log, 'song'), n); assert.equal(c.x, x); assert.ok(!c.sings);
});
test('under her song you do not see the others until they are nearly on you', () => {
  const s = scene(POOL, { under: BELOW }), { G, run } = s; s.sim.spawn('Ψ', 9.5, 3.5); s.sim.spawn('H', 5.5, 1.5); const [c, h] = G.creatures; G.torchOn = false; G.p.x = 1.5; G.p.y = 5.5; h.def = { ...h.def, speed: 0 }; run(.5); assert.ok(c.sings); assert.ok(h.hid); h.x = G.p.x + .9; h.y = G.p.y; h.stun = 9; run(.1); assert.ok(!h.hid);
});
test('dive, and the Pearlsiren is down there with you', () => { const s = scene(POOL, { under: BELOW }), { G, run } = s; s.sim.spawn('Ψ', 13.5, 1.5); const c = G.creatures[0]; G.torchOn = false; G.p.x = 8.5; G.p.y = 3.5; run(3); assert.equal(G.layer, 'under'); assert.ok(G.layers.under.creatures.includes(c)); run(6); assert.ok(G.hp < 2); });
test('a Snow-wight chills the room, cannot be seen, and a torch shows and holds her', () => {
  const { G, run, sim } = scene(hall(5, '', '', 'S......Σ', '', '')), c = G.creatures[0]; put(c, 8.5, 3.5); G.torchOn = false; run(.4); assert.equal(G.fog, 0); run(3); assert.ok(c.hid); assert.ok(G.fog > .9); assert.ok(sim.slowdown() > .05);
  G.torchOn = true; run(.2, { aim: 0 }); const { x } = c; assert.ok(!c.hid); run(3, { aim: 0 }); assert.equal(c.x, x); G.torchOn = false; run(1); assert.ok(c.hid && c.x < x, 'and then she carries on');
});
test('she shows herself for a second before she strikes, and in a cold room there is no mist to warn you', () => {
  const { G, run } = scene(hall(5, '', '', 'S....Σ', '', ''), { cold: [[1, 1, 22, 5]] }), c = G.creatures[0]; put(c, 4.5, 3.5); G.torchOn = false; let seen = 0; for (let i = 0; i < 600 && G.hp === 2; i++) { run(1 / 60); if (!c.hid) seen++; assert.equal(G.fog, 0); } assert.equal(G.hp, 1); assert.ok(seen >= 55 && seen < 75, `${seen} frames`);
});
test('an Undine is quick below and slow above, and has to gather itself each time you change', () => {
  const s = scene(POOL, { under: BELOW }), { G, run } = s; s.sim.spawn('Φ', 12.5, 3.5); const c = G.creatures[0]; G.p.x = 2; run(2); assert.ok(c.harmless && c.form < 1); run(2.5); assert.ok(!c.harmless); const x = c.x; run(1); assert.ok(x - c.x > 1 && x - c.x < 1.9, `slow above: ${x - c.x}`);
  G.p.x = 8.5; G.p.y = 2.5; G.graceT = 5; run(1.6); assert.equal(G.layer, 'under'); assert.ok(G.layers.under.creatures.includes(c)); assert.ok(c.form < .5 && c.harmless, `form ${c.form}`);
});
test('a partner sees an Undine half formed too', () => { const c = { def: { traits: ['formsFromWater'] }, form: .4 }, d = { def: c.def }; unpackLook(d, packLook(c)); assert.equal(d.form, .4); });
