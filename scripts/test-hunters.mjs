// The Phanthom, the Angler, the Snatcher and the Ghoulcub: one test per rule, on tiny maps. Run: node --test scripts/test-hunters.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/scene.mjs';
import { loadData } from './lib/bot.mjs';
import { dist } from '../sim.js';
import { packLook, unpackLook } from '../hunters.js';
const W = 24, hall = (n, ...rows) => ['#'.repeat(W), ...Array.from({ length: n }, (_, i) => '#' + (rows[i] || '').padEnd(W - 2, '.') + '#'), '#'.repeat(W)];
const loud = (G, x, y, r) => G.events.push({ x, y, r, t: .9, at: G.now });

// ---- Phanthom ----
test('a Phanthom stops when you look its way, with or without a torch, and comes when you look away', () => {
  for (const torch of [true, false]) { const { G, run } = scene(hall(5, '', '', 'S.......A')), c = G.creatures[0]; G.torchOn = torch; const d = dist(c, G.p); run(1.4, { aim: 0 }); assert.ok(Math.abs(dist(c, G.p) - d) < .1, `moved ${dist(c, G.p) - d}`); run(6, { aim: Math.PI }); assert.equal(G.hp, 1, 'bitten from behind'); }
});
test('it crouches and growls before it pounces: turn round in time and it stops', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.......A')), c = G.creatures[0]; let t = 0; while (c.stage !== 'crouch' && t++ < 400) run(1 / 60, { aim: Math.PI }); assert.equal(c.stage, 'crouch'); assert.ok(log.some(q => q[0] === 'voice' && q[1].alert));
  run(.4, { aim: Math.PI }); run(2, { aim: 0 }); assert.equal(G.hp, 2); assert.equal(c.stage, 'held');
});
test('both apparitions are always as far from the real one as each other, pass through rock and cannot hurt you', () => {
  const { G, run } = scene(['#'.repeat(24), '#S.....A' + '.'.repeat(15) + '#', '#' + '.'.repeat(22) + '#', '#'.repeat(24)]), c = G.creatures[0]; let rock = false, gaps = new Set(), least = 9; G.torchOn = false;
  for (let i = 0; i < 1500; i++) { c.nerve = 0; run(1 / 60, { aim: 0 }); const [a, b] = c.ghosts; assert.ok(Math.abs(dist(a, c) - dist(b, c)) < 1e-6); gaps.add(dist(a, c).toFixed(1)); least = Math.min(least, dist(a, G.p), dist(b, G.p)); rock ||= G.map[Math.floor(a.y)]?.[Math.floor(a.x)] !== '.'; } assert.ok(rock && gaps.size > 3); assert.equal(c.veil, 1);
  assert.ok(least < 2.5, `a copy makes a run at you, and came within ${least}`); assert.equal(G.hp, 2);
});
test('stare at it and it stops and growls, twitches a step nearer, and after two and a half seconds it comes anyway', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.......A')), c = G.creatures[0]; run(.1, { aim: 0 }); assert.equal(c.stage, 'held'); assert.ok(log.some(q => q[0] === 'voice' && q[1].alert) && G.events.some(e => e.from === c)); const d = dist(c, G.p); run(2.2, { aim: 0 }); assert.equal(c.stage, 'held'); assert.ok(d - dist(c, G.p) > .3); assert.equal(G.hp, 2); run(4, { aim: 0 }); assert.equal(G.hp, 1);
});
test('a torch on it wipes the copies away, and they come back in the dark', () => {
  const { G, run } = scene(hall(5, '', '', 'S....A')), c = G.creatures[0]; G.graceT = 99; run(1.2, { aim: Math.PI }); assert.ok(c.veil > .9); run(.5, { aim: 0 }); assert.ok(c.lit); assert.equal(c.veil, 0); c.nerve = 0; run(1.2, { aim: Math.PI }); assert.ok(c.veil > .9);
});
test('it is a coward: a sprint at it, a shove or a stone and it runs', () => {
  const a = scene(hall(5, '', '', 'S.......A')), c = a.G.creatures[0]; a.run(.3, { aim: 0 }); a.run(.15, { aim: 0, ix: 1, sprint: true }); assert.notEqual(c.stage, 'flee'); a.run(.3, { aim: 0, ix: 1, sprint: true }); assert.equal(c.stage, 'flee');
  const b = scene(hall(5, '', '', 'SA')), e = b.G.creatures[0]; b.run(.1, { act: true, aim: 0 }); assert.ok(e.stun > 0); b.G.graceT = 9; for (let i = 0; i < 300 && e.stun > 0; i++) b.run(1 / 60, { aim: 0 }); b.run(.1, { aim: 0 }); assert.equal(e.stage, 'flee');
  const s = scene(hall(5, '', '', 'S....A')), f = s.G.creatures[0]; s.G.held = 's'; s.run(.1, { act: true, aim: 0 }); for (let i = 0; i < 300 && f.stage !== 'flee'; i++) s.run(1 / 60, { aim: 0 }); assert.equal(f.stage, 'flee'); assert.equal(s.G.hp, 2);
});
test('run at it, or make a loud noise, and it bolts and the apparitions go; ordinary running does not scare it', () => {
  const a = scene(hall(7, '', '', '', 'S.......A')), c = a.G.creatures[0]; a.run(1, { aim: 0 }); assert.ok(c.veil > .9); a.run(.8, { aim: 0, ix: 1, sprint: true }); assert.equal(c.stage, 'flee'); a.run(.6, {}); assert.equal(c.veil, 0);
  const b = scene(hall(7, '', '', '', 'S.......A')), e = b.G.creatures[0]; b.run(.5, { aim: 0 }); loud(b.G, 14, 4, .84 * b.T.noiseRange); b.run(.1, { aim: 0 }); assert.notEqual(e.stage, 'flee'); loud(b.G, 14, 4, 1.1 * b.T.noiseRange); b.run(.1, { aim: 0 }); assert.equal(e.stage, 'flee');
});
test('sprint, and it runs from you, whichever way you go (#113)', () => {
  const { G, run } = scene(hall(5, '', '', 'A...S')), c = G.creatures[0]; run(.2, { aim: Math.PI }); run(.4, { ix: 1, sprint: true }); assert.equal(c.stage, 'flee'); assert.equal(G.hp, 2);
});
test('one bite, and it runs off', () => { const { G, run } = scene(hall(5, '', '', 'S.......A')), c = G.creatures[0]; for (let i = 0; i < 600 && G.hp === 2; i++) run(1 / 60, { aim: Math.PI }); run(1.5, { aim: Math.PI }); assert.equal(G.hp, 1); assert.equal(c.stage, 'flee'); assert.ok(dist(c, G.p) > 3); });

