// The minds of the Flenser, the Giant Bat, the Brightseeker and the Mine-a-taur. Like hunters.js: no drawing, sound or DOM.
// Each moves its monster for one step and returns true while it is after somebody. `q` is what sim.js lends them (see the call there).
// `rear` (0 to 1) is how far one is into its warning: the picture shows it. `caught`: the players its blow lands on this step, wherever they stand.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createBeasts(q) {
  const { G, T, rng, emit, dist, wrap, move, hasLOS, walkTowards, flowField, playerField, prowl, stagger, wound, lights, sight, shinesOn, pace, eyes, hears, strikeWall, moveObject, mapChanged, untouchable, solid, pitAt, smashField, smash, fieldAt, breakable } = q;
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), seen = (c, o, range) => dist(c, o) < range * eyes() && hasLOS(c.x, c.y, o.x, o.y);
  function loudly(c, loud) { const r = loud * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); if (loud >= T.ringMinLoud) G.rings.push({ x: c.x, y: c.y, r, loud, t: 0 }); }
  const turn = (c, to, most) => { const off = wrap(to - c.ang); c.ang = wrap(c.ang + clamp(off, -most, most)); return Math.abs(off); };

  // ---- the Flenser: no eyes, no ears to speak of. It feels light on its skin and hears a sound, and it swings at whatever is there ----
  function flail(c, dt, { by, here }) {
    const D = c.def, step = v => v * pace() * dt; c.caught = null; c.rest = Math.max(0, (c.rest || 0) - dt); c.fury = Math.max(0, (c.fury || 0) - dt); c.rear ??= 0; c.want ??= c.ang;
    const burnt = c.lit && !c.dim, noise = hears(c), felt = [...here.map(P => P.p), ...G.creatures.filter(o => o !== c && !untouchable(o) && !o.within)].find(o => dist(o, c) < D.feelTiles);
    if (burnt) { // the side the light comes from, more or less
      if (!c.burnt) { c.miss = (rng() - .5) * D.missDeg * Math.PI / 180; if (!c.fury) emit('voice', { c, alert: true }); } const from = by?.p || lights().filter(f => shinesOn(f, c)).sort((a, b) => dist(a, c) - dist(b, c))[0]; if (from) c.want = heading(c, from) + c.miss; c.fury = Math.max(c.fury, D.furySecs); c.goal = null;
    } else if (noise) { c.heardAt = noise.e.at; const { x, y } = noise.e; if (dist(c, noise.e) < D.clawReach) { c.want = heading(c, noise.e); c.fury = Math.max(c.fury, D.furySecs); } else if (!c.fury) c.goal = { x, y, f: flowField(x, y) }; }
    c.burnt = burnt; if (felt) { c.want = heading(c, felt); c.fury = Math.max(c.fury, D.furySecs / 2); }
    if (c.rear > 0) { // it has reared up: from here it goes through with it
      turn(c, c.want, step(D.turnSpeed)); c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1) { c.rear = 0; c.rest = D.clawRestSecs; swipe(c, here); }
    } else if (c.fury > 0) {
      c.search = c.stroll = null; turn(c, c.want, step(D.turnSpeed)); if (!c.rest) { c.rear = .01; emit('voice', { c, alert: true }); } else if (burnt) move(c, Math.cos(c.ang) * step(D.speed), Math.sin(c.ang) * step(D.speed), .3);
    } else if (c.goal) { const g = c.goal; if (dist(c, g) < .7 || !walkTowards(c, g.x, g.y, g.f, step(D.speed))) { c.goal = null; c.want = c.ang; c.fury = D.furySecs; } } else { prowl(c, step(D.speed), dt); c.want = c.ang; }
    c.intent = c.rear > 0; c.harmless = !c.caught; return c.fury > 0 || !!c.goal;
  }
  function swipe(c, here) { // half a circle in front of it. It does not matter what is in it
    const D = c.def, half = D.clawDeg * Math.PI / 360, inArc = (o, more = 0) => dist(o, c) < D.clawReach + more && (dist(o, c) < .3 || Math.abs(wrap(heading(c, o) - c.ang)) < half); loudly(c, D.clawNoise); emit('swipe', { c });
    c.caught = here.filter(P => inArc(P.p) && hasLOS(c.x, c.y, P.p.x, P.p.y));
    for (const o of [...G.creatures]) if (o !== c && !untouchable(o) && !o.within && inArc(o) && hasLOS(c.x, c.y, o.x, o.y)) wound(o, c);
    for (const w of G.walls) { const k = w.hits > 0 && w.tiles.find(k => inArc({ x: k.x + .5, y: k.y + .5 }, .4)); if (k) strikeWall(k.x + .5, k.y + .5, D.clawForce); }
    for (const [k, v] of G.vines.cells) if (inArc({ x: v.x + .5, y: v.y + .5 }, .4)) { G.vines.cells.delete(k); G.vines.v++; }
    for (const o of G.objects) if (!o.def.crush && !o.def.rides && inArc(o, .4)) { // crates and logs go flying, along whichever side they were hit on
      const x = o.x - c.x, y = o.y - c.y, alongX = Math.abs(x) > Math.abs(y); let gone = 0; for (; gone < D.clawPush; gone += .1) { o.acc = 0; if (!moveObject(o, alongX ? Math.sign(x) * .1 : 0, alongX ? 0 : Math.sign(y) * .1)) break; } if (gone) { mapChanged(); emit('scrape', o.def); }
    }
  }

  // ---- the Giant Bat: after Mothrits, unless there is something bigger to eat. Now and then it calls, and listens for what comes back ----
  function hawk(c, dt, { here }) {
    const D = c.def, v = D.speed * pace() * dt, near = here.some(P => seen(c, P.p, D.findRange)), noise = hears(c), spotted = here.filter(P => dist(c, P.p) < sight(c, P) && hasLOS(c.x, c.y, P.p.x, P.p.y)).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0];
    const know = (o, you) => { if (you && !c.mark?.you) emit('voice', { c, alert: true }); c.mark = { x: o.x, y: o.y, you, t: D.searchSecs, f: flowField(o.x, o.y) }; };
    if (noise) { c.heardAt = noise.e.at; const you = !noise.e.from && here.some(P => dist(P.p, noise.e) < 1.5); if (you || !c.mark?.you) know(noise.e, you); } if (spotted && !(c.mark?.you && dist(c.mark, spotted.p) < .3)) know(spotted.p, true);
    c.ph = (c.ph ?? rng() * 9) + dt; sing(c, dt, here, know); if (c.mark && ((c.mark.t -= dt) <= 0 || dist(c, c.mark) < .35)) c.mark = null; if ((c.flapT = (c.flapT || 0) - dt) <= 0) { c.flapT = D.flapSecs; if (dist(c, q.me().p) < D.voiceRange) emit('voice', { c }); }
    const moths = G.creatures.filter(o => o.def.traits.includes('bounces') && !o.dead && dist(o, c) < D.mothTiles && hasLOS(c.x, c.y, o.x, o.y)).sort((a, b) => (b.hp ?? b.def.health) - (a.hp ?? a.def.health) || dist(a, c) - dist(b, c)), moth = moths[0]; // the healthiest first, so it never finishes one off while there is a whole one
    const to = c.mark?.you ? c.mark : moth || c.mark;
    if (to) {
      if (to === moth && near && dist(moth, c) < D.crowdMult * 2) c.stroll = null; else if (!walkTowards(c, to.x, to.y, to.f || flowField(to.x, to.y), v)) c.mark = null; // with you in range it only follows
      if (to === moth && !near && !(c.cool > 0) && dist(c, moth) < D.touchRange) { wound(moth, c); c.cool = D.gulpSecs; }
    } else prowl(c, v, dt);
    const w = (Math.sin(c.ph * 4.1) + .7 * Math.sin(c.ph * 9.7)) * D.swaySpeed * dt; move(c, -Math.sin(c.ang) * w, Math.cos(c.ang) * w, .28); return !!c.mark?.you; // it never flies straight
  }
  function sing(c, dt, here, know) { // a call goes straight ahead. If a wall sends it back, nothing is there. If something alive does, the bat knows where that is
    const D = c.def, S = c.song; if (!S) { if (c.mark?.you) c.singT = D.echoSecs; else if ((c.singT = (c.singT ?? D.echoSecs * rng()) - dt) <= 0) { c.singT = D.echoSecs; c.song = { x: c.x, y: c.y, vx: Math.cos(c.ang), vy: Math.sin(c.ang), left: D.echoTiles, ring: 0 }; emit('sing', { c }); } return; }
    for (let go = D.echoSpeed * dt; go > 0; go -= .1) {
      S.x += S.vx * .1; S.y += S.vy * .1; if ((S.ring -= .1) <= 0) { S.ring = 1; G.rings.push({ x: S.x, y: S.y, r: .6, loud: T.ringMinLoud, t: 0 }); }
      const you = here.find(P => dist(P.p, S) < .5), other = you ? null : G.creatures.find(o => o !== c && !o.within && dist(o, S) < .5); if (you || other) { know(you ? you.p : other, !!you); c.song = null; return; } if ((S.left -= .1) <= 0 || !hasLOS(c.x, c.y, S.x, S.y)) { c.song = null; return; }
    }
  }

  // ---- the Brightseeker: any light, from as far as it can see one. In the dark you are nobody ----
  function dazzle(c, dt, { here }) {
    const D = c.def, v = D.speed * pace() * dt; c.rear ??= 0; c.intent = false; if (c.rest > 0) { c.rest -= dt; return false; }
    if (c.charge) {
      const x = c.x, y = c.y, s = D.chargeSpeed * pace() * dt; c.intent = true; move(c, Math.cos(c.ang) * s, Math.sin(c.ang) * s, .3); c.charge.left -= s;
      for (const o of G.creatures) if (o !== c && !untouchable(o) && !o.within && !o.def.heavy && !(o.stun > 0) && dist(o, c) < D.ramRange) { stagger(o, D.ramSecs, c.ang); emit('crash', { c, soft: true }); }
      const hit = Math.hypot(c.x - x, c.y - y) < s * .6; if (hit) { loudly(c, D.crashNoise); emit('crash', { c }); } if (hit || c.charge.left <= 0) { c.charge = null; c.rest = hit ? D.stuckSecs : D.chargeRestSecs / 2; } return true; // into a wall, and the horn is stuck in it
    }
    const all = [...here.filter(P => dist(c, P.p) < sight(c, P) && hasLOS(c.x, c.y, P.p.x, P.p.y)).map(P => ({ x: P.p.x, y: P.p.y, P })), ...lights().filter(f => f.by !== c && seen(c, f, D.lightSight))], best = all.sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (best) c.last = { x: best.x, y: best.y, t: D.searchSecs, f: best.P ? null : c.last?.x === best.x && c.last.y === best.y ? c.last.f : null };
    if (best?.P && dist(best, c) < D.chargeFrom) { // it folds back like a mantis, then goes. Switch off before it does
      if (!c.rear) emit('voice', { c, alert: true }); c.search = c.stroll = null; c.intent = true; const off = turn(c, heading(c, best), D.turnSpeed * 2 * dt); c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1 && off < .15) { c.rear = 0; c.charge = { left: D.chargeTiles }; loudly(c, D.snarlNoise); } return true;
    }
    c.rear = Math.max(0, c.rear - dt * 3); if (!c.last) { prowl(c, v, dt); return false; } const L = c.last; if (!best) L.t -= dt; // the light is gone: it goes to where it was
    if (dist(c, L) > .6 ? !walkTowards(c, L.x, L.y, L.f ||= flowField(L.x, L.y), v) && !best : !best) c.last = null; else if (L.t <= 0) c.last = null; return !!best?.P;
  }
  // ---- the Mine-a-taur: blind, and it always knows where bait is, also when the bait is you. What smells freshest comes first: meat, a crate you leaned on, then you ----
  function track(c, dt, { here }) {
    const D = c.def, v = D.speed * pace() * dt; c.rear ??= 0; c.intent = false; const sway = D.beamSway * Math.sin((c.ph = (c.ph ?? rng() * 9) + dt) * .8); c.beams = [{ x: c.x, y: c.y, r: D.beamRange, half: D.beamDeg * Math.PI / 360, ang: c.ang + (c.charge || c.rear ? 0 : sway) }];
    if (c.rest > 0) { c.rest -= dt; return false; }
    if (c.charge) { // one straight line. A wall stops it hard, a shaft or a crate only stops it
      const x = c.x, y = c.y, s = D.chargeSpeed * pace() * dt, [ux, uy] = [Math.cos(c.ang), Math.sin(c.ang)], load = G.objects.find(o => Math.abs(c.x + ux * .7 - o.x) < o.def.w / 2 + .1 && Math.abs(c.y + uy * .7 - o.y) < o.def.h / 2 + .1), brink = [.5, .9].some(d => pitAt(c.x + ux * d, c.y + uy * d));
      c.intent = true; if ((c.charge.noise -= dt) <= 0) { c.charge.noise = D.chargeNoiseSecs; loudly(c, D.chargeNoise); }
      if (load) { gore(c, load); return true; } if (brink) { c.charge = null; c.rest = D.chargeRestSecs / 2; return false; }
      move(c, ux * s, uy * s, .3); c.charge.left -= s;
      for (const o of G.creatures) if (o !== c && !untouchable(o) && !o.within && !o.def.heavy && !(o.stun > 0) && dist(o, c) < D.ramRange) { stagger(o, D.ramSecs, c.ang); emit('crash', { c, soft: true }); }
      const hit = Math.hypot(c.x - x, c.y - y) < s * .6; if (hit) { strikeWall(c.x + ux * .8, c.y + uy * .8, 99); loudly(c, D.crashNoise); emit('crash', { c }); } if (hit || c.charge.left <= 0) { c.charge = null; c.rest = hit ? D.stuckSecs : D.chargeRestSecs / 2; } return true;
    }
    const near = list => list.sort((a, b) => dist(a.at, c) - dist(b.at, c))[0], to = near(G.remains.filter(r => r.kind === 'bait').map(r => ({ at: r, meat: r }))) || near(G.objects.filter(o => o.gunk > 0).map(o => ({ at: o, load: o }))) || near(G.items.filter(q => q.gunk > 0).map(q => ({ at: q, meat: q }))) || near(here.filter(P => P.gunk).map(P => ({ at: P.p, P })));
    if (!to) { const noise = hears(c); if (noise) { c.heardAt = noise.e.at; const { x, y } = noise.e; c.goal = { x, y, f: flowField(x, y) }; } const g = c.goal; if (!g || dist(c, g) < .8 || !walkTowards(c, g.x, g.y, g.f, v)) { c.goal = null; prowl(c, v, dt); } return !!c.goal; }
    c.goal = c.search = c.stroll = null; const { at } = to, far = dist(at, c), off = Math.abs(wrap(heading(c, at) - c.ang));
    if (to.meat && far < D.feedReach + .4) { to.meat.left = to.meat.gunk = 0; return roar(c); } if (to.load && far < D.ramRange + .7) { gore(c, to.load); return true; }
    if (c.rear > 0 || far > D.chargeFrom && far < D.chargeSense && !(c.cool > 0) && straight(c, at, to.load)) { // it lowers the lantern: from here it goes where you are now
      if (!c.rear) emit('voice', { c, alert: true }); c.intent = true; if (c.rear < .6) turn(c, heading(c, at), D.turnSpeed * 2 * dt); c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1) { c.rear = 0; c.cool = D.chargeRestSecs + 1; if (off < .5) c.charge = { left: D.chargeTiles, noise: 0 }; } return true;
    }
    if (!c.scent || dist(c.scent, at) > .7 || c.scent.of !== (to.P || at)) c.scent = { x: at.x, y: at.y, of: to.P || at, f: around(at, to.load) }; if (!walkTowards(c, at.x, at.y, c.scent.f, v)) prowl(c, v, dt); return !!to.P;
  }
  const around = (at, load) => (load ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [at.x + a * (load.def.w / 2 + .5), at.y + b * (load.def.h / 2 + .5)]).filter(([x, y]) => !solid(x, y)).map(([x, y]) => flowField(x, y))[0] : null) || flowField(at.x, at.y); // to the open side of a crate
  const straight = (c, at, load) => { const d = dist(c, at) - (load ? load.def.w / 2 + .5 : 0), a = heading(c, at); for (let i = .4; i < d; i += .3) for (const s of [-.3, .3]) if (solid(c.x + Math.cos(a) * i - Math.sin(a) * s, c.y + Math.sin(a) * i + Math.cos(a) * s)) return false; return true; };
  function roar(c) { c.charge = null; c.rear = 0; c.rest = T.gunk.goreSecs; loudly(c, c.def.roarNoise); emit('roar', { c }); return false; }
  function gore(c, o) { // it tears at the crate until the smell is gone
    o.gunk = 0; o.clean = T.gunk.cleanSecs; strikeAside(c, o); emit('crash', { c }); roar(c);
  }
  function strikeAside(c, o) { const x = o.x - c.x, y = o.y - c.y, alongX = Math.abs(x) > Math.abs(y); if (o.def.crush || o.def.rides) return; for (let i = 0; i < 8; i++) { o.acc = 0; if (!moveObject(o, alongX ? Math.sign(x) * .1 : 0, alongX ? 0 : Math.sign(y) * .1)) break; } mapChanged(); emit('scrape', o.def); }
  // ---- the Jabberwocky: it listens, works out which way you are going, and goes there first. A door or grate in its way comes down ----
  function outwit(c, dt, { here }) {
    const D = c.def, v = D.speed * pace() * dt; c.rear ??= 0; c.intent = false; if (c.rest > 0) { c.rest -= dt; return !!c.plan; }
    const found = here.filter(P => seen(c, P.p, D.eyeRange)).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0], noise = hears(c);
    if (noise) { // two sounds close together give it your heading
      const e = noise.e, was = c.ear; c.heardAt = e.at; c.ear = { x: e.x, y: e.y, at: G.now };
      if (!found) { let { x, y } = e; const d = was && G.now - was.at < D.trackSecs ? dist(was, e) : 0; if (d > D.trackLeast) for (let a = D.aheadTiles; a > 0; a -= .5) { const px = e.x + (e.x - was.x) / d * a, py = e.y + (e.y - was.y) / d * a; if (!solid(px, py) && hasLOS(e.x, e.y, px, py)) { x = px; y = py; break; } }
        if (!c.plan) emit('voice', { c, alert: true }); c.plan = { x, y }; }
    }
    if (found) { if (!c.plan) emit('voice', { c, alert: true }); if (!c.plan || dist(c.plan, found.p) > .7) c.plan = { x: found.p.x, y: found.p.y }; }
    const to = c.plan; if (!to) { c.rear = 0; prowl(c, v, dt); return false; } c.search = c.stroll = null;
    const f = to.f ||= smashField(to.x, to.y), cx = Math.floor(c.x), cy = Math.floor(c.y), at = fieldAt(f, c.x, c.y), wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [cx + a, cy + b]).find(([x, y]) => breakable(x + .5, y + .5) && fieldAt(f, x + .5, y + .5) < at);
    if (wall) { // it rears up to the door: that is your warning
      const [x, y] = wall; c.intent = true; turn(c, heading(c, { x: x + .5, y: y + .5 }), D.turnSpeed * 2 * dt); if ((c.rear += dt / D.smashSecs) >= 1) { c.rear = 0; smash(x, y, c); c.rest = D.smashRestSecs; to.f = null; } return true;
    }
    c.rear = 0; if (dist(c, to) < .7 || !walkTowards(c, to.x, to.y, f, v)) { c.plan = null; if (!found) { c.rest = D.waitSecs; c.home = [c.x, c.y]; c.homeF = null; } } return true; // got there first: now it stands very still
  }
  // ---- the Razorback: it never bites. It throws needles at where you are, not at where you will be, and waits for something else to finish you ----
  function quill(c, dt, { here }) {
    const D = c.def, v = D.speed * pace() * dt; c.rear ??= 0; c.harmless = true; c.intent = false; c.reload = Math.max(0, (c.reload || 0) - dt);
    const found = here.filter(P => dist(c, P.p) < sight(c, P) && hasLOS(c.x, c.y, P.p.x, P.p.y)).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0], noise = found ? null : hears(c);
    if (c.rear > 0) { // its quills stand up. From here it goes through with it, even if you are gone
      c.intent = true; c.stroll = c.search = null; if (found) c.aim = { x: found.p.x, y: found.p.y }; turn(c, heading(c, c.aim), D.turnSpeed * 3 * dt); c.rear = Math.min(1, c.rear + dt / D.rearSecs); if (c.rear >= 1) { c.rear = 0; c.reload = D.needleEverySecs; volley(c); } return true;
    }
    if (found && !c.reload && dist(found.p, c) < D.needleRange) { c.rear = .01; c.aim = { x: found.p.x, y: found.p.y }; emit('voice', { c, alert: true }); return true; }
    if (noise) c.heardAt = noise.e.at; const to = found?.p || noise?.e; if (to && (!c.goal || dist(c.goal, to) > 1.5)) c.goal = { x: to.x, y: to.y, t: D.searchSecs, f: flowField(to.x, to.y) }; const g = c.goal; if (g && !found) g.t -= dt;
    if (g && g.t > 0 && (!found || dist(c, g) > D.standOff)) { if (dist(c, g) > .8 && walkTowards(c, g.x, g.y, g.f, v)) return true; } // it comes closer, and then it wanders about near you
    if (g) { c.home = [c.x, c.y]; c.homeF = null; c.stroll = null; if (!found) c.search = null; c.goal = found ? { ...g, t: D.searchSecs } : null; c.idle = Math.min(c.idle ?? 0, .5); } prowl(c, v / D.prowlMult * D.strollMult, dt); return !!found;
  }
  function volley(c) { // a cluster, thrown at one spot
    const D = c.def, a = heading(c, c.aim); loudly(c, D.needleNoise); emit('needles', { c, x: c.x, y: c.y });
    for (let i = 0; i < D.needles; i++) { const b = a + (i - (D.needles - 1) / 2) * D.needleDeg * Math.PI / 180; G.blobs.push({ x: c.x, y: c.y, vx: Math.cos(b) * D.needleSpeed, vy: Math.sin(b) * D.needleSpeed, left: D.needleRange * 1.5, dart: 1, ang: b, from: c }); }
  }
  return [['throwsNeedles', quill], ['clawsBlindly', flail], ['huntsMoths', hawk], ['chargesLight', dazzle], ['tracksBait', track], ['thinksAhead', outwit]];
}
