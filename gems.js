// The crystal caves: beam crystals and what their line of light works, crystal thorns, chiming stones, percussionite, crystal logs that roll,
// pillars that fall, magnet crystals and shed glass. No drawing, sound or DOM. Which tile is which is data (gates.json, objects.json,
// hazards.json). Numbers: tunables.json `ray`, `chime`, `percussion`, `roll`, `pillar`, `magnet`, `glass`.
export const DIRS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // the four ways a beam crystal can point
const SIDES = DIRS4, key = (x, y) => y * 1000 + x;

export const ALONE = ['crank', 'turn', 'chime', 'strike']; // devices that need no wire
export const newGems = () => ({ turners: [], chimes: [], thorns: [], glass: [] });
export function findGems(rows, gates, hazards) { // what stands on a map, as text
  const out = newGems(), seen = new Set();
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    const g = gates[c], at = { x: x + .5, y: y + .5 };
    if (g?.use === 'turn') out.turners.push({ ...at, use: 'turn', dir: 0, t: 0 });
    if (g?.use === 'chime') out.chimes.push({ ...at, use: 'chime', t: 0, acc: 0 });
    if (hazards[c]?.kind === 'glass') out.glass.push(at);
    if (g?.opens === 'glare' && !seen.has(key(x, y))) { // thorns that touch are one, and pull in together
      const tiles = [{ x, y }]; seen.add(key(x, y)); for (const q of tiles) for (const [a, b] of SIDES) if (rows[q.y + b]?.[q.x + a] === c && !seen.has(key(q.x + a, q.y + b))) { seen.add(key(q.x + a, q.y + b)); tiles.push({ x: q.x + a, y: q.y + b }); }
      out.thorns.push({ tiles, t: 0 });
    }
  }));
  return out;
}

// The line of light a beam crystal sends out, tile by tile: { pts: [[x, y], ...], end: { x, y } the last tile, hit: the letter of what it stopped at }
export function traceRay({ x, y, dir }, { map, gates, crystalAt, opaque }, most) {
  let [dx, dy] = DIRS4[dir], cx = x, cy = y; const pts = [[x, y]];
  for (let n = 0; n < most; n++) {
    const nx = cx + dx, ny = cy + dy, ch = map[Math.floor(ny)]?.[Math.floor(nx)], g = gates[ch], q = g?.mirror && crystalAt(nx, ny);
    if (q?.cut) { // sliced across: it goes round the corner, if it comes in at the open side
      if (dx ? dx === -q.cut[0] : dy === -q.cut[1]) { [dx, dy] = dx ? [0, q.cut[1]] : [q.cut[0], 0]; pts.push([nx, ny]); cx = nx; cy = ny; continue; }
    }
    if (g?.use === 'receptor' || g?.opens === 'glare') { pts.push([nx - dx * .3, ny - dy * .3]); return { pts, hit: ch, at: { x: nx, y: ny } }; }
    if (ch === undefined || opaque(nx, ny) || g?.use === 'turn') { pts.push([nx - dx * .5, ny - dy * .5]); return { pts, hit: ch, at: { x: nx, y: ny } }; }
    cx = nx; cy = ny;
  }
  pts.push([cx, cy]); return { pts, hit: null, at: { x: cx, y: cy } };
}

