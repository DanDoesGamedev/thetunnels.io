// Two players, two computers, one game. The host's computer plays the real game for both (sim.js). The guest's sends what
// it presses, and gets back many times a second what the world looks like from where the guest stands. No drawing or DOM here.

import { packRot, unpackRot } from './rot.js';

import { mossLight } from './plants.js';

import { packLook, unpackLook } from './hunters.js';

const FIELDS = ['layer', 'hp', 'battery', 'stamina', 'tired', 'sprinting', 'sneaking', 'lowered', 'fear', 'noise', 'noiseLevel', 'o2', 'torchOn', 'torchDim', 'face', 'lost', 'bandaged', 'graceT', 'slowT', 'hitFlash', 'shoveT', 'calmT', 'held', 'fade', 'choke', 'rotT', 'squeeze', 'webT', 'shock', 'cranking', 'vineN', 'vineX', 'vineY', 'thick', 'coldT', 'fog', 'stone'];
const LOCAL = new Set(['face', 'sprinting', 'sneaking', 'lowered', 'noise']); // the guest's own screen knows these first
const WORLD = new Set(['texture', 'level', 'dead', 'win', 'left', 'gate', 'door', 'land', 'hitCreature', 'voice', 'call', 'signal', 'maul', 'roar', 'scrape', 'crush', 'wall', 'glow', 'scatter', 'scorch', 'spit', 'splat', 'crank', 'rustle', 'echo', 'strain', 'planks', 'plank', 'fellIn', 'tide', 'lever', 'tick', 'valve', 'gurgle', 'scream', 'crash', 'snatch', 'cart', 'hiss', 'blast', 'slide', 'puff', 'budOpens', 'budShuts', 'mossLit', 'beam', 'smear', 'needles', 'stick', 'sprayed', 'song', 'thornStirs', 'thornOpens', 'beamTurns', 'sealLit', 'chime', 'knockLight', 'gemRings', 'logRolls', 'logStops', 'pillar', 'clack', 'sheds', 'crunch', 'echoRuns', 'trick', 'caughtOut', 'stoneFalls', 'sondeEcho', 'blooms', 'sap', 'wilts', 'eggShakes', 'hatches', 'orangeMist', 'blinded', 'woodStops', 'gazeFinds', 'linked', 'hiveCalls', 'hiveWhole', 'jolted']); // happens to the place, not to one player
const NEARBY = new Set(['land', 'hitCreature', 'voice', 'call', 'signal', 'maul', 'roar', 'scrape', 'crush', 'wall', 'glow', 'scatter', 'scorch', 'spit', 'splat', 'crank', 'rustle', 'echo', 'strain', 'planks', 'plank', 'fellIn', 'lever', 'tick', 'scream', 'crash', 'snatch', 'cart', 'hiss', 'blast', 'slide', 'puff', 'budOpens', 'budShuts', 'mossLit', 'beam', 'smear', 'needles', 'stick', 'sprayed', 'song', 'thornStirs', 'thornOpens', 'beamTurns', 'sealLit', 'chime', 'knockLight', 'gemRings', 'logRolls', 'logStops', 'pillar', 'clack', 'sheds', 'crunch', 'echoRuns', 'trick', 'caughtOut', 'stoneFalls', 'sondeEcho', 'blooms', 'sap', 'wilts', 'eggShakes', 'hatches', 'orangeMist', 'blinded', 'woodStops', 'gazeFinds', 'linked', 'hiveCalls', 'hiveWhole', 'jolted']); // only for those on the same layer
export const isWorld = type => WORLD.has(type);
const num = v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

// Both computers must have the same levels and rules. A cached old page would not.
export function fingerprint(all) { const data = all.plain || all; let h = 5381; for (const c of JSON.stringify([data.tunables, data.levels, data.creatures, data.creatureDefaults, data.items, data.objects, data.floors, data.gates, data.biomes, data.route, data['level-order'], data.coop])) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(36); }

const ids = new WeakMap(); let lastId = 0;
const idOf = o => { if (!ids.has(o)) ids.set(o, ++lastId); return ids.get(o); };

