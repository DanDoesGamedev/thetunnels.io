// The minds of the Phanthom, the Angler, the Snatcher and the Ghoulcub. Like sim.js: no drawing, sound or DOM.
// Each mind moves its monster for one step and returns true while it is hunting someone. `q` is what sim.js lends them (see the call there).
// They mark a monster `harmless` when touching it does nothing, and `intent` when nothing may distract it (bait, for one).

import { eyesShut } from './forest.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const overhead = c => c.def.traits.includes('hangsFromCeiling'); // out of reach: no shove, stone or crate gets to it
export const untouchable = c => !!c.def.cloud || overhead(c); // smoke, or up on the ceiling: nothing on the floor can hit, floor or grab it

export function createHunters(q) {
  const { G, T, rng, emit, dist, wrap, move, hasLOS, solid, walkTowards, flowField, fieldAt, playerField, blockedAt, tile, prowl, stagger, wound, pace, eyes, sight, lit, wall } = q;
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const facing = (P, c, deg) => Math.abs(wrap(heading(P.p, c) - P.face)) < deg * Math.PI / 180;
  const looksAt = (P, c, deg, range) => dist(P.p, c) < range * eyes() && facing(P, c, deg) && hasLOS(P.p.x, P.p.y, c.x, c.y);
  function loudly(c, loud) { const r = loud * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); if (loud >= T.ringMinLoud) G.rings.push({ x: c.x, y: c.y, r, loud, t: 0 }); }
  const alarm = (c, least) => G.events.find(e => e.from !== c && !e.ripple && !e.signal && e.at > (c.calmAt || -1) && e.r >= least * T.noiseRange && dist(e, c) < e.r); // a noise that is loud, and close enough to hear
  function spot(c, near, far, score) { // the best of some random open tiles it can walk to
    const f = flowField(c.x, c.y), H = G.map.length, W = G.map[0].length; let best = null, bv = -Infinity;
    for (let i = 0; i < 90; i++) { const x = Math.floor(rng() * W) + .5, y = Math.floor(rng() * H) + .5, v = fieldAt(f, x, y); if (v < near || v > far || blockedAt(x, y, .3) || q.deep(x, y)) continue; const s = score(x, y); if (s > bv) { bv = s; best = { x, y }; } }
    return best && { ...best, f: flowField(best.x, best.y) };
  }

  // ---- the Phanthom: a coward. Look at it and it stops and growls, but not for long. Two of the three you see are not there ----
  function skulk(c, dt, { path, here }) {
    const D = c.def, P = q.me(), p = P.p, d = dist(c, p), step = v => v * pace() * dt; c.harmless = false;
    const looked = c.lit || here.some(o => looksAt(o, c, D.gazeDeg, D.gazeRange)), noise = alarm(c, D.startleAt), near = path < sight(c, P); c.fleeT = Math.max(0, (c.fleeT || 0) - dt);
    c.rush = here.some(o => o.sprinting && dist(o.p, c) < D.gazeRange && hasLOS(c.x, c.y, o.p.x, o.p.y)) ? (c.rush || 0) + dt : 0; // somebody is running: whichever way, it wants nothing to do with that
    if (noise || c.rush >= D.rushSecs || Math.max(c.bitAt ?? -1, c.struck ?? -1) > (c.wentAt ?? -1)) { // startled, run at, shoved, hit by a stone, or it has had its bite
      if (!(c.fleeT > 0)) { c.away = spot(c, ...D.hideTiles, (x, y) => Math.min(...here.map(o => Math.hypot(x - o.p.x, y - o.p.y))) - .2 * Math.hypot(x - c.x, y - c.y)); emit('voice', { c }); }
      c.fleeT = D.fleeSecs; c.wentAt = G.now; c.calmAt = noise ? noise.at : c.calmAt;
    }
    const alert = () => { emit('voice', { c, alert: true }); loudly(c, D.snarlNoise); };
    if (!near || c.fleeT > 0) { c.crouch = c.nerve = 0; c.bold = false; } else if (!looked) c.nerve = Math.max(0, (c.nerve || 0) - dt / 3); // looking away and back does not hold it for ever
    if (c.fleeT > 0) { c.harmless = true; c.stage = 'flee'; if (c.away && !walkTowards(c, c.away.x, c.away.y, c.away.f, step(D.speed))) c.away = null; else if (c.away && dist(c, c.away) < .3) c.away = null; }
    else if (!near) { c.stage = null; prowl(c, step(D.speed), dt); }
    else if (looked && !c.bold) {
      if (c.stage !== 'held') alert(); c.stage = 'held'; c.crouch = 0; c.ang = heading(c, p); const was = c.nerve || 0; c.nerve = was + dt; if (was < D.twitchAt && c.nerve >= D.twitchAt) { c.twitch = D.twitchSecs; alert(); } if (c.twitch > 0) { c.twitch -= dt; const v = step(D.twitchSpeed); move(c, Math.cos(c.ang) * v, Math.sin(c.ang) * v, .28); } if (c.nerve >= D.nerveSecs) { c.bold = true; alert(); }
      if (d < D.standOff * D.crowdMult) { const x = Math.cos(c.ang) * -step(T.playerSpeed), y = Math.sin(c.ang) * -step(T.playerSpeed); move(c, x, y, .28); }
    } else if (c.crouch >= D.crouchSecs || c.bold && path < D.standOff) { c.stage = 'pounce'; if (path > D.standOff * 1.5) c.crouch = 0; walkTowards(c, p.x, p.y, playerField(), step(D.speed)); }
    else if (!c.bold && path < D.standOff && hasLOS(c.x, c.y, p.x, p.y)) { if (!(c.crouch > 0)) emit('voice', { c, alert: true }); c.crouch = (c.crouch || 0) + dt; c.stage = 'crouch'; c.ang = heading(c, p); }
    else { c.stage = 'creep'; walkTowards(c, p.x, p.y, playerField(), step(D.creepSpeed)); }
    c.intent = c.stage === 'pounce' || c.stage === 'flee'; // it does not stop to eat what it bit off. It comes back for it
    haunt(c, dt, near && c.stage !== 'flee' && !c.lit, near ? p : null);
    return ['pounce', 'crouch', 'creep'].includes(c.stage);
  }
  function haunt(c, dt, on, prey) { // both apparitions are always exactly as far from the real one as each other: that is how you tell
    const D = c.def, [least, most] = D.ghostGap, towards = prey ? heading(c, prey) : c.ang, F = c.form ||= { t: 0, gap: least, open: [Math.PI / 2, Math.PI / 2], head: towards }, k = Math.min(1, dt * 1.5);
    if ((F.t -= dt) <= 0) { // each stalks well ahead or well behind: mostly one of each, a slanted line, and sometimes a V. Then one of them makes a run at you, and veers off
      const one = rng() < .5, other = rng() < .75 ? !one : one; F.t = D.ghostSecs * (.7 + .6 * rng()); F.toGap = least + rng() * (most - least); F.toOpen = [one, other].map(ahead => Math.PI * (ahead ? .24 : .74)); F.run = rng() < .5 ? 0 : 1; F.runT = D.feintSecs;
    }
    if (c.stage === 'held' && F.t > D.ghostSecs / 3 && !(F.runT > 0)) F.t = D.ghostSecs / 3; // while it stands and growls, they do not
    F.runT = Math.max(0, F.runT - dt); const all = c.stage === 'pounce', runs = i => prey && (all || F.runT > 0 && F.run === i), close = prey && (all || F.runT > 0) ? clamp(dist(c, prey) - .8, 1, most + 1) : F.toGap;
    F.gap += (close - F.gap) * k; F.open = F.open.map((o, i) => o + ((runs(i) ? .12 : F.toOpen[i]) - o) * k); F.head = wrap(F.head + wrap(towards - F.head) * Math.min(1, dt * 2.5)); c.veil = clamp((c.veil || 0) + (on ? dt : -dt * 3) / .8, 0, 1);
    c.ghosts ||= [{ dim: 1 }, { dim: 1 }]; c.ghosts.forEach((g, i) => { const a = F.head + (i ? -F.open[1] : F.open[0]); g.x = c.x + Math.cos(a) * F.gap; g.y = c.y + Math.sin(a) * F.gap; g.dim += ((lit(g.x, g.y) ? 0 : 1) - g.dim) * Math.min(1, dt * 9); }); // no light can touch what is not there
  }

  // ---- the Angler: carries its own light, and cannot bear to be looked at. Charges in a line and cannot turn ----
  function lumber(c, dt, { here }) {
    const D = c.def, wet = q.me().layer === 'under' ? T.swimMult : 1; c.focus ??= 0; c.sway ??= rng() * TAU; c.stare ??= 0; let mark = null, busy = false;
    const watcher = here.filter(P => looksAt(P, c, D.gazeDeg, sight(c, P) / eyes())).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0];
    if (c.rest > 0) c.rest -= dt;
    else if (c.charge) {
      busy = true; mark = watcher; const x = c.x, y = c.y, C = c.charge; C.phase = ((C.phase || 0) + D.chargeSpeed * pace() * wet * dt / D.boundTiles) % 1; const s = D.chargeSpeed * pace() * wet * dt * (.55 + .7 * Math.sin(C.phase * Math.PI)); // one leap after another, fast in the air and slow where it lands
      move(c, Math.cos(c.ang) * s, Math.sin(c.ang) * s, .3); C.left -= s;
      if ((C.noise -= dt) <= 0) { C.noise = D.chargeNoiseSecs; loudly(c, D.chargeNoise); }
      for (const o of G.creatures) if (o !== c && !untouchable(o) && !o.within && dist(o, c) < D.ramRange && !(o.stun > 0)) { if (!o.def.heavy) stagger(o, D.ramSecs, c.ang); else C.left = 0; emit('crash', { c, soft: true }); }
      const hit = Math.hypot(c.x - x, c.y - y) < s * .6; if (hit) { wall(c.x + Math.cos(c.ang) * .7, c.y + Math.sin(c.ang) * .7); loudly(c, D.crashNoise); emit('crash', { c }); }
      if (hit || C.left <= 0) { c.charge = null; c.rest = hit ? D.restSecs : D.restSecs / 3; c.stare = 0; }
    } else if (watcher || c.stare > 0 && (c.blink = (c.blink || 0) + dt) < D.blinkSecs) {
      const to = watcher || c.mark; if (watcher) { c.blink = 0; c.mark = watcher; } mark = to; if (!c.stare) { emit('voice', { c, alert: true }); loudly(c, D.snarlNoise); c.scuff = .4; } c.stare += watcher ? dt : 0; c.stroll = null;
      const off = wrap(heading(c, to.p) - c.ang), most = D.turnSpeed * dt; c.ang = wrap(c.ang + clamp(off, -most, most)); // it can only turn on the spot, and that is not quiet
      if (Math.abs(off) > .2 && (c.scuff -= dt) <= 0) { c.scuff = .5; loudly(c, D.turnNoise); }
      if (watcher && c.stare >= D.stareSecs && Math.abs(off) < .1) { c.charge = { left: D.chargeTiles, noise: 0 }; emit('voice', { c, alert: true }); }
    } else { c.stare = 0; const was = c.ang; prowl(c, D.speed * pace() * dt, dt); const off = wrap(c.ang - was), most = D.turnSpeed * dt; c.ang = wrap(was + clamp(off, -most, most)); }
    // the eyestalks: they wander on their own, until something looks back
    c.intent = busy; c.focus = clamp(c.focus + (mark ? dt : -dt) / .3, 0, 1); c.sway += dt; const half = D.beamDeg * Math.PI / 360;
    c.beams = [1, -1].map((side, i) => { const idle = c.ang + side * .5 + .55 * Math.sin(c.sway * (.6 + .17 * i) + i * 2), at = mark || c.mark, x = c.x, y = c.y; return { x, y, r: D.beamRange, half, ang: at && c.focus ? wrap(idle + wrap(heading({ x, y }, at.p) - idle) * c.focus) : wrap(idle) }; });
    return !!c.charge || c.stare > 0;
  }

  // ---- the Snatcher: follows overhead and drops on whatever stands still, you or not ----
  function dangle(c, dt, { path, here }) {
    const D = c.def, P = q.me(), step = D.speed * pace() * dt; c.harmless = true; c.wait = Math.max(0, (c.wait || 0) - dt); c.wind ??= 0;
    const still = o => (o.p ? o.still >= D.stillSecs : o.stay >= D.preyStillSecs), at = o => o.p || o, up = G.levelTime > D.wakeSecs, near = up && path < sight(c, P); // it leaves you a moment at the start of a level
    let prey = here.filter(o => up && still(o) && dist(c, o.p) < D.graspRange)[0] || G.creatures.filter(o => o !== c && !o.def.heavy && !o.within && !untouchable(o) && still(o) && !(o.stun > 0) && !(o.snatched > G.now) && dist(o, c) < D.stealRange && hasLOS(o.x, o.y, c.x, c.y)).sort((a, b) => dist(a, c) - dist(b, c))[0] || (near ? P : null);
    if (c.wind > 0 && c.prey2 && here.includes(c.prey2) && still(c.prey2)) prey = c.prey2; // it does not change its mind halfway down
    if (c.wait > 0 || !prey) { c.wind = Math.max(0, c.wind - dt * 2); if (!prey) prowl(c, step, dt); return false; }
    const t = at(prey), d = dist(c, t), over = d < D.dropRange;
    if (d > .12) walkTowards(c, t.x, t.y, prey === P ? playerField() : flowField(t.x, t.y), Math.min(step, d));
    if (over && still(prey)) { if (!c.wind) emit('voice', { c, alert: true }); c.wind = Math.min(1, c.wind + dt / D.windSecs); c.prey2 = prey; } else c.wind = Math.max(0, c.wind - dt * 2 / D.windSecs);
    if (c.wind >= 1) { c.wind = 0; c.wait = D.restSecs; emit('snatch', { c }); if (prey.p) { c.harmless = false; c.x = t.x; c.y = t.y; } else carryOff(prey, D); }
    return !!prey.p;
  }

  function carryOff(o, D) { // up into the dark with it, and down again in its own corner of the level. The second time, it does not come down
    o.snatched = G.now + D.spareSecs; if (q.wound(o, null, { chunk: o.hp !== 1 }) !== 'hurt') return;
    [o.x, o.y] = o.home; o.bolt = o.target = null;
  }

  // ---- the Ghoulcub: sits and waits. Come within reach and it screams, and you cannot move ----
  function ambush(c, dt, { path, here }) {
    const D = c.def, P = q.me(), step = v => v * pace() * dt, close = (r) => here.filter(o => dist(o.p, c) < r && hasLOS(c.x, c.y, o.p.x, o.p.y)).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0]; c.sit ??= true; c.harmless = false; c.intent = false; c.rest = Math.max(0, (c.rest || 0) - dt);
    if (c.leap) { c.intent = true; const k = Math.min(dt, c.leap.t); move(c, Math.cos(c.ang) * c.leap.v * k, Math.sin(c.ang) * c.leap.v * k, .28); if ((c.leap.t -= dt) <= 0) { c.leap = null; c.rest = D.restSecs; c.lost = 0; } return true; }
    if (c.sit) {
      const prey = close(D.wakeRange), flare = q.lights().find(f => f.strong && f.by !== c.flare && q.shinesOn(f, c)), din = !prey && !c.poked && (flare || G.events.find(e => e.from !== c && !e.ripple && !e.signal && e.at > (c.satAt ?? -1) && e.r >= D.startleAt * T.noiseRange && dist(e, c) < Math.min(e.r, D.startleRange)));
      if (c.struck > (c.satAt ?? -1)) c.poked = true; if (!prey && !din && !c.poked) return false; c.sit = c.poked = false; if (flare) c.flare = flare.by; // one flare, one scream
      c.hunting = !!prey; c.seat = null;
      for (const o of here) if (dist(o.p, c) < D.wakeRange && hasLOS(c.x, c.y, o.p.x, o.p.y) && !(o.calmT > 0)) { o.fear = 1; o.shock = D.shockSecs; } // all the fear there is, and your legs stop. A tonic holds
      loudly(c, D.screamNoise); emit('scream', { c }); const to = prey?.p || din; if (to) c.ang = heading(c, to); const far = prey ? Math.min(D.leapTiles, Math.max(0, dist(c, prey.p) - .3)) : 0; c.leap = { t: D.leapSecs, v: far / D.leapSecs }; c.intent = true; return !!prey;
    }
    if (c.rest > 0) return !!c.hunting;
    if (c.hunting) {
      const sees = path < Infinity && dist(c, P.p) < sight(c, P) && hasLOS(c.x, c.y, P.p.x, P.p.y); c.lost = sees ? 0 : (c.lost || 0) + dt; if (c.lost < D.searchSecs && walkTowards(c, P.p.x, P.p.y, playerField(), step(D.speed))) return true; c.hunting = false;
    }
    if (close(D.wakeRange * D.crowdMult)) { c.hunting = true; c.seat = null; return true; }
    c.seat ??= spot(c, ...D.seatTiles, (x, y) => { let open = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (!solid(x + i, y + j)) open++; return open + rng() * 4 - (here.some(o => Math.hypot(o.p.x - x, o.p.y - y) < D.wakeRange * 1.5) ? 20 : 0) - (G.creatures.some(o => o !== c && o.sit && dist(o, { x, y }) < D.seatApart) ? 10 : 0); }); // it likes the middle of a big room
    if (!c.seat || dist(c, c.seat) < .25 || !walkTowards(c, c.seat.x, c.seat.y, c.seat.f, step(D.speed * D.strollMult))) { c.seat = null; c.sit = true; c.satAt = G.now; }
    return false;
  }
  return [['stalksUnseen', skulk], ['chargesWhenSeen', lumber], ['hangsFromCeiling', dangle], ['screams', ambush]];
}

