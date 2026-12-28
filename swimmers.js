// The minds of the flooded caves: the Mongilesis, the Aligrat, the Pearlsiren, the Snow-wight and the Undine. Like hunters.js: no drawing,
// sound or DOM. Each moves its monster for one step and returns true while it is after somebody. `q` is what sim.js lends them.
// `cross` is for the three that follow you between the floor and the water below: it runs while nobody is on their side.
// `hid`: it is there, and nobody can see it. `rear` (0 to 1): how far it is into its warning. `form` (0 to 1): how much of an Undine there is.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CROSS = ['followsThrough', 'sings', 'formsFromWater'];
export const crosses = c => CROSS.some(k => c.def.traits.includes(k));

export function createSwimmers(q) {
  const { G, T, rng, emit, dist, move, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, pace, sight, hears, deepAt, solid, blockedAt, unstick, toLayer, me } = q;
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), under = () => me().layer === 'under';
  function loudly(c, loud) { const r = loud * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); if (loud >= T.ringMinLoud) G.rings.push({ x: c.x, y: c.y, r, loud, t: 0 }); }
  const nearest = (c, list) => list.reduce((a, b) => (dist(b.p, c) < dist(a.p, c) ? b : a));
  function goal(c, x, y) { if (!c.goal || Math.hypot(c.goal.x - x, c.goal.y - y) > .6) c.goal = { x, y, f: flowField(x, y) }; return c.goal; }

  // ---- the Mongilesis: a coward that keeps to the edge of your light, until somebody bleeds ----
  function pack(c, dt, { here }) {
    const D = c.def, step = v => v * pace() * dt, bled = here.filter(P => P.hp < T.healthMax), kin = G.creatures.filter(o => o.def === D && !o.dead); c.intent = false;
    const prey = bled.length && nearest(c, bled), path = prey ? q.as(prey.i, () => fieldAt(playerField(), c.x, c.y)) : Infinity;
    if (prey && path < D.smellRange) { // all of them at once, from both sides, and they do not start before they are close enough together
      if (!c.hunt) { c.hunt = true; c.stalkT = 0; emit('voice', { c, alert: true }); } c.harmless = false; c.away = c.goal = null; c.stalkT += dt;
      const ready = c.stalkT > D.windSecs * 3 || kin.every(o => dist(o, prey.p) < D.flankTiles), i = kin.indexOf(c), a = prey.face + Math.PI + (kin.length > 1 ? (i / (kin.length - 1) - .5) * 2.2 : 0);
      if (!ready && path < D.flankTiles - 1) { const x = prey.p.x + Math.cos(a) * D.standOff, y = prey.p.y + Math.sin(a) * D.standOff; if (solid(x, y) || dist(c, { x, y }) < .4) { c.ang = heading(c, prey.p); return true; } const g = goal(c, x, y); walkTowards(c, x, y, g.f, step(D.creepSpeed)); return true; }
      q.as(prey.i, () => walkTowards(c, prey.p.x, prey.p.y, playerField(), step(ready ? D.rageSpeed : D.creepSpeed))); return true;
    }
    if (c.hunt) { c.hunt = false; c.search = null; } c.harmless = true;
    const by = nearest(c, here), scared = c.lit && !c.dim || dist(by.p, c) < D.standOff && hasLOS(c.x, c.y, by.p.x, by.p.y); if (scared) c.fleeT = D.fleeSecs; c.fleeT = Math.max(0, (c.fleeT || 0) - dt);
    if (c.fleeT > 0) {
      if (!c.away || dist(c, c.away) < .4) { if (scared && !c.away) emit('voice', { c }); c.away = haven(c, here); } c.goal = null;
      if (c.away && !walkTowards(c, c.away.x, c.away.y, c.away.f, step(D.fleeSpeed))) c.away = null; return false;
    }
    c.away = null; const noise = hears(c); if (noise) { c.heardAt = noise.e.at; c.goal = { x: noise.e.x, y: noise.e.y, f: flowField(noise.e.x, noise.e.y) }; c.lookT = D.searchSecs; }
    if (c.goal) { if (dist(c, c.goal) < D.standOff * .8 || !walkTowards(c, c.goal.x, c.goal.y, c.goal.f, step(D.speed * D.strollMult))) { c.ang = heading(c, c.goal); if ((c.lookT -= dt) <= 0) c.goal = null; } return false; } // it comes to look, slowly, and stops short
    prowl(c, step(D.speed), dt); return false;
  }
  function haven(c, here) { // away from everybody, and not past them
    const f = flowField(c.x, c.y), W = G.map[0].length; let best = null, most = -Infinity;
    for (let i = 0; i < 60; i++) { const n = Math.floor(rng() * f.length), v = f[n], x = n % W + .5, y = Math.floor(n / W) + .5; if (v < c.def.fleeTiles[0] || v > c.def.fleeTiles[1] * 1.6 || blockedAt(x, y, .3)) continue; const s = Math.min(...here.map(P => Math.hypot(P.p.x - x, P.p.y - y))) - .3 * v; if (s > most) { most = s; best = { x, y }; } }
    return best && { ...best, f: flowField(best.x, best.y) };
  }

  // ---- the Aligrat: a great wet dog on land. In the water it is what it is ----
  function tag(c, dt, { here, path }) {
    const D = c.def, P = me(), knows = path < sight(c, P) || c.tail > 0 && path < Infinity, swim = under(); c.harmless = !swim; c.intent = false; if (path < sight(c, P)) c.tail = D.huntSecs; else c.tail = Math.max(0, (c.tail || 0) - dt);
    const noise = hears(c); if (noise && !knows) { c.heardAt = noise.e.at; goal(c, noise.e.x, noise.e.y); }
    if (!knows) { const g = c.goal; if (g && dist(c, g) > .7 && walkTowards(c, g.x, g.y, g.f, D.speed * pace() * dt)) return false; c.goal = null; prowl(c, D.speed * pace() * dt, dt); return false; }
    c.goal = null; if (swim) { walkTowards(c, P.p.x, P.p.y, playerField(), D.rageSpeed * pace() * dt); return true; }
    if (path > D.standOff + (c.follow ? 0 : 1)) { c.follow = true; walkTowards(c, P.p.x, P.p.y, playerField(), D.speed * pace() * dt); } else { c.follow = false; c.ang = heading(c, P.p); if (path < D.standOff * .6) move(c, -Math.cos(c.ang) * D.speed * D.backMult * pace() * dt, -Math.sin(c.ang) * D.speed * D.backMult * pace() * dt, .28); } // room to turn round
    return false;
  }

  // ---- the Pearlsiren: she never leaves the water. Her song brings whatever listens, and you will not see it come ----
  function wade(c, x, y, v) { // only ever through deep water
    const a = Math.atan2(y - c.y, x - c.x), d = Math.hypot(x - c.x, y - c.y), s = Math.min(v, d), was = [c.x, c.y]; if (d < .05) return false; c.ang = a;
    for (const [ax, ay] of [[Math.cos(a) * s, 0], [0, Math.sin(a) * s]]) { const px = c.x, py = c.y; move(c, ax, ay, .28); if (![[-.3, 0], [.3, 0], [0, -.3], [0, .3]].every(([i, j]) => deepAt(c.x + i, c.y + j) && !q.tideAt(c.x + i, c.y + j))) { c.x = px; c.y = py; } } return Math.hypot(c.x - was[0], c.y - was[1]) > s * .2;
  }
  function lure(c, dt, { here, path }) {
    const D = c.def, held = c.lit && !c.dim; c.den ??= [c.x, c.y]; c.harmless = held; c.intent = true; if (c.surfT > 0) c.surfT -= dt; if (held) { c.sings = 0; return false; }
    if (under()) { c.sings = 0; const P = me(); if (path < D.smellRange) { walkTowards(c, P.p.x, P.p.y, playerField(), D.rageSpeed * pace() * dt); return true; } prowl(c, D.speed * pace() * dt, dt); return false; }
    const P = nearest(c, here), d = dist(P.p, c), close = d < D.voiceRange * 1.4; if (close) wade(c, P.p.x, P.p.y, D.speed * pace() * dt); else if (!c.drift || !wade(c, ...c.drift, D.speed * D.prowlMult * pace() * dt)) c.drift = [c.home[0] + (rng() - .5) * 6, c.home[1] + (rng() - .5) * 6];
    if (close) { if ((c.songT = (c.songT || 0) - dt) <= 0) { c.songT = D.callEverySecs; loudly(c, D.songNoise); emit('song', { c }); } c.sings = 1; } else c.sings = 0; return close;
  }
  function hide(c, here) { // under her song nobody sees the others, until it is nearly too late
    const by = G.creatures.some(s => s !== c && s.sings && dist(s, c) < s.def.range); if (!by || c.def.traits.includes('sings') || c.def.cloud) return false;
    return !(c.rear > 0 || c.wind > 0 || c.charge || c.rush || c.leap || here.some(P => dist(P.p, c) < 1 + (c.go ? (c.rage > 0 ? c.def.rageSpeed : c.def.speed) * T.songShowSecs : 0)));
  }

  // ---- the Snow-wight: you feel her before you see her. A light holds her, for as long as it is on her ----
  function chillNear(c, dt, { here, path }) {
    const D = c.def, held = c.lit && !c.dim, P = me(), d = dist(c, P.p); c.rear ??= 0; c.blow = false; c.intent = c.rear > 0; c.rooms ??= [];
    for (const o of here) { const shares = dist(o.p, c) < D.range && hasLOS(c.x, c.y, o.p.x, o.p.y); c.rooms[o.i] = shares ? (c.rooms[o.i] || 0) + dt : 0; if (c.rooms[o.i] > D.chillSecs) o.haunt = G.now; }
    c.harmless = true; c.hid = !held && !(c.rear > 0) && !(c.stun > 0); if (held) return false;
    if (c.rear > 0 || d < D.touchRange + .5 && !(c.full > 0) && !(c.cool > 0) && hasLOS(c.x, c.y, P.p.x, P.p.y)) { // she shows herself, and only then does she strike
      if (!c.rear) emit('voice', { c, alert: true }); c.ang = heading(c, P.p); if (d > D.touchRange * .6) walkTowards(c, P.p.x, P.p.y, playerField(), D.speed * pace() * dt); c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1) { c.rear = 0; c.cool = D.clawRestSecs; c.harmless = false; c.blow = true; } return true;
    }
    if (path < sight(c, P) || c.rooms[P.i] > 0) { walkTowards(c, P.p.x, P.p.y, playerField(), D.speed * pace() * dt); return true; } prowl(c, D.speed * pace() * dt, dt); return false;
  }

  // ---- the Undine: water that has made up its mind. It has to gather itself again on each side of the surface ----
  function swirl(c, dt, { path }) {
    const D = c.def, P = me(); c.form = Math.min(1, (c.form ?? 0) + dt / D.formSecs); c.harmless = c.form < 1; c.intent = true; c.stranded = false; if (c.harmless || c.busy > 0) { c.ang += dt * 3 * (1 - c.form); return false; }
    if (path > sight(c, P) * 3) { prowl(c, D.speed * pace() * dt, dt); return false; } if (!c.near) loudly(c, D.snarlNoise); walkTowards(c, P.p.x, P.p.y, playerField(), (under() ? D.rageSpeed : D.speed) * pace() * dt); return true;
  }

  // ---- from the floor to the water below, and back. `there`: the players, who are all on the other side ----
  function cross(c, dt, there) {
    const D = c.def, tr = D.traits, down = !under(), P = nearest(c, there), from = G.layers[down ? 'surf' : 'under'], to = G.layers[down ? 'under' : 'surf'], open = (x, y) => { const ch = to.map[Math.floor(y)]?.[Math.floor(x)]; return ch !== undefined && !q.tileSolid(ch); };
    const go = (x, y) => { toLayer(c, from, to); c.x = x; c.y = y; c.home = [x, y]; c.goal = c.mouth = null; c.hid = false; emit('fellIn', { x, y, out: !down }); };
    c.lit = c.go = c.near = false; if (c.stun > 0) { c.stun -= dt; return; }
    if (tr.includes('formsFromWater')) { // it falls apart, and is gone from here
      c.harmless = true; c.form = (c.form ?? 1) - dt / D.gulpSecs; if (c.form > 0) return; let best = null, bv = Infinity; to.map.forEach((r, y) => r.forEach((_, x) => { const v = Math.hypot(x + .5 - c.x, y + .5 - c.y) + (Math.hypot(x + .5 - P.p.x, y + .5 - P.p.y) < D.standOff ? 50 : 0); if (v < bv && open(x, y) && q.roomy(to, x, y)) { bv = v; best = [x + .5, y + .5]; } })); c.form = 0; if (best) go(...best); return;
    }
    if (tr.includes('sings')) { c.sings = 0; c.surfT = (c.surfT > 0 ? c.surfT : D.gulpSecs) - dt; if (c.surfT > 0) return; const [x, y] = [Math.floor(c.x), Math.floor(c.y)]; if (down ? open(x, y) : q.deepIn(to, x, y)) go(x + .5, y + .5); else if (!c.mouth) { const f = flowField(c.x, c.y); c.mouth = mouth(f, (i, j) => q.deepIn(to, i, j), P); } if (c.mouth) walkTowards(c, c.mouth.x, c.mouth.y, c.mouth.f, D.speed * pace() * dt); c.surfT = Math.max(c.surfT, .01); return; }
    if (!(c.tail > 0) && dist(c, P.p) > D.range) { prowl(c, D.speed * pace() * dt, dt); return; } if (c.tail > 0) c.tail -= dt * .5; // the Aligrat goes in where there is water, and out where there is a way up
    if (!c.mouth) { const f = flowField(c.x, c.y); c.mouth = mouth(f, (i, j) => (down ? q.deepIn(from, i, j) && open(i, j) : from.map[j][i] === 'x' && open(i, j)), P); if (!c.mouth) { prowl(c, D.speed * pace() * dt, dt); return; } }
    const m = c.mouth; if (dist(c, m) < .45) go(m.x, m.y); else if (!walkTowards(c, m.x, m.y, m.f, D.speed * pace() * dt)) c.mouth = null;
  }
  function mouth(f, is, P) { // the way through nearest to it, and rather nearer to you
    const W = G.map[0].length; let best = null, bv = Infinity; f.forEach((v, n) => { if (v < 0) return; const x = n % W, y = Math.floor(n / W); if (!is(x, y)) return; const s = v + .5 * Math.hypot(P.p.x - x, P.p.y - y); if (s < bv) { bv = s; best = { x: x + .5, y: y + .5 }; } }); return best && { ...best, f: flowField(best.x, best.y) };
  }
  return { minds: [['huntsInPack', pack], ['followsThrough', tag], ['sings', lure], ['unseen', chillNear], ['formsFromWater', swirl]], cross, hide };
}