export function createHost(sim, data) {
  const G = sim.G, C = data.coop; let sent = {}, loads = -1, events = [], input = {}, press = {}, seen = 0, age = 99;
  const pack = (type, v) => { // things in the game travel as their number or name
    if (v?.c) return { ...v, c: G.creatures.indexOf(v.c) };
    if (type === 'scorch') return { x: v.x, y: v.y };
    if (type === 'pickup') return { kind: v.kind, creature: v.creature, id: v.id };
    if (type === 'hitCreature') return null;
    if (type === 'land') return { def: v.def.id, x: num(v.x), y: num(v.y), wet: !!v.wet };
    return v?.id ? { id: v.id } : v; // grab, throw, scrape
  };
  return {
    event(type, v, who) { if (type !== 'texture' && type !== 'level' && !(NEARBY.has(type) && G.players[sim.eyeOf(1)].layer !== G.layer)) events.push([type, pack(type, v) ?? null, who]); },
    receive(m) { // what the guest pressed
      const n = q => (Number.isFinite(q) ? q : 0), opt = q => (Number.isFinite(q) ? q : undefined); if (!(m.n > seen)) return; seen = m.n; age = 0;
      input = { ix: n(m.ix), iy: n(m.iy), aim: opt(m.aim) ?? null, aimDist: opt(m.d), sprint: !!m.s, sneak: !!m.k, hold: !!m.h, thumbs: !!m.f }; for (const k of ['torch', 'act', 'drop']) if (m[k]) press[k] = true;
    },
    take(dt) { if ((age += dt) > C.staleSecs) input = {}; const q = { ...input, ...press }; press = {}; return q; }, // a press counts once, however late it arrives
    fresh() { sent = {}; seen = 0; events = []; }, // the guest starts from nothing
    snapshot() {
      if (loads !== G.loads) { loads = G.loads; sent = {}; }
      const out = sim.as(sim.eyeOf(1), () => { // what the guest sees: their partner's view once they are out
        const w = G.layer, rows = G.map.map(r => r.join('')), key = rows.join('/'), m = sent[w] === key ? undefined : rows; sent[w] = key; const K = sent[w + 'Rot'] === G.rot.v ? undefined : packRot(G.rot); sent[w + 'Rot'] = G.rot.v; const grown = G.moss.v + '/' + G.vines.v, green = sent[w + 'Green'] === grown ? undefined : [packRot(G.moss), packRot(G.vines)]; sent[w + 'Green'] = grown; const webs = G.webs.length, spun = (sent[w + 'webs'] ?? 0) !== webs ? G.webs.flatMap(q => [num(q.x), num(q.y)]) : undefined; sent[w + 'webs'] = webs;
        const list = (a, f) => a.map(o => [idOf(o), ...f(o).map(num)]);
        return {
          a: seen, A: num(age), n: G.loads, l: G.level, s: G.state, t: num(G.levelTime), g: G.gateOpen, f: G.fallen, fe: G.fell ? 1 : 0, gk: G.players.map(P => P.gunk), sc: list(G.scent, q => [q.x, q.y, q.t]), d: G.deathNote, r: G.run, w, m, K, green, moss: G.moss.cells.size ? [[...G.moss.glow].flatMap(([k, t]) => [k, num(t)]), [...G.moss.shown.keys()]] : undefined, smoke: list(G.smoke, q => [q.x, q.y, q.r, q.t]), pods: G.pods.map(o => [num(o.x), num(o.y), o.plant, o.open ? 1 : 0]), webs: spun, blobs: list(G.blobs, q => [q.x, q.y, q.dart || 0, q.ang || 0]),
          P: G.players.map(P => [num(P.p.x), num(P.p.y), P.near ? idOf(P.near) : 0, P.grab ? G.layers[P.layer].objects.indexOf(P.grab) : -1, ...FIELDS.map(k => num(P[k]))]),
          c: G.creatures.map(c => [c.def.id, num(c.x), num(c.y), num(c.ang), (c.lit ? 1 : 0) + (c.go ? 2 : 0) + (c.within ? 4 : 0) + (c.aimT > 0 ? 8 : 0) + (c.hp < c.def.health ? 64 : 0) + (c.busy > 0 ? 128 : 0) + (c.gape != null ? 16 : 0) + (c.broken ? 32 : 0) + (c.webT > 0 || c.silk > 0 ? 256 : 0) + (c.folded > 0 ? 512 : 0) + (c.hid ? 1024 : 0) + (c.sings ? 2048 : 0) + (c.linked ? 4096 : 0), num(Math.max(0, c.stun || 0)), num(c.woke || 0), c.feed ? idOf(c.feed) : 0, c.segs ? c.segs.flatMap(s => [num(s.x), num(s.y)]) : 0, num(c.size || 0), num(c.settle || 0), c.carry && !c.carry.loose ? c.carry.q.ch || c.carry.q.kind : 0, packLook(c) && packLook(c).map(num)]),
          o: G.objects.map(o => [num(o.x), num(o.y), o.gunk > 0 ? 1 : 0]), W: G.walls.map(w => (w.whole ? -1 : w.hits)), C: G.caps.map(q => [num(q.warm), num(q.t)]), x: G.traps.map(q => [num(q.arm), num(q.up)]), M: G.lamps.map(q => num(q.t)), J: [G.gems.turners.map(o => o.dir), G.gems.chimes.map(o => num(o.t)), G.gems.glass.flatMap(o => [o.x, o.y]), G.gems.thorns.map(o => [o.tiles[0].x, o.tiles[0].y, num(o.t)])], B: G.bridges.map(b => (b.worn ? 1 : 0)), z: G.waters.map(F => [F.phase, num(F.t)]), V: G.wires.map(q => [num(q.open), q.done ? 1 : 0, q.code || 0, ...q.devs.map(d => num(d.t))]), i: list(G.items, q => [q.kind, q.ch ?? 0, q.x, q.y, q.gunk > 0 ? 1 : 0]), h: list(G.shots, q => [q.ch, q.x, q.y, q.left]), F: list(G.flares, q => [q.x, q.y, q.r, q.t, q.held ? 1 : 0, q.flame ? 1 : q.on ? 2 : 0]),
          T: list(G.trail, q => [q.x, q.y, q.t]), R: list(G.rings, q => [q.x, q.y, q.r, q.loud, q.t, q.call ? 1 : q.echo ? 2 : 0]), q: list(G.remains, q => [q.x, q.y, q.left, q.sap ? 'sap' : q.kind]), e: events,
        };
      });
      events = []; return out;
    },
  };
}