// What a partner's screen needs to know to draw one of these: a short list of numbers, or 0 for everyone else (coop.js).
export const packLook = c => (c.gaze ? [8, eyesShut(c) ? 1 : 0, ...c.gaze] : c.mull !== undefined ? [9, c.mull, c.daze > 0 ? 1 : 0] : c.form !== undefined ? [7, c.form] : c.def?.traits.includes('tracksBait') ? [6, c.rear || 0, c.charge ? 1 : 0, ...(c.beams ? [c.beams[0].r, c.beams[0].half, c.beams[0].ang] : [])] : c.ghosts ? [1, c.veil, ...c.ghosts.flatMap(g => [g.x, g.y, g.dim])] : c.beams ? [2, c.focus, c.beams[0].r, c.beams[0].half, ...c.beams.map(b => b.ang), c.charge?.phase ?? 0] : c.wind !== undefined ? [3, c.wind] : c.sit !== undefined ? [4, c.sit ? 1 : 0, c.leap ? 1 : 0] : c.rear || c.rear === 0 && c.charge ? [5, c.rear, c.charge ? 1 : 0] : c.coil ? [10, c.coil] : 0);
export function unpackLook(c, v) {
  if (!v) { c.coil = 0; if (c.rear !== undefined) { c.rear = 0; c.charge = null; } return; } const [k, a, ...r] = v;
  if (k === 10) c.coil = a; else if (k === 8) { c.shut = !!a; c.gaze = r; } else if (k === 9) { c.mull = a; c.daze = r[0]; } else if (k === 1) { c.veil = a; c.ghosts ||= [{}, {}]; c.ghosts.forEach((g, i) => Object.assign(g, { x: r[i * 3], y: r[i * 3 + 1], dim: r[i * 3 + 2] })); } else if (k === 2) { c.focus = a; c.phase = r[4] || 0; c.beams = r.slice(2, 4).map(ang => ({ x: c.x, y: c.y, r: r[0], half: r[1], ang })); } else if (k === 5) { c.rear = a; c.charge = r[0] ? {} : null; } else if (k === 6) { c.rear = a; c.charge = r[0] ? {} : null; if (r.length > 1) c.beams = [{ x: c.x, y: c.y, r: r[1], half: r[2], ang: r[3] }]; } else if (k === 7) c.form = a; else if (k === 3) c.wind = a; else if (k === 4) { c.sit = !!a; c.leap = r[0] ? {} : null; }
}
