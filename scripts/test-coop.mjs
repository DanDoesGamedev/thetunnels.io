// Two players: the rules, and the line between two computers (without a network). Run: node --test scripts/test-coop.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, seededRng, dist } from '../sim.js';
import { createHost, createGuest, isWorld } from '../coop.js';
import { applyDifficulty } from '../content.js';
import { loadData, play } from './lib/bot.mjs';
const room = (...rows) => ['############', ...rows.map(r => '#' + r.padEnd(10, '.') + '#'), '############'], empty = '..........';
function pair(map, extra = {}) {
  const data = loadData(), log = []; if (map) data.levels = [{ name: 'test', map, music: {}, ...extra }, { name: 'next', map: ['####', '#S.#', '#..#', '####'], music: {} }];
  const sim = createSim(data, { rng: seededRng(1), emit: (t, v, who) => log.push([t, v, who]) }), G = sim.G; sim.setPlayers(2); sim.load(0); const [a, b] = G.players;
  const run = (secs, one = {}, two = {}) => { for (let t = 0; t < secs; t += 1 / 60) { sim.step(1 / 60, [one, two]); one = { ...one, act: false, drop: false, torch: false }; two = { ...two, act: false, drop: false, torch: false }; } };
  return { data, sim, G, a, b, log, run };
}

