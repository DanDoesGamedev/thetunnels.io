// The rules of The Tunnels, with no drawing, sound or DOM. The browser (game.js) and the headless
// playtest bot (scripts/lib/bot.mjs) both drive this file, so tests play the real game.
//   const sim = createSim({ T, levels, creatures, diary, floors, hazards }, { rng, emit });
//   sim.load(0); sim.step(dt, { ix, iy, aim, sprint, sneak, torch }); read sim.G
// Everything the outside world should show or play is sent through emit(type, payload, who): who is the player it happened to.
// Two players: sim.setPlayers(2), then sim.step(dt, [input, input]). G.hp, G.p, G.map and so on always mean one player's own
// and the layer that player is on. Outside a step that is the player at this screen; sim.as(i, fn) looks through another's eyes.

import { fill, fullCreature } from './content.js';

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const itemWords = d => ({ item: d.name, Item: d.name[0].toUpperCase() + d.name.slice(1), rule: d.rule });
// What each player has of their own, and what each layer (surface, under water) has of its own
const OWN = ['i', 'p', 'layer', 'battery', 'startBattery', 'held', 'startHeld', 'hp', 'lost', 'bandaged', 'graceT', 'slowT', 'kb', 'hitFlash', 'bloodT', 'stamina', 'tired', 'sprinting', 'sneaking', 'lowered', 'fear', 'noise', 'noiseLevel', 'stepAcc', 'o2', 'switchCd', 'fade',
  'torchOn', 'torchDim', 'face', 'grab', 'pushing', 'calmT', 'shoveT', 'near', 'lockT', 'waitT'];