export function createGuest(sim, data, show) { // show(type, v, who): play or draw something that happened
  const G = sim.G, C = data.coop, defs = Object.fromEntries([...Object.values(data.items), ...Object.values(data.objects)].map(d => [d.id, d])); let loads = -1, n = 0, wait = 0, last = '', clock = 0, marks = new Map(), seen = '', path = [], known = new Map(), gap = 1 / C.snapshotHz;
  const glide = (o, x, y) => { if (Math.hypot(o.x - x, o.y - y) > C.snapTiles) { o.x = x; o.y = y; o.to = null; } else o.to = { x, y, t: gap }; };
  const slide = (o, dt) => { const q = o.to; if (!q) return; const k = q.t > dt ? dt / q.t : 1; o.x += (q.x - o.x) * k; o.y += (q.y - o.y) * k; if ((q.t -= dt) <= 0) o.to = null; };
  function list(now, rows, make, set) { const next = new Map(rows.map(r => { const o = known.get(r[0]) || make(r); set(o, r, known.has(r[0])); return [r[0], o]; })); for (const [id, o] of next) now.set(id, o); return [...next.values()]; }
  const unpack = (type, v) => (Number.isInteger(v?.c) ? { ...v, c: G.creatures[v.c] } : type === 'pickup' ? v : type === 'land' ? { ...v, def: defs[v.def] } : v?.id ? defs[v.id] : v);
  return {
    // Every press, and otherwise a few times a second. Returns what to send, or null
    press(input, dt) {
      if (loads < 0) return null; wait -= dt; const m = { ix: num(input.ix || 0), iy: num(input.iy || 0), aim: num(input.aim ?? null), d: num(input.aimDist), s: input.sprint ? 1 : 0, k: input.sneak ? 1 : 0, h: input.hold ? 1 : 0, f: input.thumbs ? 1 : 0 }, now = !!(input.torch || input.act || input.drop), turned = `${Math.sign(m.ix)}${Math.sign(m.iy)}${m.s}${m.k}${m.h}`;
      if (wait > 0 && !now && (turned === last || wait > 1 / C.inputHz - .02)) return null;
      wait = 1 / C.inputHz; last = turned; for (const k of ['torch', 'act', 'drop']) if (input[k]) m[k] = 1; m.n = ++n; marks.set(n, clock); marks.delete(n - 60); return m;
    },
    reset() { loads = -1; n = 0; path = []; marks.clear(); },
    receive(m) {
      const fresh = m.n !== loads; if (fresh) { sim.load(m.l); loads = m.n; path = []; known = new Map(); }
      const own = G.players[1]; own.layer = m.P[1][4]; sim.look(); const me = G.players[sim.eyeOf(1)], moved = seen !== m.w; seen = m.w; // layer is the first of FIELDS
      Object.assign(G, { state: m.s, levelTime: m.t, gateOpen: m.g, fallen: m.f, fell: !!m.fe, deathNote: m.d, run: m.r }); for (const P of G.players) P.gunk = m.gk[P.i]; me.layer = m.w;
      let texture = moved; if (m.m) m.m.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (G.map[y][x] !== row[x]) { G.map[y][x] = row[x]; texture = true; } }); // the map keeps its identity: the drawn cave hangs on it
      if (m.K) unpackRot(G.rot, m.K); if (m.green) { unpackRot(G.moss, m.green[0]); unpackRot(G.vines, m.green[1]); }
      if (m.moss) { const [lit, shown] = m.moss; G.moss.glow = new Map(Array.from({ length: lit.length / 2 }, (_, i) => [lit[i * 2], lit[i * 2 + 1]])); G.moss.shown = new Map(shown.map(k => [k, 1])); G.moss.light = mossLight(G.moss, data.tunables); }
      const pods = G.pods; G.pods = m.pods.map(([x, y, plant, open]) => Object.assign(pods.find(o => o.x === x && o.y === y) || { x, y, plant }, { open: !!open }));
      const now = new Map(), at = ([, x, y]) => ({ x, y });
      G.remains = list(now, m.q, at, (o, [, x, y, left, kind]) => Object.assign(o, { x, y, left, kind: kind === 'sap' ? 'bait' : kind, sap: kind === 'sap' }));
      G.items = list(now, m.i, () => ({}), (o, [, kind, ch, x, y, gunk]) => Object.assign(o, { kind, ch, x, y, gunk, def: data.items[ch] }));
      G.shots = list(now, m.h, r => ({ x: r[2], y: r[3] }), (o, [, ch, x, y, left], old) => { Object.assign(o, { ch, def: data.items[ch], left }); if (old) glide(o, x, y); });
      G.smoke = list(now, m.smoke, at, (o, [, x, y, r, t]) => Object.assign(o, { r, t }));
      G.scent = list(now, m.sc, () => ({}), (o, [, x, y, t]) => Object.assign(o, { x, y, t })); G.blobs = list(now, m.blobs, at, (o, [, x, y, dart, ang], old) => { o.dart = dart; o.ang = ang; if (old) glide(o, x, y); }); if (m.webs) G.webs = Array.from({ length: m.webs.length / 2 }, (_, i) => ({ x: m.webs[i * 2], y: m.webs[i * 2 + 1] })); G.flares = list(now, m.F, at, (o, [, x, y, r, t, held, how], old) => { Object.assign(o, { r, t, held: !!held, flame: how === 1, on: how === 2 }); if (old) glide(o, x, y); }); G.trail = list(now, m.T, at, (o, [, , , t]) => { o.t = t; }); G.rings = list(now, m.R, at, (o, [, , , r, loud, t, call]) => Object.assign(o, { r, loud, t, call: call === 1, echo: call === 2 })); known = now;
      G.creatures.length = Math.min(G.creatures.length, m.c.length);
      m.c.forEach(([id, x, y, ang, bits, stun, woke, feed, segs, size, settle, carry, look], i) => {
        let c = G.creatures[i]; if (c?.def.id !== id) c = G.creatures[i] = { def: sim.defById[id], x, y }; if (fresh || moved) { c.x = x; c.y = y; }
        glide(c, x, y); Object.assign(c, { ang, size, settle, lit: !!(bits & 1), go: !!(bits & 2), within: !!(bits & 4), aimT: bits & 8 ? 1 : 0, hp: bits & 64 ? 1 : undefined, busy: bits & 128 ? 1 : 0, carry: carry ? { q: data.items[carry] ? { kind: 'item', ch: carry, def: data.items[carry] } : { kind: carry } } : null, gape: bits & 16 ? 1 : null, broken: !!(bits & 32), webT: bits & 256 ? 1 : 0, folded: bits & 512 ? 1 : 0, hid: !!(bits & 1024), sings: bits & 2048 ? 1 : 0, linked: !!(bits & 4096), stun, woke, feed: known.get(feed) || null }); unpackLook(c, look); if (segs) { c.segs ??= []; for (let k = 0; k * 2 < segs.length; k++) { const s = c.segs[k] ??= { x: segs[k * 2], y: segs[k * 2 + 1] }; glide(s, segs[k * 2], segs[k * 2 + 1]); } }
      });
      m.W.forEach((hits, i) => { const w = G.walls[i]; w.whole = hits < 0; w.hits = w.whole ? w.of : hits; }); m.C.forEach(([warm, t], i) => Object.assign(G.caps[i], { warm, t })); m.x.forEach(([arm, up], i) => Object.assign(G.traps[i], { arm, up })); m.M.forEach((t, i) => { G.lamps[i].t = t; }); m.B.forEach((worn, i) => { G.bridges[i].worn = !!worn; }); m.z.forEach(([phase, t], i) => Object.assign(G.waters[i], { phase, t })); m.V.forEach(([open, done, code, ...ts], i) => { const q = G.wires[i]; q.code = code || null; q.open = open; q.done = !!done; ts.forEach((t, k) => { q.devs[k].t = t; }); });
      { const g = G.gems, [turned, rung, glass, thorns] = m.J; turned.forEach((d, i) => { g.turners[i].dir = d; }); rung.forEach((t, i) => { g.chimes[i].t = t; }); g.glass = Array.from({ length: glass.length / 2 }, (_, i) => ({ x: glass[i * 2], y: glass[i * 2 + 1] })); g.thorns = thorns.map(([x, y, t]) => Object.assign(g.thorns.find(o => o.tiles[0].x === x && o.tiles[0].y === y), { t })); if (texture) G.crystals = G.crystals.filter(q => data.gates[G.map[Math.floor(q.y)][Math.floor(q.x)]]?.mirror); }
      m.o.forEach(([x, y, gunk], i) => { glide(G.objects[i], x, y); G.objects[i].gunk = gunk; });
      m.P.forEach(([x, y, near, grab, ...rest], i) => {
        const P = G.players[i]; FIELDS.forEach((k, j) => { if (i !== 1 || !LOCAL.has(k) || fresh) P[k] = rest[j]; }); P.near = known.get(near) || null; P.grab = P.layer === m.w ? G.objects[grab] || null : null;
        if (i !== 1) return glide(P.p, x, y); if (P !== me) return; // out: there is nobody to move
        const when = (marks.get(m.a) ?? clock) + Math.min(m.A, 1); while (path.length > 1 && path[1].at <= when) path.shift(); const then = path[0] || P.p; // where this screen had you at the moment the host is telling us about
        const dx = x - then.x, dy = y - then.y; if (fresh || moved || Math.hypot(dx, dy) > C.snapTiles) { P.p.x = x; P.p.y = y; path = []; return; }
        const k = C.correct; P.p.x += dx * k; P.p.y += dy * k; for (const q of path) { q.x += dx * k; q.y += dy * k; }
      });
      if (texture) show('texture', undefined, -1);
      for (const [type, v, who] of m.e) { const q = unpack(type, v); if (!(Number.isInteger(v?.c) && !q.c)) show(type, q, who); }
    },
    smooth(dt) { if (loads < 0) return; clock += dt; path.push({ at: clock, x: G.p.x, y: G.p.y }); if (path.length > 120) path.shift(); for (const c of G.creatures) { slide(c, dt); for (const s of c.segs || []) slide(s, dt); } for (const o of [...G.objects, ...G.shots, ...G.blobs, ...G.flares, G.players[0].p]) slide(o, dt); },
  };
}