// ---- Angler ----
test('an Angler ambles, slowly, until you stare; half a second later it charges, faster than you walk', () => {
  const { G, run, T } = scene(hall(5, '', '', 'S......Y')), c = G.creatures[0], x = c.x, y = c.y; c.ang = Math.PI; run(4, { aim: Math.PI }); assert.ok(!c.charge && c.stare === 0); assert.ok(Math.hypot(c.x - x, c.y - y) < 4.5);
  G.graceT = 99; c.x = 10.5; c.y = 3.5; G.p.x = 3.5; c.stroll = null; c.ang = Math.PI; run(.3, { aim: 0 }); assert.ok(!c.charge && c.stare > 0, 'snarling'); run(.4, { aim: 0 }); assert.ok(c.charge); const x1 = c.x; run(.6, { aim: 0 }); const v = (x1 - c.x) / .6; assert.ok(v > 6 && v < 9.5, `speed ${v}`);
});
test('look away and it calms down; it has to turn on the spot first, which makes noise', () => {
  const a = scene(hall(5, '', '', 'S......Y')), c = a.G.creatures[0]; c.ang = Math.PI; a.run(.3, { aim: 0 }); a.run(1.5, { aim: Math.PI }); assert.ok(!c.charge && !(c.stare > 0));
  const b = scene(hall(5, '', '', 'S......Y')), e = b.G.creatures[0]; e.ang = 0; const x = e.x; b.run(.9, { aim: 0 }); assert.ok(!e.charge, 'still turning'); assert.ok(Math.abs(e.x - x) < .1); assert.ok(b.G.events.some(q => q.from === e)); b.run(1.1, { aim: 0 }); assert.ok(e.charge || e.rest > 0);
});
test('it cannot turn while it charges: step aside and it hits the wall, loudly, and is stuck for a while', () => {
  const { G, run, log } = scene(hall(7, '', '', '', 'S......Y')), c = G.creatures[0]; c.ang = Math.PI; run(.7, { aim: 0 }); assert.ok(c.charge); run(1.9, { iy: 1, aim: 1.6 }); assert.equal(G.hp, 2); assert.ok(log.some(q => q[0] === 'crash')); assert.ok(c.rest > 0 && !c.charge);
});
test('it flattens whatever is in its way', () => {
  const { G, run } = scene(hall(5, '', '', 'S..W..Y')), [w, c] = [G.creatures.find(q => q.def.id === 'W'), G.creatures.find(q => q.def.id === 'Y')]; G.graceT = 99; c.ang = Math.PI; run(1.2, { aim: 0 }); assert.ok(w.stun > 0);
});
test('its two beams always travel with it, and both turn to whoever stares', () => {
  const { G, run } = scene(hall(5, '', '', 'S......Y')), c = G.creatures[0]; run(.1, { aim: Math.PI }); assert.equal(c.beams.length, 2); assert.notEqual(c.beams[0].ang, c.beams[1].ang); c.ang = Math.PI; run(.45, { aim: 0 }); for (const b of c.beams) assert.ok(Math.abs(Math.cos(b.ang) - Math.cos(Math.atan2(G.p.y - c.y, G.p.x - c.x))) < .05); assert.ok(c.beams.every(b => b.x === c.x && b.r > 0));
});

