// Plants that do something: Verdantsmokers, Chemshrooms, Mantrap Doors, Faerie Moss, Wallcreepers, Reedlings and Gunksprayers. No drawing or DOM.
// Which tile is which plant is data (floors.json, gates.json, hazards.json: the `plant` of a row). Numbers: tunables.json,
// `smoke`, `chemshroom`, `mantrap`, `moss`, `creeper`, `reedling`, `sprayer`. Moss and creepers grow by the same rule as barnacle rot (rot.js).
import { newRot, plant, rotAt, stepRot } from './rot.js';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], key = (x, y) => y * 4096 + x; // the key rot.js uses
export const newMoss = () => ({ ...newRot(), glow: new Map(), shown: new Map(), waves: [], light: [] }); // glow: tiles alight by themselves. shown: tiles a torch is on
export const mossHides = (moss, x, y) => { const k = key(Math.floor(x), Math.floor(y)); return !!moss?.cells.has(k) && !moss.glow.has(k) && !moss.shown.has(k); };
export function mossLight(moss, T) { // one light for each patch that glows, in the middle of what is alight
  const sums = new Map(); for (const [k, t] of moss.glow) { const q = moss.cells.get(k); if (!q) continue; const s = sums.get(q.i) || { x: 0, y: 0, n: 0, t: 0 }; s.x += q.x + .5; s.y += q.y + .5; s.n++; s.t = Math.max(s.t, t); sums.set(q.i, s); }
  return [...sums.values()].map(s => ({ x: s.x / s.n, y: s.y / s.n, r: Math.min(T.moss.light[1], T.moss.light[0] + Math.sqrt(s.n) * T.moss.light[2]), t: s.t }));
}
export const creeperOpen = map => (x, y) => map[y]?.[x] === '#' && SIDES.some(([a, b]) => { const c = map[y + b]?.[x + a]; return c !== undefined && c !== '#' && c !== 'v'; }); // rock with a face to grow on