test('each player has their own body, hand, torch and wounds', () => {
  const { a, b, run } = pair(room('S...s.....', empty)); assert.ok(dist(a.p, b.p) > .4, 'side by side');
  a.p.x = 2.5; b.p.x = 4.5; b.p.y = 1.5; run(.6, {}, { ix: 1 }); assert.equal(b.held, 's'); assert.equal(a.held, null);
  run(.1, { torch: true }); assert.equal(a.torchOn, false); assert.equal(b.torchOn, true); const x = a.p.x; run(.5, {}, { ix: 1 }); assert.equal(a.p.x, x);
});
test('you can hand something over: drop it and your partner takes it', () => {
  const { a, b, run } = pair(room('S.........', empty)); a.p = { x: 4.5, y: 1.5 }; b.p = { x: 8.5, y: 1.5 }; a.held = 's';
  run(.3, { drop: true }); assert.equal(a.held, null, 'does not jump back into your hand'); b.p = { x: 4.7, y: 1.5 }; run(.05); assert.equal(b.held, 's');
});
test('either torch holds a Weeper, and it goes for the nearer player', () => {
  const { a, b, G, run } = pair(room('S.....W...', empty, empty)); a.torchOn = false; a.p = { x: 5, y: 1.5 }; b.p = { x: 10, y: 1.5 }; const x = G.creatures[0].x;
  run(.5, {}, { aim: Math.PI }); assert.equal(G.creatures[0].x, x, 'held by the second torch'); run(.3, {}, { aim: 0 }); assert.ok(G.creatures[0].x < x, 'comes for the first player');
});
test('a Leech or hunter follows the one who is bleeding; a bite is felt by the one bitten', () => {
  const { a, b, G, log, run } = pair(room('SW........', empty)); a.torchOn = b.torchOn = false; a.p = { x: 9.5, y: 1.5 }; b.p = { x: 3.2, y: 1.5 }; run(.6);
  assert.equal(b.hp, 1); assert.equal(a.hp, 2); assert.equal(log.find(q => q[0] === 'hurt')[2], 1); assert.equal(G.state, 'play');
});
test('one death ends it for both, and trying again starts both afresh', () => {
  const { a, b, G, sim, run } = pair(room('SW........', empty)); a.torchOn = b.torchOn = false; a.p = { x: 9.5, y: 1.5 }; b.p = { x: 3.2, y: 1.5 }; b.hp = 1; b.battery = 40; run(.6);
  assert.equal(G.state, 'dead'); assert.equal(G.fallen, 1); sim.load(0, true); assert.equal(G.state, 'play'); assert.deepEqual([a.hp, b.hp, b.battery], [2, 2, 100]);
});
test('two bright torches at once break a Vigil; one of them on its last pip does not', () => {
  const go = (one, two) => { const { a, b, G, run } = pair(room('S....2....', empty, empty)), c = G.creatures[0]; a.p = { x: 1.5, y: 1.5 }; b.p = { x: 1.5, y: 3.5 }; a.battery = one; b.battery = two; for (let i = 0; i < 8; i++) run(.1, { aim: Math.atan2(c.y - a.p.y, c.x - a.p.x) }, { aim: Math.atan2(c.y - b.p.y, c.x - b.p.x) }); return !!c.broken; };
  assert.equal(go(100, 100), true); assert.equal(go(100, 15), false); assert.equal(go(15, 15), false);
});
test('you leave one at a time: the first one out is safe and watches, and the level ends when both are out', () => {
  const { a, b, G, sim, log, run } = pair(room('S.......EE', '........EE', 'W.........')); a.p = { x: 9.5, y: 1.5 }; b.p = { x: 6.5, y: 1.5 }; run(.3); assert.equal(G.level, 0); assert.equal(a.layer, 'out'); assert.equal(G.i, 1, 'the screen follows the partner');
  assert.ok(log.some(q => q[0] === 'say' && q[2] === 0 && /You are out/.test(q[1].t))); assert.ok(log.some(q => q[0] === 'say' && q[2] === 1 && /partner is out/.test(q[1].t))); const hp = a.hp; Object.assign(G.creatures[0], { x: 9.5, y: 1.5 }); a.torchOn = b.torchOn = false; run(.3, { ix: -1 }); assert.equal(a.hp, hp); assert.equal(a.p.x, 9.5);
  b.p = { x: 10.5, y: 2.5 }; run(.1); assert.equal(G.level, 1); assert.equal(G.i, 0); assert.equal(sim.viewer, 0); assert.ok(G.players.every(P => P.layer === 'surf'));
});
test('if the second one dies, both start the level again', () => {
  const { a, b, G, sim, run } = pair(room('SW......EE', empty)); a.p = { x: 9.5, y: 1.5 }; b.p = { x: 3.2, y: 1.5 }; b.hp = 1; a.torchOn = b.torchOn = false; run(.6); assert.equal(G.state, 'dead'); assert.equal(G.fallen, 1); sim.load(0, true); assert.equal(a.layer, 'surf'); assert.equal(G.i, 0);
});
test('a guest who is out sees through the host, on either layer', () => {
  const q = line({ map: room('S.......E.', empty), under: ['############', '##........##', '##........##', '############'] }); for (let i = 0; i < 20; i++) q.frame({}, {}); q.H.players[1].p = { x: 9.5, y: 1.5 }; for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.players[1].layer, 'out'); assert.equal(q.A.i, 0); assert.ok(q.heard.some(e => e[0] === 'say' && /You are out/.test(e[1].t)));
  const x = q.A.p.x; for (let i = 0; i < 40; i++) q.frame({ ix: 1 }, {}); assert.ok(q.A.p.x > x + .5, 'follows'); q.sim.as(0, () => { q.H.layer = 'under'; }); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.layer, 'under');
});
test('a diary page is for both', () => {
  const q = line({ map: room('S...D.....', empty) }); for (let i = 0; i < 20; i++) q.frame({}, {}); q.H.players[0].p = { x: 5.5, y: 1.5 }; for (let i = 0; i < 20; i++) q.frame({}, {}); assert.ok(q.heard.some(e => e[0] === 'pickup' && e[1]?.kind === 'diary'));
});
test('a partner on the plate holds the grate; nothing heavy can be pushed into them', () => {
  const g = pair(['############', '#S.p..#...E#', '#.....g...E#', '#.....g...E#', '#######....#', '############']); g.a.p = { x: 3.5, y: 1.5 }; g.b.p = { x: 5, y: 2.5 }; g.run(.1); assert.ok(g.G.gateOpen); g.run(1, {}, { ix: 1 }); assert.ok(g.b.p.x > 6.8); g.run(.5, { iy: 1 }); assert.ok(!g.G.gateOpen);
  const c = pair(room('S..c......', empty)); c.a.p = { x: 3, y: 1.5 }; c.b.p = { x: 5.2, y: 1.5 }; c.run(2, { ix: 1 }); const o = c.G.objects[0]; assert.ok(o.x + o.def.w / 2 <= c.b.p.x + .01, `crate at ${o.x}, partner at ${c.b.p.x}`);
});
test('one can dive while the other stays up: both layers live', () => {
  const data = loadData(), n = data.levels.findIndex(L => L.under), { sim, G, a, b, run } = pair(); sim.load(n); const L = data.levels[n], y = L.map.findIndex(r => [...r].some(c => data.floors[c]?.deep)), x = [...L.map[y]].findIndex(c => data.floors[c]?.deep);
  for (const l of ['surf', 'under']) G.layers[l].creatures = []; b.p = { x: x + .5, y: y + .5 }; run(.1); assert.equal(b.layer, 'under'); assert.equal(a.layer, 'surf'); assert.equal(G.layer, 'surf'); assert.notEqual(sim.as(1, () => G.map), G.map);
  const air = a.o2; run(1); assert.ok(b.o2 < 100 && a.o2 === air); a.p = { x: x + .5, y: y + .5 }; run(.1); assert.equal(a.layer, 'under'); assert.equal(G.map, sim.as(1, () => G.map));
});