test('its light is real light: it holds a Weeper, and shows you to a Hound, which never goes for the Angler', () => {
  const a = scene(hall(5, '', '', 'S...W.Y')), w = a.G.creatures.find(q => q.def.id === 'W'), y = a.G.creatures.find(q => q.def.id === 'Y'); a.G.torchOn = false; a.G.graceT = 99; for (let i = 0; i < 60; i++) { y.ang = Math.PI; y.x = 7.5; y.y = 3.5; a.run(1 / 60, { aim: Math.PI / 2 }); } assert.ok(w.lit, 'lit by the Angler');
  const lured = beam => { const { G, run } = scene(hall(5, 'H', '', '', '', '........S...Y')), h = G.creatures.find(q => q.def.id === 'H'), e = G.creatures.find(q => q.def.id === 'Y'); G.torchOn = false; G.graceT = 99; h.home = [h.x, h.y]; let near = 9; for (let i = 0; i < 480; i++) { e.x = 13.5; e.y = 5.5; e.ang = beam ? Math.PI : 0; run(1 / 60, { aim: Math.PI }); near = Math.min(near, dist(h, e)); } return { near, you: dist(h, G.p) }; };
  const lit = lured(true), dark = lured(false); assert.ok(lit.you < 2 && dark.you > 4, JSON.stringify({ lit, dark })); assert.ok(lit.near > 2.5, `the Hound came within ${lit.near} of the Angler`);
});
test('it breaks a crumbling wall that it runs into', () => {
  const { G, run } = scene(hall(3, '..r........', 'S.r.....Y..', '..r........')), c = G.creatures[0]; c.x = 7.5; c.y = 2.5; c.ang = Math.PI; c.charge = { left: 9, noise: 0 }; run(2, { aim: Math.PI }); assert.equal(G.map[2][3], '.');
});