// q: what sim.js lends (see the call there)
export function createPlants(q) {
  const { G, T, rng, floors, gates, emit, emitNoise, stir, knock, hurt, think, as, bodies, posOf, hasLOS, inBeam, strikeWall, mapChanged, move, solid, lights, shinesOn } = q;
  const Q = Object.values(floors).find(f => f.plant === 'chemshroom'), trap = Object.values(gates).find(g => g.opens === 'mantrap'), [shut] = Object.entries(gates).find(([, g]) => g.opens === 'mantrap'), [ajar] = Object.entries(gates).find(([, g]) => g.state === shut);
  const isOn = (p, o, r = 0) => Math.abs(p.x - o.x) < .5 + r && Math.abs(p.y - o.y) < .5 + r;
  const walkers = () => bodies().filter(b => b.p || !b.def.floats);

  function puff(x, y) { const S = T.smoke; G.smoke.push({ x, y, r: .3, most: S.size, t: S.secs }); if (G.smoke.length > 12) G.smoke.shift(); emit('puff', { x, y }); }
  const smokeAt = p => G.smoke.find(s => Math.hypot(s.x - p.x, s.y - p.y) < s.r && hasLOS(s.x, s.y, p.x, p.y));

  function burst(o) { // a Chemshroom going off
    const C = T.chemshroom; o.gone = true; G.map[Math.floor(o.y)][Math.floor(o.x)] = '.'; mapChanged(); emit('texture'); emitNoise(o.x, o.y, C.noise); stir(o, C.noise * T.noiseRange); emit('blast', { x: o.x, y: o.y, n: 2 });
    G.flares.push({ x: o.x, y: o.y, r: 2, t: .3, flame: true });
    for (const w of G.walls) { const k = w.hits > 0 && w.tiles.find(k => Math.hypot(k.x + .5 - o.x, k.y + .5 - o.y) < C.reach + .4); if (k) strikeWall(k.x + .5, k.y + .5, w.of); }
    for (const a of G.airs) if (!a.fire) { const k = a.tiles.find(k => Math.hypot(k.x + .5 - o.x, k.y + .5 - o.y) < C.reach); if (k) { a.fire = { x: k.x + .5, y: k.y + .5, t: -T.badAir.fuseSecs }; a.hit = new Set(); emit('hiss', a.fire); } }
    for (const p of G.pods) if (p.plant === 'chemshroom' && !p.gone && p.fuse === undefined && Math.hypot(p.x - o.x, p.y - o.y) < C.reach) p.fuse = C.chain;
    for (const b of bodies()) {
      const p = posOf(b); if (Math.hypot(p.x - o.x, p.y - o.y) > C.reach || !hasLOS(o.x, o.y, p.x, p.y)) continue; const a = Math.atan2(p.y - o.y, p.x - o.x);
      if (b.p) { if (as(b.i, () => hurt('env', { x: o.x, y: o.y, h: Q }))) return; b.shock = Math.max(b.shock || 0, C.shock); b.kb = { vx: Math.cos(a) * C.knock, vy: Math.sin(a) * C.knock, t: T.bounceSecs }; } else knock(b, a, C.stun, C.knock);
    }
  }
  function snap(o) { // the bud shuts. Whoever is still in it is bitten, and thrown out to the side they are nearer to
    const M = T.mantrap, [tx, ty] = [Math.floor(o.x), Math.floor(o.y)], alongX = !solid(tx - .5, ty + .5) || !solid(tx + 1.5, ty + .5), r = T.playerRadius;
    for (const P of G.players) if (P.layer === q.layer() && isOn(P.p, o, r)) {
      const k = alongX ? 'x' : 'y', way = P.p[k] < o[k] ? -1 : 1; P.p[k] = o[k] + way * (.5 + r + .04); if (as(P.i, () => hurt('env', { x: o.x, y: o.y, h: trap }))) return; P.kb = { vx: k === 'x' ? way * M.knock : 0, vy: k === 'y' ? way * M.knock : 0, t: T.bounceSecs };
    }
    turn(o, shut); o.rest = M.restSecs; o.inside = 0; emit('budShuts', { x: o.x, y: o.y });
  }
  function turn(o, ch) { G.map[Math.floor(o.y)][Math.floor(o.x)] = ch; o.open = ch === ajar; mapChanged(); emit('texture'); }
  function stepTrap(o, dt) {
    const M = T.mantrap; o.rest = Math.max(0, (o.rest || 0) - dt); const here = G.players.filter(P => P.layer === q.layer()), scent = here.some(P => (P.hp < T.healthMax && !P.gunk || P.fear >= M.fear) && Math.hypot(P.p.x - o.x, P.p.y - o.y) < M.smells);
    if (!o.open) { o.wake = scent && !o.rest ? (o.wake || 0) + dt : 0; if (o.wake >= M.openSecs) { turn(o, ajar); o.idle = 0; emit('budOpens', { x: o.x, y: o.y }); } return; }
    const inside = here.some(P => isOn(P.p, o, T.playerRadius)), beast = bodies().some(b => !b.p && isOn(b, o, .3));
    if (inside || o.inside > 0) { o.inside = (o.inside || 0) + dt; if (o.inside >= M.snapSecs && !beast) return snap(o); }
    o.idle = scent ? 0 : o.idle + dt; if (o.idle > M.idleSecs && !inside && !beast) turn(o, shut);
  }
  function touch(x, y) { // something moves here, or lands here
    const o = G.pods.find(o => !o.gone && isOn({ x, y }, o)); if (o?.plant === 'verdantsmoker' && !(o.rest > 0)) { o.rest = T.smoke.restSecs; puff(o.x, o.y); }
    if (o?.plant === 'chemshroom' && o.fuse === undefined) { o.fuse = T.chemshroom.fuseSecs; emit('hiss', { x: o.x, y: o.y }); }
    const m = G.moss, c = rotAt(m, x, y); if (c && !m.glow.has(key(c.x, c.y)) && !m.waves.some(w => w.i === c.i)) { // from here outwards, one tile at a time
      const seen = new Set([key(c.x, c.y)]), todo = [c]; for (const a of todo) for (const [i, j] of SIDES) { const k = key(a.x + i, a.y + j), n = m.cells.get(k); if (n && !seen.has(k)) { seen.add(k); todo.push(n); } } m.waves.push({ i: c.i, todo, acc: T.moss.everySecs }); emit('mossLit', { x: c.x + .5, y: c.y + .5 });
    }
  }
  function stepMoss(dt) {
    const m = G.moss, M = T.moss; if (!m.cells.size) return; for (const s of [m.glow, m.shown]) for (const [k, t] of s) t > dt ? s.set(k, t - dt) : s.delete(k);
    m.waves = m.waves.filter(w => { w.acc += dt; while (w.acc >= M.everySecs && w.todo.length) { w.acc -= M.everySecs; const c = w.todo.shift(); m.glow.set(key(c.x, c.y), M.glowSecs); } return w.todo.length; });
    const lamps = G.players.filter(P => P.layer === q.layer()); for (const [k, c] of m.cells) if (lamps.some(P => as(P.i, () => inBeam(c.x + .5, c.y + .5)))) m.shown.set(k, M.shownSecs);
    m.light = mossLight(m, T);
  }
  const THRASH = ['reedling', 'synaestheacite'];
  function stepReeds(dt) { // synaestheacite does the same with a bell. any light on them but their own, and they thrash. Nobody has to be there: whatever hears it comes to the reeds
    const reeds = G.pods.filter(o => THRASH.includes(o.plant)); if (!reeds.length) return; const shining = lights(), here = G.players.filter(P => P.layer === q.layer());
    for (const o of reeds) {
      const R = T[o.plant], lit = here.some(P => as(P.i, () => inBeam(o.x, o.y))) || shining.some(f => shinesOn(f, o)); o.warm = lit ? Math.min(R.startSecs, (o.warm || 0) + dt) : Math.max(0, (o.warm || 0) - dt); const was = o.open; o.open = o.warm >= R.startSecs || was && o.warm > 0; o.flitT = Math.max(0, (o.flitT || 0) - dt);
      if (!o.open || o.flitT > 0) continue; o.flitT = R.everySecs; emitNoise(o.x, o.y, R.noise); emit(o.plant === 'reedling' ? 'flit' : 'gemRings', { x: o.x, y: o.y }); if (!was) stir(o, R.noise * T.noiseRange); // those that do not hunt by ear come and look, once
    }
  }
  // A standing beam of the old mines: not a plant, but it answers to the same things, a body or a stone. A monster only knocks one down when it is in a hurry
  function drop(o) { const B = T.beam; o.open = true; G.map[Math.floor(o.y)][Math.floor(o.x)] = '.'; mapChanged(); emit('texture'); emitNoise(o.x, o.y, B.noise); stir(o, B.noise * T.noiseRange); emit('beam', { x: o.x, y: o.y }); }
  // A Gunksprayer on a door frame: it sprays whatever comes past, you, a crate or a stone, and then has to fill up again
  function stepSprayer(o, dt) {
    o.rest = Math.max(0, (o.rest || 0) - dt); o.open = o.rest > 0; if (o.open) return;
    const P = G.players.filter(P => P.layer === q.layer() && Math.hypot(P.p.x - o.x, P.p.y - o.y) < T.sprayer.reach && hasLOS(o.x, o.y, P.p.x, P.p.y)).sort((a, b) => Math.hypot(a.p.x - o.x, a.p.y - o.y) - Math.hypot(b.p.x - o.x, b.p.y - o.y))[0];
    if (P) { spray(P.p.x, P.p.y); const was = P.gunk; P.gunk = 1; if (!was) as(P.i, () => { emit('smear', { x: P.p.x, y: P.p.y }); think('sprayed'); }); }
  }
  function spray(x, y) { // every one that reaches here, at the same moment
    for (const o of G.pods) if (o.plant === 'gunksprayer' && !(o.rest > 0) && Math.hypot(o.x - x, o.y - y) < T.sprayer.reach + .5) { o.rest = T.sprayer.restSecs; o.open = true; emit('sprayed', { x: o.x, y: o.y, tx: x, ty: y }); emitNoise(o.x, o.y, T.sprayer.noise); }
  }
  function strike(x, y, more = 0, what = null) { if (what && G.pods.some(o => o.plant === 'gunksprayer' && !(o.rest > 0) && Math.hypot(o.x - x, o.y - y) < T.sprayer.stone + more)) { spray(x, y); if (what.def.keep) what.gunk = 1; else if (what.def.w && !what.def.rides) { what.gunk = T.gunk.secs; what.clean = 0; } }
    for (const o of G.pods) if (o.plant === 'beam' && !o.open && Math.hypot(o.x - x, o.y - y) < T.beam.stone + more) drop(o); } // something flies or is pushed into one
  function step(dt) { // everything on one layer
    G.smoke = G.smoke.filter(s => { s.r = Math.min(s.most, s.r + dt * T.smoke.grows); return (s.t -= dt) > 0; });
    if (G.pods.length || G.moss.cells.size) for (const b of walkers()) { const p = posOf(b); touch(p.x, p.y); if (b.p || b.go) strike(p.x, p.y, T.beam.reach - T.beam.stone); }
    for (const o of G.pods) if (o.plant === 'mantrap') stepTrap(o, dt); else if (o.plant === 'gunksprayer') stepSprayer(o, dt); else if (o.fuse !== undefined && !o.gone && (o.fuse -= dt) <= 0) { burst(o); if (G.state !== 'play') return; } else if (o.rest > 0) o.rest -= dt;
    if (G.pods.some(o => o.gone)) G.pods = G.pods.filter(o => !o.gone); stepMoss(dt); stepReeds(dt);
  }
  function scorch(x, y, r) { strike(x, y, r - T.beam.stone); for (const p of G.pods) if (p.plant === 'chemshroom' && p.fuse === undefined && Math.hypot(p.x - x, p.y - y) < r) p.fuse = T.chemshroom.chain; } // fire near by sets them off

  // ---- Wallcreeper: it has hold of a player. Each lash pulls harder; only running gets you loose ----
  const face = (p, c) => ({ x: Math.max(c.x, Math.min(c.x + 1, p.x)), y: Math.max(c.y, Math.min(c.y + 1, p.y)) }), off = (p, c) => { const f = face(p, c); return Math.hypot(f.x - p.x, f.y - p.y); };
  function clutch(dt, sprinting) { // for the player whose turn it is
    const C = T.creeper, p = G.p; if (G.vineCd > 0) G.vineCd -= dt; if (!G.vines.cells.size) { G.vineN = 0; return; }
    if (!G.vineN) {
      if (G.vineCd > 0) return; const [x, y] = [Math.floor(p.x), Math.floor(p.y)]; let c = null; for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) { const n = G.vines.cells.get(key(i, j)); if (n && off(p, n) < T.playerRadius + C.grabs && (!c || off(p, n) < off(p, c))) c = n; }
      if (c) { Object.assign(G, { vineN: 1, vineT: 0, vineRun: 0, vineX: c.x, vineY: c.y }); emit('lash', .2); think('vineGrip'); } return;
    }
    const c = G.vines.cells.get(key(G.vineX, G.vineY)), d = c && off(p, c); if (sprinting) G.vineRun += dt;
    if (!c || d > C.lets || G.vineRun >= C.breakSecs) { G.vineN = 0; G.vineCd = C.restSecs; emit('unwebbed'); think('tornFree'); return; }
    if ((G.vineT += dt) >= C.everySecs && G.vineN < C.pulls.length) { G.vineT = 0; G.vineN++; emit('lash', .1 * G.vineN); if (G.vineN === C.pulls.length) think('vineTight'); }
    const f = face(p, c), v = C.pulls[G.vineN - 1] * T.playerSpeed * dt; if (d > T.playerRadius + .06) move(p, (f.x - p.x) / d * v, (f.y - p.y) / d * v, T.playerRadius);
  }
  // It all grows whether you are there or not. L: a layer
  function grow(L, dt, open) { if (L.moss.patches.length) stepRot(L.moss, dt, { R: T.moss, rng, flares: [], bled: new Set(), open }); return L.vines.patches.length ? stepRot(L.vines, dt, { R: T.creeper, rng, flares: L.flares, bled: new Set(), open: creeperOpen(L.map) }) : []; }
  return { step, touch, strike, scorch, clutch, grow, smokeAt };
}
// Where a level's plants start. seeds: [[x, y]] of each
export function sow(map, { pods, moss, creeper }, mossFloor) {
  const m = newMoss(), v = newRot(); for (const [x, y] of moss) plant(m, x, y, mossFloor); for (const [x, y] of creeper) plant(v, x, y, creeperOpen(map)); return { pods, moss: m, vines: v };
}