// ---- two computers ----
function line({ level = 0, delay = 4, seed = 3, map, under } = {}) { // delay: frames each way
  const data = loadData(), far = loadData(), post = [[], []], heard = []; for (const d of [data, far]) applyDifficulty(d, 'normal', d.coop.tunables); if (map) for (const d of [data, far]) d.levels = [{ name: 'test', map, under, music: {} }];
  let host; const sim = createSim(data, { rng: seededRng(seed), emit: (t, v, who) => host?.event(t, v, who) }), away = createSim(far, { rng: seededRng(99) });
  sim.setPlayers(2, 0); away.setPlayers(2, 1); sim.load(level); host = createHost(sim, data); const guest = createGuest(away, far, (t, v, who) => heard.push([t, v, who])); let n = 0, most = 0, bytes = 0, sent = 0;
  const frame = (one, two) => {
    n++; const dt = 1 / 60; for (const [at, m] of post[0].splice(0, post[0].findLastIndex(q => q[0] <= n) + 1)) host.receive(m); sim.step(dt, [one, host.take(dt)]);
    if (n % 4 === 0) { const s = JSON.stringify(host.snapshot()); most = Math.max(most, s.length); bytes += s.length; sent++; post[1].push([n + delay, JSON.parse(s)]); }
    for (const [at, m] of post[1].splice(0, post[1].findLastIndex(q => q[0] <= n) + 1)) guest.receive(m);
    guest.smooth(dt); away.guess(dt, two); const m = guest.press(two, dt); if (m) post[0].push([n + delay, JSON.parse(JSON.stringify(m))]);
  };
  return { sim, away, host, guest, frame, heard, H: sim.G, A: away.G, size: () => ({ most, mean: bytes / sent }) };
}
test('the guest sees the same world and moves at once in spite of the delay', () => {
  const q = line(); for (let i = 0; i < 30; i++) q.frame({}, {}); const x0 = q.A.p.x, dir = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([x, y]) => !q.sim.solid(x0 + x, q.A.p.y + y) && !q.sim.solid(x0 + x * 2, q.A.p.y + y * 2)), go = { ix: dir[0], iy: dir[1] }, was = { ...q.A.p };
  for (let i = 0; i < 6; i++) q.frame({}, go); assert.ok(dist(q.A.p, was) > .2, 'no waiting for the host'); let jump = 0, last = { ...q.A.p }; for (let i = 0; i < 60; i++) { q.frame({}, i < 24 ? go : {}); jump = Math.max(jump, dist(q.A.p, last)); last = { ...q.A.p }; } assert.ok(jump < .12, `jumped ${jump}`);
  assert.ok(dist(q.A.p, q.H.players[1].p) < .05, `${dist(q.A.p, q.H.players[1].p)} tiles out`); assert.equal(q.A.creatures.length, q.H.creatures.length); q.A.creatures.forEach((c, i) => { assert.equal(c.def.id, q.H.creatures[i].def.id); assert.ok(dist(c, q.H.creatures[i]) < .5); });
  assert.equal(q.A.map.map(r => r.join('')).join(), q.H.map.map(r => r.join('')).join()); assert.equal(q.A.items.length, q.H.items.length);
});
test('a guest who sneaks is slow, quiet and dim on both computers', () => {
  const q = line(); for (let i = 0; i < 30; i++) q.frame({}, {}); for (let i = 0; i < 40; i++) q.frame({}, { sneak: true }); const host = q.H.players[1], own = q.A.players[1]; assert.ok(host.sneaking && own.sneaking); assert.equal(host.lowered, 1); assert.equal(own.lowered, 1); assert.ok(!q.H.players[0].sneaking);
  for (let i = 0; i < 40; i++) q.frame({ sneak: true }, {}); assert.ok(!host.sneaking && !own.sneaking && q.A.players[0].sneaking);
});
test('presses arrive once; levels, layers and deaths follow', () => {
  const q = line(); for (let i = 0; i < 20; i++) q.frame({}, {}); q.frame({}, { torch: true }); for (let i = 0; i < 40; i++) q.frame({}, {}); assert.equal(q.H.players[1].torchOn, false); assert.equal(q.A.torchOn, false); assert.equal(q.heard.filter(e => e[0] === 'torch' && e[2] === 1).length, 1);
  const deep = q.sim.G; const L = loadData().levels.findIndex(l => l.under); q.sim.load(L); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.level, L); deep.layers.surf.creatures = []; deep.layers.under.creatures = [];
  const map = q.H.map, y = map.findIndex(r => r.some(c => loadData().floors[c]?.deep)), x = map[y].findIndex(c => loadData().floors[c]?.deep); q.H.players[1].p = { x: x + .5, y: y + .5 }; for (let i = 0; i < 30; i++) q.frame({}, {}); assert.equal(q.A.layer, 'under'); assert.equal(q.A.players[0].layer, 'surf');
  q.H.players[1].o2 = .01; for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.state, 'dead'); assert.equal(q.A.fallen, 1); assert.ok(q.heard.some(e => e[0] === 'dead')); q.sim.load(L, true); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.state, 'play'); assert.equal(q.A.layer, 'surf');
});
test('every level fits down the line, and nonsense from it does no harm', () => {
  loadData().levels.forEach((L, level) => { const q = line({ level }); for (let i = 0; i < 240; i++) q.frame({ ix: Math.sin(i / 20), iy: Math.cos(i / 31), sprint: true }, { ix: Math.cos(i / 25), iy: 1 }); assert.ok(q.size().most < 20000 && q.size().mean < 4000, `${L.name}: ${JSON.stringify(q.size())}`); });
  const q = line(); q.host.receive({ n: 1, ix: 'x', iy: null, aim: {}, d: Infinity }); q.host.receive({ n: 2, ix: 1e9, iy: 0 }); const x = q.H.players[1].p.x; for (let i = 0; i < 6; i++) q.frame({}, {}); assert.ok(Math.abs(q.H.players[1].p.x - x) < 1); assert.ok(isWorld('gate') && !isWorld('step'));
});
test('two people can finish every level together', () => { // a bot leads, a second one walks in its footsteps. Neither can be hurt: this proves the map, not the balance
  const data = loadData(); data.levels.forEach((L, level) => { const r = play(data, { level, ghost: true, mate: true }); assert.ok(r.won, `${L.name}: ${r.cause} at ${JSON.stringify(r.at)}`); });
});
test('one map, two versions: `with` changes tiles for one or for two, and two find no batteries', () => {
  const L = { with: { 1: [[4, 1, 'f']], 2: [[4, 1, 's'], [6, 1, '.'], [8, 2, 'u']] } }, two = pair(room('S....W.B..', empty), L), one = pair(room('S....W.B..', empty), L); one.sim.setPlayers(1); one.sim.load(0);
  assert.deepEqual(two.G.items.map(i => i.ch ?? i.kind), ['s']); assert.equal(two.G.creatures.length, 0); assert.equal(two.G.caps.length, 1); assert.deepEqual(one.G.items.map(i => i.ch ?? i.kind), ['f', 'battery']); assert.equal(one.G.creatures.length, 1);
  two.sim.load(0, true); assert.deepEqual(two.G.items.map(i => i.ch ?? i.kind), ['s'], 'the same on a retry'); assert.equal(two.data.levels[0].map[1], '#S....W.B..#', 'the level itself is untouched');
});
test('nerve: fear climbs slower beside your partner, faster on your own', () => {
  const fear = x => { const q = pair(room('S....F....', empty, empty)); q.a.p = { x: 4, y: 1.5 }; q.b.p = { x, y: 3.5 }; q.G.creatures[0].stun = 9; q.a.torchOn = q.b.torchOn = false; q.data.T.nerve.apart = 6; q.run(.25); return q.a.fear; };
  const close = fear(4), far = fear(10.5); assert.ok(close > 0 && far > close * 1.6, `${close} beside, ${far} apart`);
});
test('the guest sees walls crack and fall, and glowcaps glow', () => {
  const data = loadData(); const q = line({ map: room('S....r.u.*', '.....r....') }); for (let i = 0; i < 20; i++) q.frame({}, {}); q.H.caps[0].t = 9; q.H.lamps[0].t = 5; q.sim.strikeWall(6.5, 1.5); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.walls[0].hits, data.gates.r.hits - 1); assert.ok(q.A.caps[0].t > 8); assert.ok(q.A.lamps[0].t > 4);
  q.sim.strikeWall(6.5, 1.5, 99); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.equal(q.A.map[1][6], '.'); assert.equal(q.A.map[2][6], '.'); assert.ok(q.heard.some(e => e[0] === 'wall' && e[1].fell));
});
test('the guest sees who smells of bait, the trail, the spray, the needles, and that the gates open once the partner has left', () => {
  const q = line({ map: room('S....§...®') }), wait = n => { for (let i = 0; i < n; i++) q.frame({}, {}); }; wait(20); q.H.players[0].gunk = 1; q.H.players[0].p.x = 3.5; q.H.pods[0].rest = 2; const c = q.H.creatures[0]; q.H.blobs.push({ x: 7.3, y: 1.6, vx: .01, vy: 0, left: 9, dart: 1, ang: 2, from: c }); wait(16);
  assert.deepEqual(q.A.players.map(P => P.gunk), [1, 0]); assert.ok(q.A.scent.length); assert.ok(q.A.pods[0].open); const b = q.A.blobs.find(b => b.dart); assert.equal(b.ang, 2);
  const g = pair(['##########', '#S..[...E#', '#...[...E#', '#...#)####', '##########'], { wires: [{ by: [[5, 3]], opens: [[4, 1], [4, 2]], secs: 1 }] }); g.a.p = { x: 8.5, y: 1.5 }; g.run(.2); assert.equal(g.a.layer, 'out'); assert.equal(g.G.layers.surf.map[1][4], ']'); g.run(3); assert.equal(g.G.layers.surf.map[1][4], ']');
});
test('two on a bridge: the second one goes through, and the first can still run for it', () => {
  const g = pair(['##############', '#S...&&&&....#', '#....&&&&....#', '##############'], { under: ['##############', '####x.....x###', '####x.....x###', '##############'] }); g.a.p = { x: 7.5, y: 1.5 }; g.b.p = { x: 4.6, y: 2.5 }; g.run(.1); assert.equal(g.G.bridges[0].by, g.a); g.run(.6, { ix: 1 }, { ix: 1 }); assert.ok(g.G.bridges[0].fall); g.run(1, { ix: 1 }); assert.ok(g.a.p.x > 9 && g.G.map[1][5] === 'w');
});
test('a guest sees the bridge go and the tide come in, whichever side of the water they are on', () => {
  const map = ['##############', '#S.&&.zzzz...#', '#..&&.zzzz...#', '##############'], under = ['##############', '##x...x..x####', '##x...x..x####', '##############'].map((r, i) => (i % 3 ? '##x.x......x##' : r)); const q = line({ map, under }), T = q.H.L && loadData().tunables.flood;
  q.sim.dropPlanks(q.H.bridges[0], 3.5, 1.5); for (let i = 0; i < 60 * (T.firstSecs + 1); i++) q.frame({}, {}); assert.equal(q.A.map[1][3], 'w'); assert.equal(q.A.flood.phase, 'rise'); assert.equal(q.A.map[1][7], '~'); assert.ok(q.away.tideHeight() > 0); assert.ok(q.heard.some(e => e[0] === 'planks') && q.heard.some(e => e[0] === 'tide'));
  q.H.players[1].p = { x: 7.5, y: 1.5 }; for (let i = 0; i < 60 * T.riseSecs; i++) q.frame({}, {}); assert.equal(q.A.layer, 'under'); assert.equal(q.A.map[1][7], '.'); for (let i = 0; i < 60 * T.fullSecs; i++) q.frame({}, {}); assert.equal(q.A.layer, 'surf'); assert.equal(q.A.map.map(r => r.join('')).join(), q.H.map.map(r => r.join('')).join());
});
test('the guest sees a cart roll with a flare in it, and the bad air go off', () => {
  const q = line({ map: room('S.j____$$.', '.......$$.') }), o = q.H.objects[0], frames = n => { for (let i = 0; i < n; i++) q.frame({}, {}); }; frames(20); q.H.flares.push({ x: 3.5, y: 1.5, r: 3.6, t: 9, on: o }); Object.assign(o, { path: [4.5, 5.5, 6.5, 7.5].map(x => ({ x, y: 1.5 })), v: 0, far: 0, rattle: 0, hit: new Set() });
  frames(30); assert.ok(q.A.flares[0]?.on); assert.ok(q.A.objects[0].x > 3.6); frames(200); assert.ok(Math.abs(q.A.objects[0].x - 7.5) < .1); assert.ok(!q.A.map.some(r => r.includes('$')), 'burnt away'); for (const k of ['cart', 'blast']) assert.ok(q.heard.some(e => e[0] === k), k);
});
test('twin locks: two keys, two people, two seconds. One person cannot turn both', () => {
  const make = () => pair(room('S.(.(...[.', '........[.', '........[.'), { wires: [{ by: [[3, 1], [5, 1]], opens: [[9, 1], [9, 2], [9, 3]] }] }), q = make(); q.a.p = { x: 3.5, y: 2.4 }; q.b.p = { x: 5.5, y: 2.4 }; q.a.held = q.b.held = 'k';
  q.run(.04, { act: true }); q.run(2.3); q.run(.04, {}, { act: true }); q.run(.1); assert.equal(q.G.layers.surf.map[1][9], '[', 'too late'); q.run(.04, { act: true }); q.run(.1); assert.equal(q.G.layers.surf.map[1][9], ']'); assert.ok(!q.a.held && !q.b.held);
  const s = make(); s.a.held = 'k'; s.a.p = { x: 3.5, y: 2.4 }; s.run(.04, { act: true }); s.a.p = { x: 5.5, y: 2.4 }; s.run(.04, { act: true }); s.run(.2); assert.equal(s.G.layers.surf.map[1][9], '[');
});
test('the guest sees a wired gate lift and its lever move', () => {
  const q = line({ level: loadData().levels.findIndex(L => L.name === 'The Relay') }); for (let i = 0; i < 20; i++) q.frame({}, {}); q.H.wires[2].devs[0].t = 4; for (let i = 0; i < 20; i++) q.frame({}, {}); assert.ok(q.A.wires[2].devs[0].t > 2); assert.equal(q.A.map[18][22], ']');
});
test('the guest sees the same rot and the same Nightsmog, and both slow the one who is in them', () => {
  const map = ['####################', '#S.....%.........P.#', '#..................#', '#..................#', '####################'], q = line({ map }); for (let i = 0; i < 60 * 12; i++) q.frame({}, {}); for (const P of q.H.players) P.torchOn = false; for (let i = 0; i < 20; i++) q.frame({}, {});
  const tiles = G => [...G.rot.cells.keys()].sort().join(); assert.ok(q.H.rot.cells.size > 5); assert.equal(tiles(q.A), tiles(q.H)); const smog = G => G.creatures.find(c => c.def.cloud); assert.ok(smog(q.H).size > smog(q.H).def.cloud && Math.abs(smog(q.A).size - smog(q.H).size) < .02);
  Object.assign(smog(q.H), { x: 12.5, y: 2.5, size: 3 }); Object.assign(q.H.players[1].p, { x: 12.5, y: 2.5 }); Object.assign(q.H.players[0].p, { x: 7.5, y: 1.5 }); for (let i = 0; i < 90; i++) q.frame({}, {}); assert.ok(q.H.players[1].choke === 1 && q.A.players[1].choke > .9 && !q.H.players[0].choke); assert.ok(q.H.players[0].rotT > 1 && q.A.players[0].rotT > .9);
});
test('the guest sees the web on the floor, the blobs in the air, and who is caught', () => {
  const q = line({ map: room('S.........', '..........', '..........', '........V.') }); for (let i = 0; i < 20; i++) q.frame({}, {}); assert.ok(q.H.webs.length > 0); assert.equal(q.A.webs.length, q.H.webs.length);
  q.H.webs.push({ x: 2.5, y: 4.5 }); q.H.blobs.push({ x: 3, y: 3.5, vx: .1, vy: 0, left: 9 }); q.H.players[1].webT = 8; for (let i = 0; i < 20; i++) q.frame({}, {});
  assert.equal(q.A.webs.length, q.H.webs.length); assert.ok(q.A.blobs.length >= 1); assert.ok(q.A.players[1].webT > 5);
});
test('the guest sees the same moss, smoke, creepers and buds, and who is held', () => {
  const map = ['####################', "#S...'....-....;...#", '#..................#', '#..................#', '########}####88#####', '#..................#', '####################'], q = line({ map }); for (const P of q.H.players) P.torchOn = false; Object.assign(q.H.players[1].p, { x: 10.5, y: 1.5 }); q.H.players[0].hp = 1; Object.assign(q.H.players[0].p, { x: 8.5, y: 3.5 }); for (let i = 0; i < 90; i++) q.frame({}, {});
  const tiles = m => [...m.cells.keys()].sort().join(); assert.equal(tiles(q.A.moss), tiles(q.H.moss)); assert.equal(tiles(q.A.vines), tiles(q.H.vines)); assert.equal(q.A.smoke.length, 1); assert.ok(q.A.players[1].choke > .5); assert.equal(q.A.pods.find(o => o.plant === 'mantrap').open, true); assert.equal(q.A.map[4][8], '<');
  Object.assign(q.H.players[1].p, { x: 13.5, y: 3.5 }); for (let i = 0; i < 30; i++) q.frame({}, {}); assert.ok(q.A.players[1].vineN > 0);
});