// ---- Snatcher ----
test('a Snatcher over your head does nothing while you move, even slowly', () => {
  const { G, run } = scene(hall(5, '', '', 'S.K')), c = G.creatures[0]; G.levelTime = 9; for (let i = 0; i < 6; i++) { run(1.5, { ix: 1, sneak: true }); run(1.5, { ix: -1, sneak: true }); } assert.equal(G.hp, 2); assert.ok(dist(c, G.p) < 1.2, 'it is right above you');
});
test('stand still and it winds up, slowly, then grabs, and drops you where the level began', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.K')), c = G.creatures[0]; G.levelTime = 9; G.p = { x: 9.5, y: 3.5 }; c.x = 11.5; run(1.4); assert.equal(G.hp, 2); assert.ok(c.wind > 0 && log.some(q => q[0] === 'voice' && q[1].alert)); run(1.5); assert.equal(G.hp, 1); assert.ok(c.wait > 0); assert.ok(log.some(q => q[0] === 'carried')); assert.ok(dist(G.p, { x: 1.5, y: 3.5 }) < .1);
});
test('it leaves you alone for the first six seconds of a level', () => { const { G, run } = scene(hall(5, '', '', 'S.K')), c = G.creatures[0]; run(5.8); assert.equal(c.wind, 0); assert.equal(G.hp, 2); run(4); assert.equal(G.hp, 1); });
test('step away during the wind-up and it lets go', () => { const { G, run } = scene(hall(5, '', '', 'S.K')), c = G.creatures[0]; G.levelTime = 9; run(1.6); assert.ok(c.wind > 0); run(.9, { ix: 1 }); assert.equal(c.wind, 0); assert.equal(G.hp, 2); });
test('it is out of reach: a shove passes under it', () => { const { G, run } = scene(hall(5, '', '', 'SK')), c = G.creatures[0]; run(.1, { act: true, aim: 0 }); assert.ok(!(c.stun > 0)); });
test('it takes a monster that stands still too: hurt and back in its own corner the first time, gone the second, and never a heavy one', () => {
  const go = (id, near) => { const { G, run } = scene(hall(5, '', '', 'S........' + id + 'K')), w = G.creatures.find(q => q.def.id === id); G.torchOn = false; w.home = [17.5, 1.5]; const k = G.creatures.find(q => q.def.id === 'K'), pin = () => { w.x = near.x; w.y = near.y; if (dist(k, w) > 2) { k.x = w.x + 1; k.y = w.y; } }; return { G, run, w, pin }; };
  const { G, run, w, pin } = go('W', { x: 11.5, y: 3.5 }); G.graceT = 1e9; let home = false;
  for (let i = 0; i < 1200 && !home; i++) { pin(); w.stay = 9; run(1 / 60, { ix: Math.sin(i / 20) * .9 }); home = w.hp === 1; } assert.ok(home, 'hurt'); assert.ok(dist(w, { x: 17.5, y: 1.5 }) < .2, 'back in its own corner');
  for (let i = 0; i < 2400 && !w.dead; i++) { pin(); w.stay = 9; run(1 / 60, { ix: Math.sin(i / 20) * .9 }); } assert.ok(w.dead && !G.creatures.includes(w), 'gone');
  const h = go('H', { x: 11.5, y: 3.5 }); h.w.def = { ...h.w.def, heavy: true }; h.G.graceT = 1e9; for (let i = 0; i < 900; i++) { h.pin(); h.w.stay = 9; h.run(1 / 60, { ix: Math.sin(i / 20) * .9 }); } assert.equal(h.w.hp ?? 2, 2);
});

// ---- Ghoulcub ----
test('a Ghoulcub sits until you are four tiles away, then screams: full fear, and your legs stop for a second', () => {
  const { G, run, log } = scene(hall(5, '', '', 'S.......Q')), c = G.creatures[0]; run(3); assert.ok(c.sit && !log.some(q => q[0] === 'scream')); for (let i = 0; i < 300 && c.sit; i++) run(1 / 60, { ix: 1 }); assert.ok(Math.abs(dist(c, G.p) - 4) < .2); assert.ok(log.some(q => q[0] === 'scream')); assert.ok(G.fear > .95);
  const x = G.p.x; run(.8, { ix: 1, sprint: true }); assert.ok(Math.abs(G.p.x - x) < .1); run(.6, { ix: -1, sprint: true }); assert.ok(G.p.x < x - .5);
});
test('its leap covers two tiles at most, so running at once saves you', () => {
  const { G, run } = scene(hall(5, '', '', '..........S.......Q')), c = G.creatures[0]; while (c.sit !== false) run(1 / 60, { ix: 1 }); const x = c.x; run(.5); assert.ok(x - c.x > 1.6 && x - c.x < 2.2, `leapt ${x - c.x}`); run(2.4, { ix: -1, sprint: true }); assert.equal(G.hp, 2);
});
test('walls hide you from it, a tonic holds, and a loud noise beside it wastes its scream', () => {
  const a = scene(['############', '#S..#..Q...#', '#...#......#', '#...#......#', '#..........#', '#..........#', '############']); a.run(2); assert.ok(a.G.creatures[0].sit);
  const b = scene(hall(5, '', '', 'S..Q')); b.G.calmT = 9; b.run(.1); assert.equal(b.G.shock, 0); assert.equal(b.G.fear, 0);
  const c = scene(hall(5, '', '', 'S..............Q')), q = c.G.creatures[0]; loud(c.G, q.x + 1, q.y, 8); c.run(.1); assert.ok(!q.sit); assert.equal(c.G.fear, 0); assert.equal(c.G.shock, 0); assert.ok(c.G.events.some(e => e.from === q && e.r > 10));
});
test('a noise, a flare or a stone sets it off from far away, and then it does not leap', () => {
  const far = go => { const { G, run, log } = scene(hall(5, '', '', 'S..............Q')), c = G.creatures[0], x = c.x; run(.5); go(G, c); for (let i = 0; i < 60 && c.sit; i++) run(1 / 60); assert.ok(!c.sit && log.some(q => q[0] === 'scream')); run(.4); assert.ok(Math.abs(c.x - x) < .3, 'no leap'); assert.equal(G.shock, 0); return { G, run, log, c }; };
  far((G, c) => loud(G, c.x - 5, c.y, 11)); far((G, c) => { c.struck = G.now; });
  const f = far((G, c) => G.flares.push({ x: c.x - 2, y: c.y, r: 3.6, t: 30 })); f.run(12); assert.equal(f.log.filter(q => q[0] === 'scream').length, 1, 'one flare, one scream');
});
test('when it loses you it finds an open place and sits down again', () => {
  const { G, run } = scene(hall(9, '', '', '', 'S..Q')), c = G.creatures[0]; run(.6); assert.ok(!c.sit); G.graceT = 999; G.p = { x: 22.5, y: 1.5 }; c.x = 2.5; c.y = 9.5; for (let i = 0; i < 1500 && !c.sit; i++) { G.graceT = 9; run(1 / 60); } assert.ok(c.sit); assert.ok(dist(c, G.p) > 4);
});