const HERE = ['map', 'creatures', 'items', 'objects', 'shots', 'flares', 'rings', 'trail', 'events'];
export function createSim(data, { rng = Math.random, emit: send = () => {} } = {}) {
  const { T, levels, creatures: creatureDefs, diary, floors, hazards, items: itemDefs, objects: objectDefs, gates } = data;
  const emit = (type, v) => send(type, v, me.i), emitAll = (type, v) => send(type, v, -1); // -1: everyone
  const t = data.t, defById = Object.fromEntries(creatureDefs.map(d => [d.id, fullCreature(d, data)])), think = (id, v) => emit('chat', t('think.' + id, v)), tell = (id, v) => emit('say', { t: t(`tell.${id}.text`, v), s: data.text.tell[id].secs }); // words: data/text.json
  const says = (D, key, v) => fill(D.text[key], { name: D.name, rule: D.rule, ...v }); // a monster's own words: creatures.json `text`
  let source = null; // Endless mode: a function depth -> level. null plays the story levels
  const levelAt = n => (source ? source(n) : levels[n]);
  function setSource(fn) { source = fn; G.endless = !!fn; }
  const newPlayer = i => ({ i, layer: 'surf', battery: T.batteryMax, startBattery: T.batteryMax, held: null, startHeld: null });
  let me = newPlayer(0), viewer = 0; // me: whose turn it is
  const G = { state: 'title', level: 0, now: 0, loads: 0, players: [me], layers: { surf: null, under: null } };
  for (const k of OWN) Object.defineProperty(G, k, { get: () => me[k], set: v => { me[k] = v; } });
  const here = () => G.layers[me.layer] || G.layers.surf;
  for (const k of HERE) Object.defineProperty(G, k, { get: () => here()?.[k], set: v => { here()[k] = v; } });
  function setPlayers(n, view = 0) { G.players = Array.from({ length: n }, (_, i) => newPlayer(i)); viewer = view; me = G.players[view]; G.run = null; }
  function as(i, fn) { const was = me; me = G.players[i]; try { return fn(); } finally { me = was; } }

  // ---- map queries ----
  const tile = (x, y) => here().map[Math.floor(y)]?.[Math.floor(x)]; // the busiest lines in the game: they go straight to the layer
  const tileSolid = c => c === undefined || c === '#' || hazards[c]?.kind === 'wall' || (gates[c]?.solid && !(gates[c].opens === 'plate' && G.gateOpen));
  const objectAt = (x, y, skip) => here().objects.find(o => o !== skip && Math.abs(x - o.x) < o.def.w / 2 && Math.abs(y - o.y) < o.def.h / 2);
  const solid = (x, y) => tileSolid(tile(x, y)) || !!objectAt(x, y);
  const opaque = (x, y) => { const c = tile(x, y); return gates[c] && !gates[c].opaque ? false : tileSolid(c) || !!objectAt(x, y)?.def.opaque; }; // what stops light and sight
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
    for (let i = 1; i < n; i++) if (opaque(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  const clearWalk = (x0, y0, x1, y1) => { // straight line wide enough for a body
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
    for (let i = 1; i <= n; i++) if (blockedAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, .28)) return false;
    return true;
  };
  // Steps along passages from (x,y) to every tile. Monsters chase and sense along this, not through rock.
  function flowField(x, y) {
    const map = G.map, H = map.length, W = map[0].length, f = new Int16Array(W * H).fill(-1);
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
  const fields = []; // one per player
  function playerField() {
    const k = (Math.floor(G.p.y) * 1000 + Math.floor(G.p.x)) * 2 + (G.layer === 'under' ? 1 : 0), f = fields[me.i];
    return f?.k === k ? f.f : (fields[me.i] = { k, f: flowField(G.p.x, G.p.y) }).f;
  }
  const mapChanged = () => { fields.length = 0; };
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
  let bandages = 0; // 'b' is a level's bandage, 'n' an extra one some difficulties add. T.bandageEvery: 2 = only every other level
  function keepBandage(ch) { return bandages < (T.bandagesPerLevel ?? 1) && (ch === 'b' ? G.level % (T.bandageEvery ?? 1) === 0 : (T.bandagesPerLevel ?? 1) > 1) && !!++bandages; }
  function readMap(rows, diaryLines) { // map text -> grid + things standing on it
    const map = rows.map(r => [...r]), creatures = [], items = [], objects = []; let di = 0, start = null;
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      const cx = x + .5, cy = y + .5;
      if (c === 'S') start = [cx, cy];
      else if (c === 'b' || c === 'n') { if (keepBandage(c)) items.push({ kind: 'item', ch: 'b', def: itemDefs.b, x: cx, y: cy }); }
      else if (c === 'B') items.push({ kind: 'battery', x: cx, y: cy });
      else if (c === 'D') { const dl = diaryLines[di++ % Math.max(diaryLines.length, 1)]; items.push({ kind: 'diary', x: cx, y: cy, text: dl?.text || '...', creature: dl?.creature }); }
      else if (defById[c]) creatures.push(mkCreature(defById[c], cx, cy));
      else if (itemDefs[c]) items.push({ kind: 'item', ch: c, def: itemDefs[c], x: cx, y: cy });
      else if (objectDefs[c]) { const def = objectDefs[c]; objects.push({ def, x: x + Math.ceil(def.w) / 2, y: y + Math.ceil(def.h) / 2, acc: 0 }); }
      if (!'#.Exo'.includes(c) && !floors[c] && !hazards[c] && !gates[c]) map[y][x] = '.';
    }));
    return { map, creatures, items, objects, start };
  }
  // A run is everything that carries over between levels. It is plain data, so it can be saved.
  const newRun = () => ({ time: 0, pages: 0, hits: 0, deaths: 0, used: 0 });
  function saveRun() { return { level: G.level, battery: G.startBattery, held: G.startHeld, run: { ...G.startRun } }; }
  function restore(s) {
    G.battery = Math.min(T.batteryMax, Math.max(0, +s.battery || 0)); G.held = itemDefs[s.held] ? s.held : null; G.run = { ...newRun(), ...s.run };
    load(Math.min(levels.length - 1, Math.max(0, s.level | 0)), false, true);
  }
  const place = q => ({ ...q, shots: [], flares: [], rings: [], trail: [], events: [] });
  function load(n, retry = false, keep = false) {
    const wasHurt = G.players.map(P => P.hp < T.healthMax && !retry && !keep);
    G.level = n; bandages = 0; const L = retry && G.L ? G.L : levelAt(n);
    for (const c of L.creatures || []) defById[c.id] = fullCreature(c, data); // mixes made for this level only
    const { start, ...surf } = readMap(L.map, source ? [diary[Math.floor(rng() * diary.length)]] : diary.filter(d => d.level === n)), fresh = !G.run || (n === 0 && !retry && !keep);
    Object.assign(G, { state: 'play', L, loads: G.loads + 1, startPos: start, layers: { surf: place(surf), under: null }, trailN: 0, gateOpen: false, timed: (L.timed || []).map(t => ({ ...t })), remains: [], blood: [], levelTime: 0, deathNote: '', fallen: null });
    if (L.under) { const { start: _, ...u } = readMap(L.under, []); G.layers.under = place(u); }
    for (const P of G.players) {
      Object.assign(P, {
        layer: 'surf', p: { x: start[0], y: start[1] }, grab: null, calmT: 0, near: null, waitT: 0, hp: T.healthMax, lost: null, bandaged: null, graceT: 0, slowT: 0, kb: null, hitFlash: 0, bloodT: 0,
        stamina: T.staminaMax, tired: false, sprinting: false, sneaking: false, lowered: 0, fear: 0, noise: 0, noiseLevel: 0, stepAcc: 0, o2: T.o2Max, switchCd: 0, fade: 0, torchOn: true, torchDim: 0, face: 0,
      });
      if (P.i) as(P.i, () => { for (const [dx, dy] of [[.6, 0], [0, .6], [-.6, 0], [0, -.6]]) if (!blockedAt(start[0] + dx, start[1] + dy, T.playerRadius)) { P.p = { x: start[0] + dx, y: start[1] + dy }; break; } }); // beside your partner, not inside them
      if (fresh) { P.battery = T.batteryMax; P.held = null; }
      if (P.held && itemDefs[P.held].use === 'key') P.held = null; // keys belong to their level
      if (retry) { P.battery = P.startBattery; P.held = P.startHeld; } else { P.startBattery = P.battery; P.startHeld = P.held; } // retry with the torch charge and item you started with
    }
    if (fresh) G.run = newRun();
    if (retry) G.run.pages = G.startRun.pages; G.startRun = { ...G.run };
    mapChanged(); emitAll('level', { level: n, L }); for (const P of G.players) if (wasHurt[P.i] && n > 0) as(P.i, () => think('patchedUp'));
  }
  function switchLayer(to) {
    const empty = l => { if (!G.players.some(P => P !== me && P.layer === l)) Object.assign(G.layers[l], { shots: [], flares: [], rings: [], trail: [], events: [] }); };
    empty(me.layer); empty(to); me.layer = to;
    G.grab = null; G.fade = 1; G.switchCd = T.layerSwitchCd; unstick(G.p); mapChanged();
    emit('texture'); emit('splash', to); think(to === 'under' ? 'dive' : 'surface');
  }

  // ---- noise, light, damage ----
  function emitNoise(x, y, loud, extra) { // loud 0..~1 -> radius in tiles
    G.events.push({ x, y, r: loud * T.noiseRange, t: T.noiseEventSecs, ...extra });
    if (loud >= T.ringMinLoud) G.rings.push({ x, y, r: loud * T.noiseRange, loud, t: 0 });
    if (x === G.p.x && y === G.p.y) G.noiseLevel = Math.min(1, Math.max(G.noiseLevel, loud));
  }
  const dip = k => 1 - G.lowered * (1 - T.sneakTorch[k]); // sneaking points the torch at the ground: 1 held up, down to tunables `sneakTorch`
  const coneHalf = () => T.coneAngleDeg * Math.PI / 360 * dip('angle'), coneReach = () => T.coneRange * (1 - G.torchDim) * dip('reach');
  const beamOn = () => G.torchOn && G.battery > 0;
  function inBeam(x, y) {
    if (!beamOn()) return false;
    const dx = x - G.p.x, dy = y - G.p.y, d = Math.hypot(dx, dy);
    if (d > coneReach()) return false;
    if (d > .4 && Math.abs(wrap(Math.atan2(dy, dx) - G.face)) > coneHalf()) return false;
    return hasLOS(G.p.x, G.p.y, x, y);
  }
  function die(note, by) { G.run.deaths++; G.state = 'dead'; G.deathNote = note; G.killer = by; G.fallen = me.i; emit('dead', note); return true; }
  function hurt(kind, src) { // kind: 'creature' | 'env'. Returns true if it killed you
    if (G.graceT > 0) return false;
    G.hp -= kind === 'env' ? 1 : src.def.damage; G.run.hits++; G.hitFlash = 1; G.graceT = T.hitGraceSecs; G.slowT = T.hitSlowSecs; emit('hurt', { kind });
    if (G.hp <= 0) return die(kind === 'env' ? src.h.death : says(src.def, 'death'), kind === 'env' ? src.h.name : src.def.id);
    emitNoise(G.p.x, G.p.y, T.hazardNoise);
    if (kind === 'creature') {
      G.bandaged = null; G.lost = 'chunk'; const spots = src.def.text.biteWhere, where = spots[Math.floor(rng() * spots.length)]; // where is only for the words
      const at = { x: G.p.x, y: G.p.y }, back = Math.atan2(G.p.y - src.y, G.p.x - src.x) + (rng() - .5) * 2.4; move(at, Math.cos(back) * .3, Math.sin(back) * .3, .2); move(at, Math.cos(back) * .4, Math.sin(back) * .4, .2); move(at, Math.cos(back) * .4, Math.sin(back) * .4, .2);
      G.remains.push({ x: at.x, y: at.y, left: T.devourSecs, kind: G.lost, eaters: 0 });
      emit('limb', G.lost); emit('chat', says(src.def, 'bite', { where }));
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

  // ---- pushing and dragging ----
  const rectBlocked = (o, x, y) => { // would this object fit here?
    const hw = o.def.w / 2 - .02, hh = o.def.h / 2 - .02;
    for (let ty = Math.floor(y - hh); ty <= Math.floor(y + hh); ty++) for (let tx = Math.floor(x - hw); tx <= Math.floor(x + hw); tx++) { const c = G.map[ty]?.[tx]; if (tileSolid(c) || floors[c]?.deep || (c === 'E')) return true; }
    if (G.players.some(P => P !== me && P.layer === me.layer && Math.abs(P.p.x - x) < hw + T.playerRadius && Math.abs(P.p.y - y) < hh + T.playerRadius)) return true; // never crush your partner
    return G.objects.some(q => q !== o && Math.abs(q.x - x) < (q.def.w + o.def.w) / 2 - .02 && Math.abs(q.y - y) < (q.def.h + o.def.h) / 2 - .02);
  };
  function moveObject(o, dx, dy) {
    if (rectBlocked(o, o.x + dx, o.y + dy)) { // help it line up with a tunnel mouth
      const step = Math.abs(dx + dy);
      for (let s = .05; s <= T.alignAssist; s += .05) for (const k of [1, -1]) {
        if (dx ? !rectBlocked(o, o.x + dx, o.y + s * k) && !rectBlocked(o, o.x, o.y + step * k) : !rectBlocked(o, o.x + s * k, o.y + dy) && !rectBlocked(o, o.x + step * k, o.y)) { if (dx) o.y += Math.min(step, s) * k; else o.x += Math.min(step, s) * k; return false; }
      }
      return false;
    }
    const nx = o.x + dx, ny = o.y + dy, hw = o.def.w / 2 + .26, hh = o.def.h / 2 + .26;
    for (const c of G.creatures) if (Math.abs(c.x - nx) < hw && Math.abs(c.y - ny) < hh) { // shoulder monsters aside
      if (Math.abs(c.x - o.x) < o.def.w / 2 && Math.abs(c.y - o.y) < o.def.h / 2) continue;
      const x0 = c.x, y0 = c.y; if (!tileSolid(tile(c.x + dx + Math.sign(dx) * .26, c.y + dy + Math.sign(dy) * .26))) { c.x += dx; c.y += dy; }
      if (c.x === x0 && c.y === y0 && Math.abs(c.x - nx) < hw - .1 && Math.abs(c.y - ny) < hh - .1) return false;
    }
    o.x = nx; o.y = ny; o.acc += Math.abs(dx + dy);
    if (o.def.crush) for (let ty = Math.floor(o.y - 1); ty <= o.y + 1; ty++) for (let tx = Math.floor(o.x - 1); tx <= o.x + 1; tx++) if (hazards[G.map[ty]?.[tx]]?.kind === 'floor' && Math.abs(tx + .5 - o.x) < o.def.w / 2 + .35 && Math.abs(ty + .5 - o.y) < o.def.h / 2) { G.map[ty][tx] = '.'; emit('texture'); emit('crush'); }
    if (o.acc > .5) { o.acc = 0; mapChanged(); emit('scrape', o.def); emitNoise(G.p.x, G.p.y, o.def.noise); }
    return true;
  }
  const hitObject = (x, y, r) => objectAt(x - r, y - r) || objectAt(x + r, y - r) || objectAt(x - r, y + r) || objectAt(x + r, y + r);
  const tilesBlock = (x, y, r) => [[-r, -r], [r, -r], [-r, r], [r, r]].some(([ox, oy]) => tileSolid(tile(x + ox, y + oy)));
  function movePlayer(dx, dy) {
    const p = G.p, r = T.playerRadius, g = G.grab;
    for (const [ax, ay] of [[dx, 0], [0, dy]]) {
      if (!ax && !ay) continue;
      const k = g ? g.def.push : 1, mx = ax * k, my = ay * k, o = hitObject(p.x + mx, p.y + my, r);
      if (tilesBlock(p.x + mx, p.y + my, r)) continue;
      if (o) { const q = g ? 1 : o.def.push; if (moveObject(o, mx * q, my * q) && !hitObject(p.x + mx * q, p.y + my * q, r)) { p.x += mx * q; p.y += my * q; } G.pushing = o; }
      else { p.x += mx; p.y += my; if (g) { moveObject(g, mx, my); G.pushing = g; } }
    }
    if (g && gapTo(g) > T.grabReach + .25) G.grab = null;
  }
  const gapTo = o => Math.hypot(Math.max(0, Math.abs(G.p.x - o.x) - o.def.w / 2), Math.max(0, Math.abs(G.p.y - o.y) - o.def.h / 2)) - T.playerRadius;

  // ---- the free hand: one item at a time (the other hand holds the torch) ----
  function shove() {
    if (G.tired || G.stamina < T.shoveCost) return think('tooTired');
    G.stamina -= T.shoveCost; G.shoveT = .25; emitNoise(G.p.x, G.p.y, T.shoveNoise); let hit = false;
    for (const c of G.creatures) {
      const d = dist(c, G.p); if (d > T.shoveRange || !hasLOS(G.p.x, G.p.y, c.x, c.y) || (d > .3 && Math.abs(wrap(Math.atan2(c.y - G.p.y, c.x - G.p.x) - G.face)) > T.shoveArcDeg * Math.PI / 360)) continue;
      if (c.def.heavy || c.shoveCd > 0) { think(c.def.heavy ? 'heavy' : 'braced'); continue; }
      stagger(c, T.shoveStunSecs, Math.atan2(c.y - G.p.y, c.x - G.p.x)); c.shoveCd = c.def.braceSecs; hit = true;
    }
    emit('shove', hit);
  }
  function stagger(c, secs, a) { const k = T.shoveKnock * c.def.knockMult; c.stun = Math.max(c.stun || 0, secs * c.def.stunMult); c.kb = { vx: Math.cos(a) * k, vy: Math.sin(a) * k, t: .16 }; c.target = null; }
  function useHeld(aimDist) {
    const ch = G.held, it = itemDefs[ch], swimming = G.layer === 'under'; let used = true;
    if (it.use === 'throw') {
      if (swimming) { think('noThrow'); return; }
      const reach = Math.max(1.2, Math.min(T.throwRange, aimDist ?? T.throwRange));
      G.shots.push({ ch, def: it, x: G.p.x, y: G.p.y, vx: Math.cos(G.face) * T.throwSpeed, vy: Math.sin(G.face) * T.throwSpeed, left: reach, spin: 0 }); emit('throw', it);
    } else if (it.use === 'drink') { G.calmT = it.calmSecs; G.fear = 0; G.stamina = T.staminaMax; G.tired = false; emit('drink'); think('tonic'); }
    else if (it.use === 'heal') { if (G.hp >= T.healthMax) { think('notHurt'); return; } G.hp = Math.min(T.healthMax, G.hp + it.heal); G.bandaged = G.lost || 'cut'; emit('heal'); think('bandaged'); }
    else if (it.use === 'breathe') { if (!swimming) { think('saveAir'); return; } G.o2 = Math.min(T.o2Max, G.o2 + it.air); emit('drink'); think('air'); }
    else { used = false; think(it.use === 'key' ? 'needsDoor' : 'notNow'); }
    if (used) { G.held = null; G.run.used++; }
  }
  function dropHeld() { // drop, or swap with the item at your feet
    const swap = G.near, ch = G.held;
    if (swap) { G.items = G.items.filter(i => i !== swap); G.held = swap.ch; emit('grab', swap.def); tell('swapped', itemWords(swap.def)); } else G.held = null;
    if (ch) G.items.push({ kind: 'item', ch, def: itemDefs[ch], x: G.p.x, y: G.p.y, skip: me });
    if (!swap && ch) emit('drop');
  }
  function land(s) {
    const { def } = s, wet = floors[tile(s.x, s.y)]?.deep;
    if (def.noise) emitNoise(s.x, s.y, def.noise, { thrown: true }); emit('land', { def, x: s.x, y: s.y, wet });
    if (wet) return;
    if (def.keep) G.items.push({ kind: 'item', ch: s.ch, def, x: s.x, y: s.y });
    if (def.light) G.flares.push({ x: s.x, y: s.y, r: def.light.r, t: def.light.secs });
    if (def.bait) G.remains.push({ x: s.x, y: s.y, left: def.bait, full: def.bait, kind: 'bait', eaters: 0 });
  }
  function stepShots(dt) {
    G.flares = G.flares.filter(f => (f.t -= dt) > 0); G.trail = G.trail.filter(q => (q.t -= dt) > 0); G.rings = G.rings.filter(q => (q.t += dt) < T.ringSecs);
    G.shots = G.shots.filter(s => {
      for (let i = 0; i < 4; i++) {
        const nx = s.x + s.vx * dt / 4, ny = s.y + s.vy * dt / 4; s.left -= T.throwSpeed * dt / 4;
        if (s.left <= 0 || solid(nx, ny)) { land(s); return false; }
        s.x = nx; s.y = ny;
        const c = s.def.stun && G.creatures.find(q => dist(q, s) < .5); if (c) { if (!c.def.heavy) stagger(c, s.def.stun, Math.atan2(s.vy, s.vx)); emit('hitCreature', c); land(s); return false; }
      }
      return true;
    });
  }

  // ---- locked doors, pressure plates and grates ----
  function atDoor() { // true while you stand at a locked door, or have just opened it
    const p = G.p, r = T.playerRadius + .3;
    for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (gates[tile(p.x + ox, p.y + oy)]?.opens === 'key') {
      if (G.held && itemDefs[G.held].use === 'key') {
        const q = [[Math.floor(p.x + ox), Math.floor(p.y + oy)]], ch = tile(p.x + ox, p.y + oy);
        while (q.length) { const [x, y] = q.pop(); if (G.map[y]?.[x] !== ch) continue; G.map[y][x] = '.'; q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
        G.held = null; mapChanged(); emit('texture'); emit('door'); tell('unlocked');
      } else if (!(G.lockT > G.now)) { G.lockT = G.now + 5; tell('locked'); emit('locked'); }
      return true;
    }
    return false;
  }
  function stepPlates() { // called for someone on the surface
    if (!G.L.map.some(row => row.includes('p'))) return;
    const feet = G.players.filter(P => P.layer === 'surf').map(P => P.p);
    let all = true, inGate = false;
    for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[y].length; x++) {
      const g = gates[G.map[y][x]]; if (!g) continue; const cx = x + .5, cy = y + .5;
      if (g.plate && !(feet.some(p => Math.hypot(cx - p.x, cy - p.y) < .6) || G.objects.some(o => Math.abs(o.x - cx) < o.def.w / 2 + .2 && Math.abs(o.y - cy) < o.def.h / 2 + .2))) all = false;
      if (g.opens === 'plate' && [...feet, ...G.creatures].some(e => Math.abs(e.x - cx) < .8 && Math.abs(e.y - cy) < .8)) inGate = true;
    }
    const open = all || (G.gateOpen && inGate);
    if (open !== G.gateOpen) { G.gateOpen = open; mapChanged(); emit('texture'); emit('gate', open); }
  }

  // ---- monsters: one step each, driven by traits ----
  function flit(c, dt, d) { // never stops, bounces off walls, circles whatever it likes (torch first, then wall fires)
    const D = c.def; c.cool = Math.max(0, (c.cool || 0) - dt); if (c.hd === undefined) c.hd = rng() * 6.28; c.ph = (c.ph || 0) + dt;
    let tgt = null;
    const flare = G.flares.find(f => dist(f, c) < D.lightRange); if (flare) tgt = [flare.x, flare.y];
    else if (beamOn() && d < T.creatureSense * D.torchPull) tgt = [G.p.x, G.p.y];
    else if (G.layer === 'surf') { let bd = D.lightRange; for (const L of G.L.lights || []) { const ld = dist(L, c); if (ld < bd) { bd = ld; tgt = [L.x, L.y]; } } }
    let want = c.hd, steer = 0;
    if (tgt && c.cool <= 0) {
      const ta = Math.atan2(tgt[1] - c.y, tgt[0] - c.x), td = Math.hypot(tgt[0] - c.x, tgt[1] - c.y); c.side = c.side || (rng() < .5 ? 1 : -1);
      want = td < D.orbit ? ta + c.side * Math.PI / 2 * (td < D.orbit * .5 ? 1.7 : 1) : ta; steer = D.flitTurn;
    }
    c.hd += wrap(want - c.hd) * Math.min(1, dt * steer) + (rng() - .5) * D.flitJitter * dt * 14 + Math.sin(c.ph * 7) * dt * 2.2;
    const sp = D.speed * (1 + Math.sin(c.ph * 5.3) * D.speedWobble), nx = c.x + Math.cos(c.hd) * sp * dt, ny = c.y + Math.sin(c.hd) * sp * dt, r = .26;
    const bx = blockedAt(nx, c.y, r), by = blockedAt(c.x, ny, r);
    if (bx) c.hd = Math.PI - c.hd + (rng() - .5) * .6; if (by) c.hd = -c.hd + (rng() - .5) * .6;
    if (!bx) c.x = nx; if (!by) c.y = ny; c.ang = c.hd;
  }
  function roam(c, dt) { // aimless: random-walk heading, ignores the player
    const sp = c.def.speed * dt; c.ang += (rng() - .5) * dt * c.def.wanderTurn; const cx = Math.cos(c.ang), cy = Math.sin(c.ang);
    if (solid(c.x + cx * (sp + .4), c.y + cy * (sp + .4))) c.ang += 1.6 + rng() * 1.5; else { c.x += cx * sp; c.y += cy * sp; }
    let px = c.x, py = c.y;
    for (const s of c.segs || []) { const dx = s.x - px, dy = s.y - py, sd = Math.hypot(dx, dy) || 1; const gap = c.def.segmentGap; if (sd > gap) { s.x = px + dx / sd * gap; s.y = py + dy / sd * gap; } px = s.x; py = s.y; }
  }
  // A call: noise-hearers run to it (it is a noise), everything else near by wakes and searches there for a while.
  function callOthers(c) {
    const r = c.def.call; c.callCd = c.def.callEverySecs; let woken = 0;
    G.events.push({ x: c.x, y: c.y, r, t: .5, from: c }); G.rings.push({ x: c.x, y: c.y, r, loud: r / T.noiseRange, t: 0, call: true });
    for (const o of G.creatures) {
      if (o === c || o.go || o.stun > 0 || dist(o, c) > r) continue;
      if (o.def.traits.includes('hearsNoise')) { o.woke = 1.2; woken++; } else if (o.def.wakes) { o.woke = 1.2; o.search = { t: o.def.searchSecs, x: c.x, y: c.y, f: flowField(c.x, c.y) }; woken++; }
    }
    emit('call', { c, woken });
  }
  function search(c, speed, dt) {
    const s = c.search; if ((s.t -= dt) <= 0) { c.search = null; return; }
    if (c.lit && c.def.traits.includes('freezeWhenLit')) return;
    if (Math.hypot(s.x - c.x, s.y - c.y) < .4 || !walkTowards(c, s.x, s.y, s.f, speed)) { // look somewhere else close by
      for (let i = 0; i < 8; i++) { const x = Math.floor(c.x + (rng() - .5) * 7) + .5, y = Math.floor(c.y + (rng() - .5) * 7) + .5; if (!solid(x, y)) { s.x = x; s.y = y; s.f = flowField(x, y); return; } }
    }
  }
  // Two players: it goes for the nearest one it cares about, and changes its mind only when the other is clearly nearer.
  function choose(c, here) {
    if (here.length < 2) return here[0];
    const tr = c.def.traits, wants = P => (tr.includes('bloodOnly') || tr.includes('smellsBlood') && P.hp < T.healthMax ? P.hp < T.healthMax : tr.includes('knowsWhenScared') ? P.fear >= (c.def.scaredAt ?? T.fearThreshold) : tr.includes('drawnToLight') ? P.torchOn && P.battery > 0 : true);
    const far = P => as(P.i, () => Math.min(fieldAt(playerField(), c.x, c.y), 999)) + (wants(P) ? 0 : 1000) - (c.prey === P ? T.preyLoyalty : 0);
    return (c.prey = here.reduce((a, b) => (far(b) < far(a) ? b : a)));
  }
  function thinkCreature(c, dt, here) { // here: the players on its layer
    me = choose(c, here); const prey = me, away = here.map(P => dist(c, P.p));
    const D = c.def, tr = D.traits, p = G.p, d = dist(c, p), field = playerField(), path = fieldAt(field, c.x, c.y), speed = D.speed * (T.monsterSpeedMult ?? 1) * dt;
    const by = here.find(P => as(P.i, () => inBeam(c.x, c.y))); // whose torch is on it
    c.lit = !!by || G.flares.some(f => dist(f, c) < f.r * .8 && hasLOS(f.x, f.y, c.x, c.y));
    c.shoveCd = Math.max(0, (c.shoveCd || 0) - dt);
    if (c.kb) { move(c, c.kb.vx * dt, c.kb.vy * dt, .28); if ((c.kb.t -= dt) <= 0) c.kb = null; }
    if (c.stun > 0) { c.stun -= dt; c.go = false; return false; }
    // feeding: eaters go to the nearest remains and devour them, ignoring the player
    c.feed = null;
    if (D.eats && G.remains.length) {
      let r = null, rd = D.feedRange; for (const q of G.remains) { const qd = dist(q, c); if (qd < rd) { rd = qd; r = q; } }
      if (r) {
        if (rd > D.feedReach) { r.field ??= flowField(r.x, r.y); if (walkTowards(c, r.x, r.y, r.field, speed)) return false; } else { r.eaters++; c.feed = r; return false; }
      }
    }
    let go = path < T.creatureSense * D.senseMult, tx = p.x, ty = p.y, tf = field;
    if (tr.includes('smellsBlood') && G.hp < T.healthMax && path < D.smellRange) go = true;
    if (tr.includes('freezeWhenLit') && c.lit) go = false;
    if (tr.includes('hearsNoise')) { // goes to the nearest audible noise, else stays put
      let best = null;
      for (const e of G.events) { if (e.from === c) continue; const ed = dist(e, c); if (ed < e.r * D.hearMult && (!best || ed < best.d)) best = { e, d: ed }; }
      if (best && (!c.target || Math.hypot(best.e.x - c.target.x, best.e.y - c.target.y) > .3)) { c.target = { x: best.e.x, y: best.e.y, f: flowField(best.e.x, best.e.y) }; c.trailN = best.e.n ?? c.trailN; }
      if (c.target && Math.hypot(c.target.x - c.x, c.target.y - c.y) < .35) {
        c.target = null;
        if (tr.includes('followsTrail')) { // step by step along the newer echoes of loud footsteps
          const q = G.trail.find(q => q.n > (c.trailN || 0) && dist(q, c) < D.trailReach); if (q) { c.trailN = q.n; c.target = { x: q.x, y: q.y, f: flowField(q.x, q.y) }; }
        }
      }
      if (c.target) { go = true; tx = c.target.x; ty = c.target.y; tf = c.target.f; } else if (!(tr.includes('smellsBlood') && G.hp < T.healthMax && path < D.smellRange)) go = false;
    }
    if (tr.includes('knowsWhenScared') && G.fear < (D.scaredAt ?? T.fearThreshold)) go = false;
    if (tr.includes('relentless')) go = true;
    if (tr.includes('bloodOnly') && G.hp >= T.healthMax) go = false;
    if (tr.includes('drainsTorch')) here.forEach((P, i) => { if (away[i] < D.range && P.torchOn && P.battery > 0) P.battery = Math.max(0, P.battery - D.drain * dt); });
    if (tr.includes('bounces')) { flit(c, dt, d); go = false; }
    if (tr.includes('roamsRandomly')) { roam(c, dt); go = false; }
    if (go) {
      if (tr.includes('fleeWhenLit') && c.lit) { const from = (by || prey).p, a = Math.atan2(c.y - from.y, c.x - from.x); c.ang = a; move(c, Math.cos(a) * speed, Math.sin(a) * speed, .28); }
      else if (!walkTowards(c, tx, ty, tf, speed)) { go = false; c.target = null; }
    }
    c.go = go; c.callCd = Math.max(0, (c.callCd || 0) - dt); c.woke = Math.max(0, (c.woke || 0) - dt);
    if (go) c.search = null; else if (c.search) search(c, speed, dt);
    // a monster that starts hunting you near by gives itself away, and calls the others
    c.vt -= dt; const near = d < D.voiceRange && go, [soon, late] = D.voiceEverySecs;
    if (near && !c.near) { emit('voice', { c, alert: true }); c.vt = soon; if (D.call && c.callCd <= 0) callOthers(c); }
    else if (d < D.voiceRange && c.vt <= 0) { emit('voice', { c }); c.vt = soon + rng() * (late - soon); }
    c.near = near;
    for (const [i, P] of here.entries()) {
      me = P; let hitD = away[i]; for (const s of c.segs || []) hitD = Math.min(hitD, dist(s, P.p)); if (hitD >= D.touchRange) continue;
      if (D.touch === 'drain') { if (!(c.cool > 0)) { const had = G.battery; G.battery = Math.max(0, had - D.steal); c.cool = D.stealEverySecs; c.hd = Math.atan2(c.y - P.p.y, c.x - P.p.x); emit('say', { t: says(D, 'drain'), s: D.text.secs }); emit('drain', { had }); } }
      else if (hurt('creature', c)) return true;
    }
    return false;
  }

  // ---- one step of the world ----
  function pace(dt, input) { // how you want to move this step, and how far you can
    let { ix = 0, iy = 0 } = input; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    const p = G.p, swimming = G.layer === 'under', fl = floors[tile(p.x, p.y)];
    if (G.tired && G.stamina >= T.staminaResumeAt) G.tired = false;
    const sprinting = G.sprinting = !swimming && !!input.sprint && m > 0 && !G.tired && G.stamina > 0;
    const sneaking = G.sneaking = !!input.sneak && !input.sprint, to = sneaking ? 1 : 0, most = dt / T.sneakTorch.secs; G.lowered += Math.max(-most, Math.min(most, to - G.lowered));
    if (sprinting) { G.stamina = Math.max(0, G.stamina - T.staminaDrainPerSec * dt); if (G.stamina <= 0) G.tired = true; }
    else G.stamina = Math.min(T.staminaMax, G.stamina + T.staminaRegenPerSec * (m > .1 ? .6 : 1.6) * dt);
    G.graceT = Math.max(0, G.graceT - dt); G.slowT = Math.max(0, G.slowT - dt); G.hitFlash = Math.max(0, G.hitFlash - dt / T.damageFlashSecs);
    const sp = T.playerSpeed * (fl?.speed ?? 1) * (sprinting ? T.sprintMult : sneaking ? T.sneakMult : 1) * (swimming ? T.swimMult : 1) * (G.slowT > 0 ? T.hitSlowMult : 1) * dt;
    return { ix, iy, m, sp, fl, swimming, sprinting };
  }
  function turnTo(dt, input, { ix, iy, m, sprinting }) {
    const way = Math.atan2(iy, ix); // running turns you, and your torch, the way you go; a shove or throw still goes where you aim
    if (sprinting && !input.act && !(G.shoveT > 0)) { const off = wrap(way - G.face), most = T.runTurnPerSec * dt; G.face = wrap(G.face + Math.max(-most, Math.min(most, off))); }
    else if (input.aim != null) G.face = input.aim; else if (m > .1) G.face = way;
  }
  function bleed(dt) {
    const p = G.p; if (G.hp < T.healthMax && (G.bloodT -= dt) <= 0) { G.blood.push({ x: p.x + (rng() - .5) * .2, y: p.y + (rng() - .5) * .2, r: .04 + rng() * .05 }); if (G.blood.length > 120) G.blood.shift(); G.bloodT = T.bloodDripSecs; }
  }
  function stepPlayer(dt, input) { // false: this player's turn ended early (dived, surfaced or died)
    const go = pace(dt, input), { ix, iy, m, sp, fl, swimming, sprinting } = go, p = G.p;
    G.pushing = null; if (G.grab && !input.hold) G.grab = null;
    movePlayer(ix * sp, iy * sp);
    if (G.kb) { move(p, G.kb.vx * dt, G.kb.vy * dt, T.playerRadius); if ((G.kb.t -= dt) <= 0) G.kb = null; }

    // water
    G.switchCd = Math.max(0, G.switchCd - dt); G.fade = Math.max(0, G.fade - dt / T.layerFadeSecs);
    const here = tile(p.x, p.y);
    if (!swimming && floors[here]?.deep && G.switchCd <= 0) { switchLayer('under'); return false; }
    if (swimming) {
      if (here === 'x' && G.switchCd <= 0) { switchLayer('surf'); return false; }
      G.o2 = Math.max(0, Math.min(T.o2Max, G.o2 + (here === 'o' ? T.o2RefillPerSec : -T.o2DrainPerSec) * dt));
      if (G.o2 <= 0) { die(t('death.drowned'), 'air'); return false; }
    } else G.o2 = Math.min(T.o2Max, G.o2 + T.o2RefillPerSec * dt);

    const hz = hazardAt(); if (hz && !G.kb && hurt('env', hz)) return false;
    bleed(dt);

    // footsteps
    G.noise = Math.min(1, m); G.stepAcc += G.noise * sp;
    if (G.stepAcc > T.stepDistance) {
      G.stepAcc = 0;
      if (!swimming) {
        let loud = T.stepNoise * (fl?.noise ?? 1) * (sprinting ? T.sprintNoiseMult : G.sneaking ? T.sneakNoiseMult : 1);
        if (fl?.snap) { loud = fl.snap * T.stepNoise; G.map[Math.floor(p.y)][Math.floor(p.x)] = '.'; emit('texture'); tell('snap'); emit('step', 'twig'); }
        else emit('step', fl?.sound || 'stone');
        if (loud >= T.trailMinLoud) { G.trail.push({ x: p.x, y: p.y, t: T.trailSecs, n: ++G.trailN }); emitNoise(p.x, p.y, loud, { n: G.trailN }); } // loud steps leave a trail to follow
        else if (loud > 0) emitNoise(p.x, p.y, loud);
      }
    }
    G.noiseLevel = Math.max(0, G.noiseLevel - T.noiseDecayPerSec * dt);

    // torch
    turnTo(dt, input, go);
    if (input.torch) { G.torchOn = !G.torchOn; emit('torch', G.torchOn); }
    if (beamOn()) G.battery = Math.max(0, G.battery - T.batteryDrainPerSec * dt);

    // free hand
    G.shoveT = Math.max(0, (G.shoveT || 0) - dt); G.calmT = Math.max(0, G.calmT - dt);
    if (input.act) { if (G.held) useHeld(input.aimDist); else { G.grab = G.objects.find(o => gapTo(o) < T.grabReach && !G.players.some(P => P.grab === o)) || null; if (!G.grab) shove(); } }
    if (input.drop) dropHeld();
    return true;
  }
  function pickUp() { // and notice what is at your feet
    const p = G.p; G.near = null;
    G.items = G.items.filter(it => {
      const d = dist(it, p); if (d > T.reach) { if (d > T.reach + .3 && it.skip === me) it.skip = null; return true; }
      if (it.kind === 'item') {
        if (it.skip === me) return true; // you have just put it down: your partner may take it
        if (G.held) { G.near = it; return true; }
        G.held = it.ch; emit('grab', it.def); tell('grabbed', itemWords(it.def)); return false;
      }
      if (it.kind === 'battery') { if (G.battery > T.batteryMax - 1) return true; G.battery = Math.min(T.batteryMax, G.battery + T.batteryPickup); emit('pickup', it); tell('battery', { n: T.batteryPickup }); }
      else { G.run.pages++; emitAll('pickup', it); emitAll('say', { t: it.text }); }
      return false;
    });
  }
  function step(dt, input) { // input: one player's, or a list with one for each
    if (G.state === 'play') { try { stepAll(dt, [input].flat()); } finally { me = G.players[viewer]; } }
  }
  function stepAll(dt, inputs) {
    G.now += dt; G.levelTime += dt; G.run.time += dt;
    const up = []; for (const P of G.players) { me = P; if (stepPlayer(dt, inputs[P.i] || {})) up.push(P); if (G.state !== 'play') return; }
    if (!up.length) return;
    const places = [...new Set(up.map(P => P.layer))].map(l => up.filter(P => P.layer === l));
    for (const [first] of places) { me = first; stepShots(dt); }
    const free = up.filter(P => { me = P; return !atDoor(); }).find(P => P.layer === 'surf'); if (free) { me = free; stepPlates(); }

    // monsters
    for (const tm of G.timed) if (G.levelTime > tm.after && !tm.done) {
      const D = defById[tm.id]; tm.done = true; G.layers.surf.creatures.push(mkCreature(D, ...G.startPos));
      emitAll('chat', says(D, 'arriveThought')); emitAll('say', { t: says(D, 'arrive'), s: D.text.secs });
    }
    for (const P of up) { me = P; G.torchDim = 0; for (const c of G.creatures) if (c.def.traits.includes('dimsTorch')) G.torchDim = Math.max(G.torchDim, Math.max(0, 1 - dist(c, P.p) / c.def.range) * c.def.dim); }
    for (const group of places) for (const c of (G.layers[group[0].layer] || G.layers.surf).creatures) if (thinkCreature(c, dt, group)) return;
    for (const q of G.remains) { if (q.eaters > 0) q.left -= dt; q.eaters = 0; }
    G.remains = G.remains.filter(q => q.left > 0);
    for (const P of up) {
      me = P; let nearest = 99; for (const c of G.creatures) nearest = Math.min(nearest, dist(c, P.p));
      const threat = Math.max(0, 1 - nearest / T.fearRange);
      G.fear = threat > G.fear ? Math.min(1, G.fear + T.fearRisePerSec * dt * (.4 + threat)) : Math.max(0, G.fear - T.fearFallPerSec * dt);
      if (G.calmT > 0) G.fear = 0;
    }
    for (const [first] of places) { me = first; G.events = G.events.filter(e => (e.t -= dt) > 0); }
    for (const P of up) { me = P; pickUp(); }

    const out = up.filter(P => { me = P; return tile(P.p.x, P.p.y) === 'E'; });
    if (out.length === G.players.length) { me = G.players[viewer]; if (source || G.level + 1 < levels.length) load(G.level + 1); else { G.state = 'win'; emitAll('win'); } }
    else for (const P of out) if (!(P.waitT > G.now)) { me = P; P.waitT = G.now + 6; tell('waitAtExit'); }
  }
  // The screen of a player who joined someone else's game (coop.js). It moves you at once and lets what fades fade;
  // everything that matters is worked out on the other computer and arrives a moment later.
  function guess(dt, input) {
    if (G.state !== 'play') return;
    G.now += dt; G.levelTime += dt; const go = pace(dt, input); move(G.p, go.ix * go.sp, go.iy * go.sp, T.playerRadius); turnTo(dt, input, go); G.noise = Math.min(1, go.m);
    for (const P of G.players) as(P.i, () => { bleed(dt); G.fade = Math.max(0, G.fade - dt / T.layerFadeSecs); });
    for (const q of [...G.flares, ...G.trail]) q.t -= dt; for (const q of G.rings) q.t += dt;
  }

  return { G, get viewer() { return viewer; }, load, step, guess, setPlayers, as, saveRun, restore, setSource, solid, opaque, gapTo, objectAt, tileSolid, inBeam, dip, coneHalf, coneReach, flowField, fieldAt, hasLOS, clearWalk, defById, tile };
}

export function seededRng(seed) { // small repeatable random generator (mulberry32)
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