// q: what sim.js lends (see the call there)
export function createGems(q) {
  const { G, T, gates, floors, hazards, emit, emitNoise, stir, knock, hurt, think, as, bodies, posOf, hasLOS, inBeam, mapChanged, moveObject, rectBlocked, tileSolid, tile, opaque, crystalAt, lights, shinesOn, tremble, weak } = q;
  const here = () => G.players.filter(P => P.layer === q.layer()), glassRow = Object.values(hazards).find(h => h.kind === 'glass');
  let cache = { at: -1 };
  function rays() { // worked out once for each moment. The view and the rules read the same lines
    if (cache.at !== G.now || cache.map !== G.map) cache = { at: G.now, map: G.map, list: G.gems.turners.map(o => ({ from: o, ...traceRay(o, { map: G.map, gates, crystalAt, opaque }, T.ray.most) })) };
    return cache.list;
  }

  function work(o) { // the hand, or a thrown stone, on one of these
    const loud = n => emitNoise(o.x, o.y, n);
    if (o.use === 'turn') { o.dir = (o.dir + 1) % 4; o.t = .3; cache.at = -1; loud(T.ray.noise); emit('beamTurns', { x: o.x, y: o.y }); }
    else if (o.use === 'chime') { if (!(o.t > 0)) o.acc = 0; o.t = T.chime.secs; }
    else if (o.use === 'strike') { o.t = T.percussion.glowSecs; loud(T.percussion.noise); emit('knockLight', { x: o.x, y: o.y }); }
  }
  function struck(x, y) { for (const o of [...G.gems.chimes, ...G.lamps.filter(o => o.use === 'strike')]) if (Math.hypot(o.x - x, o.y - y) < T.percussion.reach) work(o); } // a stone lands here

  function stepRays(dt) {
    const S = G.gems; for (const o of S.turners) o.t = Math.max(0, o.t - dt); if (!S.turners.length && !S.thorns.length) return; const lit = rays();
    for (const r of lit) if (gates[r.hit]?.use === 'receptor') for (const w of G.wires) for (const o of w.devs) if (o.use === 'receptor' && o.x === r.at.x && o.y === r.at.y) { if (!(o.t > 0)) emit('sealLit', { x: o.x, y: o.y }); o.t = Math.max(o.t, .3); }
    const shining = S.thorns.length ? lights().filter(f => f.strong) : [], shut = S.thorns.length;
    S.thorns = S.thorns.filter(o => {
      const on = lit.some(r => o.tiles.some(k => k.x + .5 === r.at.x && k.y + .5 === r.at.y)) || o.tiles.some(({ x, y }) => { const at = { x: x + .5, y: y + .5 }, torches = here().filter(P => !weak(P) && as(P.i, () => inBeam(at.x, at.y))).length; return torches > 1 || torches > 0 && shining.some(f => shinesOn(f, at)); });
      if (on && !o.t) emit('thornStirs', { x: o.tiles[0].x + .5, y: o.tiles[0].y + .5 }); o.t = Math.max(0, o.t + (on ? dt : -dt)); if (o.t < T.ray.openSecs) return true;
      for (const k of o.tiles) G.map[k.y][k.x] = '.'; mapChanged(); emit('texture'); emit('thornOpens', { x: o.tiles[0].x + .5, y: o.tiles[0].y + .5 }); return false;
    });
    if (S.thorns.length !== shut) cache.at = -1;
  }
  function stepChimes(dt) { // louder and louder, and then nothing
    const C = T.chime; for (const o of G.gems.chimes) {
      if (!(o.t > 0)) continue; o.acc -= dt; if (o.acc <= 0) { o.acc = C.everySecs; const k = 1 - o.t / C.secs, loud = C.noise[0] + (C.noise[1] - C.noise[0]) * k; emitNoise(o.x, o.y, loud); emit('chime', { x: o.x, y: o.y, k }); }
      o.t = Math.max(0, o.t - dt);
    }
  }

  // ---- crystal logs: a tap sets one rolling, away from you, until something stops it ----
  const underMe = (o, x, y) => here().some(P => Math.abs(P.p.x - x) < o.def.w / 2 + T.playerRadius - .02 && Math.abs(P.p.y - y) < o.def.h / 2 + T.playerRadius - .02);
  const fits = (o, x, y) => !rectBlocked(o, x, y) && !underMe(o, x, y);
  function roll(o) { // called for the player who pushed it. It only rolls across, never along
    const p = G.p, along = o.def.w > o.def.h ? 'x' : 'y', across = along === 'x' ? 'y' : 'x', half = (along === 'x' ? o.def.w : o.def.h) / 2; if (Math.abs(p[along] - o[along]) > half + .1) return false;
    if (G.tired || G.stamina < T.roll.cost) { think('tooTired'); return false; } G.stamina -= T.roll.cost; G.shoveT = .25; emit('shove', true);
    o.roll = { across, way: Math.sign(o[across] - p[across]) || 1, v: T.roll.speed, acc: 0, hit: new Set() }; return true;
  }
  function stepRolls(dt) {
    const R = T.roll; for (const o of G.objects) if (o.roll) {
      const r = o.roll, d = r.way * r.v * dt, nx = o.x + (r.across === 'x' ? d : 0), ny = o.y + (r.across === 'y' ? d : 0), at = { x: o.x, y: o.y }; r.v -= R.speed * R.slow * dt; let stop = r.v <= .4, bang = false;
      for (const c of G.creatures) if (!r.hit.has(c) && !c.within && !c.def.floats && Math.abs(c.x - nx) < o.def.w / 2 + .3 && Math.abs(c.y - ny) < o.def.h / 2 + .3) { r.hit.add(c); knock(c, r.across === 'x' ? (r.way > 0 ? 0 : Math.PI) : r.way * Math.PI / 2, R.stun, R.knock); if (c.def.heavy) bang = stop = true; }
      if (!stop && (!fits(o, nx, ny) || !moveObject(o, nx - o.x, ny - o.y, at))) bang = stop = true;
      if (stop) { o.roll = null; mapChanged(); if (bang) { emitNoise(o.x, o.y, R.bang); emit(o.def.wood ? 'woodStops' : 'logStops', at); } } else if ((r.acc -= dt) <= 0) { r.acc = .35; emitNoise(o.x, o.y, R.noise); emit('logRolls', at); }
    }
  }

  // ---- pillars: the last shove tips one over, away from whoever gave it ----
  function topple(w, kind) { // kind: its row in gates.json. `falls`: the floor it leaves
    const P = T.pillar, p = G.p, [k] = w.tiles, x = k.x + .5, y = k.y + .5, [dx, dy] = Math.abs(x - p.x) > Math.abs(y - p.y) ? [Math.sign(x - p.x), 0] : [0, Math.sign(y - p.y) || 1], spots = w.tiles.map(k => ({ x: k.x + .5, y: k.y + .5 }));
    for (let n = 1; n <= P.falls; n++) { const nx = x + dx * n, ny = y + dy * n; if (tileSolid(tile(nx, ny)) || q.objectAt(nx, ny)) break; spots.push({ x: nx, y: ny }); }
    G.crystals = G.crystals.filter(c => !spots.some(s => s.x === c.x && s.y === c.y)); const hit = new Set();
    for (const s of spots) {
      if (G.map[Math.floor(s.y)][Math.floor(s.x)] === '.' && kind.falls) G.map[Math.floor(s.y)][Math.floor(s.x)] = kind.falls; tremble(s.x, s.y);
      for (const b of bodies()) { const at = posOf(b); if (hit.has(b) || b === q.me() || Math.hypot(at.x - s.x, at.y - s.y) > P.reach) continue; hit.add(b); knock(b, Math.atan2(at.y - y, at.x - x), P.stun, P.knock); }
    }
    mapChanged(); emit('texture'); emitNoise(spots.at(-1).x, spots.at(-1).y, P.noise); stir(spots.at(-1), P.noise * T.noiseRange); emit('pillar', { x, y, dx, dy, wood: !!kind.wood });
  }

  // ---- magnets: move one and the other comes to it. Held, it can be pulled off again ----
  const gapOf = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) - a.def.w;
  function feels(a, b) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > T.magnet.range) return false; for (let i = 1; i < d * 4; i++) { const c = tile(a.x + (b.x - a.x) * i / (d * 4), a.y + (b.y - a.y) * i / (d * 4)); if (tileSolid(c) && !gates[c]?.window) return false; } return true; }
  function stepMagnets(dt) {
    const M = T.magnet, all = G.objects.filter(o => o.def.pole); if (all.length < 2) return; const by = o => here().some(P => P.pushing === o || P.grab === o);
    for (const a of all) {
      const held = by(a); if (!held) { a.clung = null; continue; }
      for (const b of all) if (b.def.pole !== a.def.pole && !by(b)) {
        const gap = gapOf(a, b), near = gap < M.touch; if (near) { if (a.clung !== b) { a.clung = b; emitNoise(b.x, b.y, M.clack); emit('clack', { x: b.x, y: b.y }); } continue; }
        if (a.clung === b || !feels(a, b)) continue; b.drawn = G.now; // once they have touched, the hand is the stronger one
        const step = M.speed * dt, dx = a.x - b.x, dy = a.y - b.y, wide = Math.abs(dx) > Math.abs(dy), ways = wide ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        for (const [ux, uy] of ways) { const s = Math.min(step, Math.abs(ux + uy)); if (s < 1e-3) continue; const mx = Math.sign(ux) * s, my = Math.sign(uy) * s; if (fits(b, b.x + mx, b.y + my) && moveObject(b, mx, my, b)) break; }
      }
    }
  }

  // ---- glass on the floor ----
  function shed(x, y) { // a Shardshedder drops some, on plain floor
    const S = G.gems, at = { x: Math.floor(x) + .5, y: Math.floor(y) + .5 }; if (tile(x, y) !== '.' && !floors[tile(x, y)]?.shards || S.glass.some(g => g.x === at.x && g.y === at.y)) return false;
    S.glass.push(at); if (S.glass.length > T.glass.most) S.glass.shift(); emit('sheds', at); return true;
  }
  function stepGlass(dt) {
    const S = G.gems, R = T.glass; for (const P of here()) {
      P.glassT = Math.max(0, P.glassT - dt); const g = S.glass.find(g => Math.abs(g.x - P.p.x) < R.reach && Math.abs(g.y - P.p.y) < R.reach); if (!g || !(Math.hypot(P.vx, P.vy) > .3)) { P.onGlass = null; continue; }
      if (P.sneaking) { if (P.onGlass !== g) { P.onGlass = g; as(P.i, () => { emitNoise(P.p.x, P.p.y, R.sneakNoise); emit('crunch', g); }); } continue; }
      if (P.glassT > 0 || P.graceT > 0) continue;
      S.glass = S.glass.filter(o => o !== g); P.glassT = R.againSecs; P.onGlass = null; const over = as(P.i, () => { emitNoise(g.x, g.y, R.noise); emit('crunch', g); return hurt('env', { x: g.x, y: g.y, h: glassRow }); }); if (over) return;
    }
  }

  function step(dt) { stepRays(dt); stepChimes(dt); stepRolls(dt); stepMagnets(dt); if (G.gems.glass.length) stepGlass(dt); else for (const P of here()) P.glassT = Math.max(0, P.glassT - dt); }
  return { step, work, struck, roll, topple, shed, rays };
}