test('what a partner sees of them survives the trip', () => {
  for (const id of 'AYKQ') { const { G, run } = scene(hall(5, '', '', 'S.....' + id)), c = G.creatures[0]; run(.5); const far = { x: c.x, y: c.y }; unpackLook(far, JSON.parse(JSON.stringify(packLook(c)))); assert.deepEqual(packLook(far), packLook(c), id); }
});

// ---- monsters from different corners of the game meeting for the first time ----
const spread = (...rows) => { const w = Math.max(...rows.map(r => r.length)) + 2; return ['#'.repeat(w), ...rows.map(r => '#' + r.padEnd(w - 2, '.') + '#'), '#'.repeat(w)]; }, only = (G, id) => G.creatures.find(c => c.def.id === id);
test('nothing on the floor gets hold of smoke, or of what hangs from the ceiling', () => {
  for (const id of ['P', 'K']) {
    const a = scene(spread('S', '', '', '.........+++++', '.........++N++', '.........+++++')); a.G.torchOn = false; const c = Object.assign(scene(spread('S' + id)).G.creatures[0], { x: 12.5, y: 4.5, home: [12.5, 4.5] }); a.G.creatures.push(c);
    for (let i = 0; i < 120; i++) { Object.assign(c, { x: 12.5, y: 4.5 }); a.run(1 / 60); } assert.ok(!(c.hp < 2) && !c.dead, `the Warden hurts ${id}`);
  }
  const s = scene(spread('S', '', '', '......K', '.........P')); s.G.torchOn = false; const smoke = only(s.G, 'P'); smoke.settle = 99; s.run(8); assert.ok(!smoke.snatched, 'the hand grabs smoke');
});
test('a blast burns back rot', () => {
  const a = scene(spread('S', '', '', '......$$$%', '......$$$%')); a.G.torchOn = false; a.run(4); const n = a.G.rot.cells.size; assert.ok(n > 2); a.G.flares.push({ x: 7.5, y: 4.5, r: 3, t: 2 }); a.run(1.5); assert.ok(a.G.rot.cells.size < n, `${n} to ${a.G.rot.cells.size}`);
});
test('dying in a blast ends the step: nothing else happens to a body', () => {
  const s = scene(spread('S', '...$$$W')); s.G.hp = 1; Object.assign(s.G.p, { x: 5.5, y: 2.5 }); s.G.flares.push({ x: 5.5, y: 2.5, r: 3, t: 2 }); s.run(1); assert.equal(s.G.state, 'dead'); assert.equal(s.G.run.deaths, 1);
});
test('a mix never joins two monsters that each move in their own way: only one of the two minds would run', async () => {
  const { combine } = await import('../content.js'), { creatures, traits } = loadData();
  const own = ['stalksUnseen', 'chargesWhenSeen', 'hangsFromCeiling', 'screams', 'guardsGround', 'hoards', 'leadsOthers', 'bounces', 'roamsRandomly', 'clingsToWalls', 'crossesWalls', 'knowsWhenScared', 'engulfs', 'weaves', 'fearsTwoLights', 'clawsBlindly', 'huntsMoths', 'chargesLight'];
  for (const a of creatures) for (const b of creatures) { const m = a !== b && combine(a, b, traits); if (m) assert.ok(m.traits.filter(t => own.includes(t)).length < 2, m.traits.join(' + ')); }
});
