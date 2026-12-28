// The minds of the crystal caves: the Shardshedder, the Crystalline Likeness and the Sapphire Likeness. Like hunters.js: no drawing,
// sound or DOM. Each moves its monster for one step and returns true while it is after somebody. `q` is what sim.js lends them.
// `hid`: it is there, and nobody can see it, except in Mirror Rock. `rear` (0 to 1): how far it is into its warning.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createMimics(q) {
  const { G, T, rng, emit, dist, hasLOS, walkTowards, fieldAt, playerField, prowl, pace, sight, as, blockedAt, emitNoise, me, gems, tile, floors } = q;
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const faces = (P, c, D) => dist(P.p, c) < D.gazeRange && Math.abs(wrap(heading(P.p, c) - P.face)) < D.gazeDeg * Math.PI / 180 && hasLOS(P.p.x, P.p.y, c.x, c.y); // light or not: it is in front of you, and nothing stands between
  const watched = (c, here) => c.lit && !c.dim || here.some(P => faces(P, c, c.def));

  // ---- the Shardshedder: it has never noticed you. Where it has been there is glass ----
  function shed(c, dt) {
    const D = c.def; c.harmless = true; prowl(c, D.speed * pace() * dt, dt); if ((c.shedT = (c.shedT ?? D.shedSecs * rng()) - dt) > 0) return false;
    if (c.shedAt && dist(c, c.shedAt) < .6) return false; c.shedT = D.shedSecs; if (gems().shed(c.x, c.y)) c.shedAt = { x: c.x, y: c.y }; return false;
  }

  // ---- the Crystalline Likeness: a statue, as long as somebody looks at it or a light is on it ----
  function pose(c, dt, { here, path }) {
    const D = c.def, P = me(), d = dist(c, P.p); c.harmless = true; c.blow = false; c.rear ??= 0; c.intent = false; c.hid ??= false;
    if (watched(c, here)) { c.hid = false; if (c.rear > 0) { c.rear = 0; c.cool = D.clawRestSecs; } return false; }
    if (!(path < sight(c, P)) && !(c.rear > 0)) { c.after = Math.max(0, (c.after || 0) - dt); if (!c.after) { c.hid = false; return false; } } else c.after = D.searchSecs;
    if (c.rear > 0 || d < D.touchRange + .35 && !(c.full > 0) && !(c.cool > 0) && hasLOS(c.x, c.y, P.p.x, P.p.y)) { // right behind you. Now you can hear it
      if (!c.rear) emit('voice', { c, alert: true }); c.intent = true; c.hid = false; c.ang = heading(c, P.p); if (d > D.touchRange * .7) walkTowards(c, P.p.x, P.p.y, playerField(), D.rageSpeed * pace() * dt);
      c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1) { c.rear = 0; c.cool = D.clawRestSecs; c.harmless = false; c.blow = true; } return true;
    }
    c.hid = true; if (d > D.touchRange) walkTowards(c, P.p.x, P.p.y, playerField(), D.speed * pace() * dt); return true;
  }

  // ---- the Sapphire Likeness: it stands where you can just see it, and is gone when you look. Whatever it is about to do, it can be heard first.
  // Turn to the sound and look at it, and it does not dare. What it may do in which room is in the level (`tricks`), and nothing it does lasts ----
  const free = (x, y, here, least) => !blockedAt(x, y, .3) && !floors[tile(x, y)]?.deep && here.every(P => Math.hypot(P.p.x - x, P.p.y - y) > least);
  function beside(at, here) { for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = at.x + a, y = at.y + b; if (free(x, y, here, 1.6)) return { x, y }; } return null; }
  function post(c, here, near, far, P = me()) { // a place to stand and look at you
    const f = playerField(); for (let i = 0; i < 60; i++) { const a = rng() * Math.PI * 2, d = near + rng() * (far - near), x = Math.floor(P.p.x + Math.cos(a) * d) + .5, y = Math.floor(P.p.y + Math.sin(a) * d) + .5; if (free(x, y, here, near * .8) && fieldAt(f, x, y) < Infinity && hasLOS(x, y, P.p.x, P.p.y) && !here.some(o => faces(o, { x, y }, { ...c.def, gazeDeg: 30 }))) return { x, y }; } return null;
  }
  function plan(c, here) { // the tricks of the room somebody is in, and never the same one twice running if it knows another
    const P = me(), inside = r => !r || P.p.x >= r[0] && P.p.y >= r[1] && P.p.x < r[0] + r[2] && P.p.y < r[1] + r[3], all = (G.L.tricks || []).filter(k => inside(k.room) && can(k, P)), ways = all.length > 1 ? all.filter(k => k !== c.last) : all; if (!ways.length) return null;
    const k = ways[Math.floor(rng() * ways.length)], target = k.at && { x: k.at[0] + .5, y: k.at[1] + .5 }, spot = k.do === 'strike' ? post(c, here, 4, 7) : target ? beside(target, here) : post(c, here, 3.5, 7); return spot && { k, target, spot };
  }
  const wireAt = ([x, y]) => G.wires.find(w => w.opens?.some(o => o[0] === x && o[1] === y)), chimeAt = at => G.gems.chimes.find(o => o.x === at[0] + .5 && o.y === at[1] + .5), turnerAt = at => G.gems.turners.find(o => o.x === at[0] + .5 && o.y === at[1] + .5);
  const can = (k, P) => ({ gate: () => wireAt(k.gate)?.up && !(wireAt(k.gate).jam > 0), turn: () => !!turnerAt(k.at), chime: () => !(chimeAt(k.at)?.t > 0), dark: () => P.torchOn && P.battery > 0 })[k.do]?.() ?? true;
  function carryOut(c, { k }) {
    const P = me(), D = c.def; if (k.do === 'gate') wireAt(k.gate).jam = D.shutSecs; else if (k.do === 'turn') gems().work(turnerAt(k.at)); else if (k.do === 'chime') gems().work(chimeAt(k.at));
    else if (k.do === 'dark') { P.torchOn = false; as(P.i, () => emit('torch', false)); }
    else if (k.do === 'stone') { let x = P.p.x, y = P.p.y; for (let i = 0; i < 12; i++) { const a = rng() * Math.PI * 2, i2 = P.p.x + Math.cos(a) * 1.8, j2 = P.p.y + Math.sin(a) * 1.8; if (!blockedAt(i2, j2, .2)) { x = i2; y = j2; break; } } emitNoise(x, y, D.stoneNoise); emit('stoneFalls', { x, y }); gems().struck(x, y); }
  }
  function haunt(c, dt, { here }) {
    const D = c.def, P = me(), seen = watched(c, here), d = dist(c, P.p); c.harmless = true; c.blow = false; c.intent = false; c.restT = (c.restT ?? D.trickSecs * .7) - dt; const A = c.act;
    if (A) { // it has been heard. Now it has to go through with it, unless you look
      if (seen) { c.act = null; c.rear = 0; c.restT = D.trickSecs * .6; c.seenT = 0; emit('caughtOut', { x: c.x, y: c.y }); return false; }
      A.t -= dt; c.hid = false; c.ang = heading(c, A.target || P.p);
      if (A.k.do === 'strike') { c.intent = true; c.hid = A.t > D.warnSecs * .45 && d > D.touchRange + .5; if (d > D.touchRange * .8) walkTowards(c, P.p.x, P.p.y, playerField(), D.rageSpeed * pace() * dt); c.rear = d < 2.2 ? Math.min(1, Math.max(.05, 1 - A.t / D.warnSecs)) : 0; if (A.t > 0) return true; if (d > D.touchRange + .1 && A.t > -D.warnSecs) return true; c.rear = 0; c.act = null; c.restT = D.trickSecs; c.seenT = D.showSecs; if (d < D.touchRange + .1) { c.harmless = false; c.blow = true; } return true; }
      if (A.t <= 0) { c.act = null; c.restT = D.trickSecs; c.seenT = 0; if (can(A.k, P)) carryOut(c, A); } return false;
    }
    if (c.hid === undefined) c.hid = true;
    if (c.restT <= 0 && !seen) { const go = plan(c, here); c.restT = go ? 0 : 1.5; if (go) { c.act = { ...go, t: D.warnSecs }; c.last = go.k; c.x = go.spot.x; c.y = go.spot.y; c.hid = false; emit('trick', { x: c.x, y: c.y, k: go.k.do }); return false; } }
    if (c.hid) { if ((c.postT = (c.postT ?? 1) - dt) <= 0) { c.postT = 1; const at = c.restT > 2.5 && post(c, here, D.standOff, D.standOff + 4); if (at) { c.x = at.x; c.y = at.y; c.hid = false; c.seenT = 0; c.stoodT = 0; } } return false; }
    c.ang = heading(c, P.p); c.stoodT = (c.stoodT || 0) + dt; if (seen) c.seenT = (c.seenT || 0) + dt; if (!(c.lit && !c.dim) && (c.seenT > D.showSecs || c.stoodT > D.showSecs * 4 || d < D.standOff * .6)) { c.hid = true; c.postT = D.showSecs * 2; } return false; // a light holds it where it is
  }
  return { minds: [['shedsGlass', shed], ['stillWhenSeen', pose], ['haunts', haunt]] };
}
