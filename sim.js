// The rules of The Tunnels, with no drawing, sound or DOM. The browser (game.js) and the headless
// playtest bot (scripts/lib/bot.mjs) both drive this file, so tests play the real game.
//   const sim = createSim({ T, levels, creatures, diary, floors, hazards }, { rng, emit });
//   sim.load(0); sim.step(dt, { ix, iy, aim, sprint, torch }); read sim.G
// Everything the outside world should show or play is sent through emit(type, payload).

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createSim(data, { rng = Math.random, emit = () => {} } = {}) {
  const { T, levels, creatures: creatureDefs, diary, floors, hazards } = data;
  const defById = Object.fromEntries(creatureDefs.map(d => [d.id, d]));
  const G = { state: 'title', level: 0, battery: T.batteryMax, startBattery: T.batteryMax, found: 0, now: 0 };

  // ---- map queries ----
  const tile = (x, y) => G.map[Math.floor(y)]?.[Math.floor(x)];
  const tileSolid = c => c === undefined || c === '#' || hazards[c]?.kind === 'wall';
  const solid = (x, y) => tileSolid(tile(x, y));
  const blockedAt = (x, y, r) => solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r);
  function move(e, dx, dy, r) {
    if (!blockedAt(e.x + dx, e.y, r)) e.x += dx;
    if (!blockedAt(e.x, e.y + dy, r)) e.y += dy;
  }
  // Never leave a body wedged in rock (e.g. diving at the edge of a pool): nudge it to the nearest clear spot.
  function unstick(e, r = T.playerRadius) {
    if (!blockedAt(e.x, e.y, r)) return;
    for (let d = .1; d < 2.5; d += .1) for (let i = 0; i < 16; i++) {
      const x = e.x + Math.cos(i * Math.PI / 8) * d, y = e.y + Math.sin(i * Math.PI / 8) * d;
      if (!blockedAt(x, y, r)) { e.x = x; e.y = y; return; }
    }
  }
  function hasLOS(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
    for (let i = 1; i < n; i++) if (solid(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  const clearWalk = (x0, y0, x1, y1) => { // straight line wide enough for a body
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
    for (let i = 1; i <= n; i++) if (blockedAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, .28)) return false;
    return true;
  };
  // Steps along passages from (x,y) to every tile. Monsters chase and sense along this, not through rock.
  function flowField(x, y) {
    const H = G.map.length, W = G.map[0].length, f = new Int16Array(W * H).fill(-1);
    const q = [Math.floor(y) * W + Math.floor(x)]; f[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
      const c = q[i], cx = c % W, cy = (c - cx) / W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || f[n] >= 0 || solid(nx + .5, ny + .5)) continue;
        f[n] = f[c] + 1; q.push(n);
      }
    }
    return f;
  }
  let pField = null, pKey = -1;
  function playerField() {
    const k = (Math.floor(G.p.y) * 1000 + Math.floor(G.p.x)) * 2 + (G.layer === 'under' ? 1 : 0);
    if (k !== pKey || !pField) { pField = flowField(G.p.x, G.p.y); pKey = k; }
    return pField;
  }
  const mapChanged = () => { pField = null; G.fieldGen = (G.fieldGen || 0) + 1; };
  const fieldAt = (f, x, y) => { const v = f[Math.floor(y) * G.map[0].length + Math.floor(x)]; return v === undefined || v < 0 ? Infinity : v; };
  function walkTowards(c, tx, ty, field, speed) { // straight when clear, otherwise down the flow field
    let ax = tx, ay = ty;
    if (!clearWalk(c.x, c.y, tx, ty)) {
      const cx = Math.floor(c.x), cy = Math.floor(c.y); let best = fieldAt(field, c.x, c.y), found = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cx + dx + .5, ny = cy + dy + .5, v = fieldAt(field, nx, ny);
        if (v < best && (!(dx && dy) || (!solid(cx + dx + .5, c.y) && !solid(c.x, cy + dy + .5)))) { best = v; ax = nx; ay = ny; found = true; }
      }
      if (!found) return false;
    }
    const d = Math.hypot(ax - c.x, ay - c.y) || 1; c.ang = Math.atan2(ay - c.y, ax - c.x);
    move(c, (ax - c.x) / d * Math.min(speed, d), (ay - c.y) / d * Math.min(speed, d), .28);
    return true;
  }

  // ---- loading ----
  function mkCreature(def, x, y) {
    const c = { def, x, y, lit: false, home: [x, y], ang: rng() * 6, vt: rng() * 3, near: false };
    if (def.segments) c.segs = Array.from({ length: def.segments }, () => ({ x, y }));
    return c;
  }
  function readMap(rows, diaryLines) { // map text -> grid + things standing on it
    const map = rows.map(r => [...r]), creatures = [], items = []; let di = 0, start = null;
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      const cx = x + .5, cy = y + .5;
      if (c === 'S') start = [cx, cy];
      else if (c === 'B') items.push({ kind: 'battery', x: cx, y: cy });
      else if (c === 'D') { const dl = diaryLines[di++ % Math.max(diaryLines.length, 1)]; items.push({ kind: 'diary', x: cx, y: cy, text: dl?.text || '...', creature: dl?.creature }); }
      else if (defById[c]) creatures.push(mkCreature(defById[c], cx, cy));
      if (!'#.Exo'.includes(c) && !floors[c] && !hazards[c]) map[y][x] = '.';
    }));
    return { map, creatures, items, start };
  }
  function load(n, retry = false) {
    const L = levels[n], surf = readMap(L.map, diary.filter(d => d.level === n));
    Object.assign(G, {
      state: 'play', level: n, L, layer: 'surf', layers: { surf: null, under: null }, p: { x: surf.start[0], y: surf.start[1] }, startPos: surf.start,
      map: surf.map, creatures: surf.creatures, items: surf.items, timed: (L.timed || []).map(t => ({ ...t })),
      events: [], remains: [], blood: [], bloodT: 0, hp: T.healthMax, lost: null, graceT: 0, slowT: 0, kb: null, hitFlash: 0,
      stamina: T.staminaMax, tired: false, sprinting: false, fear: 0, noise: 0, noiseLevel: 0, stepAcc: 0, o2: T.o2Max, switchCd: 0, fade: 0,
      torchOn: true, torchDim: 0, face: 0, levelTime: 0, deathNote: '',
    });
    if (L.under) { const u = readMap(L.under, []); G.layers.under = { map: u.map, creatures: u.creatures, items: u.items }; }
    if (n === 0) { G.battery = T.batteryMax; G.found = 0; }
    if (retry) G.battery = G.startBattery; else G.startBattery = G.battery; // retry a level with the torch charge you started it with
    mapChanged(); emit('level', { level: n, L }); if (n > 0) emit('chat', 'You patch yourself up.');
  }
  function switchLayer(to) {
    G.layers[G.layer] = { map: G.map, creatures: G.creatures, items: G.items };
    G.layer = to; ({ map: G.map, creatures: G.creatures, items: G.items } = G.layers[to]);
    G.fade = 1; G.switchCd = T.layerSwitchCd; G.events = []; unstick(G.p); mapChanged();
    emit('texture'); emit('splash', to); emit('chat', to === 'under' ? 'Taking a deep breath...' : 'Gasp! Air!');
  }

  // ---- noise, light, damage ----
  function emitNoise(x, y, loud, extra) { // loud 0..~1 -> radius in tiles
    G.events.push({ x, y, r: loud * T.noiseRange, t: T.noiseEventSecs, ...extra });
    if (x === G.p.x && y === G.p.y) G.noiseLevel = Math.min(1, Math.max(G.noiseLevel, loud));
  }
  const coneHalf = () => T.coneAngleDeg * Math.PI / 360;
  const beamOn = () => G.torchOn && G.battery > 0;
  function inBeam(x, y) {
    if (!beamOn()) return false;
    const dx = x - G.p.x, dy = y - G.p.y, d = Math.hypot(dx, dy);
    if (d > T.coneRange * (1 - G.torchDim)) return false;
    if (d > .4 && Math.abs(wrap(Math.atan2(dy, dx) - G.face)) > coneHalf()) return false;
    return hasLOS(G.p.x, G.p.y, x, y);
  }
  function die(note, by) { G.state = 'dead'; G.deathNote = note; G.killer = by; emit('dead', note); return true; }
  function hurt(kind, src) { // kind: 'creature' | 'env'. Returns true if it killed you
    if (G.graceT > 0) return false;
    G.hp--; G.hitFlash = 1; G.graceT = T.hitGraceSecs; G.slowT = T.hitSlowSecs; emit('hurt', { kind });
    if (G.hp <= 0) return die(kind === 'env' ? src.h.death : `The ${src.def.name}. ${src.def.rule}`, kind === 'env' ? src.h.name : src.def.id);
    emitNoise(G.p.x, G.p.y, T.hazardNoise);
    if (kind === 'creature') {
      G.lost = ['arm', 'leg', 'chunk'][Math.floor(rng() * 3)];
      G.remains.push({ x: G.p.x, y: G.p.y, left: T.devourSecs, kind: G.lost, eaters: 0 });
      emit('limb', G.lost); emit('chat', G.lost === 'arm' ? 'AAGH! My arm!' : G.lost === 'leg' ? 'My leg!! It took my leg!' : 'It tore a chunk out of me!');
    } else {
      const a = Math.atan2(G.p.y - src.y, G.p.x - src.x); G.kb = { vx: Math.cos(a) * T.bounceSpeed, vy: Math.sin(a) * T.bounceSpeed, t: T.bounceSecs };
      emit('chat', src.h.quips[Math.floor(rng() * src.h.quips.length)]);
    }
    return false;
  }
  function hazardAt() { // the hazard tile the player touches, if any
    const r = T.playerRadius + .08;
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI / 4, rr = i === 8 ? 0 : r, x = G.p.x + Math.cos(a) * rr, y = G.p.y + Math.sin(a) * rr, h = hazards[tile(x, y)];
      if (h) return { x: Math.floor(x) + .5, y: Math.floor(y) + .5, h };
    }
    return null;
  }

  // ---- monsters: one step each, driven by traits ----
  function flit(c, dt, d) { // never stops, bounces off walls, circles whatever it likes (torch first, then wall fires)
    const D = c.def; c.cool = Math.max(0, (c.cool || 0) - dt); if (c.hd === undefined) c.hd = rng() * 6.28; c.ph = (c.ph || 0) + dt;
    let tgt = null;
    if (beamOn() && d < T.creatureSense * 1.4) tgt = [G.p.x, G.p.y];
    else if (G.layer === 'surf') { let bd = D.lightRange; for (const L of G.L.lights || []) { const ld = dist(L, c); if (ld < bd) { bd = ld; tgt = [L.x, L.y]; } } }
    let want = c.hd, steer = 0;
    if (tgt && c.cool <= 0) {
      const ta = Math.atan2(tgt[1] - c.y, tgt[0] - c.x), td = Math.hypot(tgt[0] - c.x, tgt[1] - c.y); c.side = c.side || (rng() < .5 ? 1 : -1);
      want = td < D.orbit ? ta + c.side * Math.PI / 2 * (td < D.orbit * .5 ? 1.7 : 1) : ta; steer = 3.5;
    }
    c.hd += wrap(want - c.hd) * Math.min(1, dt * steer) + (rng() - .5) * T.mothritFlit * dt * 14 + Math.sin(c.ph * 7) * dt * 2.2;
    const sp = D.speed * (1 + Math.sin(c.ph * 5.3) * T.mothritSpeedVar), nx = c.x + Math.cos(c.hd) * sp * dt, ny = c.y + Math.sin(c.hd) * sp * dt, r = .26;
    const bx = blockedAt(nx, c.y, r), by = blockedAt(c.x, ny, r);
    if (bx) c.hd = Math.PI - c.hd + (rng() - .5) * .6; if (by) c.hd = -c.hd + (rng() - .5) * .6;
    if (!bx) c.x = nx; if (!by) c.y = ny; c.ang = c.hd;
  }
  function roam(c, dt) { // aimless: random-walk heading, ignores the player
    const sp = c.def.speed * dt; c.ang += (rng() - .5) * dt * 4; const cx = Math.cos(c.ang), cy = Math.sin(c.ang);
    if (solid(c.x + cx * (sp + .4), c.y + cy * (sp + .4))) c.ang += 1.6 + rng() * 1.5; else { c.x += cx * sp; c.y += cy * sp; }
    let px = c.x, py = c.y;
    for (const s of c.segs || []) { const dx = s.x - px, dy = s.y - py, sd = Math.hypot(dx, dy) || 1; if (sd > .32) { s.x = px + dx / sd * .32; s.y = py + dy / sd * .32; } px = s.x; py = s.y; }
  }
  function thinkCreature(c, dt) {
    const D = c.def, tr = D.traits, p = G.p, d = dist(c, p), field = playerField(), path = fieldAt(field, c.x, c.y), speed = D.speed * (T.monsterSpeedMult ?? 1) * dt;
    c.lit = inBeam(c.x, c.y);
    // feeding: eaters go to the nearest remains and devour them, ignoring the player
    c.feed = null;
    if (D.eats !== false && G.remains.length) {
      let r = null, rd = T.feedAttractRange; for (const q of G.remains) { const qd = dist(q, c); if (qd < rd) { rd = qd; r = q; } }
      if (r) {
        if (rd > T.feedReach) { r.field ??= flowField(r.x, r.y); if (walkTowards(c, r.x, r.y, r.field, speed)) return false; } else { r.eaters++; c.feed = r; return false; }
      }
    }
    let go = path < T.creatureSense, tx = p.x, ty = p.y, tf = field;
    if (tr.includes('smellsBlood') && G.hp < T.healthMax && path < T.bloodSmellRange) go = true;
    if (tr.includes('freezeWhenLit') && c.lit) go = false;
    if (tr.includes('hearsNoise')) { // goes to the nearest audible noise, else stays put
      let best = null;
      for (const e of G.events) { if (e.from === c) continue; const ed = dist(e, c); if (ed < e.r * (D.hearMult || 1) && (!best || ed < best.d)) best = { e, d: ed }; }
      if (best && (!c.target || Math.hypot(best.e.x - c.target.x, best.e.y - c.target.y) > .3)) c.target = { x: best.e.x, y: best.e.y, f: flowField(best.e.x, best.e.y) };
      if (c.target && Math.hypot(c.target.x - c.x, c.target.y - c.y) < .35) c.target = null;
      if (c.target) { go = true; tx = c.target.x; ty = c.target.y; tf = c.target.f; } else if (!(tr.includes('smellsBlood') && G.hp < T.healthMax && path < T.bloodSmellRange)) go = false;
    }
    if (tr.includes('knowsWhenScared') && G.fear < T.fearThreshold) go = false;
    if (tr.includes('relentless')) go = true;
    if (tr.includes('bloodOnly') && G.hp >= T.healthMax) go = false;
    if (tr.includes('drainsTorch') && d < D.range && beamOn()) G.battery = Math.max(0, G.battery - D.drain * dt);
    if (tr.includes('bounces')) { flit(c, dt, d); go = false; }
    if (tr.includes('roamsRandomly')) { roam(c, dt); go = false; }
    if (go) {
      if (tr.includes('fleeWhenLit') && c.lit) { const a = Math.atan2(c.y - p.y, c.x - p.x); c.ang = a; move(c, Math.cos(a) * speed, Math.sin(a) * speed, .28); }
      else if (!walkTowards(c, tx, ty, tf, speed)) { go = false; c.target = null; }
    }
    c.go = go;
    // calls: a hunting monster near you gives itself away, and noise-hearers come to it
    c.vt -= dt; const near = d < T.monsterVoiceRange && go;
    if (near && !c.near) { emit('voice', { c, alert: true }); c.vt = 4; G.events.push({ x: c.x, y: c.y, r: T.alertNoiseRange, t: .5, from: c }); }
    else if (d < T.monsterVoiceRange && c.vt <= 0) { emit('voice', { c }); c.vt = T.monsterIdleSecs[0] + rng() * (T.monsterIdleSecs[1] - T.monsterIdleSecs[0]); }
    c.near = near;
    let hitD = d; for (const s of c.segs || []) hitD = Math.min(hitD, dist(s, p));
    if (hitD < T.creatureKillRadius) {
      if (D.touch === 'drain') { if (!(c.cool > 0)) { G.battery = Math.max(0, G.battery - (D.steal ?? 40)); c.cool = T.mothritCooldown; c.hd = Math.atan2(c.y - p.y, c.x - p.x); emit('say', { t: `The ${D.name} drained your battery!`, s: 2 }); emit('drain'); } }
      else if (hurt('creature', c)) return true;
    }
    return false;
  }

  // ---- one step of the world ----
  function step(dt, input) {
    if (G.state !== 'play') return;
    const p = G.p; G.now += dt; G.levelTime += dt;
    let { ix = 0, iy = 0 } = input; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    const swimming = G.layer === 'under', fl = floors[tile(p.x, p.y)];
    if (G.tired && G.stamina >= T.staminaResumeAt) G.tired = false;
    const sprinting = G.sprinting = !swimming && !!input.sprint && m > 0 && !G.tired && G.stamina > 0;
    if (sprinting) { G.stamina = Math.max(0, G.stamina - T.staminaDrainPerSec * dt); if (G.stamina <= 0) G.tired = true; }
    else G.stamina = Math.min(T.staminaMax, G.stamina + T.staminaRegenPerSec * (m > .1 ? .6 : 1.6) * dt);
    G.graceT = Math.max(0, G.graceT - dt); G.slowT = Math.max(0, G.slowT - dt); G.hitFlash = Math.max(0, G.hitFlash - dt / T.damageFlashSecs);
    const sp = T.playerSpeed * (fl?.speed ?? 1) * (sprinting ? T.sprintMult : 1) * (swimming ? T.swimMult : 1) * (G.slowT > 0 ? T.hitSlowMult : 1) * dt;
    move(p, ix * sp, iy * sp, T.playerRadius);
    if (G.kb) { move(p, G.kb.vx * dt, G.kb.vy * dt, T.playerRadius); if ((G.kb.t -= dt) <= 0) G.kb = null; }

    // water
    G.switchCd = Math.max(0, G.switchCd - dt); G.fade = Math.max(0, G.fade - dt / T.layerFadeSecs);
    const here = tile(p.x, p.y);
    if (!swimming && floors[here]?.deep && G.switchCd <= 0) return switchLayer('under');
    if (swimming) {
      if (here === 'x' && G.switchCd <= 0) return switchLayer('surf');
      G.o2 = Math.max(0, Math.min(T.o2Max, G.o2 + (here === 'o' ? T.o2RefillPerSec : -T.o2DrainPerSec) * dt));
      if (G.o2 <= 0) return die('You drowned. Bubbles rise where there is air.', 'air');
    } else G.o2 = Math.min(T.o2Max, G.o2 + T.o2RefillPerSec * dt);

    const hz = hazardAt(); if (hz && !G.kb && hurt('env', hz)) return;
    if (G.hp < T.healthMax && (G.bloodT -= dt) <= 0) { G.blood.push({ x: p.x + (rng() - .5) * .2, y: p.y + (rng() - .5) * .2, r: .04 + rng() * .05 }); if (G.blood.length > 120) G.blood.shift(); G.bloodT = T.bloodDripSecs; }

    // footsteps
    G.noise = Math.min(1, m); G.stepAcc += G.noise * sp;
    if (G.stepAcc > T.stepDistance) {
      G.stepAcc = 0;
      if (!swimming) {
        let loud = T.stepNoise * (fl?.noise ?? 1) * (sprinting ? T.sprintNoiseMult : 1);
        if (fl?.snap) { loud = fl.snap * T.stepNoise; G.map[Math.floor(p.y)][Math.floor(p.x)] = '.'; emit('texture'); emit('say', { t: '*SNAP*', s: 1 }); emit('step', 'twig'); }
        else emit('step', fl?.sound || 'stone');
        if (loud > 0) emitNoise(p.x, p.y, loud);
      }
    }
    G.noiseLevel = Math.max(0, G.noiseLevel - T.noiseDecayPerSec * dt);

    // torch
    if (input.aim != null) G.face = input.aim; else if (m > .1) G.face = Math.atan2(iy, ix);
    if (input.torch) { G.torchOn = !G.torchOn; emit('torch', G.torchOn); }
    if (beamOn()) G.battery = Math.max(0, G.battery - T.batteryDrainPerSec * dt);

    // monsters
    for (const tm of G.timed) if (G.levelTime > tm.after && !tm.done) {
      tm.done = true; (G.layer === 'surf' ? G.creatures : G.layers.surf.creatures).push(mkCreature(defById[tm.id], ...G.startPos));
      emit('chat', 'Something is following me...'); emit('say', { t: 'You hear a slow tick behind you.', s: 3 });
    }
    G.torchDim = 0; for (const c of G.creatures) if (c.def.dim) G.torchDim = Math.max(G.torchDim, Math.max(0, 1 - dist(c, p) / c.def.range) * c.def.dim);
    for (const c of G.creatures) if (thinkCreature(c, dt)) return;
    for (const q of G.remains) { if (q.eaters > 0) q.left -= dt; q.eaters = 0; }
    G.remains = G.remains.filter(q => q.left > 0);
    let nearest = 99; for (const c of G.creatures) nearest = Math.min(nearest, dist(c, p));
    const threat = Math.max(0, 1 - nearest / T.fearRange);
    G.fear = threat > G.fear ? Math.min(1, G.fear + T.fearRisePerSec * dt * (.4 + threat)) : Math.max(0, G.fear - T.fearFallPerSec * dt);
    G.events = G.events.filter(e => (e.t -= dt) > 0);

    G.items = G.items.filter(it => {
      if (dist(it, p) > .6) return true;
      if (it.kind === 'battery') { G.battery = Math.min(T.batteryMax, G.battery + T.batteryPickup); emit('pickup', it); emit('say', { t: 'Battery +' + T.batteryPickup, s: 2 }); }
      else { G.found++; emit('pickup', it); emit('say', { t: it.text }); }
      return false;
    });
    if (tile(p.x, p.y) === 'E') { if (G.level + 1 < levels.length) load(G.level + 1); else { G.state = 'win'; emit('win'); } }
  }

  return { G, load, step, solid, inBeam, coneHalf, flowField, fieldAt, hasLOS, clearWalk, defById, tile };
}

export function seededRng(seed) { // small repeatable random generator (mulberry32)
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
