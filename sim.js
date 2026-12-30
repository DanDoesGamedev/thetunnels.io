// The rules of The Tunnels, with no drawing, sound or DOM. The browser (game.js) and the headless
// playtest bot (scripts/lib/bot.mjs) both drive this file, so tests play the real game.
//   const sim = createSim({ T, levels, creatures, diary, floors, hazards }, { rng, emit });
//   sim.load(0); sim.step(dt, { ix, iy, aim, sprint, sneak, torch }); read sim.G
// Everything the outside world should show or play is sent through emit(type, payload, who): who is the player it happened to.
// Two players: sim.setPlayers(2), then sim.step(dt, [input, input]). G.hp, G.p, G.map and so on always mean one player's own
// and the layer that player is on. Outside a step that is the player at this screen; sim.as(i, fn) looks through another's eyes.

import { levelBefore, nextLevel, wayOut } from './story.js';
import { createTraps, findTraps } from './traps.js';
import { exitOf, fill, fullCreature, pagesOf, pageSpots } from './content.js';
import { newRot, plant, rotAt, stepRot } from './rot.js';
import { createHunters, overhead, untouchable } from './hunters.js';
import { createBeasts } from './beasts.js';
import { bounce, findCrystals, inGlass, litBy } from './mirror.js';
import { pockets, ride } from './mine.js';
import { createPlants, mossHides, sow } from './plants.js';
import { createSwimmers, crosses } from './swimmers.js';
import { createGems, findGems } from './gems.js';
import { createMimics } from './mimics.js';
import { createFungal, gather, newSonde } from './fungal.js';
import { createForest } from './forest.js';
import { chill, coldAt, mistAt, readCold } from './cold.js';

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const HIDES = ['unseen', 'stillWhenSeen', 'haunts']; // these decide for themselves when they can be seen
const itemWords = d => ({ item: d.name, Item: d.name[0].toUpperCase() + d.name.slice(1), rule: d.rule });
// What each player has of their own, and what each layer (surface, under water) has of its own
const OWN = ['i', 'p', 'layer', 'battery', 'held', 'startHeld', 'hp', 'lost', 'bandaged', 'graceT', 'slowT', 'kb', 'hitFlash', 'bloodT', 'stamina', 'restT', 'tired', 'sprinting', 'sneaking', 'lowered', 'fear', 'noise', 'noiseLevel', 'stepAcc', 'o2', 'switchCd', 'fade',
  'torchOn', 'torchDim', 'face', 'sway', 'grab', 'pushing', 'calmT', 'shoveT', 'near', 'lockT', 'choke', 'coughT', 'thumbs', 'squeeze', 'rotT', 'rotWound', 'webT', 'webRun', 'cranking', 'vx', 'vy', 'still', 'shock', 'vineN', 'vineT', 'vineRun', 'vineX', 'vineY', 'vineCd', 'thick', 'gunk', 'needleT', 'coldT', 'fog', 'haunt', 'grabAt', 'glassT', 'onGlass', 'stone', 'stoneT']; // vx, vy: how you really moved. still: for how long you have not. shock: cannot move yet. vineN: how many times a Wallcreeper has pulled, 0 if it has not got you
const HERE = ['map', 'creatures', 'items', 'objects', 'shots', 'flares', 'rings', 'trail', 'events', 'walls', 'caps', 'rot', 'webs', 'blobs', 'lamps', 'crystals', 'halls', 'echoes', 'bridges', 'sunk', 'airs', 'pods', 'moss', 'vines', 'smoke', 'scent', 'gems', 'sonde', 'traps', 'scares'];
export function createSim(data, { rng = Math.random, emit: send = () => {}, owned = () => false } = {}) {
  const { T, levels, creatures: creatureDefs, diary, floors, hazards, items: itemDefs, objects: objectDefs, gates } = data;
  const emit = (type, v) => send(type, v, me.i), emitAll = (type, v) => send(type, v, -1); // -1: everyone
  const t = data.t, defById = Object.fromEntries(creatureDefs.map(d => [d.id, fullCreature(d, data)])), think = (id, v) => emit('chat', t('think.' + id, v)), tell = (id, v) => emit('say', { t: t(`tell.${id}.text`, v), s: data.text.tell[id].secs }); // words: data/text.json
  const says = (D, key, v) => fill(D.text[key], { name: D.name, rule: D.rule, ...v }); // a monster's own words: creatures.json `text`
  let source = null; // Endless mode: a function depth -> level. null plays the story levels
  const levelAt = n => (source ? source(n) : levels[n]);
  function setSource(fn, once) { source = fn; G.endless = !!fn && !once; G.custom = !!fn && !!once; } // once: a single level that somebody made
  const newPlayer = i => ({ i, layer: 'surf', battery: T.batteryMax, held: null, startHeld: null });
  let me = newPlayer(0), viewer = 0; // me: whose turn it is
  const G = { state: 'title', level: 0, now: 0, loads: 0, wires: [], waters: [], players: [me], layers: { surf: null, under: null } };
  for (const k of OWN) Object.defineProperty(G, k, { get: () => me[k], set: v => { me[k] = v; } });
  const here = () => G.layers[me.layer] || G.layers.surf;
  for (const k of HERE) Object.defineProperty(G, k, { get: () => here()?.[k], set: v => { here()[k] = v; } });
  function setPlayers(n, view = 0) { G.players = Array.from({ length: n }, (_, i) => newPlayer(i)); viewer = view; me = G.players[view]; G.run = null; }
  const isOut = P => P.layer === 'out'; // up the steps, while their partner is still down here: on no layer, so nothing sees, hears or bumps into them
  const eyeOf = i => (isOut(G.players[i]) ? G.players.length - 1 - i : i), look = () => { me = G.players[eyeOf(viewer)]; }; // whose eyes that player sees through: their own, or their partner's once they are out
  function as(i, fn) { const was = me; me = G.players[i]; try { return fn(); } finally { me = was; } }

  // ---- map queries ----
  const tile = (x, y) => here().map[Math.floor(y)]?.[Math.floor(x)]; // the busiest lines in the game: they go straight to the layer
  const tileSolid = c => c === undefined || c === '#' || hazards[c]?.kind === 'wall' || (gates[c]?.solid && !(gates[c].opens === 'plate' && G.gateOpen));
  const objectAt = (x, y, skip) => here().objects.find(o => o !== skip && Math.abs(x - o.x) < o.def.w / 2 && Math.abs(y - o.y) < o.def.h / 2);
  let afoot = false, grounded = false; // grounded: the same for whatever cannot fly, and mineshafts
  const pitAt = (x, y) => hazards[tile(x, y)]?.kind === 'pit';
  // afoot: true while something that walks and cannot swim is taking its turn: deep water, and water on its way, is as good as rock to it
  const deepAt = (x, y) => !!floors[tile(x, y)]?.deep, waterOn = (x, y) => G.waters.find(F => F.at.has(Math.floor(y) * 1000 + Math.floor(x))), tideAt = (x, y) => me.layer === 'surf' && G.waters.length > 0 && !!waterOn(x, y); // tideAt: ground the tide covers, wet or dry
  const solid = (x, y) => tileSolid(tile(x, y)) && !(smashing && gates[tile(x, y)]?.breaks) || !!objectAt(x, y) || (grounded && pitAt(x, y)) || (afoot && (deepAt(x, y) || (G.waters.length > 0 && me.layer === 'surf' && (waterOn(x, y)?.phase ?? 'dry') !== 'dry')));
  const crystalAt = (x, y) => here().crystals.find(q => q.x === Math.floor(x) + .5 && q.y === Math.floor(y) + .5);
  const opaque = (x, y) => { const c = tile(x, y); return gates[c] && !gates[c].opaque || gates[c]?.mirror && !inGlass(crystalAt(x, y), x, y) ? false : tileSolid(c) || !!objectAt(x, y)?.def.opaque; }; // what stops light and sight
  const blockedAt = (x, y, r) => solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r);
  function move(e, dx, dy, r) {
    if (!blockedAt(e.x + dx, e.y, r)) e.x += dx;
    if (!blockedAt(e.x, e.y + dy, r)) e.y += dy;
  }
  let smashing = false; // while one monster works out its way, what it can break is no wall to it
  const smashField = (x, y) => { smashing = true; const f = flowField(x, y); smashing = false; return f; };
  function smash(x, y, c) { // it takes the whole door or grate with it, however wide
    const ch = G.map[y][x], all = [[x, y]]; G.map[y][x] = '.'; for (const [ax, ay] of all) for (const [dx, dy] of SIDES) if (G.map[ay + dy]?.[ax + dx] === ch) { G.map[ay + dy][ax + dx] = '.'; all.push([ax + dx, ay + dy]); }
    mapChanged(); emitNoise(x + .5, y + .5, c.def.smashNoise, { from: c }); emit('crash', { c }); emit('texture');
  }
  // Never leave a body wedged in rock (e.g. diving at the edge of a pool): nudge it to the nearest clear spot.
  function unstick(e, r = T.playerRadius) {
    if (!blockedAt(e.x, e.y, r)) return;
    for (let d = .1; d < (afoot ? 8 : 2.5); d += .1) for (let i = 0; i < 16; i++) {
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
      for (const [dx, dy] of SIDES) {
        const nx = cx + dx, ny = cy + dy, n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || f[n] >= 0 || solid(nx + .5, ny + .5) || pitAt(nx, ny)) continue;
        f[n] = f[c] + 1; q.push(n);
      }
    }
    return f;
  }
  const fields = []; // three per player: for what flies, what swims and what walks
  function playerField() {
    const k = (Math.floor(G.p.y) * 1000 + Math.floor(G.p.x)) * 2 + (G.layer === 'under' ? 1 : 0), n = me.i * 3 + (afoot ? 2 : grounded ? 1 : 0), f = fields[n];
    return f?.k === k ? f.f : (fields[n] = { k, f: flowField(G.p.x, G.p.y) }).f;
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
    if (def.cloud) c.size = def.cloud; // how wide a Nightsmog is, in tiles from its middle
    if (def.segments) c.segs = Array.from({ length: def.segments }, () => ({ x, y }));
    return c;
  }
  const rotFloor = (map, x, y) => { const c = map[y]?.[x]; return !tileSolid(c) && !gates[c] && !floors[c]?.deep && !hazards[c] && c !== 'E'; }; // where rot can grow
  const mossFloor = (map, x, y) => { const c = map[y]?.[x]; return !tileSolid(c) && !gates[c] && !floors[c]?.deep && c !== 'E'; }; // moss covers spikes as well: that is the trouble with it
  // Ground that belongs to a monster: the patch of its own floor (`marks`) it starts on. A level draws that floor; where none is drawn, it lays some.
  const tileKey = e => Math.floor(e.y) * 1000 + Math.floor(e.x);
  const nests = c => +c.def.traits.includes('hoards'); // a Hoarder makes its lair inside a bigger monster's, where nobody will look for it: that one is laid first
  function claim(map, c, host) {
    const { marks } = c.def, next = ([x, y, d]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b, d + 1]), at = () => [Math.floor(c.x), Math.floor(c.y), 0], drawn = next(at()).some(([x, y]) => map[y]?.[x] === marks);
    if (host && !drawn) { // a step or two from where the big one starts, with room on every side
      const own = (x, y) => (host.ground ? host.ground.has(y * 1000 + x) : map[y]?.[x] === '.'), [hx, hy] = [Math.floor(host.x), Math.floor(host.y)]; let best = null, most = Infinity;
      for (let y = hy - 5; y <= hy + 5; y++) for (let x = hx - 5; x <= hx + 5; x++) { const v = Math.abs(Math.hypot(x - hx, y - hy) - 3); if (v < most && own(x, y) && SIDES.every(([a, b]) => own(x + a, y + b))) { most = v; best = [x + .5, y + .5]; } }
      if (best) { [c.x, c.y] = best; c.home = best; }
    }
    const [x0, y0] = at(), within = ch => !host && ch !== marks && Object.values(defById).some(d => d.marks === ch && nests({ def: d })); // a smaller lair drawn inside this one is still its ground
    map[y0][x0] = marks; c.ground = new Set([y0 * 1000 + x0]);
    const todo = [at()]; for (const q of todo) for (const [x, y, d] of next(q)) { // breadth first: the list grows as it is walked
      const ch = map[y]?.[x], k = y * 1000 + x, inner = drawn && within(ch); if (c.ground.has(k) || !(ch === marks || inner || !drawn && (ch === '.' || host?.ground?.has(k)) && d <= c.def.marksTiles)) continue;
      if (!inner) map[y][x] = marks; c.ground.add(k); todo.push([x, y, d]);
    }
  }
  let bandages = 0; // 'b' is a level's bandage, 'n' an extra one some difficulties add. T.bandageEvery: 2 = only every other level
  function keepBandage(ch) { return bandages < (T.bandagesPerLevel ?? 1) && (ch === 'b' ? G.level % (T.bandageEvery ?? 1) === 0 : (T.bandagesPerLevel ?? 1) > 1) && (bandages++, true); }
  function readMap(rows, diaryLines) { // map text -> grid + things standing on it
    const map = rows.map(r => [...r]), creatures = [], items = [], objects = [], caps = [], walls = [], lamps = [], seeds = [], bridges = [], green = { pods: [], moss: [], creeper: [] }; let start = null; const spots = pageSpots(rows).map(String);
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      const cx = x + .5, cy = y + .5;
      if (c === 'S') start = [cx, cy];
      else if (c === 'b' || c === 'n') { if (keepBandage(c)) items.push({ kind: 'item', ch: 'b', def: itemDefs.b, x: cx, y: cy }); }
      else if (c === 'B') items.push({ kind: 'battery', x: cx, y: cy });
      else if (c === 'D') { const d = diaryLines[spots.indexOf(`${x},${y}`)]; if (d && !owned(d.id)) items.push({ kind: d.slip ? 'slip' : 'diary', x: cx, y: cy, text: d.text, id: d.id }); }
      else if (defById[c]) creatures.push(mkCreature(defById[c], cx, cy));
      else if (itemDefs[c]) items.push({ kind: 'item', ch: c, def: itemDefs[c], x: cx, y: cy });
      else if (objectDefs[c]) { const def = objectDefs[c]; objects.push({ def, x: x + Math.ceil(def.w) / 2, y: y + Math.ceil(def.h) / 2, acc: 0 }); }
      if (['crank', 'strike'].includes(gates[c]?.use)) lamps.push({ x: cx, y: cy, t: 0, acc: 0, ...(gates[c].use === 'strike' ? { use: 'strike' } : {}) });
      if (floors[c]?.glows) caps.push({ x: cx, y: cy, warm: 0, t: 0 });
      const joined = () => { const tiles = [{ x, y }]; for (const q of tiles) for (const [dx, dy] of SIDES) { const n = { x: q.x + dx, y: q.y + dy }; if (rows[n.y]?.[n.x] === c && !tiles.some(o => o.x === n.x && o.y === n.y)) tiles.push(n); } return tiles; }, isNew = list => !list.some(w => w.tiles.some(q => q.x === x && q.y === y)); // tiles that touch are one wall, or one bridge, and fall together
      if (gates[c]?.opens === 'shove' && isNew(walls)) walls.push({ tiles: joined(), hits: gates[c].hits, of: gates[c].hits });
      if (gates[c]?.opens === 'blast' && isNew(walls)) { const { hits } = gates[gates[c].becomes]; walls.push({ tiles: joined(), hits, of: hits, whole: true }); }
      if (floors[c]?.spans && isNew(bridges)) { const tiles = joined(), shore = (dx, dy) => tiles.filter(q => { const o = rows[q.y + dy]?.[q.x + dx]; return o !== c && !tileSolid(o) && !floors[o]?.deep; }).length; bridges.push({ tiles, along: shore(1, 0) + shore(-1, 0) >= shore(0, 1) + shore(0, -1) ? 'x' : 'y', by: null, worn: false, fall: null }); }
      const grows = floors[c]?.plant || gates[c]?.plant || hazards[c]?.plant; if (grows === 'moss') { green.moss.push([x, y]); map[y][x] = '.'; } else if (grows === 'creeper') { green.creeper.push([x, y]); map[y][x] = '#'; } else if (grows) green.pods.push({ x: cx, y: cy, plant: grows });
      if (hazards[c]?.kind === 'rot') seeds.push([x, y]); // it lies on the floor and moves, so it is not part of the map
      if (!'#.Exo'.includes(c) && !grows && !floors[c] && (!hazards[c] || ['rot', 'glass'].includes(hazards[c].kind)) && !gates[c]) map[y][x] = objectDefs[c]?.rides || '.'; // a cart stands on rails
    }));
    const floods = (x, y) => floors[rows[y]?.[x]]?.floods || floors[rows[y]?.[x]]?.deep; // something standing in a flood room, or in deep water, stands in the same as what is round it
    for (let y = 0; y < map.length; y++) for (let x = 0; x < map[y].length; x++) if (map[y][x] === '.' && rows[y][x] !== '.') { const [dx, dy] = SIDES.find(([a, b]) => floods(x + a, y + b)) || []; if (dx !== undefined && SIDES.filter(([a, b]) => floods(x + a, y + b)).length > 2) map[y][x] = rows[y + dy][x + dx]; }
    const rot = newRot(); for (const [x, y] of seeds) plant(rot, x, y, (a, b) => rotFloor(map, a, b));
    for (const c of [...creatures].sort((a, b) => nests(a) - nests(b))) if (c.def.marks) claim(map, c, nests(c) && creatures.find(o => o !== c && o.def.traits.some(k => k === 'guardsGround' || k === 'weaves')));
    const scares = rows.flatMap((r, y) => [...r].flatMap((c, x) => (gates[c]?.scare ? [{ x: x + .5, y: y + .5, scare: gates[c].scare }] : [])));
    return { map, creatures, items, objects, caps, walls, lamps, rot, bridges, scares, traps: findTraps(rows, hazards, gates), ...sow(map, { ...green, pods: gather(green.pods) }, (a, b) => mossFloor(map, a, b)), airs: pockets(map, k => floors[k]?.foul), start, gems: findGems(rows, gates, hazards), halls: findHalls(rows), crystals: findCrystals(rows.map(r => [...r]), c => gates[c]?.mirror, tileSolid, c => gates[c].carry) };
  }
  // Floor that echoes, when it touches, is one hall. It answers from its two ends, the middle of each short side
  function findHalls(rows) {
    const seen = new Set(), out = [], is = (x, y) => floors[rows[y]?.[x]]?.echoes;
    rows.forEach((r, y) => [...r].forEach((_, x) => {
      if (!is(x, y) || seen.has(y * 1000 + x)) return; const tiles = [[x, y]]; seen.add(y * 1000 + x);
      for (const [a, b] of tiles) for (const [dx, dy] of SIDES) { const k = (b + dy) * 1000 + a + dx; if (!seen.has(k) && is(a + dx, b + dy)) { seen.add(k); tiles.push([a + dx, b + dy]); } }
      const xs = tiles.map(q => q[0]), ys = tiles.map(q => q[1]), h = { x: Math.min(...xs), y: Math.min(...ys) }; h.w = Math.max(...xs) + 1 - h.x; h.h = Math.max(...ys) + 1 - h.y;
      const long = h.w >= h.h ? 0 : 1, mid = long ? h.x + h.w / 2 : h.y + h.h / 2, end = v => tiles.filter(q => q[long] === v).map(q => ({ x: q[0] + .5, y: q[1] + .5 })).sort((a, b) => Math.abs((long ? a.x : a.y) - mid) - Math.abs((long ? b.x : b.y) - mid))[0];
      out.push({ ...h, long, ends: [end(long ? h.y : h.x), end(long ? h.y + h.h - 1 : h.x + h.w - 1)] }); // a cart stands on rails
    }));
    return out;
  }
  // One map, two versions: a level's `with` puts a letter on a tile for that many players. Two players find no batteries:
  // the second one is the one who leaves them behind for the first.
  function tailor(L) {
    const n = G.players.length, map = L.map.map(r => [...r]), below = L.under?.map(r => [...r]); for (const [x, y, ch, layer] of L.with?.[n] || []) (layer === 'under' ? below : map)[y][x] = ch;
    const mine = list => list?.filter(q => (q.players ?? n) === n), rows = m => m.map(r => (n > 1 ? [...r].map(c => (c === 'B' ? '.' : c)) : [...r]).join('')); return { ...L, map: rows(map), under: L.under && rows(below), hints: mine(L.hints), solve: mine(L.solve), wires: (L.wires || []).map(w => ({ ...w, ...w[n] })) };
  }
  // A run is everything that carries over between levels. It is plain data, so it can be saved.
  const newRun = () => ({ time: 0, pages: 0, hits: 0, deaths: 0, used: 0 });
  function saveRun() { return { level: G.level, name: G.L.name, held: G.startHeld, run: { ...G.startRun } }; }
  function restore(s) {
    G.held = itemDefs[s.held] ? s.held : null; G.run = { ...newRun(), ...s.run };
    load(savedLevel(levels, s), false, true);
  }
  const cameBy = n => { const i = levelBefore(data, n, G.run?.took), L = levels[i], f = L?.forks?.find(q => q.to === levels[n].biome?.id); return L ? exitOf(data, f ? { ...L, exit: f.exit } : L) : null; }; // what the way in looks like: the way out of the level before
  const place = q => ({ ...q, sunk: [], shots: [], flares: [], rings: [], trail: [], events: [], webs: [], blobs: [], echoes: [], smoke: [], scent: [], sonde: newSonde() });
  function load(n, retry = false, keep = false) {
    const wasHurt = G.players.map(P => P.hp < T.healthMax && !retry && !keep);
    const codes = G.wires.map(w => w.code), L = retry && G.L ? G.L : tailor(levelAt(n)); if (L !== G.L) { L.enter = n === 0 ? null : source ? G.L?.exit : cameBy(n); L.exit = exitOf(data, L); for (const f of L.forks || []) { f.way = exitOf(data, { ...L, exit: f.exit }); f.place = data.biomes.rows.find(b => b.id === f.to); } } G.way = null; G.level = n; bandages = -(L.spare || 0); // a long level can spare one more
    for (const c of L.creatures || []) defById[c.id] = fullCreature(c, data); // mixes made for this level only
    const left = G.endless && diary.filter(d => !d.slip && !owned(d.id)); // a made level holds any entry you still miss
    const { start, ...surf } = readMap(L.map, G.custom ? [] : source ? [left[Math.floor(rng() * left.length)]] : pagesOf(diary, n)), fresh = !G.run || (n === 0 && !retry && !keep);
    Object.assign(G, { state: 'play', L, loads: G.loads + 1, startPos: start, layers: { surf: place(surf), under: null }, trailN: 0, gateOpen: false, timed: (L.timed || []).map(t => ({ ...t })), remains: [], blood: [], levelTime: 0, deathNote: '', fallen: null, fell: false });
    if (L.under) { const { start: _, ...u } = readMap(L.under, []); G.layers.under = place(u); }
    for (const [x, y, dir] of L.rays || []) for (const q of surf.gems.turners) if (q.x === x + .5 && q.y === y + .5) q.dir = dir; // which way a beam crystal points at first
    G.flood = readFlood(); G.basins = readBasins(L); G.waters = [G.flood, ...G.basins].filter(Boolean);
    G.wires = L.wires?.map(w => ({ ...w, open: 0, up: false, done: false, jam: 0, devs: w.by.map(([x, y]) => ({ x: x + .5, y: y + .5, use: gates[surf.map[y][x]]?.use || (gates[surf.map[y][x]]?.plate && 'plate'), t: 0, acc: 0 })).filter(q => q.use) })) || [];
    G.cold = readCold(L, surf.map, { open: (x, y) => !tileSolid(surf.map[y]?.[x]), deep: (x, y) => floors[surf.map[y]?.[x]]?.deep });
    G.wires.forEach((w, i) => { w.shut = w.opens && surf.map[w.opens[0][1]][w.opens[0][0]]; w.code = w.devs.some(q => q.use === 'seal') ? retry && codes[i] || w.devs.filter(q => q.use === 'rune').map((_, k) => (k ? Math.floor(rng() * T.wire.runes) : 1 + Math.floor(rng() * (T.wire.runes - 1)))) : null; }); // never the way the stones already stand. A retry keeps the runes you have found
    if (!retry) G.strays = (L.strays || []).filter(s => rng() < s.chance); // now and then something crawls out of the water. A retry meets the same ones
    for (const s of G.strays || []) surf.creatures.push(mkCreature(defById[s.id], s.x + .5, s.y + .5));
    for (const t of G.timed) if (t.at) { t.it = mkCreature(defById[t.id], t.at[0] + .5, t.at[1] + .5); t.it.folded = Infinity; surf.creatures.push(t.it); } // it is here already, arms crossed, waiting for its time
    for (const P of G.players) {
      Object.assign(P, {
        layer: 'surf', p: { x: start[0], y: start[1] }, grab: null, calmT: 0, near: null, hp: T.healthMax, lost: null, bandaged: null, graceT: 0, slowT: 0, kb: null, hitFlash: 0, bloodT: 0,
        stamina: T.staminaMax, restT: 0, tired: false, thumbs: false, squeeze: 0, sprinting: false, sneaking: false, cranking: false, lowered: 0, fear: 0, noise: 0, noiseLevel: 0, stepAcc: 0, o2: T.o2Max, switchCd: 0, fade: 0, torchOn: true, torchDim: 0, face: 0, sway: 0, choke: 0, coughT: 0, rotT: 0, rotWound: 0, webT: 0, webRun: 0, vx: 0, vy: 0, still: 0, shock: 0, vineN: 0, vineT: 0, vineRun: 0, vineX: 0, vineY: 0, vineCd: 0, thick: 0, gunk: 0, needleT: 0, coldT: 0, fog: 0, haunt: -9, grabAt: 0, glassT: 0, onGlass: null, stone: 0, stoneT: 0,
      });
      if (P.i) as(P.i, () => { for (const [dx, dy] of [[.6, 0], [0, .6], [-.6, 0], [0, -.6]]) if (!blockedAt(start[0] + dx, start[1] + dy, T.playerRadius)) { P.p = { x: start[0] + dx, y: start[1] + dy }; break; } }); // beside your partner, not inside them
      P.battery = T.batteryMax; if (fresh) P.held = null; // every level starts on a full torch
      if (P.held && ['key', 'sigil'].includes(itemDefs[P.held].use)) P.held = null; // keys and sigils belong to their level
      if (retry) P.held = P.startHeld; else P.startHeld = P.held; // retry with the item you started with
    }
    if (fresh) G.run = newRun();
    if (retry) G.run.pages = G.startRun.pages; G.startRun = { ...G.run };
    me = G.players[viewer]; mapChanged(); emitAll('level', { level: n, L }); for (const P of G.players) if (wasHurt[P.i] && n > 0) as(P.i, () => think('patchedUp'));
  }
  function carryBack() { // the Snatcher has you: up, across the dark, and down where you came in
    if (me.layer !== 'surf') return; const [x, y] = G.startPos; G.grab = null; G.cranking = false; G.kb = null; G.p = { x, y }; G.fade = 1; G.switchCd = T.layerSwitchCd; unstick(G.p); mapChanged(); emit('carried'); think('carried');
  }
  function switchLayer(to) {
    const empty = l => { if (!G.players.some(P => P !== me && P.layer === l)) Object.assign(G.layers[l], { shots: [], flares: [], rings: [], trail: [], events: [], blobs: [], echoes: [], scent: [] }); };
    empty(me.layer); empty(to); me.layer = to;
    G.grab = null; G.fade = 1; G.switchCd = T.layerSwitchCd; unstick(G.p); mapChanged();
    emit('texture'); emit('splash', to); think(to === 'under' ? 'dive' : 'surface');
  }

  // ---- noise, light, damage ----
  function emitNoise(x, y, loud, extra) { // loud 0..~1 -> radius in tiles
    G.events.push({ x, y, r: loud * T.noiseRange, t: T.noiseEventSecs, at: G.now, ...extra });
    if (loud >= T.ringMinLoud) G.rings.push({ x, y, r: loud * T.noiseRange, loud, t: 0 });
    if (x === G.p.x && y === G.p.y) G.noiseLevel = Math.min(1, Math.max(G.noiseLevel, loud));
  }
  const dip = k => (1 - G.lowered * (1 - T.sneakTorch[k])) * (1 - G.torchDim * T.dimTorch[k]); // sneaking points the torch at the ground: 1 held up, down to tunables `sneakTorch`. Soot in the air chokes it (`dimTorch`)
  const weak = P => P.battery < T.batteryWarnAt; // on its last pip a torch still shines, but it is no longer a bright light
  const fading = k => 1 - Math.max(0, Math.min(1, (T.batteryWarnAt - G.battery) / T.weakTorch.ease)) * (1 - T.weakTorch[k]); // and its beam shrinks: 1 until then, down to tunables `weakTorch`
  const coneHalf = () => T.coneAngleDeg * Math.PI / 360 * dip('angle') * fading('angle'), coneReach = () => T.coneRange * dip('reach') * fading('reach') * (1 - (1 - T.mist.reach) * mistOn(me));
  const mistOver = p => (me.layer === 'surf' ? mistAt(G.cold, p.x, p.y, G.levelTime, T.mist) : 0), mistOn = P => Math.max(P.fog, mistOver(P.p)); // how thick the mist is there, and round a player. It takes a little off the torch
  const beamOn = () => G.torchOn && G.battery > 0;
  function inBeam(x, y) {
    if (!beamOn()) return false;
    return straight(x, y) || thrown().some(b => litBy(b, x, y));
  }
  function straight(x, y) { const dx = x - G.p.x, dy = y - G.p.y, d = Math.hypot(dx, dy); return d <= coneReach() && (d <= .4 || Math.abs(wrap(Math.atan2(dy, dx) - G.face)) <= coneHalf()) && hasLOS(G.p.x, G.p.y, x, y); }
  const twice = (x, y) => straight(x, y) && thrown().some(b => litBy(b, x, y)); // the torch itself, and the same torch off a crystal
  // What mirror crystal does with a beam ({ x, y, ang, half, reach }), and with this player's torch. Worked out once for each moment
  let glass = { at: -1, map: null, seen: new Map() };
  function mirrored(s) {
    if (!G.crystals.some(q => dist(q, s) < s.reach + 1)) return []; if (glass.at !== G.now || glass.map !== G.map) glass = { at: G.now, map: G.map, seen: new Map() };
    const k = [s.x, s.y, s.ang, s.half, s.reach].join(); if (!glass.seen.has(k)) glass.seen.set(k, bounce(s, { opaque, crystalAt }, T.crystal)); return glass.seen.get(k);
  }
  const thrown = () => (beamOn() ? mirrored({ x: G.p.x, y: G.p.y, ang: G.face, half: coneHalf(), reach: coneReach() }) : []);
  const spared = () => !!G.cheat?.god; // developer tools
  function die(note, by) { if (spared()) return false; G.run.deaths++; G.state = 'dead'; G.deathNote = note; G.killer = by; G.fallen = me.i; emit('dead', note); return true; }
  function hurt(kind, src) { // kind: 'creature' | 'env'. Returns true if it killed you
    if (G.graceT > (src.def?.boss ? T.hitGraceSecs * (1 - T.boss.again) : 0) || spared()) return false; // a boss does not wait as long as the others
    G.hp = Math.max(0, G.hp - (kind === 'env' ? 1 : src.def.damage)); G.run.hits++; G.cranking = false; G.hitFlash = 1; if (kind === 'needle') G.needleT = T.needle.spareSecs; else G.graceT = T.hitGraceSecs; G.slowT = T.hitSlowSecs; emit('hurt', { kind }); // a needle leaves you open to a bite
    if (G.hp <= 0) return die(kind === 'env' ? src.h.death : says(src.def, 'death'), kind === 'env' ? src.h.name : src.def.id);
    emitNoise(G.p.x, G.p.y, T.hazardNoise);
    if (kind === 'needle') { G.bandaged = null; G.shock = Math.max(G.shock, T.needle.stunSecs); emit('chat', says(src.def, 'bite')); } // no meat comes off
    else if (kind === 'creature') {
      G.bandaged = null; G.lost = 'chunk'; const spots = src.def.text.biteWhere, where = spots[Math.floor(rng() * spots.length)]; // where is only for the words
      const at = { x: G.p.x, y: G.p.y }, back = Math.atan2(G.p.y - src.y, G.p.x - src.x) + (rng() - .5) * 2.4; move(at, Math.cos(back) * .3, Math.sin(back) * .3, .2); move(at, Math.cos(back) * .4, Math.sin(back) * .4, .2); move(at, Math.cos(back) * .4, Math.sin(back) * .4, .2);
      G.remains.push({ x: at.x, y: at.y, left: T.devourSecs, kind: G.lost, eaters: 0 });
      emit('limb', G.lost); emit('chat', says(src.def, 'bite', { where }));
    } else {
      const a = Math.atan2(G.p.y - src.y, G.p.x - src.x); if (!['rot', 'glass'].includes(src.h.kind)) G.kb = { vx: Math.cos(a) * T.bounceSpeed, vy: Math.sin(a) * T.bounceSpeed, t: T.bounceSecs };
      emit('chat', src.h.quips[Math.floor(rng() * src.h.quips.length)]);
    }
    return false;
  }
  function hazardAt() { // the hazard tile the player touches, if any
    const r = T.playerRadius + .08;
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI / 4, rr = i === 8 ? 0 : r, x = G.p.x + Math.cos(a) * rr, y = G.p.y + Math.sin(a) * rr, h = hazards[tile(x, y)];
      if (h && h.kind !== 'pit' && !(h.trap && TRAPS.down(x, y))) return { x: Math.floor(x) + .5, y: Math.floor(y) + .5, h };
    }
    for (let y = Math.floor(G.p.y) - 1; y <= G.p.y + 1; y++) for (let x = Math.floor(G.p.x) - 1; x <= G.p.x + 1; x++) { const h = hazards[tile(x, y)]; if (h?.kind === 'wall' && Math.hypot(Math.max(x - G.p.x, 0, G.p.x - x - 1), Math.max(y - G.p.y, 0, G.p.y - y - 1)) < T.playerRadius + T.wallSpikes) return { x: x + .5, y: y + .5, h }; } // spikes on a wall reach out of it, as far as they are drawn
    return null;
  }

  // ---- walls that crumble, and lights that are nobody's torch ----
  // Anything can break one: a shove counts 1, a charging monster can bring more. True if there was a wall there to hit.
  function strikeWall(x, y, force = 1) {
    const w = G.walls.find(w => w.hits > 0 && w.tiles.some(q => q.x === Math.floor(x) && q.y === Math.floor(y))); if (!w) return false;
    if (w.whole) { if (force > 1) loosen(w); emitNoise(x, y, T.wallNoise); emit('wall', { x, y, fell: false }); return true; } // a cracked wall: hands do nothing to it, a blast or a heavy blow leaves it crumbling
    w.hits = Math.max(0, w.hits - force); const fell = !w.hits; emitNoise(x, y, fell ? T.wallFallNoise : T.wallNoise); emit('wall', { x, y, fell });
    if (fell) { const was = gates[G.map[w.tiles[0].y][w.tiles[0].x]]; for (const q of w.tiles) G.map[q.y][q.x] = '.'; mapChanged(); emit('texture'); if (was?.topples) GEMS.topple(w, was); }
    return true;
  }
  function loosen(w) { w.whole = false; for (const q of w.tiles) G.map[q.y][q.x] = gates[G.map[q.y][q.x]].becomes; mapChanged(); emit('texture'); }
  // Every light on this layer that is not a player's torch. Monsters react to these, whatever is shining: { x, y, r, by },
  // `strong` for a burning flare, and `ang` and `half` when it is a beam (a monster shines one by filling its own `beams`).
  const lights = () => [...G.flares.map(f => ({ x: f.x, y: f.y, r: f.r, strong: true, by: f })), ...G.caps.filter(q => q.t > 0).map(q => ({ x: q.x, y: q.y, r: T.glowcap.range, by: q })), ...G.lamps.filter(q => q.t > 0).map(q => ({ x: q.x, y: q.y, r: q.use ? T.percussion.range : T.crank.range, by: q })), ...G.moss.light.map(q => ({ x: q.x, y: q.y, r: q.r, by: G.moss })), ...G.creatures.flatMap(c => (c.beams || []).map(b => ({ ...b, by: c }))), ...glints()];
  // A crystal with a beam on it shines there itself: whatever comes to light comes to it, and not to the hand that holds the torch
  const allThrown = () => (G.crystals.length ? [...G.players.filter(P => P.layer === me.layer).flatMap(P => as(P.i, thrown).map(beam => ({ beam, P }))), ...G.creatures.flatMap(c => (c.beams || []).flatMap(b => mirrored(asBeam(b)).map(beam => ({ beam, c }))))] : []);
  const glints = () => allThrown().map(({ beam }) => ({ ...beam.glint, r: T.crystal.glint, by: beam }));
  const asBeam = f => ({ x: f.x, y: f.y, ang: f.ang, half: f.half, reach: f.r * .8 });
  const shinesOn = (f, q) => f.by !== q && (dist(f, q) < f.r * .8 && (f.half === undefined || Math.abs(wrap(Math.atan2(q.y - f.y, q.x - f.x) - f.ang)) < f.half) && hasLOS(f.x, f.y, q.x, q.y) || f.half !== undefined && mirrored(asBeam(f)).some(b => litBy(b, q.x, q.y)));
  function stepGunk(dt) { // the smell of bait: a Gunksprayer puts it on you, water takes it off, and it comes off on whatever you lean against, stronger than what is left on you
    for (const o of [...G.objects, ...G.items]) { if (o.gunk > 0) o.gunk -= dt; if (o.clean > 0) o.clean -= dt; } G.scent = G.scent.filter(q => (q.t -= dt) > 0);
    for (const P of G.players) {
      if (P.layer !== me.layer || !P.gunk) continue; const { x, y } = P.p, last = G.scent.at(-1);
      if (P.layer === 'under' || floors[tile(x, y)]?.sound === 'water' || tideAt(x, y)) { P.gunk = 0; as(P.i, () => { emit('washed', { x, y }); think('washed'); }); continue; }
      if (!last || last.by !== P.i || Math.hypot(last.x - x, last.y - y) > T.gunk.trailTiles) G.scent.push({ x, y, t: T.gunk.trailSecs, n: ++G.trailN, by: P.i });
      const o = P.pushing; if (!o || o.def.rides || o.clean > 0) continue; if (!(o.gunk > 0)) as(P.i, () => { emit('smear', { x: o.x, y: o.y }); think('smeared'); }); o.gunk = T.gunk.secs;
    }
  }
  const smelly = () => { const out = []; for (const o of G.objects) if (o.gunk > 0) out.push(Object.assign(o.lure?.x === o.x && o.lure.y === o.y ? o.lure : (o.lure = { x: o.x, y: o.y, reach: Math.max(o.def.w, o.def.h) / 2 + T.gunk.reach, field: openSide(o) }), { eaters: 0 })); for (const q of G.items) if (q.gunk > 0) out.push(q); return out; }; // what smells of bait and is not
  const openSide = o => { for (const [a, b] of SIDES) { const x = o.x + a * (o.def.w / 2 + .5), y = o.y + b * (o.def.h / 2 + .5); if (!solid(x, y)) return flowField(x, y); } return flowField(o.x, o.y); }; // a crate is approached from where there is room
  const eatsBait = D => D.eats && !D.boss && !D.traits.some(k => k === 'smellsBlood' || k === 'bloodOnly'); // the smell covers blood, so whatever comes for blood does not notice you
  function stepCaps(dt) { // glowcaps drink light, then give it back for a while. They do not feed each other
    if (!G.caps.length) return; const others = lights().filter(f => !G.caps.includes(f.by)), here = G.players.filter(P => P.layer === me.layer);
    for (const q of G.caps) {
      const lit = here.some(P => as(P.i, () => inBeam(q.x, q.y))) || others.some(f => shinesOn(f, q)), was = q.t > 0; q.warm = Math.max(0, Math.min(T.glowcap.chargeSecs, q.warm + (lit ? dt : -dt)));
      if (lit && q.warm >= T.glowcap.chargeSecs) { q.t = T.glowcap.glowSecs; if (!was) emit('glow', { x: q.x, y: q.y }); } else q.t = Math.max(0, q.t - dt);
    }
  }

  // ---- echo halls ----
  // Any sound loud enough to see, whoever makes it, comes back from the end of the hall that is further from it: later, and louder
  function stepEchoes(dt) {
    for (const h of G.halls) for (const e of G.events) {
      if (e.heard || e.ripple || e.echo || e.signal || e.r < T.ringMinLoud * T.noiseRange) continue; if (e.x < h.x || e.y < h.y || e.x >= h.x + h.w || e.y >= h.y + h.h) continue; e.heard = true;
      const [a, b] = h.ends, end = dist(a, e) > dist(b, e) ? a : b; G.echoes.push({ x: end.x, y: end.y, sx: e.x, sy: e.y, r: e.r * T.echo.gain, from: e.from, t: T.echo.secs }); emit('echoRuns', { x: end.x, y: end.y, sx: e.x, sy: e.y });
    }
    G.echoes = G.echoes.filter(q => {
      if ((q.t -= dt) > 0) return true; const loud = q.r / T.noiseRange; G.events.push({ x: q.x, y: q.y, r: q.r, t: T.noiseEventSecs, at: G.now, from: q.from, echo: true });
      G.rings.push({ x: q.x, y: q.y, r: q.r, loud, t: 0, echo: true }); emit('echo', { x: q.x, y: q.y, r: q.r, loud }); return false;
    });
  }

  // ---- water: rotten bridges, rooms that flood, and what falls in ----
  const walks = c => !c.def.floats && !c.def.traits.includes('amphibious'), body = (c, test) => [[-.28, -.28], [.28, -.28], [-.28, .28], [.28, .28]].some(([a, b]) => test(c.x + a, c.y + b));
  // A bridge carries one body across, whoever it is. Somebody who sneaks weighs nothing on it. When that one is off, or when a second one steps on, the planks go from there outwards.
  function dropPlanks(br, x, y) { if (!br.fall) { br.fall = { x, y, t: 0 }; emitNoise(x, y, T.bridge.noise); emit('planks', { x, y }); } }
  function stepBridges(dt, below) {
    for (const br of G.bridges) {
      if (br.gone) continue; const on = e => br.tiles.some(q => q.x === Math.floor(e.x) && q.y === Math.floor(e.y));
      const loads = [...G.players.filter(P => P.layer === 'surf' && !below && !P.sneaking).map(P => [P, P.p]), ...G.creatures.filter(c => !c.def.floats).map(c => [c, c])];
      for (const [who, e] of loads) if (!br.fall && on(e)) { if (br.worn || (br.by && br.by !== who)) dropPlanks(br, e.x, e.y); else if (!br.by) { br.by = who; emit('strain', { x: e.x, y: e.y }); } }
      if (br.by && !br.worn && !br.fall) { const e = loads.find(([who]) => who === br.by)?.[1]; if (!e || br.tiles.every(q => Math.hypot(q.x + .5 - e.x, q.y + .5 - e.y) > T.bridge.offTiles)) { br.worn = true; emit('strain', { x: br.tiles[0].x + .5, y: br.tiles[0].y + .5, worn: true }); if (br.by.p) as(br.by.i, () => think('planks')); } }
      if (br.fall) {
        br.fall.t += dt; const r = 1 + br.fall.t * T.bridge.fallPerSec, down = br.tiles.filter(q => floors[G.map[q.y][q.x]]?.spans && Math.hypot(q.x + .5 - br.fall.x, q.y + .5 - br.fall.y) < r); if (!down.length) continue;
        for (const q of down) { G.map[q.y][q.x] = WATER; emit('plank', { x: q.x + .5, y: q.y + .5 }); }
        for (const it of G.items) if (deepAt(it.x, it.y)) unstickDry(it); // nothing you need is ever lost under a bridge
        br.gone = !br.tiles.some(q => floors[G.map[q.y][q.x]]?.spans); mapChanged(); emitAll('texture');
      }
    }
  }
  const WATER = Object.keys(floors).find(k => floors[k].deep), WET = Object.keys(floors).find(k => floors[k].sound === 'water' && !floors[k].deep);
  function unstickDry(e) { const was = afoot; afoot = true; unstick(e, .28); afoot = was; }
  // Ground that floods (floors.json `floods`): dry, rising, full, draining, on a steady beat. While it is full it is deep water like any other, and
  // the water below it can be swum. When it drains, whatever is down there is left lying on the floor.
  const BEAT = ['dry', 'rise', 'full', 'drain'], NEXT_TO = { dry: null, rise: WET, full: WATER, drain: WET };
  function readFlood() {
    const { surf, under } = G.layers, tiles = surf.map.flatMap((r, y) => r.flatMap((ch, x) => (floors[ch]?.floods && !floors[ch].sluiced ? [{ x, y, ch, below: under?.map[y][x] }] : []))); if (!tiles.length || !under) return null;
    for (const q of tiles) under.map[q.y][q.x] = '#'; return { tiles, at: new Set(tiles.map(q => q.y * 1000 + q.x)), phase: 'dry', t: T.flood.drySecs - T.flood.firstSecs };
  }
  // Rooms that somebody floods (floors.json `sluiced`): a level's `basins` name a tile of each, `full` if it starts under water, and `after` if it
  // fills by itself after that many seconds and stays full. A wire `fills` or `drains` them while it is on, by their place in the list.
  function readBasins(L) {
    const { surf, under } = G.layers; if (!under) return [];
    return (L.basins || []).map(({ at: [x, y], full = false, after }) => {
      const ch = surf.map[y][x], tiles = [{ x, y }], seen = new Set([y * 1000 + x]); for (const q of tiles) for (const [a, b] of SIDES) { const k = (q.y + b) * 1000 + q.x + a; if (!seen.has(k) && surf.map[q.y + b]?.[q.x + a] === ch) { seen.add(k); tiles.push({ x: q.x + a, y: q.y + b }); } }
      for (const q of tiles) { q.ch = ch; q.below = under.map[q.y][q.x]; if (full) surf.map[q.y][q.x] = WATER; else under.map[q.y][q.x] = '#'; }
      const F = { tiles, at: seen, phase: full ? 'full' : 'dry', t: 99, basin: true, full, want: full, after }; if (full) sink(F, surf, under); return F;
    });
  }
  const secsOf = F => (F.basin ? T.basin : T.flood)[F.phase + 'Secs'];
  const tideHeight = (F = G.flood) => { if (!F) return 0; const k = Math.min(1, F.t / (secsOf(F) || 1)); return F.phase === 'rise' ? k : F.phase === 'full' ? 1 : F.phase === 'drain' ? 1 - k : 0; }; // 0 dry, 1 over your head
  const inWater = F => c => F.at.has(Math.floor(c.y) * 1000 + Math.floor(c.x));
  function sink(F, from, to) { const inIt = inWater(F), down = from.items.filter(inIt); if (down.length) { from.items = from.items.filter(q => !inIt(q)); to.items.push(...down); } } // what lies on the floor stays there, under the water or not
  function stepFlood(dt) {
    for (const F of G.waters) {
      F.t += dt; if (!F.basin) { if (F.t >= secsOf(F)) turnWater(F, BEAT[(BEAT.indexOf(F.phase) + 1) % 4], 0); continue; }
      if (F.after !== undefined && G.levelTime >= F.after) F.want = true;
      const { phase, want } = F, k = 1 - Math.min(1, F.t / (secsOf(F) || 1)); // turned round halfway, it goes back from there
      if (phase === 'dry' ? want : phase === 'drain' && want) turnWater(F, 'rise', phase === 'dry' ? 0 : k * T.basin.riseSecs); else if (phase === 'full' ? !want : phase === 'rise' && !want) turnWater(F, 'drain', phase === 'full' ? 0 : k * T.basin.drainSecs);
      else if (phase === 'rise' && F.t >= T.basin.riseSecs) turnWater(F, 'full', 0); else if (phase === 'drain' && F.t >= T.basin.drainSecs) turnWater(F, 'dry', 0);
    }
  }
  function turnWater(F, phase, t0) {
    const was = F.phase; F.phase = phase; F.t = t0; const { surf, under } = G.layers, full = phase === 'full', drain = phase === 'drain' && was === 'full', inIt = inWater(F);
    for (const q of F.tiles) { surf.map[q.y][q.x] = NEXT_TO[phase] || q.ch; under.map[q.y][q.x] = full ? q.below : '#'; }
    mapChanged(); for (const c of [...surf.creatures, ...under.creatures]) Object.assign(c, { homeF: null, stroll: null, search: null, ledge: null, swimTo: null, goal: null, mouth: null, away: null });
    if (full) { sink(F, surf, under); surf.flares = surf.flares.filter(f => !inIt(f)); for (const c of surf.creatures.filter(c => inIt(c) && c.def.traits.includes('amphibious'))) toLayer(c, surf, under); } // the rest is seen to in stepFalls
    if (drain) { sink(F, under, surf); for (const c of under.creatures.filter(inIt)) { if (c.den) { c.x = c.den[0]; c.y = c.den[1]; continue; } toLayer(c, under, surf); c.stranded = true; } for (const P of G.players) if (P.layer === 'under' && inIt(P.p)) as(P.i, () => switchLayer('surf')); else if (P.layer === 'under') as(P.i, () => unstick(P.p)); }
    emitAll('texture'); emitAll('tide', phase); if (phase === 'rise' && !F.basin && !F.told) { F.told = true; emitAll('say', { t: t('tell.tide.text'), s: data.text.tell.tide.secs }); }
  }
  function toLayer(c, from, to) { from.creatures = from.creatures.filter(o => o !== c); to.creatures.push(c); Object.assign(c, { home: [c.x, c.y], homeF: null, target: null, stroll: null, search: null, dry: null, stranded: false }); }
  function swimIn(dt) { // with nobody down there to see it, what lives in the water still comes in with the tide
    const under = G.layers.under; if (G.flood?.phase !== 'full' || G.players.some(P => P.layer === 'under')) return; const was = me.layer; me.layer = 'under';
    for (const c of under.creatures) if (c.def.traits.includes('amphibious')) {
      if (!c.swimTo) { const f = flowField(c.x, c.y), near = G.flood.tiles.filter(q => fieldAt(f, q.x, q.y) < T.flood.swimTiles && !blockedAt(q.x + .5, q.y + .5, .3)), q = near[Math.floor(rng() * near.length)]; c.swimTo = q ? { x: q.x + .5, y: q.y + .5, f: flowField(q.x + .5, q.y + .5) } : {}; }
      if (c.swimTo.f) walkTowards(c, c.swimTo.x, c.swimTo.y, c.swimTo.f, c.def.speed * pace_() * dt);
    }
    me.layer = was;
  }
  function toLedge(c, speed) { // the water is coming: anything that walks makes for the nearest dry ground
    afoot = false; if (!c.ledge) { const f = flowField(c.x, c.y); let best = null, bv = Infinity; G.map.forEach((r, y) => r.forEach((ch, x) => { const v = fieldAt(f, x, y); if (v < bv && !tideAt(x, y) && !floors[ch]?.deep) { bv = v; best = { x: x + .5, y: y + .5 }; } })); c.ledge = best ? { ...best, f: flowField(best.x, best.y) } : {}; }
    if (c.ledge.f) walkTowards(c, c.ledge.x, c.ledge.y, c.ledge.f, speed); afoot = true;
  }
  function stepFalls(dt) { // whatever walks and is over deep water goes in, and hauls itself out a while later where it came from
    for (const c of [...G.creatures]) {
      if (c.def.floats || c.within) continue;
      if (!deepAt(c.x, c.y)) { if (walks(c) && !c.kb && body(c, deepAt)) unstickDry(c); if (!tideAt(c.x, c.y) && !floors[tile(c.x, c.y)]?.spans) c.dry = [c.x, c.y]; continue; }
      const swims = !walks(c), under = G.layers.under; if (swims && !G.bridges.some(b => b.tiles.some(q => q.x === Math.floor(c.x) && q.y === Math.floor(c.y)))) continue;
      emitNoise(c.x, c.y, T.bridge.splashNoise); emit('fellIn', { x: c.x, y: c.y });
      if (swims && under) { toLayer(c, G.layers.surf, under); continue; }
      G.creatures = G.creatures.filter(o => o !== c); G.sunk.push({ c, t: T.sunkSecs });
    }
    G.sunk = G.sunk.filter(q => {
      if ((q.t -= dt) > 0) return true; const c = q.c, [x, y] = c.dry || c.home; Object.assign(c, { x, y, stun: 1, kb: null, target: null, stroll: null, search: null, ledge: null, feed: null, near: false, go: false }); c.path = null; for (const s of c.segs || []) Object.assign(s, { x, y });
      if (tideAt(x, y) && waterOn(x, y).phase !== 'dry') { q.t = 1; return true; } unstickDry(c); G.creatures.push(c); emit('fellIn', { x, y, out: true }); return false;
    });
  }

  // ---- pushing and dragging ----
  const rectBlocked = (o, x, y) => { // would this object fit here?
    const hw = o.def.w / 2 - .02, hh = o.def.h / 2 - .02;
    for (let ty = Math.floor(y - hh); ty <= Math.floor(y + hh); ty++) for (let tx = Math.floor(x - hw); tx <= Math.floor(x + hw); tx++) { const c = G.map[ty]?.[tx]; if (tileSolid(c) || floors[c]?.deep || floors[c]?.spans || hazards[c]?.kind === 'pit' || (c === 'E')) return true; } // planks will not take it
    if (G.players.some(P => P !== me && P.layer === me.layer && Math.abs(P.p.x - x) < hw + T.playerRadius && Math.abs(P.p.y - y) < hh + T.playerRadius)) return true; // never crush your partner
    return G.objects.some(q => q !== o && Math.abs(q.x - x) < (q.def.w + o.def.w) / 2 - .02 && Math.abs(q.y - y) < (q.def.h + o.def.h) / 2 - .02);
  };
  function moveObject(o, dx, dy, from) { // from: where the noise of it is, if it is not yours
    if (rectBlocked(o, o.x + dx, o.y + dy)) { // help it line up with a tunnel mouth
      const step = Math.abs(dx + dy);
      for (let s = .05; s <= T.alignAssist; s += .05) for (const k of [1, -1]) {
        if (dx ? !rectBlocked(o, o.x + dx, o.y + s * k) && !rectBlocked(o, o.x, o.y + step * k) : !rectBlocked(o, o.x + s * k, o.y + dy) && !rectBlocked(o, o.x + step * k, o.y)) { if (dx) o.y += Math.min(step, s) * k; else o.x += Math.min(step, s) * k; return false; }
      }
      return false;
    }
    const nx = o.x + dx, ny = o.y + dy, hw = o.def.w / 2 + .26, hh = o.def.h / 2 + .26;
    for (const c of G.creatures) if (!overhead(c) && Math.abs(c.x - nx) < hw && Math.abs(c.y - ny) < hh) { // shoulder monsters aside
      if (Math.abs(c.x - o.x) < o.def.w / 2 && Math.abs(c.y - o.y) < o.def.h / 2) continue;
      const x0 = c.x, y0 = c.y; if (!tileSolid(tile(c.x + dx + Math.sign(dx) * .26, c.y + dy + Math.sign(dy) * .26))) { c.x += dx; c.y += dy; }
      if (c.x === x0 && c.y === y0 && Math.abs(c.x - nx) < hw - .1 && Math.abs(c.y - ny) < hh - .1) return false;
    }
    o.x = nx; o.y = ny; o.acc += Math.abs(dx + dy);
    if (o.def.crush) for (let ty = Math.floor(o.y - 1); ty <= o.y + 1; ty++) for (let tx = Math.floor(o.x - 1); tx <= o.x + 1; tx++) if (hazards[G.map[ty]?.[tx]]?.kind === 'floor' && Math.abs(tx + .5 - o.x) < o.def.w / 2 + .35 && Math.abs(ty + .5 - o.y) < o.def.h / 2) { G.map[ty][tx] = '.'; emit('texture'); emit('crush'); }
    if (o.acc > .5) { o.acc = 0; mapChanged(); if (from) emitNoise(from.x, from.y, o.def.noise, { rolls: true }); else { emit('scrape', o.def); emitNoise(G.p.x, G.p.y, o.def.noise); } tremble(o.x, o.y); }
    PLANTS.strike(o.x, o.y, Math.max(o.def.w, o.def.h) / 2, o);
    return true;
  }
  // A mineshaft: whoever runs into it is gone, whoever walks stops at the edge
  const pitRow = Object.values(hazards).find(h => h.kind === 'pit');
  function catchYourself() { if (G.now < (me.brinkAt || 0)) return; me.brinkAt = G.now + T.pit.sayEverySecs; emit('brink'); emit('chat', pitRow.quips[Math.floor(rng() * pitRow.quips.length)]); }
  const hitObject = (x, y, r) => objectAt(x - r, y - r) || objectAt(x + r, y - r) || objectAt(x - r, y + r) || objectAt(x + r, y + r);
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]], inGap = (x, y, r) => corners.some(([a, b]) => gates[tile(x + a * r, y + b * r)]?.tight), tilesBlock = (x, y, r) => corners.some(([a, b]) => { const c = tile(x + a * r, y + b * r); return tileSolid(c) && !(G.squeeze > 0 && gates[c]?.tight); }); // you, turned sideways, fit where nothing else does
  function movePlayer(dx, dy) {
    const p = G.p, r = T.playerRadius, g = G.grab;
    for (const [ax, ay] of [[dx, 0], [0, dy]]) {
      if (!ax && !ay) continue;
      const k = g ? g.def.push : 1, mx = ax * k, my = ay * k, o = hitObject(p.x + mx, p.y + my, r);
      if (!(G.sprinting && !g) && pitAt(p.x + mx + Math.sign(mx) * T.pit.slack, p.y + my + Math.sign(my) * T.pit.slack)) { catchYourself(); continue; }
      if (tilesBlock(p.x + mx, p.y + my, r)) continue;
      if (o) { const q = g ? 1 : o.def.push; if (moveObject(o, mx * q, my * q) && !hitObject(p.x + mx * q, p.y + my * q, r)) { p.x += mx * q; p.y += my * q; } G.pushing = o; }
      else { p.x += mx; p.y += my; if (g) { moveObject(g, mx, my); G.pushing = g; } }
    }
    if (g && gapTo(g) > T.grabReach + .25) G.grab = null;
  }
  const gapTo = o => Math.hypot(Math.max(0, Math.abs(G.p.x - o.x) - o.def.w / 2), Math.max(0, Math.abs(G.p.y - o.y) - o.def.h / 2)) - T.playerRadius;

  // ---- things built into the place that your hand can work ----
  // A lamp with a handle, or one end of a wire: a level's `wires` tie levers, locks, winches, valves and plates to the gates or air they work
  const devices = () => [...G.lamps, ...(me.layer === 'surf' ? G.wires.flatMap(w => (w.done ? [] : w.devs.filter(q => !['plate', 'receptor'].includes(q.use)))) : []), ...G.gems.turners, ...G.gems.chimes];
  const FITS = { lock: 'key', socket: 'sigil' }, KEEPS = ['socket', 'rune', 'seal', 'sluice']; // what a device takes from your hand, and those that stay as you leave them
  const HELD = ['crank', 'winch', 'valve']; // these work for as long as you hold on, and you stand still
  const useOf = q => q.use || 'crank', deviceNear = () => devices().filter(q => dist(q, G.p) < T.crank.reach).sort((a, b) => dist(a, G.p) - dist(b, G.p))[0];
  function pull(q) { // one press: a lever, or a lock with a key in your hand
    const w = G.wires.find(w => w.devs.includes(q)); G.cranking = false;
    if (q.use === 'lock' && itemDefs[G.held]?.use !== 'key') { tell('locked'); emit('locked'); return; }
    if (q.use === 'socket') { if (itemDefs[G.held]?.use !== 'sigil') { if (!q.t) tell('emptySocket'); return; } if (q.t) return; q.t = 1; G.held = null; emitNoise(q.x, q.y, T.wire.leverNoise); const n = w.devs.filter(o => o.use === 'socket' && !o.t).length; if (n) think('moreSigils', { n }); }
    else if (q.use === 'rune') { q.t = (q.t + 1) % T.wire.runes; emitNoise(q.x, q.y, T.wire.runeNoise); }
    else if (q.use === 'sluice') { const to = q.t ? 0 : 1; for (const o of w.devs) if (o.use === 'sluice') o.t = to; /* wheels on one pipe turn together */ emitNoise(q.x, q.y, T.wire.sluiceNoise); }
    else if (q.use === 'seal') { if (w.devs.filter(o => o.use === 'rune').every((o, i) => o.t === w.code[i])) q.t = 1; else { emitNoise(q.x, q.y, T.wire.wrongNoise); TRAPS.wrong(q); think('wrongRunes'); emitAll('scrape', { noise: .8 }); } }
    else if (q.use === 'lock') { for (const o of w.devs) if (o.key === me) { o.t = 0; o.key = null; } q.t = w.within ?? T.wire.lockSecs; q.key = me; emitNoise(q.x, q.y, T.wire.lockNoise); if (w.devs.some(o => o !== q && o.use === 'lock' && !(o.t > 0))) think('otherLock'); }
    else { q.t = w.secs ?? T.wire.leverSecs; emitNoise(q.x, q.y, T.wire.leverNoise); }
    emit('lever', { x: q.x, y: q.y, use: q.use });
  }
  const someOut = () => G.players.some(P => P.layer === 'out');
  function stepWires(dt) {
    const feet = G.players.filter(P => P.layer === 'surf').map(P => P.p), surf = G.layers.surf, over = (o, x, y, k) => Math.abs(o.x - x) < o.def.w / 2 + k && Math.abs(o.y - y) < o.def.h / 2 + k;
    for (const w of G.wires) {
      for (const q of w.devs) {
        if (q.use === 'plate') { q.t = feet.some(p => dist(p, q) < .6) || surf.objects.some(o => over(o, q.x, q.y, .2)) ? 1 : 0; continue; }
        if (KEEPS.includes(q.use)) continue; const was = q.t; if (!(w.stays && was > 0)) q.t = Math.max(0, was - dt);
        if (q.use === 'lever' && q.t > 0 && Math.floor(was * (q.t < 3 ? 4 : 2)) !== Math.floor(q.t * (q.t < 3 ? 4 : 2))) emitAll('tick', { x: q.x, y: q.y, last: q.t < 3 });
      }
      const on = q => q.t > 0, winch = w.devs.some(q => q.use === 'winch'); if (winch) w.open = Math.max(0, w.open - dt / (w.fallSecs ?? T.wire.fallSecs)); // it sinks all the while, see crank
      if (!w.done && w.devs.some(q => q.use === 'lock') && w.devs.every(on)) { w.done = true; for (const q of w.devs) if (q.key) { q.key.held = null; q.key = null; } emitAll('door'); }
      if (!w.done && (w.code ? w.devs.some(q => q.use === 'seal' && q.t) : w.devs.some(q => q.use === 'socket') && w.devs.every(on))) { w.done = true; emitAll('door'); }
      if (w.opens && !w.done && (someOut() || w.devs.some(q => q.t > 0 && w.keeps?.some(([x, y]) => q.x === x + .5 && q.y === y + .5) && (!winch || w.open >= T.wire.passAt)))) w.done = true; // `keeps`: a lever or winch on the far side opens it for good. And nobody is shut in behind a partner who has left
      let up = w.done || (winch ? w.open >= T.wire.passAt : w.code ? false : w.any ? w.devs.some(on) : w.devs.length > 0 && w.devs.every(on));
      if (w.jam > 0) { w.jam -= dt; if (!someOut()) up = false; } // somebody else has a hand on it, for a few seconds
      const inside = (w.opens || []).some(([x, y]) => [...feet, ...surf.creatures].some(e => Math.abs(e.x - x - .5) < .8 && Math.abs(e.y - y - .5) < .8) || surf.objects.some(o => over(o, x + .5, y + .5, .4))); if (w.up && inside) { up = true; if (winch) w.open = Math.max(w.open, T.wire.passAt); } // nothing closes on a body, and a log or crate props it
      if (up === w.up) continue; w.up = up; for (const [x, y] of w.opens || []) surf.map[y][x] = up ? ']' : w.shut; for (const [x, y] of w.air || []) G.layers.under.map[y][x] = up ? 'o' : '.';
      for (const i of w.fills || []) G.basins[i].want = up || G.basins[i].full; for (const i of w.drains || []) G.basins[i].want = !up && G.basins[i].full;
      mapChanged(); emitAll('texture'); if (w.air || w.opens) emitAll(w.air ? 'valve' : 'gate', up);
    }
  }
  function crank(dt) { // turning the handle of a lamp: you stand still, the whole hall lights up, and everything with ears hears it
    const q = deviceNear(); if (!q || !HELD.includes(useOf(q))) { G.cranking = false; return; }
    if (q.use) {
      const w = G.wires.find(w => w.devs.includes(q)); if (q.use === 'valve') { q.t = T.wire.valveSecs; if (!((q.acc -= dt) > 0)) { q.acc = .6; emit('crank', { x: q.x, y: q.y, soft: true }); } return; }
      q.t = .2; w.open = Math.min(1, w.open + dt * (1 / T.wire.windSecs + 1 / (w.fallSecs ?? T.wire.fallSecs))); if ((q.acc -= dt) <= 0) { q.acc = T.crank.noiseEverySecs; emitNoise(q.x, q.y, T.wire.winchNoise); G.noiseLevel = 1; emit('crank', { x: q.x, y: q.y }); } return;
    }
    q.t = Math.min(T.crank.glowSecs, q.t + dt * (1 + T.crank.glowSecs / T.crank.windSecs)); // it fades all the while, see stepShots
    if ((q.acc -= dt) <= 0) { q.acc = T.crank.noiseEverySecs; emitNoise(q.x, q.y, T.crank.noise); G.noiseLevel = 1; emit('crank', { x: q.x, y: q.y }); }
  }

  // ---- the old mines: carts on rails, and air that burns ----
  const cartAt = (x, y, gap) => G.objects.find(o => o.def.rides && Math.abs(x - o.x) < o.def.w / 2 + gap && Math.abs(y - o.y) < o.def.h / 2 + gap);
  const bodies = () => [...G.creatures.filter(c => !c.within && !untouchable(c)), ...G.players.filter(P => P.layer === me.layer)], posOf = b => b.p || b;
  function knock(b, a, secs, speed) { // the same for monsters and for you
    if (b.p) { b.kb = { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: T.bounceSecs }; b.cranking = false; b.grab = null; as(b.i, () => emit('knocked')); } else { stagger(b, secs, a); b.kb = { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: T.bounceSecs }; }
  }
  function sendCart(o) {
    if (G.shoveT > 0) return; if (G.tired || G.stamina < T.cart.cost) return think('tooTired');
    const path = ride(G.map, o, o.x - G.p.x + Math.cos(G.face) * .5, o.y - G.p.y + Math.sin(G.face) * .5, o.def.rides);
    G.stamina -= T.cart.cost; G.shoveT = .25; emit('shove', true); Object.assign(o, { path, v: 0, far: 0, rattle: 0, hit: new Set() });
  }
  function makeRoom(o, nx, ny, ux, uy) { // whatever is on the rails is knocked aside. False: something is in the way that cannot be
    if (G.objects.some(q => q !== o && Math.abs(q.x - nx) < (q.def.w + o.def.w) / 2 - .02 && Math.abs(q.y - ny) < (q.def.h + o.def.h) / 2 - .02)) return false;
    for (const b of bodies()) {
      const q = posOf(b), r = b.p ? T.playerRadius : .28, half = o.def.w / 2 + r + .01, on = (q.x - nx) * ux + (q.y - ny) * uy, off = (q.y - ny) * ux - (q.x - nx) * uy; if (Math.abs(off) >= half || on <= -half || on >= half + T.cart.reach) continue;
      const fits = (k, d) => { const x = nx + ux * k - uy * d, y = ny + uy * k + ux * d; return !tilesBlock(x, y, r) && !G.objects.some(e => e !== o && Math.abs(e.x - x) < e.def.w / 2 + r && Math.abs(e.y - y) < e.def.h / 2 + r) && { x, y }; };
      const side = off < 0 ? -1 : 1, way = fits(on, side * half) ? side : fits(on, -side * half) ? -side : 0, a = way ? Math.atan2(way * ux, -way * uy) : Math.atan2(uy, ux);
      if (!o.hit.has(b) && Math.abs(off) < half - .1) { o.hit.add(b); knock(b, a, T.cart.stun, T.cart.knock); }
      if (on < half) { const to = way ? fits(on, way * half) : fits(half, off) || fits(half, 0); if (!to) return false; q.x = to.x; q.y = to.y; }
    }
    return true;
  }
  function stepCarts(dt) { // it rolls to the end of its rails, rattling all the way
    const C = T.cart;
    for (const o of G.objects) if (o.path) {
      o.v = Math.min(C.speed, o.v + C.speed / C.startSecs * dt); let left = o.v * dt, stuck = false;
      while (left > 1e-6 && o.path.length && !stuck) {
        const q = o.path[0], dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy); if (d < 1e-6) { o.path.shift(); continue; }
        const go = Math.min(left, d), ux = dx / d, uy = dy / d; if (!makeRoom(o, o.x + ux * go, o.y + uy * go, ux, uy)) { stuck = true; break; }
        o.way = [ux, uy]; left -= go; o.far += go; if (go === d) { o.x = q.x; o.y = q.y; o.path.shift(); } else { o.x += ux * go; o.y += uy * go; }
      }
      if (stuck || !o.path.length) { // a bang at the end. A crumbling wall there takes the full weight of it
        const w = o.way || [0, 0]; o.path = null; mapChanged(); emitNoise(o.x, o.y, C.bang); emit('cart', { x: o.x, y: o.y, end: true }); if (o.far > 1) strikeWall(o.x + w[0], o.y + w[1], C.ram);
      } else if ((o.rattle -= dt) <= 0) { o.rattle = C.noiseEverySecs; mapChanged(); emitNoise(o.x, o.y, C.noise); emit('cart', { x: o.x, y: o.y }); }
    }
    for (const f of G.flares) if (f.on) { f.x = f.on.x; f.y = f.on.y; } // a flare burning in a cart goes where it goes
  }
  function stepAir(dt) { // any open flame sets a whole pocket off, whoever brought it: once, and then the air is clean
    const B = T.badAir;
    for (const q of G.airs) {
      if (!q.fire) {
        const f = G.flares.find(f => q.tiles.some(k => Math.abs(k.x + .5 - f.x) < .5 + B.catches && Math.abs(k.y + .5 - f.y) < .5 + B.catches)); if (!f) continue;
        q.fire = { x: f.x, y: f.y, t: -B.fuseSecs }; q.hit = new Set(); emit('hiss', { x: f.x, y: f.y }); continue;
      }
      const was = q.fire.t; q.fire.t += dt; if (q.fire.t < 0) continue;
      if (was < 0) { emitNoise(q.fire.x, q.fire.y, B.noise); stir(q.fire, B.noise * T.noiseRange); emit('blast', { x: q.fire.x, y: q.fire.y, n: q.tiles.length }); }
      for (const k of q.tiles) if (!k.burnt && Math.hypot(k.x + .5 - q.fire.x, k.y + .5 - q.fire.y) <= q.fire.t * B.spread) { k.burnt = true; burn(q, k.x + .5, k.y + .5); if (G.state !== 'play') return; }
      if (q.tiles.every(k => k.burnt)) { q.done = true; for (const k of q.tiles) if (floors[G.map[k.y][k.x]]?.foul) G.map[k.y][k.x] = '.'; emit('texture'); }
    }
    if (G.airs.some(q => q.done)) G.airs = G.airs.filter(q => !q.done);
  }
  function burn(q, x, y) { // one tile of it. The flames are flares that last a moment, so whatever reacts to fire reacts to them
    const B = T.badAir, inside = p => q.tiles.some(k => k.x === Math.floor(p.x) && k.y === Math.floor(p.y)); G.flares.push({ x, y, r: B.light, t: B.burnSecs, flame: true });
    for (const w of G.walls) { const k = w.hits > 0 && w.tiles.find(k => Math.hypot(k.x + .5 - x, k.y + .5 - y) < B.reach); if (k) strikeWall(k.x + .5, k.y + .5, w.of); }
    PLANTS.scorch(x, y, B.reach);
    for (const b of bodies()) {
      const p = posOf(b); if (q.hit.has(b) || Math.hypot(p.x - x, p.y - y) > B.reach || !hasLOS(x, y, p.x, p.y)) continue; q.hit.add(b); const from = Math.hypot(p.x - q.fire.x, p.y - q.fire.y) > .2 ? q.fire : { x, y };
      if (b.p && inside(p) && as(b.i, () => hurt('env', { x: from.x, y: from.y, h: foulRow }))) return; // in the haze itself you are burnt; beside it you are only thrown
      knock(b, Math.atan2(p.y - from.y, p.x - from.x), B.stun, B.knock);
    }
  }
  const foulRow = Object.values(floors).find(f => f.foul);

  // ---- the free hand: one item at a time (the other hand holds the torch) ----
  const wallAhead = () => { for (const d of [.5, .85]) { const x = G.p.x + Math.cos(G.face) * d, y = G.p.y + Math.sin(G.face) * d, c = tile(x, y); if (gates[c]?.opens === 'shove') return { x, y }; if (tileSolid(c)) return null; } return null; };
  const gapAhead = () => [.5, .85].some(d => gates[tile(G.p.x + Math.cos(G.face) * d, G.p.y + Math.sin(G.face) * d)]?.tight);
  const inReach = () => G.creatures.filter(c => !c.within && !untouchable(c) && dist(c, G.p) <= T.shoveRange && hasLOS(G.p.x, G.p.y, c.x, c.y));
  // What the empty hand would do here: { do: 'crank' | 'cart' | 'drag' | 'break' }, or null for a plain shove. A monster within reach always comes first
  function handAt() {
    if (inReach().length) return null; const dev = deviceNear(); if (dev) return { do: useOf(dev), dev, oneHand: useOf(dev) === 'sluice' && ['key', 'sigil'].includes(itemDefs[G.held]?.use), // a wheel turns with one hand, and what is in the other has no use there
      takes: FITS[useOf(dev)], gate: gates[tile(dev.x, dev.y)] };
    const o = G.objects.find(o => gapTo(o) < T.grabReach && !G.players.some(P => P !== me && P.grab === o)); if (o?.def.rides) return o.path ? null : { do: 'cart', o }; if (o) return { do: 'drag', o };
    const wall = wallAhead(); if (wall) return { do: 'break', wall }; return !(G.squeeze > 0) && gapAhead() ? { do: 'squeeze' } : null;
  }
  function shove(wall) {
    const foes = inReach().filter(c => { const d = dist(c, G.p); return (d <= .3 || Math.abs(wrap(Math.atan2(c.y - G.p.y, c.x - G.p.x) - G.face)) <= T.shoveArcDeg * Math.PI / 360); });
    if (wall) { // stone does not brace itself: shove again as soon as your arms are back
      if (G.shoveT > 0) return; if (G.tired || G.stamina < T.wallShoveCost) return think('tooTired');
      G.stamina -= T.wallShoveCost; G.shoveT = T.wallShoveSecs; G.noiseLevel = 1; emit('shove', true); strikeWall(wall.x, wall.y); return;
    }
    if (G.tired || G.stamina < T.shoveCost) return think('tooTired');
    G.stamina -= T.shoveCost; G.shoveT = .25; emitNoise(G.p.x, G.p.y, T.shoveNoise); let hit = false;
    if (!foes.length && inCloud(G.p)) think('noBody'); // your hands go through it
    for (const c of foes) {
      if (c.def.heavy || c.shoveCd > 0) { think(c.def.heavy ? 'heavy' : 'braced'); continue; }
      stagger(c, T.shoveStunSecs, Math.atan2(c.y - G.p.y, c.x - G.p.x)); c.shoveCd = c.def.braceSecs; hit = true;
    }
    emit('shove', hit);
  }
  // A monster has health like you (`health`), but nothing you do takes any. What can, calls wound(c, by): one health and a chunk of meat gone.
  // The first time it lives, and runs from `by` for the rest of the level. The last time it is gone. Returns 'hurt', 'dead', or null: too tough, or out of reach.
  function wound(c, by, { noise = T.wound.noise, chunk = true } = {}) {
    if (c.def.heavy || untouchable(c) || c.within || c.dead) return null; if (c.carry) putDown(c);
    c.hp = (c.hp ?? c.def.health) - 1; const dead = c.hp <= 0, at = { x: c.x, y: c.y };
    if (chunk) { const a = by ? Math.atan2(c.y - by.y, c.x - by.x) + (rng() - .5) * 2 : rng() * 6.28; move(at, Math.cos(a) * .4, Math.sin(a) * .4, .2); G.remains.push({ ...at, left: dead ? T.wound.carcassSecs : T.devourSecs, kind: 'chunk', eaters: 0 }); }
    emitNoise(c.x, c.y, noise, { from: by }); emit('maul', { c: by || c, x: c.x, y: c.y, dead });
    if (dead) { c.dead = true; c.beams = null; G.creatures = G.creatures.filter(o => o !== c); return 'dead'; }
    if (by) (c.fears ??= new Set()).add(by); Object.assign(c, { stun: Math.max(c.stun || 0, T.wound.stunSecs), go: false, near: false, bolt: null, target: null, search: null, stroll: null, feed: null, gape: null, charge: null, rear: 0, song: null, leap: null, sit: c.sit === undefined ? c.sit : false }); return 'hurt';
  }
  function drip(c, dt) { if (!(c.hp < c.def.health) || (c.dripT = (c.dripT || 0) - dt) > 0) return; c.dripT = T.bloodDripSecs * 2; G.blood.push({ x: c.x, y: c.y, r: .04 + rng() * .04 }); if (G.blood.length > 120) G.blood.shift(); } // you can see which ones are hurt
  const terrorOf = c => { for (const b of c.fears || []) if (!b.dead && G.creatures.includes(b) && dist(b, c) < (c.bolt ? T.wound.calmTiles : T.wound.fleeTiles)) return b; return null; }; // the one that hurt it, too near for comfort
  function flee(c, b, dt) { // to somewhere it can reach before `b` does, as far off as that gets it
    const wall = c.def.traits.includes('clingsToWalls'), B = c.bolt ??= { t: 0 };
    if ((B.t -= dt) <= 0 || !B.to || Math.hypot(B.to.x - c.x, B.to.y - c.y) < .3) {
      const own = flowField(c.x, c.y), theirs = flowField(b.x, b.y), W = G.map[0].length; let best = null, most = -Infinity; B.t = 1;
      for (let i = 0; i < own.length; i++) { const v = theirs[i] - own[i] * .4, x = i % W, y = (i - x) / W; if (own[i] < 0 || own[i] > 24 || theirs[i] <= own[i] || v <= most || (wall ? !ledge(x, y) : blockedAt(x + .5, y + .5, .28)) || floors[tile(x, y)]?.shun) continue; most = v; best = { x: x + .5, y: y + .5 }; }
      B.to = best && { ...best, f: flowField(best.x, best.y) };
    }
    const to = B.to, step = Math.max(c.def.speed, T.wound.fleeSpeed) * pace_() * dt; if (!to) return;
    if (wall) cling(c, to.f, step, dt); else walkTowards(c, to.x, to.y, to.f, step);
    trail(c);
  }
  function stagger(c, secs, a) { c.struck = G.now; if (c.carry) putDown(c); const k = T.shoveKnock * c.def.knockMult; c.stun = Math.max(c.stun || 0, secs * c.def.stunMult); c.kb = { vx: Math.cos(a) * k, vy: Math.sin(a) * k, t: .16 }; c.target = c.gape = null; }
  function useHeld(aimDist) {
    const ch = G.held, it = itemDefs[ch], swimming = G.layer === 'under'; let used = true;
    if (it.use === 'throw') {
      if (swimming) { think('noThrow'); return; }
      const reach = Math.max(1.2, Math.min(T.throwRange, aimDist ?? T.throwRange));
      G.shots.push({ ch, def: it, x: G.p.x, y: G.p.y, vx: Math.cos(G.face) * T.throwSpeed, vy: Math.sin(G.face) * T.throwSpeed, left: reach, spin: 0 }); emit('throw', it);
    } else if (it.use === 'drink') { G.calmT = it.calmSecs; G.fear = 0; G.stamina = T.staminaMax; G.tired = false; emit('drink'); think('tonic'); }
    else if (it.use === 'heal') { if (G.hp >= T.healthMax) { think('notHurt'); return; } G.hp = Math.min(T.healthMax, G.hp + it.heal); G.bandaged = G.lost || 'cut'; emit('heal'); think('bandaged'); }
    else if (it.use === 'breathe') { if (!swimming) { think('saveAir'); return; } G.o2 = Math.min(T.o2Max, G.o2 + it.air); emit('drink'); think('air'); }
    else { used = false; think(it.use === 'key' ? 'needsDoor' : it.use === 'sigil' ? 'needsSocket' : 'notNow'); }
    if (used) { G.held = null; G.run.used++; }
  }
  function dropHeld() { // drop, or swap with the item at your feet
    const swap = G.near, ch = G.held;
    if (swap) { G.items = G.items.filter(i => i !== swap); G.held = swap.ch; emit('grab', swap.def); tell('swapped', itemWords(swap.def)); } else G.held = null;
    if (ch) G.items.push({ kind: 'item', ch, def: itemDefs[ch], x: G.p.x, y: G.p.y, skip: me });
    if (!swap && ch) emit('drop');
  }
  function land(s) {
    const { def } = s, wet = deepAt(s.x, s.y); if (pitAt(s.x, s.y)) { grounded = true; unstick(s, .2); grounded = false; } // it stops at the rim: nothing you need is lost down a shaft
    if (def.noise) emitNoise(s.x, s.y, def.noise, { thrown: true }); emit('land', { def, x: s.x, y: s.y, wet });
    if (wet && !(def.keep && tideAt(s.x, s.y))) return; // the tide gives a stone back
    tremble(s.x, s.y); PLANTS.touch(s.x, s.y); GEMS.struck(s.x, s.y);
    if (def.keep) G.items.push({ kind: 'item', ch: s.ch, def, x: s.x, y: s.y, ...(s.gunk ? { gunk: T.gunk.secs, eaters: 0 } : {}) });
    if (def.light) G.flares.push({ x: s.x, y: s.y, r: def.light.r, t: def.light.secs, on: cartAt(s.x, s.y, .3) });
    if (def.bait) G.remains.push({ x: s.x, y: s.y, left: def.bait, full: def.bait, kind: 'bait', eaters: 0 });
  }
  function stepShots(dt) {
    stepCarts(dt); stepAir(dt); stepCaps(dt); TRAPS.step(dt); stepGunk(dt); PLANTS.step(dt); GEMS.step(dt); if (G.state !== 'play') return; stepEchoes(dt); FUNGAL.step(dt); for (const q of G.lamps) q.t = Math.max(0, q.t - dt); G.flares = G.flares.filter(f => (f.t -= dt) > 0); G.trail = G.trail.filter(q => (q.t -= dt) > 0); G.rings = G.rings.filter(q => (q.t += dt) < T.ringSecs);
    G.shots = G.shots.filter(s => {
      for (let i = 0; i < 4; i++) {
        const nx = s.x + s.vx * dt / 4, ny = s.y + s.vy * dt / 4; s.left -= T.throwSpeed * dt / 4;
        const hole = gates[tile(nx, ny)]?.window; if (!hole && (s.left <= 0 || solid(nx, ny))) { land(s); return false; } // it does not come to rest in a hole in the wall
        s.x = nx; s.y = ny; PLANTS.strike(nx, ny, 0, s);
        const c = s.def.stun && G.creatures.find(q => !untouchable(q) && !q.within && gapToBody(q, s) < (q.segs ? q.def.touchRange * .7 : .5)); if (c) { if (!c.def.heavy) stagger(c, s.def.stun, Math.atan2(s.vy, s.vx)); else FOREST.jolt(c); emit('hitCreature', c); land(s); return false; }
      }
      return true;
    });
  }

  // ---- webs: patches on the floor that never go away. Whatever moves on one is felt all over the web it belongs to ----
  function webbing() { // which web each tile belongs to, 0 for none. Patches that touch are one web
    const L = here(), old = L.web; if (old?.n === L.webs.length && old.map === L.map) return old.of;
    const W = L.map[0].length, of = new Int16Array(W * L.map.length); let next = 0;
    for (const q of L.webs) covers(q.x, q.y, (x, y) => { of[y * W + x] = -1; });
    of.forEach((v, i) => { if (v !== -1) return; next++; const todo = [i]; of[i] = next; for (const n of todo) for (const m of [n - 1, n + 1, n - W, n + W]) if (of[m] === -1) { of[m] = next; todo.push(m); } });
    L.web = { n: L.webs.length, map: L.map, of }; return of;
  }
  function covers(x, y, f) { for (let j = Math.floor(y - T.webSize); j <= y + T.webSize; j++) for (let i = Math.floor(x - T.webSize); i <= x + T.webSize; i++) { const c = G.map[j]?.[i]; if (Math.hypot(i + .5 - x, j + .5 - y) <= T.webSize && !tileSolid(c) && !floors[c]?.deep) f(i, j); } }
  const webAt = (x, y) => (here().webs.length ? webbing()[Math.floor(y) * G.map[0].length + Math.floor(x)] || 0 : 0);
  function tremble(x, y, who = null, vx = 0, vy = 0) { // something moves here: a player, another monster, or a thing thrown or pushed
    const n = webAt(x, y); if (!n) return;
    for (const c of G.creatures) {
      if (!c.def.traits.includes('weaves') || webAt(c.x, c.y) !== n) continue; const q = c.felt, busy = q?.who && G.now - q.at < .2;
      if (busy && q.who !== who && (!who || dist(c, q) < Math.hypot(x - c.x, y - c.y))) continue; // the nearest thing that walks first, and any of them before a stone
      c.felt = { x, y, who, vx, vy, at: G.now };
    }
  }
  function spit(c, x, y) { // a blob of web: it sticks to whoever it meets, or to the floor
    const D = c.def, d = Math.hypot(x - c.x, y - c.y) || 1; c.webCd = D.webEverySecs; c.ang = Math.atan2(y - c.y, x - c.x);
    G.blobs.push({ x: c.x, y: c.y, vx: (x - c.x) / d * D.webSpeed, vy: (y - c.y) / d * D.webSpeed, left: d }); emit('spit', { x: c.x, y: c.y });
  }
  const webbable = o => fairGame(null, o) && !o.def.traits.includes('weaves') && !(o.silk > 0); // what a web holds, besides you
  function stepBlobs(dt) {
    G.blobs = G.blobs.filter(b => {
      if (b.dart) return stepNeedle(b, dt); for (let i = 0; i < 4; i++) {
        const nx = b.x + b.vx * dt / 4, ny = b.y + b.vy * dt / 4, stop = solid(nx, ny); b.left -= Math.hypot(b.vx, b.vy) * dt / 4; if (!stop) { b.x = nx; b.y = ny; }
        const P = G.players.find(P => P.layer === me.layer && dist(P.p, b) < T.webHit); if (P) { as(P.i, () => { G.webT = T.webSecs; G.webRun = 0; emit('webbed'); tell('webbed'); }); return false; }
        const o = G.creatures.find(o => webbable(o) && dist(o, b) < T.webHit); if (o) { o.webT = T.webSecs; return false; }
        if (stop || b.left <= 0) { if (!floors[tile(b.x, b.y)]?.deep) G.webs.push({ x: b.x, y: b.y }); emit('splat', { x: b.x, y: b.y }); return false; }
      }
      return true;
    });
  }

  function stepNeedle(b, dt) { // false once it has hit something. It wounds whatever it meets, but one volley never wounds anyone twice
    for (let i = 0; i < 4; i++) {
      const nx = b.x + b.vx * dt / 4, ny = b.y + b.vy * dt / 4; if (solid(nx, ny) || (b.left -= Math.hypot(b.vx, b.vy) * dt / 4) <= 0) { emit('stick', { x: b.x, y: b.y }); return false; } b.x = nx; b.y = ny; if (G.webs.length) tremble(nx, ny);
      const P = G.players.find(P => P.layer === me.layer && dist(P.p, b) < T.needle.hit); if (P) { as(P.i, () => { if (G.needleT <= 0) hurt('needle', b.from); }); return false; }
      const o = G.creatures.find(o => o !== b.from && !o.within && !untouchable(o) && !o.def.floats && dist(o, b) < T.needle.hit * o.def.size); if (o) { if (!(o.needleT > G.now)) { o.needleT = G.now + T.needle.spareSecs; wound(o, null, { chunk: (o.hp ?? o.def.health) <= 1 }); } return false; }
    }
    return true;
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
  const platedLevels = new WeakMap(); // whether a level has a plate drawn on it: asked every step
  function stepPlates() { // called for someone on the surface
    let plated = platedLevels.get(G.L); if (plated === undefined) platedLevels.set(G.L, plated = G.L.map.some(row => row.includes('p')));
    if (!plated) return;
    const feet = G.players.filter(P => P.layer === 'surf').map(P => P.p), wired = new Set(G.wires.flatMap(w => w.by.map(String))); // a plate on a wire works that wire alone
    let all = false, inGate = false; const map = G.map, found = [];
    for (let y = 0; y < map.length; y++) for (let x = 0, row = map[y]; x < row.length; x++) { const g = gates[row[x]]; if (g) found.push(g, x, y); }
    for (let i = 0; i < found.length; i += 3) if (found[i].plate && !wired.has(`${found[i + 1]},${found[i + 2]}`)) all = true; // no plate of its own: a grate that never opens
    for (let i = 0; i < found.length; i += 3) {
      const g = found[i], x = found[i + 1], y = found[i + 2], cx = x + .5, cy = y + .5;
      if (g.plate && !wired.has(`${x},${y}`) && !(feet.some(p => Math.hypot(cx - p.x, cy - p.y) < .6) || G.objects.some(o => Math.abs(o.x - cx) < o.def.w / 2 + .2 && Math.abs(o.y - cy) < o.def.h / 2 + .2))) all = false;
      if (g.opens === 'plate' && [...feet, ...G.creatures].some(e => Math.abs(e.x - cx) < .8 && Math.abs(e.y - cy) < .8)) inGate = true;
    }
    const open = all || someOut() || (G.gateOpen && inGate);
    if (open !== G.gateOpen) { G.gateOpen = open; mapChanged(); emit('texture'); emit('gate', open); }
  }

  // ---- monsters: one step each, driven by traits ----
  // Each kind of mind below moves its monster and returns true while it is hunting someone.
  const eyes = () => T.creatureSense / 10, pace_ = () => T.monsterSpeedMult ?? 1; // difficulty: how far they see, how fast they are
  const lamp = P => P.torchOn && P.battery > 0;
  const sees = (c, q, range) => dist(c, q) < range * eyes() && hasLOS(c.x, c.y, q.x, q.y);
  const shown = P => G.creatures.some(c => c.beams?.some(b => shinesOn({ ...b, by: c }, P.p))); // caught in a monster's own light, which gives you away like a torch
  const sight = (c, P) => (lamp(P) || shown(P) ? c.def.lightSight : c.def.darkSight) * eyes(); // its sight for someone in the light and for someone in the dark are two things. Most see far by light, and some see better without
  const spots = (c, P) => dist(c, P.p) < sight(c, P) && hasLOS(c.x, c.y, P.p.x, P.p.y);
  function hears(c) { // the noise that is loudest where it stands: a stone far off can drown out your footsteps
    let best = null; if (!c.def.hearMult) return best; const { traits, hearMult } = c.def, water = traits.includes('feelsMotion'), heeds = traits.includes('heedsSignals');
    for (const e of G.events) {
      if (e.from === c || (water ? !e.ripple && !e.fast : e.ripple) || e.signal && !heeds || e.at <= c.heardAt || traits.includes('signals') && e.from?.def.traits.includes('heedsSignals')) continue; // a signal means something only to those it is for, and nobody signals about their own hunters
      const k = e.r * (e.signal ? 1 : e.from && c.def.hearKin || hearMult) - dist(e, c); if (k > 0 && (!best || k > best.k)) best = { e, k };
    }
    return best;
  }
  function goTo(c, x, y, k = 0, field) { if (!c.target || Math.hypot(x - c.target.x, y - c.target.y) > .3) c.target = { x, y, k, f: field || flowField(x, y) }; else c.target.k = Math.max(c.target.k, k); }
  function flit(c, dt) { // a moth: the brighter the light it is after, the faster and louder it beats its wings
    const D = c.def, d = dist(c, G.p); c.hd ??= rng() * 6.28; c.ph = (c.ph || 0) + dt;
    let tgt = null, bright = 0;
    const flare = lights().find(f => f.by !== c && dist(f, c) < D.lightSight); if (flare) { tgt = [flare.x, flare.y]; bright = flare.strong ? 1 : D.torchBright; }
    else if (beamOn() && d < D.lightSight * eyes()) { tgt = [G.p.x, G.p.y]; bright = D.torchBright; }
    else if (me.layer === 'surf') { let bd = D.lightSight; for (const L of G.L.lights || []) { const ld = dist(L, c); if (ld < bd) { bd = ld; tgt = [L.x, L.y]; bright = D.fireBright; } } }
    let want = c.hd, steer = 0;
    if (tgt && !(c.cool > 0)) {
      const ta = Math.atan2(tgt[1] - c.y, tgt[0] - c.x), td = Math.hypot(tgt[0] - c.x, tgt[1] - c.y); c.side = c.side || (rng() < .5 ? 1 : -1); bright *= 1 - .6 * Math.min(1, td / D.lightSight);
      want = td < D.orbit ? ta + c.side * Math.PI / 2 * (td < D.orbit * .5 ? 1.7 : 1) : ta; steer = D.flitTurn;
    }
    if (!(c.cool > 0)) c.buzz = (c.buzz || 0) + (bright - (c.buzz || 0)) * Math.min(1, dt * D.buzzEase);
    c.hd += wrap(want - c.hd) * Math.min(1, dt * steer) + (rng() - .5) * D.flitJitter * dt * 14 + Math.sin(c.ph * 7) * dt * 2.2;
    const sp = D.speed * pace_() * (1 + c.buzz * D.buzzSpeed) * (1 + Math.sin(c.ph * 5.3) * D.speedWobble), nx = c.x + Math.cos(c.hd) * sp * dt, ny = c.y + Math.sin(c.hd) * sp * dt, r = .26;
    const bx = blockedAt(nx, c.y, r), by = blockedAt(c.x, ny, r);
    if (bx) c.hd = Math.PI - c.hd + (rng() - .5) * .6; if (by) c.hd = -c.hd + (rng() - .5) * .6;
    if (!bx) c.x = nx; if (!by) c.y = ny; c.ang = c.hd;
    if ((c.flapT = (c.flapT || 0) - dt) <= 0) { c.flapT = D.flapSecs; flap(c); }
    return false;
  }
  function flap(c) { // wings make noise. A frenzy also draws those that do not hunt by ear
    const D = c.def, loud = D.flapNoise * (.15 + .85 * c.buzz), r = loud * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c });
    if (loud >= T.ringMinLoud) { G.rings.push({ x: c.x, y: c.y, r, loud, t: 0 }); if (!(c.stirT > G.now)) { c.stirT = G.now + D.stirSecs; stir(c, r); } }
    if (dist(c, G.p) < D.voiceRange) emit('voice', { c, loud: c.buzz });
  }
  // The Hound: walks to light it can see, and to what it hears. When it finds you it stops to howl. It only runs once enough of them are after you.
  function seekLight(c) {
    const D = c.def, flare = lights().find(f => f.half === undefined && sees(c, f, D.lightSight)), noise = hears(c), found = sees(c, G.p, lamp(me) || shown(me) ? D.findRange : D.darkSight);
    if (found) { if (!(G.now - c.foundAt < D.searchSecs)) { c.signT = D.signalSecs; c.ang = Math.atan2(G.p.y - c.y, G.p.x - c.x); emit('voice', { c, alert: true }); if (D.call) callOthers(c); } c.foundAt = G.now; }
    const onYou = o => o.def.traits.includes('seeksLight') && G.now - o.foundAt < 1 && !(o.stun > 0); if (onYou(c) && G.creatures.filter(onYou).length >= D.packSize) c.rage = D.rageSecs;
    if (flare) { goTo(c, flare.x, flare.y); }
    else if ((lamp(me) || shown(me)) && sees(c, G.p, D.lightSight)) goTo(c, G.p.x, G.p.y, 0, playerField());
    else if (sees(c, G.p, D.darkSight)) goTo(c, G.p.x, G.p.y, 0, playerField());
    else if (noise) goTo(c, noise.e.x, noise.e.y);
    if (c.target && Math.hypot(c.target.x - c.x, c.target.y - c.y) < .4 && !flare) { c.search = { t: D.searchSecs, ...c.target }; c.target = null; } // it lost you: it noses about for a while
  }
  // The Clickers and the Siltclaw: nothing but noise, loudest first. While it runs to one, a quieter one does not turn it.
  function seekNoise(c, dt) {
    const D = c.def, best = hears(c); if (c.target) c.target.k -= dt * T.noiseForget;
    if (D.traits.includes('signals') && trailYou(c, best, dt)) return;
    if (best && D.traits.includes('signals') && !(c.callCd > 0)) signal(c, best.e);
    if (best && (!c.target || best.k >= c.target.k)) { const q = best.e.about || (D.traits.includes('boxesIn') ? flank(c, best.e) : best.e); goTo(c, q.x, q.y, best.k); c.target.at = best.e.at; c.target.v = [best.e.vx || 0, best.e.vy || 0]; c.trailN = best.e.n ?? c.trailN; }
    if (c.target && Math.hypot(c.target.x - c.x, c.target.y - c.y) < .35) {
      const v = c.target.v; c.heardAt = c.target.at ?? c.heardAt; c.target = null; // nothing here: older noises do not matter any more
      if (D.traits.includes('followsTrail')) { const q = G.trail.find(q => q.n > (c.trailN || 0) && dist(q, c) < D.trailReach); if (q) { c.trailN = q.n; goTo(c, q.x, q.y); c.target.v = v; } else if (v && Math.hypot(...v) > .5) runOn(c, v); } // step by step along the newer echoes of loud footsteps
    }
  }
  function runOn(c, [vx, vy]) { // the trail ends here: it runs on the way you were going. Go quiet and turn off, and it runs past you
    const v = Math.hypot(vx, vy); let q = null; for (let d = .5; d <= c.def.runOnTiles; d += .5) { const x = c.x + vx / v * d, y = c.y + vy / v * d; if (blockedAt(x, y, .28)) break; q = { x, y }; } if (q && dist(q, c) > .6) goTo(c, q.x, q.y);
  }
  // The Clicker Scout trails whoever it has heard, at a distance, clicking all the while. It loses you when you have been quiet for long enough.
  function trailYou(c, best, dt) {
    const D = c.def, you = best && !best.e.from && dist(best.e, G.p) < 1.5; if (best && !you) c.markT = 0; else c.markT = Math.max(0, (c.markT || 0) - dt); if (you) { c.markT = D.huntSecs; c.heardAt = best.e.at; } c.harmless = false;
    if (!(c.markT > 0)) return false; const still = me.still >= D.preyStillSecs; c.harmless = !still; if (!(c.callCd > 0)) signal(c, { x: G.p.x, y: G.p.y });
    if (still || dist(c, G.p) > D.standOff) goTo(c, G.p.x, G.p.y, 0, playerField()); else { c.target = null; c.ang = Math.atan2(G.p.y - c.y, G.p.x - c.x); c.search = c.stroll = null; c.idle = 1; } return true;
  }
  // The Clicker Scout: tells every Clicker Hunter in earshot where the noise was. It comes too, but slowly.
  function signal(c, e) {
    const r = c.def.signal; c.callCd = c.def.callEverySecs; c.vt = c.def.voiceEverySecs[0];
    G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c, signal: true, about: { x: e.x, y: e.y } }); G.rings.push({ x: c.x, y: c.y, r, loud: r / T.noiseRange, t: 0, call: true }); emit('signal', { c });
  }
  // Siltclaws: too slow to catch you alone. The nearest comes straight at the splash, the others at where it is heading, so you swim into them.
  function flank(c, e) {
    const v = Math.hypot(e.vx || 0, e.vy || 0), pack = G.creatures.filter(o => o.def === c.def && !(o.stun > 0)).sort((a, b) => dist(a, e) - dist(b, e)), n = pack.indexOf(c); if (n < 1 || v < .5) return e;
    const a = Math.atan2(e.vy, e.vx) + (n < 2 ? 0 : (n % 2 ? .6 : -.6)), far = Math.min(c.def.flankTiles, 1 + dist(c, e) * .7); let q = e;
    for (let d = .5; d <= far; d += .5) { const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d; if (blockedAt(x, y, .28)) break; q = { x, y }; } return q;
  }
  // The Gloom: only ever on floor that touches rock, a little slower than you walk. It loses interest, or tires, and goes home.
  const rock = (x, y) => { const ch = G.map[y]?.[x]; return ch === undefined || ch === '#' || hazards[ch]?.kind === 'wall' || !!gates[ch]?.mirror; };
  const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ledge = (x, y) => !solid(x + .5, y + .5) && AROUND.some(([a, b]) => rock(x + a, y + b));
  // What it holds on to: the rock at AROUND[k] from its tile. It can only go where one hold leads to the next, so an opening in the wall
  // stops it, unless it can leap to the same wall on the other side (creatures.json `leapTiles`). It never leaps near a player.
  const holds = (x, y) => { if (solid(x + .5, y + .5)) return []; const at = k => rock(x + AROUND[k][0], y + AROUND[k][1]); return AROUND.map((_, k) => k).filter(k => at(k) && (k < 4 || !at(AROUND[k][0] > 0 ? 0 : 1) && !at(AROUND[k][1] > 0 ? 2 : 3))); }; // a corner counts only where there is no flat wall beside it
  const hug = (x, y, k) => { let [a, b] = AROUND[k]; if (k > 3) return { x: x + .5 + a * .3, y: y + .5 + b * .3, k }; if (a) { const u = rock(x, y - 1), d = rock(x, y + 1); b = u === d ? 0 : u ? -1 : 1; } else { const l = rock(x - 1, y), r = rock(x + 1, y); a = l === r ? 0 : l ? -1 : 1; } return { x: x + .5 + a * .2, y: y + .5 + b * .2, k }; }; // tight against the wall
  const grip = (c, x = Math.floor(c.x), y = Math.floor(c.y)) => { let best = null, bd = 9; for (const k of holds(x, y)) { const d = k === c.grip ? -1 : dist(c, { x: x + .5 + AROUND[k][0] * .5, y: y + .5 + AROUND[k][1] * .5 }); if (d < bd) { bd = d; best = k; } } return best; };
  const inTheWay = (a, b, far) => G.players.some(P => { if (P.layer !== me.layer) return false; const x = b.x - a.x, y = b.y - a.y, t = Math.max(0, Math.min(1, ((P.p.x - a.x) * x + (P.p.y - a.y) * y) / (x * x + y * y || 1))); return Math.hypot(P.p.x - a.x - x * t, P.p.y - a.y - y * t) < far; });
  function alongWall(c, field) { // the next step, { x, y, k, hop }, towards the place on this wall that is nearest to where `field` starts. Null if it has lost its hold
    const W = G.map[0].length, k0 = grip(c); if (k0 === null) return null; const key = ([x, y, k]) => (y * W + x) * 8 + k, start = [Math.floor(c.x), Math.floor(c.y), k0], from = new Map([[key(start), null]]), q = [start], seen = new Map(), at = (x, y) => { const i = y * W + x; if (!seen.has(i)) seen.set(i, holds(x, y)); return seen.get(i); }; let best = start, bv = Infinity;
    for (const n of q) {
      const [x, y, k] = n, [a, b] = AROUND[k], X = x + a, Y = y + b, v = fieldAt(field, x + .5, y + .5), add = (m, hop) => { const i = key(m); if (!from.has(i)) { from.set(i, n); m.hop = hop; q.push(m); } }; if (v < bv) { bv = v; best = n; }
      for (const [i, j] of [[0, 0], ...AROUND.slice(0, 4)]) for (const g of at(x + i, y + j)) if (Math.abs(x + i + AROUND[g][0] - X) < 2 && Math.abs(y + j + AROUND[g][1] - Y) < 2) add([x + i, y + j, g]);
      if (k < 4) for (const w of [-1, 1]) for (let d = 1, gap = false; d <= c.def.leapTiles; d++) { const i = x + (a ? 0 : w * d), j = y + (a ? w * d : 0); if (solid(i + .5, j + .5)) break; if (!rock(i + a, j + b)) { gap = true; continue; } if (gap && at(i, j).includes(k) && !inTheWay(hug(x, y, k), hug(i, j, k), c.def.leapClear)) add([i, j, k], true); break; }
    }
    let step = best; for (let p = from.get(key(step)); p && p !== start; p = from.get(key(p))) step = p; return { ...hug(...step), hop: !!step.hop };
  }
  const nearRock = (x, y) => { let best = null; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.floor(x) + i, Y = Math.floor(y) + j; if (!rock(X, Y)) continue; const px = Math.max(X, Math.min(x, X + 1)), py = Math.max(Y, Math.min(y, Y + 1)), d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { x: px, y: py, d }; } return best; };
  const rockDist = (x, y) => nearRock(x, y)?.d ?? 1; // 0 in or against rock, 1 or so in the open: how far off the wall something is
  const offWall = c => { let a = 0, b = 0; for (const [i, j] of AROUND) if (rock(Math.floor(c.x) + i, Math.floor(c.y) + j)) { const k = i && j ? .4 : 1; a -= i * k; b -= j * k; } return a || b ? Math.atan2(b, a) : c.ang; }; // it faces the room, whatever way it is going: its back holds on
  function cling(c, field, speed, dt) { // move along the wall towards where `field` starts. False if it cannot get any closer
    if (!c.hop && ((c.stepT = (c.stepT || 0) - dt) <= 0 || !c.step || dist(c, c.step) < .02)) {
      c.stepT = .4; c.step = alongWall(c, field); if (c.step?.hop) { c.hop = { ...c.step, fast: true, wait: c.def.coilSecs, at: { x: c.x, y: c.y } }; emit('voice', { c, alert: true }); } // it stops and gathers itself before it jumps
      if (!c.step) { let best = null, bd = Infinity; for (let y = Math.floor(c.y) - 3; y <= c.y + 3; y++) for (let x = Math.floor(c.x) - 3; x <= c.x + 3; x++) for (const k of ledge(x, y) ? holds(x, y) : []) { const h = hug(x, y, k), d = dist(c, h); if (d < bd && clearWalk(c.x, c.y, h.x, h.y)) { bd = d; best = h; } } if (!best) return false; c.hop = best; } // shoved off: straight back to the nearest rock
    }
    if (c.hop?.wait > 0) { // gathering itself. Someone in the way, or a shove, and it thinks again
      c.ang = offWall(c); if (dist(c, c.hop.at) > .2 || inTheWay(c, c.hop, c.def.leapClear)) { c.hop = c.step = null; c.coil = 0; return true; }
      c.hop.wait -= dt; c.coil = Math.min(1, 1 - c.hop.wait / c.def.coilSecs); return true;
    }
    c.coil = 0;
    const s = c.hop || c.step, d = dist(c, s), go = Math.min(d, c.hop?.fast ? c.def.leapSpeed * pace_() * dt : speed); c.ang = offWall(c);
    const near = G.creatures.some(o => o !== c && o.onWall && !(o.stun > 0) && dist(o, c) < c.def.apart && dist(o, s) < dist(c, s) && dist(o, c) <= dist(o, s) + c.def.apart); if (near && !c.hop) return false; // two never share a stretch of wall
    if (d > .001) { c.x += (s.x - c.x) / d * go; c.y += (s.y - c.y) / d * go; } if (d - go < .02) { c.grip = s.k; c.hop = null; }
    const r = c.hop ? null : nearRock(c.x, c.y); if (r && r.d > .38) { const k = (r.d - .38) / r.d; c.x += (r.x - c.x) * k; c.y += (r.y - c.y) * k; } // round a corner, not across it
    return d > .02;
  }
  const reachAlong = (c, q, speed, dt) => { if (c.aimed !== q) { c.aimed = q; c.stepT = 0; } return cling(c, q.field, speed, dt); };
  function crawl(c, dt) {
    const D = c.def, noise = hears(c); let field = null;
    if (!c.onWall) { // where it starts: the nearest bit of wall
      const f = flowField(c.x, c.y); let best = null, bv = Infinity; for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[0].length; x++) { const v = fieldAt(f, x + .5, y + .5); if (v < bv && ledge(x, y)) { bv = v; best = [x, y]; } }
      c.onWall = true; if (best) { c.grip = holds(...best)[0]; Object.assign(c, { x: hug(...best, c.grip).x, y: hug(...best, c.grip).y }); } c.home = [c.x, c.y];
    }
    c.rest = Math.max(0, (c.rest || 0) - dt); const seen = !c.rest && spots(c, me);
    if (seen || noise && !c.rest) { c.hunt = D.huntSecs; const q = seen ? G.p : noise.e; if (!c.aim || Math.hypot(q.x - c.aim.x, q.y - c.aim.y) > .5) { c.aim = { x: q.x, y: q.y, f: flowField(q.x, q.y) }; c.stepT = 0; } }
    if (c.hunt > 0) { c.hunt -= dt; if ((c.tire = (c.tire || 0) + dt) > D.tireSecs) { c.hunt = c.tire = 0; c.rest = D.restSecs; } } else { c.tire = Math.max(0, (c.tire || 0) - dt); if (c.aim) { c.aim = null; c.stepT = 0; } }
    const hunting = c.hunt > 0; if (!hunting && (c.idle = (c.idle ?? 0) - dt) <= 0) { const [a, b] = D.idleSecs, s = zoneSpot(c); c.idle = a + b + rng() * b; c.beat = s && flowField(s.x, s.y); }
    field = hunting ? c.aim.f : c.beat || (c.homeF ??= flowField(...c.home));
    c.aimed = null; cling(c, field, D.speed * pace_() * dt * (hunting ? 1 : D.prowlMult), dt); return hunting;
  }
  // The Shade: walks through rock, in straight lines. In there it is blind and deaf; half out, it is awake. It never stops inside.
  const outside = c => { let n = solid(c.x, c.y) ? 0 : 1; for (let i = 0; i < 8; i++) if (!solid(c.x + Math.cos(i * Math.PI / 4) * .3, c.y + Math.sin(i * Math.PI / 4) * .3)) n++; return n / 9 >= .5; };
  function floorNear(c, near, far, ok = () => true) { // a random open spot; it only ever sets out for floor, so it always comes out again
    const H = G.map.length, W = G.map[0].length; let last = null;
    for (let i = 0; i < 80; i++) { const x = Math.floor(rng() * W) + .5, y = Math.floor(rng() * H) + .5, d = Math.hypot(x - c.x, y - c.y); if (blockedAt(x, y, .3) || floors[tile(x, y)]?.deep) continue; last ||= { x, y }; if (d > near && d < far && ok(x, y)) return { x, y }; }
    return last;
  }
  function phase(c, dt, { by }) {
    const D = c.def; c.within = !outside(c);
    if (!c.within) {
      const from = by?.p || G.p, noise = hears(c);
      if (c.lit && !c.dim && !c.flee) { const a = Math.atan2(c.y - from.y, c.x - from.x); c.dest = floorNear(c, ...D.fleeTiles, (x, y) => Math.cos(Math.atan2(y - c.y, x - c.x) - a) > .5); c.flee = true; c.hunt = false; }
      else if ((!c.lit || c.dim) && !c.flee) { if (spots(c, me)) { c.dest = { x: G.p.x, y: G.p.y }; c.hunt = true; } else if (noise) { c.dest = { x: noise.e.x, y: noise.e.y }; c.hunt = true; } }
    }
    if (!c.dest || Math.hypot(c.dest.x - c.x, c.dest.y - c.y) < .15) { c.flee = c.hunt = false; c.dest = floorNear(c, ...D.roamTiles) || { x: c.home[0], y: c.home[1] }; }
    const d = Math.hypot(c.dest.x - c.x, c.dest.y - c.y) || 1, go = Math.min(d, D.speed * pace_() * dt * slowed(c) * (c.hunt || c.flee ? 1 : D.strollMult)); c.ang = Math.atan2(c.dest.y - c.y, c.dest.x - c.x); c.x += (c.dest.x - c.x) / d * go; c.y += (c.dest.y - c.y) / d * go;
    return !!c.hunt;
  }
  // The Dread: keeps its distance and watches. The longer it stands, the more frightening it is. When you break, it comes.
  function stalk(c, dt, { speed, path }) {
    const D = c.def, d = dist(c, G.p), clear = hasLOS(c.x, c.y, G.p.x, G.p.y); c.hunt = G.fear >= (c.hunt ? D.calmAt : D.scaredAt) && path < Infinity;
    let moved = c.hunt; if (c.hunt) { if (!walkTowards(c, G.p.x, G.p.y, playerField(), speed)) moved = false; }
    else {
      const far = clear ? d : Math.max(path, D.standOff + 1); c.follow = far > D.standOff + (c.follow ? 0 : D.standSlack); c.back = d < D.standOff - (c.back ? .3 : D.standSlack);
      if (c.follow && path < sight(c, me)) moved = walkTowards(c, G.p.x, G.p.y, playerField(), speed);
      else if (c.back) { const a = Math.atan2(c.y - G.p.y, c.x - G.p.x), x = c.x, y = c.y; move(c, Math.cos(a) * speed, Math.sin(a) * speed, .28); moved = Math.hypot(c.x - x, c.y - y) > speed * .2; c.ang = a + Math.PI; }
    }
    c.still = moved ? Math.max(0, (c.still || 0) - dt * D.scareFade) : Math.min(D.scareSecs, (c.still || 0) + dt);
    return c.hunt;
  }
  // The Nightsmog: a slow cloud with no body. It drifts to the nearest light it can see (a torch before a fire on the wall) and swells
  // all the while. Something as bright as a flare burns it down to where it began, and it hangs there until it has settled again.
  function smother(c, dt, { speed }) {
    const D = c.def, fires = me.layer === 'surf' ? G.L.lights || [] : [], shining = lights(); c.settle = Math.max(0, (c.settle || 0) - dt);
    if (shining.some(f => f.strong && dist(f, c) < f.r + c.size && hasLOS(f.x, f.y, c.x, c.y))) { if (!c.settle) emitAll('scatter', { c }); c.settle = D.settleSecs; c.target = c.drift = null; }
    if (c.settle > 0) { c.size = Math.max(D.cloud, c.size - D.thinRate * dt); return false; }
    c.size = Math.min(D.cloudMax, c.size + D.cloudGrow * dt);
    const inSight = q => dist(q, c) < D.lightSight * eyes() + c.size && hasLOS(c.x, c.y, q.x, q.y), near = list => list.filter(inSight).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const torch = lamp(me) && inSight(G.p), other = torch ? null : near(shining);
    if (torch) goTo(c, G.p.x, G.p.y, 0, playerField()); else if (other) goTo(c, other.x, other.y);
    if (c.target) { c.drift = null; if (Math.hypot(c.target.x - c.x, c.target.y - c.y) < .3 || !walkTowards(c, c.target.x, c.target.y, c.target.f, speed)) c.target = null; return torch; }
    const fire = near(fires); if (fire) { if (dist(fire, c) > D.fireTiles) { c.drift = null; goTo(c, fire.x, fire.y); if (!walkTowards(c, fire.x, fire.y, c.target.f, speed)) c.target = null; } return false; } // it hangs round a wall fire until something better shows
    if (!c.drift || Math.hypot(c.drift.x - c.x, c.drift.y - c.y) < .4 || !walkTowards(c, c.drift.x, c.drift.y, c.drift.f, speed * D.strollMult)) { const q = floorNear(c, ...D.driftTiles); c.drift = q && { ...q, f: flowField(q.x, q.y) }; }
    return false;
  }
  const engulfing = (c, p) => c.size && dist(c, p) < c.size && hasLOS(c.x, c.y, p.x, p.y), inCloud = p => G.creatures.find(c => engulfing(c, p));
  // Smoke, whatever made it: inside it you walk slower and cough, and a cough can be heard. All of it slows alike (tunables `smoke.slow`), unless a creature has its own `smokeSlow`. In two at once the thicker one counts
  // Cold: a cold room, a Wightsmog, or a Snow-wight near by. It takes hold slowly, and lets go sooner. Only of people
  function freeze(dt) {
    const K = T.cold, was = G.coldT, haunted = me.layer === 'surf' && G.now - G.haunt < .2, cold = haunted || me.layer === 'surf' && coldAt(G.cold, G.p.x, G.p.y) || G.creatures.some(c => c.def.chills && engulfing(c, G.p));
    G.fog = Math.max(0, Math.min(1, G.fog + (haunted && !coldAt(G.cold, G.p.x, G.p.y) ? dt : -dt) / T.mist.fadeSecs)); G.coldT = Math.max(0, Math.min(K.secs, was + (cold ? dt : -dt * K.thaw)));
    if (cold) K.says.forEach((at, i) => { if (was < at && G.coldT >= at) think('cold.' + i); });
  }
  const slowdown = () => Math.max(G.choke * G.thick, chill(G.coldT, T.cold), G.stone); // smoke, cold and a Stonesiren's lights do not add up: the worst one counts
  function breathe(dt) {
    freeze(dt); FOREST.petrify(dt); const c = inCloud(G.p) || PLANTS.smokeAt(G.p), coughs = PLANTS.smokeAt(G.p) || G.creatures.some(q => engulfing(q, G.p) && !q.def.chills); if (c) G.thick = Math.max(PLANTS.smokeAt(G.p) ? T.smoke.slow : 0, ...G.creatures.filter(q => engulfing(q, G.p)).map(q => q.def.smokeSlow || T.smoke.slow));
    const was = G.choke; G.choke = Math.max(0, Math.min(1, G.choke + (c ? dt : -dt) / T.chokeSecs)); if (!c) { G.coughT = Math.min(G.coughT, T.coughSecs[0] * .5); return; }
    if (!was) G.coughT = .4; if (!coughs || (G.coughT -= dt) > 0) return;
    const [a, b] = T.coughSecs; G.coughT = a + rng() * (b - a); emitNoise(G.p.x, G.p.y, T.coughNoise); emit('cough'); think('cough');
  }
  // Rot under your feet: every second on it costs a tenth of your speed, and every few seconds it gets through your boots
  function treadRot(dt) {
    const R = T.rot, on = rotAt(G.rot, G.p.x, G.p.y), was = G.rotT; if (!on) { G.rotT = Math.max(0, was - R.shake * dt); G.rotWound = Math.max(0, G.rotWound - R.shake * dt); return; }
    G.rotT += dt; G.rotWound += dt; const beat = Math.floor(G.rotWound / R.sayEvery), lines = data.text.think.rotGrip; if (!was || beat !== Math.floor((G.rotWound - dt) / R.sayEvery)) think(['rotGrip', Math.min(beat, lines.length - 1)].join('.')); // to yourself, and never to the end of the line
    if (Math.floor(was) !== Math.floor(G.rotT)) { emit('creak', Math.min(1, G.rotWound / R.woundSecs)); const reach = R.reaches[Math.floor(G.rotWound) - 1]; if (reach) emit('lash', reach); }
    if (G.rotWound >= R.woundSecs && !(G.graceT > 0)) { G.rotWound = 0; emit('lash'); hurt('env', { x: on.x + .5, y: on.y + .5, h: rotRow }); }
  }
  const rotRow = Object.values(hazards).find(h => h.kind === 'rot'), gripped = (t, least) => Math.max(least, 1 - T.rot.slowPerSec * t);
  // The Weaver: blind and deaf. It knows where you are only while you move on the web it stands on. Otherwise it covers the floor, from its lair outwards.
  function weave(c, dt) {
    const D = c.def, k = pace_() * dt; c.webCd = Math.max(0, (c.webCd || 0) - dt);
    if (!c.spun) { c.spun = true; G.webs.push({ x: c.x, y: c.y }); for (let i = 1; i < D.webStart; i++) { const s = bareFloor(c); if (s) G.webs.push(s); } }
    if (c.aimT > 0) { if ((c.aimT -= dt) <= 0) spit(c, c.shot.x, c.shot.y); return !c.felt?.who?.def; } // it rears up first: your chance to turn
    if (c.busy > 0) return false; // wrapping
    const q = c.felt;
    if (q) {
      const you = !!q.who && !q.who.def; if (q.who?.def && (q.who.dead || q.who.silk > 0)) { c.felt = null; return false; }
      if (q.who?.def && dist(c, q.who) < D.touchRange) { q.who.silk = q.who.stun = D.wrapSecs; q.who.go = false; c.busy = D.wrapBusySecs; c.felt = null; emit('splat', { x: q.who.x, y: q.who.y }); return false; } // another monster it only wraps up. That holds for a while
      const live = q.who && G.now - q.at < .2, stuck = q.who?.webT > 0, d = dist(c, q); c.spot = null; if (you) c.prey = q.who;
      if (live && !stuck && !c.webCd && d > 1 && d < D.webRange && hasLOS(c.x, c.y, q.x, q.y)) { // at where your steps are taking you
        let to = q; for (let i = 0; i < 6; i++) { const t = D.webAimSecs + Math.min(1.2, dist(c, to) / D.webSpeed); to = { x: q.x + q.vx * t, y: q.y + q.vy * t }; } c.shot = to; c.aimT = D.webAimSecs; c.ang = Math.atan2(c.shot.y - c.y, c.shot.x - c.x); emit('voice', { c, alert: true }); return you;
      }
      const run = live && d < (stuck ? D.webRunRange : D.runRange); if (!q.f || Math.hypot(q.f.x - q.x, q.f.y - q.y) > .5) q.f = { x: q.x, y: q.y, f: flowField(q.x, q.y) };
      if (d > .3 && walkTowards(c, q.x, q.y, q.f.f, (run ? D.rageSpeed : D.speed) * k)) return you;
      if (!live) { c.felt = null; c.waitT = D.searchSecs; } return you; // nothing here any more: it holds still and feels for you
    }
    if ((c.waitT = (c.waitT || 0) - dt) > 0) return false;
    if (!c.spot) { const s = bareFloor(c) || floorNear(c, ...D.driftTiles, webAt); if (!s) return false; c.spot = { ...s, f: flowField(s.x, s.y) }; }
    const s = c.spot, bare = !webAt(s.x, s.y);
    if (bare && dist(c, s) < D.webLay && hasLOS(c.x, c.y, s.x, s.y)) { if (!c.webCd) { spit(c, s.x, s.y); c.spot = null; } } else if (dist(c, s) < .3 || !walkTowards(c, s.x, s.y, s.f, D.speed * k)) c.spot = null;
    return false;
  }
  function bareFloor(c) { // bare floor right beside the web: close to its lair, not far to walk, and where a patch covers most
    const f = flowField(...c.home), of = webbing(), W = G.map[0].length; let best = null, bv = Infinity;
    f.forEach((v, i) => {
      if (v < 0 || v > c.def.webReach || of[i] || ![1, -1, W, -W].some(n => of[i + n] > 0)) return;
      const x = i % W + .5, y = Math.floor(i / W) + .5; let gain = 0; covers(x, y, (a, b) => { if (!of[b * W + a]) gain++; }); const cost = v - 1.5 * gain + .5 * Math.hypot(x - c.x, y - c.y); if (gain && cost < bv) { bv = cost; best = { x, y }; }
    });
    return best;
  }
  // The Vigil: an eye that rolls after what it sees, and opens to bite. One light is nothing to it; two at once break it for good.
  function stare(c, dt, { speed, here }) {
    const D = c.def, dazzled = c.broken || (c.daze = c.glare ? (c.daze || 0) + dt : 0) >= D.dazeSecs; if (dazzled) return cower(c, dt, here);
    if (c.gape != null) { // open: it holds still for a moment, then throws itself the way it was facing
      const t = c.gape += dt; if (t < D.gapeSecs) c.ang = Math.atan2(G.p.y - c.y, G.p.x - c.x); else if (t < D.gapeSecs + D.lungeSecs) move(c, Math.cos(c.ang) * D.lungeSpeed * pace_() * dt, Math.sin(c.ang) * D.lungeSpeed * pace_() * dt, .28); else { c.gape = null; c.cool = D.gulpSecs; }
      return true;
    }
    const P = [me, ...here].find(P => spots(c, P)); if (P) { c.prey = P; goTo(c, P.p.x, P.p.y, 0, as(P.i, playerField)); if (c.cool > 0) return true; if (dist(c, P.p) < D.biteRange) { c.gape = 0; c.vt = 1; emit('voice', { c, alert: true }); return true; } }
    if (c.target && (Math.hypot(c.target.x - c.x, c.target.y - c.y) < .4 || !walkTowards(c, c.target.x, c.target.y, c.target.f, speed))) { c.search = { t: D.searchSecs, ...c.target }; c.target = null; }
    if (c.target) return true;
    if (c.search) search(c, speed, dt); else prowl(c, speed, dt); return false;
  }
  function cower(c, dt, here) { // into a corner, wailing, and there it stays
    const D = c.def; if (!c.broken) { c.broken = true; c.gape = c.target = c.search = null; c.vt = 0; c.corner = hideaway(c, here); think('tooBright'); }
    const q = c.corner, going = q && !q.there && Math.hypot(q.x - c.x, q.y - c.y) > .15 && walkTowards(c, q.x, q.y, q.f, D.fleeSpeed * pace_() * dt); if (q && !going) q.there = true;
    if ((c.vt -= dt) <= 0) { // the pain is loud enough for others to come. Once it is hidden it only whimpers
      c.vt = going ? D.wailEverySecs : D.voiceEverySecs[1]; if (going) { const r = D.wailNoise * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); G.rings.push({ x: c.x, y: c.y, r, loud: D.wailNoise, t: 0 }); }
      if (dist(c, G.p) < D.voiceRange) emit('voice', { c, wail: true, loud: going ? 1 : .25 });
    }
    return false;
  }
  function hideaway(c, here) { // a corner it can reach before you do, and where it is in nobody's way
    const f = flowField(c.x, c.y), theirs = here.map(P => as(P.i, playerField)), W = G.map[0].length; let best = null, most = -Infinity;
    const busy = (x, y) => G.items.some(i => ['key', 'sigil'].includes(i.def?.use) && Math.hypot(i.x - x, i.y - y) < 3) || [-2, -1, 0, 1, 2].some(b => [-2, -1, 0, 1, 2].some(a => { const ch = tile(x + a, y + b); return ch === 'E' || gates[ch]; }));
    f.forEach((own, n) => {
      const x = n % W + .5, y = Math.floor(n / W) + .5; if (own < 0 || blockedAt(x, y, .3) || floors[tile(x, y)]?.deep) return;
      const [e, w, s, u] = SIDES.map(([a, b]) => tileSolid(tile(x + a, y + b))), away = Math.min(20, ...theirs.map(q => fieldAt(q, x, y))), v = ((e || w) && (s || u) ? 6 : 0) + away - own * .4 - Math.max(0, own - away) * 2 - (busy(x, y) ? 30 : 0);
      if (v > most) { most = v; best = { x: x + (e ? .15 : 0) - (w ? .15 : 0), y: y + (s ? .15 : 0) - (u ? .15 : 0), f: null }; }
    });
    if (best) best.f = flowField(best.x, best.y); return best;
  }
  // Hunting this player: coming for them, not for a flare, a stone or their partner.
  const hunts = (c, P) => { const q = c.target || c.aim || (c.def.traits.includes('crossesWalls') ? c.dest : null); return !!c.go && !(c.prey && c.prey !== P && c.prey.layer === P.layer) && !(q && dist(q, P.p) > T.fearHuntTiles); };
  const scareOf = c => (c.within || c.broken || c.folded > 0 ? 0 : c.def.scare + c.def.scareGrow * (c.still || 0) / c.def.scareSecs); // how frightening it is right now
  // The Serpent: from one end of its ground to the other, for no reason, slowly. It never turns back on itself if it can help it.
  function roam(c, dt, { speed }) {
    if (c.roam && (dist(c, c.roam) < .6 || !walkTowards(c, c.roam.x, c.roam.y, c.roam.f, speed))) c.roam = null;
    for (let i = 0; !c.roam && i < 12; i++) {
      const s = zoneSpot(c, (x, y) => Math.hypot(x - c.x, y - c.y) > 4); if (!s) break; const f = flowField(s.x, s.y), x = c.x, y = c.y, was = c.ang; if (!walkTowards(c, s.x, s.y, f, .01)) continue;
      const turn = Math.abs(wrap(c.ang - was)); c.x = x; c.y = y; c.ang = was; if (turn < 1.7 || i > 8) c.roam = { ...s, f };
    }
    const w = Math.cos(G.now * 2) * c.def.swaySpeed * dt; if (c.roam) { const a = c.ang; move(c, -Math.sin(a) * w, Math.cos(a) * w, .28); } // it winds as it goes
    trail(c); if (c.def.slideNoise && (c.slideT = (c.slideT || 0) - dt) <= 0) { c.slideT = c.def.slideSecs; const r = c.def.slideNoise * T.noiseRange; G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); emitAll('slide', { x: c.x, y: c.y }); } // scales over stone, softly
  }
  function trail(c) { // the rest of a long body follows exactly where its head went, so it never cuts through rock
    if (!c.segs) return; const D = c.def, gap = D.segmentGap, { segments } = D, P = c.path ??= []; if (!P.length || dist(P[0], c) > .1) P.unshift({ x: c.x, y: c.y });
    let a = c, gone = 0, i = 0;
    for (const b of P) { const d = dist(a, b); for (; i < segments && gone + d >= (i + 1) * gap; i++) { const k = d ? ((i + 1) * gap - gone) / d : 0; c.segs[i].x = a.x + (b.x - a.x) * k; c.segs[i].y = a.y + (b.y - a.y) * k; } gone += d; a = b; }
    if (gone > segments * gap + 1) P.pop(); for (; i < segments; i++) Object.assign(c.segs[i], { x: a.x, y: a.y }); // still coming out of the heap it lay in
  }
  function gapToBody(c, q) { // how far q is from any part of it
    let best = dist(c, q), a = c; for (const b of c.segs || []) { const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(a.x + dx * k - q.x, a.y + dy * k - q.y)); a = b; } return best;
  }
  // A call: noise-hearers run to it (it is a noise), everything else near by wakes and searches there for a while.
  function callOthers(c) {
    const r = c.def.call; c.callCd = c.def.callEverySecs;
    G.events.push({ x: c.x, y: c.y, r, t: .5, at: G.now, from: c }); G.rings.push({ x: c.x, y: c.y, r, loud: r / T.noiseRange, t: 0, call: true });
    emit('call', { c, woken: stir(c, r) });
  }
  function stir(c, r) { // who wakes: those that hunt by ear come by themselves, the rest search where it came from
    let woken = 0;
    for (const o of G.creatures) {
      if (o === c || o.go || o.stun > 0 || dist(o, c) > r) continue;
      if (o.def.hearMult) { o.woke = o.def.wokenSecs; woken++; } else if (o.def.wakes) { o.woke = o.def.wokenSecs; o.search = { t: o.def.searchSecs, x: c.x, y: c.y, f: flowField(c.x, c.y) }; woken++; }
    }
    return woken;
  }
  // Nothing on its mind: it ambles about its own area, a few steps at a time, and walks back there after a hunt.
  function zoneSpot(c, ok = () => true) { // an open tile close to its home, on foot
    const D = c.def, f = c.homeF ??= flowField(...c.home), wet = D.traits.includes('amphibious');
    for (let i = 0; i < 24; i++) { const x = Math.floor(c.home[0] + (rng() * 2 - 1) * D.zone) + .5, y = Math.floor(c.home[1] + (rng() * 2 - 1) * D.zone) + .5; if (fieldAt(f, x, y) <= D.zone * 1.5 && !blockedAt(x, y, .3) && (wet || !floors[tile(x, y)]?.deep) && ok(x, y)) return { x, y }; }
    return null;
  }
  function prowl(c, speed, dt) {
    const D = c.def, [least, most] = D.idleSecs; if ((c.idle ??= rng() * most) > 0) { c.idle -= dt; return; }
    if (!c.stroll) { if (D.homeless) { c.home = [c.x, c.y]; c.homeF = null; } const s = zoneSpot(c); // homeless: wherever it is now is where it starts from
      if (!s) { c.idle = most; return; } c.stroll = { ...s, f: flowField(s.x, s.y) }; }
    const s = c.stroll, x = c.x, y = c.y, shun = () => floors[tile(c.x, c.y)]?.shun, was = shun(); let on = Math.hypot(s.x - x, s.y - y) >= .2 && walkTowards(c, s.x, s.y, s.f, speed * D.prowlMult);
    if (on && shun() && !was) { c.x = x; c.y = y; on = false; } // ground it will not enter of its own accord (floors.json `shun`)
    if (!on) { c.stroll = null; c.idle = least + rng() * (most - least); }
  }
  function search(c, speed, dt) {
    const s = c.search; if ((s.t -= dt) <= 0) { c.search = null; return; }
    if (c.lit && !c.dim && c.def.traits.includes('freezeWhenLit')) return;
    if (Math.hypot(s.x - c.x, s.y - c.y) < .4 || !walkTowards(c, s.x, s.y, s.f, speed)) { // look somewhere else close by
      for (let i = 0; i < 8; i++) { const x = Math.floor(c.x + (rng() - .5) * c.def.searchTiles) + .5, y = Math.floor(c.y + (rng() - .5) * c.def.searchTiles) + .5; if (!solid(x, y)) { s.x = x; s.y = y; s.f = flowField(x, y); return; } }
    }
  }
  // Two players: it goes for the nearest one it cares about, and changes its mind only when the other is clearly nearer.
  function choose(c, here) {
    if (here.length < 2) return here[0];
    if (eatsBait(c.def)) { const bait = here.filter(P => P.gunk && dist(c, P.p) < T.gunk.smells); if (bait.length === 1) return (c.prey = bait[0]); } // whoever smells of it comes first
    const tr = c.def.traits, wants = P => (tr.includes('bloodOnly') || tr.includes('smellsBlood') && P.hp < T.healthMax ? P.hp < T.healthMax : tr.some(k => ['drawnToLight', 'seeksLight', 'drainsTorch', 'engulfs', 'chargesLight'].includes(k)) ? lamp(P) : true);
    const far = P => as(P.i, () => Math.min(fieldAt(playerField(), c.x, c.y), 999)) + (wants(P) ? 0 : 1000) - (c.prey === P ? T.preyLoyalty : 0);
    return (c.prey = here.reduce((a, b) => (far(b) < far(a) ? b : a)));
  }
  // Loose stones, twigs and puddles sound under anything with feet, so a monster gives away where it is, and sets the listeners on itself
  function rustle(c) {
    const f = floors[tile(c.x, c.y)], d = c.last ? Math.hypot(c.x - c.last[0], c.y - c.last[1]) : 0; c.last = [c.x, c.y];
    if (!(f?.snap || f?.noise > 1) || c.def.footless || c.def.floats || (c.stepAcc = (c.stepAcc || 0) + Math.min(d, .5)) < T.stepDistance) return;
    const loud = (f.snap || f.noise) * T.stepNoise * (c.go ? T.rustleHunting : 1), r = loud * T.noiseRange; c.stepAcc = 0;
    G.events.push({ x: c.x, y: c.y, r, t: T.noiseEventSecs, at: G.now, from: c }); G.rings.push({ x: c.x, y: c.y, r, loud: Math.max(loud, T.ringMinLoud), t: 0 });
    emit('rustle', { x: c.x, y: c.y, floor: f.sound, r }); if (f.snap) { G.map[Math.floor(c.y)][Math.floor(c.x)] = '.'; emitAll('texture'); }
  }
  // The Warden: its ground is marked with bones. It goes for whatever is on them, other monsters before you, and for nothing else.
  const owns = (c, e) => c.ground.has(tileKey(e)), ownSpot = c => { const k = [...c.ground][Math.floor(rng() * c.ground.size)]; return { x: k % 1000 + .5, y: Math.floor(k / 1000) + .5 }; };
  const byGround = (c, q) => [0, 1, 2, 3, 4, 5, 6, 7, 8].some(i => owns(c, i < 8 ? { x: q.x + Math.cos(i * Math.PI / 4) * c.def.strayTiles, y: q.y + Math.sin(i * Math.PI / 4) * c.def.strayTiles } : q)); // meat just past the edge still counts
  const fairGame = (c, o) => o !== c && !o.within && !o.dead && !o.def.heavy && !untouchable(o) && !o.def.traits.includes('hoards'); // what one monster hunts of the others. Nobody minds a Hoarder
  function guard(c, dt, { here }) {
    const D = c.def; if (c.busy > 0) { c.rush = null; c.aimT = 0; return false; }
    if (c.rush) return rush(c, dt);
    let foe = null, near = Infinity; // the nearest trespasser, but it does not let go of one easily
    for (const e of [...here.map(P => P.p), ...G.creatures.filter(o => fairGame(c, o))]) { if (!owns(c, e)) continue; const d = dist(e, c) - (e === c.foe ? D.grudge : 0) - (e.def ? D.preyBias : 0); if (d < near) { near = d; foe = e; } }
    c.foe = foe;
    if (!foe) { c.target = null; amble(c, dt, ownSpot); return false; }
    c.stroll = null; const d = dist(foe, c);
    if (d > D.chargeFrom && !(c.cool > 0) && clearWalk(c.x, c.y, foe.x, foe.y)) { c.rush = { wind: D.windSecs, left: D.chargeTiles, noise: 0, you: !foe.def }; c.aimT = 1; c.ang = Math.atan2(foe.y - c.y, foe.x - c.x); emit('voice', { c, alert: true }); return !foe.def; }
    goTo(c, foe.x, foe.y); walkTowards(c, foe.x, foe.y, c.target.f, D.speed * pace_() * dt);
    if (foe.def && d < D.touchRange) maul(c, foe);
    return !foe.def;
  }
  function roar(c) { c.busy = T.devourSecs * T.boss.pause; emitNoise(c.x, c.y, c.def.roarNoise, { from: c }); emit('roar', { c }); } // a boss never eats. After a blow it stands and roars, and what it tore off is left for others
  function maul(c, foe) { wound(foe, c, { noise: c.def.maulNoise }); if (c.def.boss) roar(c); else c.busy = c.def.maulSecs; c.foe = c.target = c.rush = null; } // a fight is loud. a fight is loud
  function rush(c, dt) { // it rears up, picks a line and keeps to it, faster than anybody runs. It ends at a wall, at the edge of the bones, or at whoever is in the way
    const D = c.def, R = c.rush, end = () => { c.rush = null; c.cool = D.chargeRestSecs; }; c.target = null;
    if (R.wind > 0) { if ((R.wind -= dt) <= 0) c.aimT = 0; return R.you; }
    const step = D.chargeSpeed * pace_() * dt, ux = Math.cos(c.ang), uy = Math.sin(c.ang), x = c.x + ux * step, y = c.y + uy * step;
    if ((R.noise -= dt) <= 0) { R.noise = D.chargeNoiseSecs; emitNoise(c.x, c.y, D.chargeNoise, { from: c }); }
    if (blockedAt(x, y, .28)) { strikeWall(c.x + ux * .8, c.y + uy * .8, 99); emitNoise(c.x, c.y, D.crashNoise, { from: c }); emit('crash', { c }); c.stun = D.crashSecs; end(); return false; }
    if (!owns(c, { x, y }) || (R.left -= step) <= 0) { end(); return R.you; }
    c.x = x; c.y = y; const o = G.creatures.find(o => fairGame(c, o) && dist(o, c) < D.touchRange); if (o) { maul(c, o); return false; }
    return R.you;
  }
  function amble(c, dt, pick) { // stroll from one spot of its area to the next, stopping now and then
    const D = c.def, [least, most] = D.idleSecs; if ((c.idle ??= rng() * most) > 0) { c.idle -= dt; return; }
    if (!c.stroll) { const s = pick(c); if (!s) { c.idle = least; return; } c.stroll = { ...s, f: flowField(s.x, s.y) }; }
    const s = c.stroll; if (Math.hypot(s.x - c.x, s.y - c.y) < .3 || !walkTowards(c, s.x, s.y, s.f, D.speed * D.strollMult * pace_() * dt)) { c.stroll = null; c.idle = least + rng() * (most - least); }
  }
  // The Hoarder: harmless. Whatever lies on the floor, it carries home, burning flares and bait too. It screams if it sees you in its lair.
  // When nothing has come near it for a while it sets out for the nearest thing left, and brings that home.
  function putDown(c) { // let go of what it carries, where it stands
    const { q, loose } = c.carry; c.carry = null; q.x = c.x; q.y = c.y; q.field = null; if (loose) q.held = null; else G.items.push(q);
  }
  const wanted = (c, q) => !['diary', 'slip'].includes(q.kind) && q.def?.use !== 'key' && !q.held && !owns(c, q); // a key it leaves alone: nobody should be locked in by it
  function hoard(c, dt, { here }) {
    const D = c.def, speed = D.speed * pace_() * dt, thief = here.find(P => owns(c, P.p) && spots(c, P));
    if (c.carry) {
      const { q, loose } = c.carry; if (loose && !((q.left ?? q.t) > 0)) { c.carry = null; return false; } // burnt out, or eaten off its back
      if (!c.spot) { c.spot = ownSpot(c); c.spot.f = flowField(c.spot.x, c.spot.y); }
      if (Math.hypot(c.spot.x - c.x, c.spot.y - c.y) < .3 || !walkTowards(c, c.spot.x, c.spot.y, c.spot.f, speed)) { putDown(c); c.spot = null; c.since = 0; c.idle = D.idleSecs[0]; return false; }
      q.x = c.x; q.y = c.y; if (q.field && dist(q, q.was) > .5) q.field = null; if (!q.field) q.was = { x: q.x, y: q.y }; // whatever follows it finds its way again
      return false;
    }
    c.since = (c.since || 0) + dt; // how long since it last had something new
    if (thief && !(c.cool > 0)) { c.cool = D.shriekSecs; emitNoise(c.x, c.y, D.shriek, { from: c }); emit('voice', { c, alert: true }); }
    if (thief) { c.ang = Math.atan2(thief.p.y - c.y, thief.p.x - c.x); return false; }
    let best = null, bd = D.findRange; for (const [list, loose] of [[G.items, false], [G.flares, true], [G.remains, true]]) for (const q of list) { const d = dist(q, c); if (d < bd && wanted(c, q) && hasLOS(c.x, c.y, q.x, q.y)) { bd = d; best = { q, loose }; } }
    if (best) {
      goTo(c, best.q.x, best.q.y); if (bd > D.feedReach) { if (walkTowards(c, best.q.x, best.q.y, c.target.f, speed)) return false; }
      else { c.carry = best; best.q.field = null; best.q.was = { x: best.q.x, y: best.q.y }; c.target = c.stroll = c.quest = null; if (best.loose) best.q.held = c; else G.items = G.items.filter(i => i !== best.q); return false; }
    }
    if (c.since > D.restlessSecs && !c.quest) { // too long without anything new: the nearest thing there is, wherever it lies
      const f = flowField(c.x, c.y); let far = Infinity; c.since = 0; for (const q of [...G.items, ...G.flares, ...G.remains]) { const v = fieldAt(f, q.x, q.y); if (v < far && wanted(c, q)) { far = v; c.quest = { x: q.x, y: q.y, f: flowField(q.x, q.y) }; } }
    }
    if (c.quest) { const q = c.quest; if (Math.hypot(q.x - c.x, q.y - c.y) > .4 && walkTowards(c, q.x, q.y, q.f, speed)) return false; c.quest = null; } // on its way, or somebody else had it first
    const noise = hears(c); if (noise && !(c.target?.k > noise.k)) { goTo(c, noise.e.x, noise.e.y, noise.k); c.heardAt = noise.e.at; } // it comes to see what fell
    if (c.target && !best) { if (Math.hypot(c.target.x - c.x, c.target.y - c.y) > .4 && walkTowards(c, c.target.x, c.target.y, c.target.f, speed)) return false; c.target = null; }
    amble(c, dt, q => zoneSpot(q, (x, y) => !floors[tile(x, y)]?.shun)); return false;
  }
  // The Likeness: looks like the other survivor. It hangs about, slips away to a monster, and brings it to where you were when it left.
  function lead(c, dt, { path }) {
    const D = c.def, speed = D.speed * pace_() * dt, o = c.led, lost = !o || !G.creatures.includes(o);
    c.rest = Math.max(0, (c.rest ?? D.fetchEverySecs / 2) - dt); if (c.stun > 0 || o && lost) c.led = null;
    if (!c.led) {
      if (c.rest <= 0 && path < sight(c, me)) { // who can it fetch? Not the ones with a mind of their own, nor one that is already after someone
        const f = flowField(c.x, c.y); let bd = D.fetchTiles, pick = null; for (const q of G.creatures) { const d = fieldAt(f, q.x, q.y); if (q !== c && d < bd && d > D.fetchLeast && !q.go && !q.def.heavy && (q.def.wakes || q.def.hearMult) && !MINDS.some(([k]) => q.def.traits.includes(k))) { bd = d; pick = q; } }
        if (pick) { c.led = pick; c.with = false; c.gone = 0; c.spot = { x: G.p.x, y: G.p.y, f: flowField(G.p.x, G.p.y) }; } else c.rest = D.searchSecs;
      }
      const d = dist(c, G.p); if (path > D.standOff && path < sight(c, me)) walkTowards(c, G.p.x, G.p.y, playerField(), speed);
      else if (d < D.standOff * D.crowdMult) { const a = Math.atan2(c.y - G.p.y, c.x - G.p.x); move(c, Math.cos(a) * speed * D.backMult, Math.sin(a) * speed * D.backMult, .28); }
      return false;
    }
    const d = dist(c, o), s = c.spot, there = Math.hypot(s.x - c.x, s.y - c.y); if ((c.gone += dt) > D.giveUpSecs || c.with && o.go && !o.def.hearMult) { c.led = null; c.rest = D.fetchEverySecs; return false; } // it has seen you by itself
    if (!c.with) { goTo(c, o.x, o.y); if (d < D.beckon) { c.with = true; c.target = null; } else walkTowards(c, o.x, o.y, c.target.f, speed); return false; }
    if ((c.tap = (c.tap || 0) - dt) <= 0) { // the ones that listen come to its tapping, the rest see it beckon
      c.tap = D.tapSecs; if (o.def.hearMult) emitNoise(c.x, c.y, D.tapNoise, { from: c }); else { o.search = { t: D.searchSecs, x: c.x, y: c.y, f: flowField(c.x, c.y) }; o.woke = 1; }
    }
    if (there < 1) { c.led = null; c.rest = D.fetchEverySecs; if (!o.def.hearMult) o.search = { t: o.def.searchSecs, x: s.x, y: s.y, f: s.f }; } else if (d < D.beckon * 1.6) walkTowards(c, s.x, s.y, s.f, speed); // and it waits for the slow ones
    return false;
  }
  const HUNTERS = createHunters({ G, T, rng, emit, dist, wrap, move, hasLOS, solid, walkTowards, flowField, fieldAt, playerField, blockedAt, tile, prowl, stagger, wound, lights, sight, shinesOn, pace: pace_, eyes, me: () => me, deep: (x, y) => floors[tile(x, y)]?.deep,
    lit: (x, y) => G.players.some(P => P.layer === me.layer && as(P.i, () => inBeam(x, y))) || lights().some(f => shinesOn(f, { x, y })), wall: (x, y) => strikeWall(x, y, 99) });
  const BEASTS = createBeasts({ G, T, rng, emit, dist, wrap, move, hasLOS, walkTowards, flowField, playerField, prowl, stagger, wound, lights, sight, shinesOn, pace: pace_, eyes, hears, strikeWall, moveObject, mapChanged, untouchable, solid, pitAt, smashField, smash, fieldAt, breakable: (x, y) => !!gates[tile(x, y)]?.breaks, me: () => me });
  const SWIMMERS = createSwimmers({ G, T, rng, emit, dist, move, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, pace: pace_, sight, hears, deepAt, tideAt, solid, blockedAt, unstick, toLayer, tileSolid, as, me: () => me, deepIn: (L, x, y) => !!floors[L.map[y]?.[x]]?.deep, roomy: (L, x, y) => !hazards[L.map[y][x]] && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !tileSolid(L.map[y + b]?.[x + a])).length > 1 });
  const PLANTS = createPlants({ G, T, rng, floors, gates, emit, emitNoise, stir, knock, hurt, think, as, bodies, posOf, hasLOS, inBeam, strikeWall, mapChanged, move, solid, lights, shinesOn, layer: () => me.layer });
  const TRAPS = createTraps({ G, T, hazards, gates, hurt, emit, emitNoise, tile });
  const GEMS = createGems({ G, T, gates, floors, hazards, emit, emitNoise, stir, knock, hurt, think, as, bodies, posOf, hasLOS, inBeam, mapChanged, moveObject, rectBlocked, tileSolid, tile, opaque, crystalAt, objectAt, lights, shinesOn, tremble, weak, layer: () => me.layer, me: () => me });
  // Patience walks straight at you, through rock if it has to. It cannot touch you from inside it.
  function come(c, dt, { speed }) { const d = dist(c, G.p); c.ang = Math.atan2(G.p.y - c.y, G.p.x - c.x); const k = Math.min(1, speed / (d || 1)); c.x += (G.p.x - c.x) * k; c.y += (G.p.y - c.y) * k; c.within = !outside(c); return true; }
  const MIMICS = createMimics({ G, T, rng, emit, dist, hasLOS, walkTowards, fieldAt, playerField, prowl, pace: pace_, sight, as, blockedAt, emitNoise, tile, floors, me: () => me, gems: () => GEMS });
  const FUNGAL = createFungal({ G, T, rng, gates, floors, hazards, emit, think, dist, move, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, search, seekNoise, sight, solid, blockedAt, tile, unstick, mapChanged, bodies, posOf, knock, layer: () => me.layer, me: () => me,
    pull: d => { const was = G.cranking; pull(d); G.cranking = was; }, hatch: (x, y) => { const c = mkCreature(Object.values(defById).find(D => D.traits.includes('hatched')), x, y); unstick(c, .28); G.creatures.push(c); return c; } });
  const FOREST = createForest({ G, T, rng, emit, dist, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, pace: pace_, sight, hunts, as, think, coughs: loud => { emitNoise(G.p.x, G.p.y, loud); emit('cough'); }, me: () => me });
  const MINDS = [...FUNGAL.minds, ...HUNTERS, ...BEASTS, ...SWIMMERS.minds, ...MIMICS.minds, ...FOREST.minds, ['relentless', come], ['guardsGround', guard], ['hoards', hoard], ['leadsOthers', lead], ['bounces', flit], ['roamsRandomly', roam], ['clingsToWalls', crawl], ['crossesWalls', phase], ['knowsWhenScared', stalk], ['engulfs', smother], ['weaves', weave], ['fearsTwoLights', stare]];
  const slowed = c => (c.lit && c.dim && ['freezeWhenLit', 'fleeWhenLit'].some(k => c.def.traits.includes(k)) ? T.weakTorch.creep : 1); // what a bright light stops, a weak one only slows
  function swallow(c) { // the bite rule, for every monster that bites: it has a piece of you, and until that is eaten it does not bite again
    c.rush = null; c.bitAt = G.now; if (c.def.boss) { c.foe = c.target = null; return roar(c); } c.full = T.devourSecs; c.meal = G.remains.at(-1); if (!c.def.eats || c.def.traits.includes('clingsToWalls')) Object.assign(c.meal, { x: c.x, y: c.y }); // those that do not come for meat keep it in their jaws
  }
  function rouse(c) { if (c.folded > T.unfoldSecs) { c.folded = T.unfoldSecs; emitAll('chat', says(c.def, 'arriveThought')); emitAll('say', { t: says(c.def, 'wake'), s: c.def.text.secs }); } }
  function moveCreature(c, dt, here) { // rot takes hold of whatever treads on it, not only you
    if (c.dead) return false; if (c.folded > 0) { c.folded -= dt; if (here.some(P => dist(c, P.p) < T.unfoldNear)) rouse(c); return false; } drip(c, dt); // Patience, until its time comes or somebody bumps into it
    const on = c.def.treads && rotAt(G.rot, c.x, c.y), x = c.x, y = c.y, k = gripped(c.rotT = Math.max(0, (c.rotT || 0) + (on ? dt : -dt * T.rot.shake)), T.rot.leastMonster);
    c.webT = Math.max(0, (c.webT || 0) - dt); c.silk = Math.max(0, (c.silk || 0) - dt); const over = thinkCreature(c, dt, here), m = k * (c.webT > 0 ? T.webSlow : 1); if (m < 1) { c.x = x + (c.x - x) * m; c.y = y + (c.y - y) * m; }
    if (G.webs.length && dt > 0 && Math.hypot(c.x - x, c.y - y) > .2 * dt && !(c.stun > 0) && webbable(c)) tremble(c.x, c.y, c, (c.x - x) / dt, (c.y - y) / dt); return over;
  }
  function stepCross(dt, up) { // the few that follow you into the water and out of it, while nobody is on their side
    if (!G.layers.under) return; const was = me, places = ['surf', 'under'].filter(l => !up.some(P => P.layer === l));
    for (const l of places) for (const c of G.layers[l].creatures.filter(crosses)) { me = up[0]; const on = me.layer; me.layer = l; try { SWIMMERS.cross(c, dt, up); } finally { up[0].layer = on; } }
    me = was;
  }
  function thinkCreature(c, dt, here) { // here: the players on its layer
    me = choose(c, here); const prey = me, away = here.map(P => dist(c, P.p));
    const D = c.def, tr = D.traits, p = G.p, d = dist(c, p), field = playerField(), path = fieldAt(field, c.x, c.y), held = () => c.lit && !c.dim && (tr.includes('freezeWhenLit') || tr.includes('gazes')); // light beats everything else it wants
    const beams = here.filter(P => as(P.i, () => inBeam(c.x, c.y))), full = beams.filter(P => !weak(P)), by = full[0] || beams[0]; // whose torch is on it
    const shone = lights().filter(f => shinesOn(f, c)), strong = shone.filter(f => f.strong).length;
    c.lit = !!by || shone.length > 0; c.dim = c.lit && !full.length && !shone.length; // dim: nothing but torches on their last pip
    c.glare = full.length + strong > 1 || strong > 0 && beams.length > 0 || G.crystals.length > 0 && full.some(P => as(P.i, () => twice(c.x, c.y))); // two bright lights at once, a flare and any torch, or one torch that also comes off a crystal
    const speed = (c.rage > 0 ? D.rageSpeed : D.speed) * (c.stranded ? T.flood.strandedMult : 1) * pace_() * dt * slowed(c);
    c.stay = c.was && dist(c, c.was) < .3 ? c.stay + dt : ((c.was = { x: c.x, y: c.y }), 0); // how long it has been in one place
    for (const k of ['shoveCd', 'cool', 'rage', 'busy', 'full']) c[k] = Math.max(0, (c[k] || 0) - dt);
    if (c.kb) { const was = afoot; afoot = false; move(c, c.kb.vx * dt, c.kb.vy * dt, .28); afoot = was; if ((c.kb.t -= dt) <= 0) c.kb = null; } // you can shove one into the water
    if (c.stun > 0) { c.stun -= dt; c.go = false; return false; }
    if (afoot && G.waters.some(F => F.phase === 'rise') && !held() && body(c, (x, y) => tideAt(x, y) && waterOn(x, y).phase === 'rise')) { toLedge(c, D.speed * pace_() * dt); trail(c); c.go = false; rustle(c); return false; }
    const scourge = !held() && terrorOf(c); if (scourge) { if (c.carry) putDown(c); flee(c, scourge, dt); c.go = c.near = false; c.feed = null; rustle(c); return false; } c.bolt = null; // it has been bitten by that one before
    if (D.boss && c.busy > 0) { c.go = c.near = false; c.aimT = 0; return false; }
    // feeding: eaters go to the nearest remains and devour them, ignoring the player. What it bit off you, every monster stops to eat
    c.feed = null; const food = D.boss ? [] : D.eats ? [...G.remains, ...smelly()] : c.full > 0 ? G.remains.filter(q => q === c.meal) : [];
    if (food.length && !c.rush && !held() && !c.within && !c.intent && !c.broken && c.gape == null && !(tr.includes('huntsMoths') && here.some(P => sees(c, P.p, D.findRange)))) {
      let r = null, rd = D.feedRange; for (const q of food) { const qd = dist(q, c); if (qd < rd && !(c.ground && !byGround(c, q))) { rd = qd; r = q; } }
      if (r) {
        const get = tr.includes('clingsToWalls') && c.onWall ? reachAlong : (c, r, speed) => walkTowards(c, r.x, r.y, r.field, speed);
        if (rd > (r.reach || D.feedReach)) { r.field ??= flowField(r.x, r.y); if (get(c, r, speed, dt)) { trail(c); return false; } } else { r.eaters++; c.feed = r; return false; }
      }
    }
    if (FOREST.called(c, dt, path)) { c.go = c.near = false; trail(c); rustle(c); return false; }
    let go = path < sight(c, me), tx = p.x, ty = p.y, tf = field;
    if (tr.includes('smellsBlood') && G.hp < T.healthMax && path < D.smellRange && !G.gunk) go = true;
    const follow = () => { if (c.target) { go = true; tx = c.target.x; ty = c.target.y; tf = c.target.f; } else go = false; };
    if (tr.includes('seeksLight')) { seekLight(c); follow(); if (c.signT > 0) { c.signT -= dt; c.go = c.near = true; return false; } }
    if (tr.includes('hearsNoise') || tr.includes('feelsMotion')) { seekNoise(c, dt); follow(); }
    if (tr.includes('drainsTorch')) {
      here.forEach((P, i) => { // the nearer, the faster: a trickle at the edge of its reach, a torrent beside you
        if (away[i] >= D.range || !lamp(P) || !hasLOS(c.x, c.y, P.p.x, P.p.y)) return; const had = P.battery, k = 1 - away[i] / D.range; P.battery = Math.max(0, had - (D.sip + (D.drain - D.sip) * k * k) * dt);
        if (!P.battery) as(P.i, () => { emit('say', { t: says(D, 'drain'), s: D.text.secs }); emit('drain', { had }); });
      });
      if (D.touch === 'drain' && !beamOn()) go = false; // nothing to drink: it forgets you
    }
    if (tr.includes('relentless')) go = true;
    if (tr.includes('bloodOnly') && (G.hp >= T.healthMax || G.gunk)) go = false;
    if (eatsBait(D)) { // to whatever eats, somebody who smells of bait is bait. Where they went, the smell hangs in the air for a while
      if (G.gunk && path < T.gunk.smells) { go = true; tx = p.x; ty = p.y; tf = field; c.sniff = null; } else if (!go) {
        const q = G.scent.findLast(q => q.n > (c.scentN || 0) && dist(q, c) < T.gunk.sniff && hasLOS(c.x, c.y, q.x, q.y)); if (q) { c.scentN = q.n; c.sniff = { x: q.x, y: q.y, f: flowField(q.x, q.y) }; }
        if (c.sniff) { if (dist(c.sniff, c) < .5) c.sniff = null; else { go = true; tx = c.sniff.x; ty = c.sniff.y; tf = c.sniff.f; } }
      }
    }
    if (held()) go = false;
    const mind = MINDS.find(([k]) => tr.includes(k))?.[1]; // some move in their own way
    if (mind) go = mind(c, dt, { by, speed, path, here });
    else if (go) {
      if (tr.includes('fleeWhenLit') && c.lit && !c.dim) { const from = (by || prey).p, a = Math.atan2(c.y - from.y, c.x - from.x); c.ang = a; move(c, Math.cos(a) * speed, Math.sin(a) * speed, .28); }
      else if (!walkTowards(c, tx, ty, tf, speed)) { go = false; c.target = null; }
    }
    c.go = go; c.callCd = Math.max(0, (c.callCd || 0) - dt); c.woke = Math.max(0, (c.woke || 0) - dt);
    if (go) c.search = c.stroll = null; else if (!mind) { if (c.search) search(c, speed, dt); else if (D.wanders && !held()) prowl(c, speed, dt); }
    // a monster that starts hunting you near by gives itself away, and calls the others
    if (c.broken) return false; // it will not hurt anyone again
    c.vt -= dt; const near = d < D.voiceRange && go, [soon, late] = D.voiceEverySecs;
    if (near && !c.near) { emit('voice', { c, alert: true }); c.vt = soon; if (D.call && c.callCd <= 0 && !tr.includes('seeksLight')) callOthers(c); }
    else if (d < D.voiceRange && c.vt <= 0 && !D.flapNoise && !c.within && !(floors[tile(c.x, c.y)]?.soft && !D.floats)) { // on soft moss it can come close without a sound
      emit('voice', { c }); c.vt = soon + rng() * (late - soon); }
    c.near = near;
      if (c.within) return false; rustle(c); if (D.cloud || c.harmless || ['none', 'drain'].includes(D.touch) || c.busy > 0 || c.full > 0) return false; // no teeth in a cloud, none to spare in a fight, and none for you while it still has your last piece
    if (tr.includes('fearsTwoLights') && !(c.gape >= D.gapeSecs)) return false; // an eye that is shut has no teeth
    const oneGo = c.caught || c.blow || c.gape != null || c.charge || c.rush?.left || c.leap || c.hop || tr.includes('hangsFromCeiling'); // it comes past only once, and has already given its warning
    for (const [i, P] of here.entries()) {
      me = P; const hold = c.holds ??= []; if ((c.caught ? !c.caught.includes(P) : (c.segs ? gapToBody(c, P.p) : away[i]) >= D.touchRange) || c.ground && !owns(c, P.p)) { hold[P.i] = 0; continue; }
      if (P.thumbs && !oneGo && D.touch !== 'bump' && (hold[P.i] = (hold[P.i] || 0) + dt) < T.thumbBiteSecs) continue; // thumbs are slower than keys: it has to stay on you for a moment
      if (D.touch === 'bump') { if (!(c.cool > 0)) { const a = Math.atan2(P.p.y - c.y, P.p.x - c.x); G.kb = { vx: Math.cos(a) * D.bumpSpeed, vy: Math.sin(a) * D.bumpSpeed, t: T.bounceSecs }; c.cool = D.bumpEverySecs; c.hd = a + Math.PI; c.buzz = 1; flap(c); emit('bump'); } } // no harm done, except the noise
      else { const hits = G.run.hits; if (hurt('creature', c)) return true; if (G.run.hits > hits) { swallow(c); if (tr.includes('hangsFromCeiling')) carryBack(); } if (c.gape != null) { c.gape = null; c.cool = D.gulpSecs; } }
    }
    return false;
  }

  // ---- one step of the world ----
  const terror = () => Math.max(0, (G.fear - T.fearThreshold) / (1 - T.fearThreshold)); // 0 until you are afraid, 1 at the worst
  function pace(dt, input) { // how you want to move this step, and how far you can
    let { ix = 0, iy = 0 } = G.cranking ? {} : input; if (G.shock > 0) { G.shock -= dt; ix = iy = 0; } const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    const p = G.p, swimming = G.layer === 'under', fl = floors[tile(p.x, p.y)];
    if (G.tired && G.stamina >= T.staminaResumeAt) G.tired = false;
    const sprinting = G.sprinting = !!input.sprint && m > 0 && !G.tired && G.stamina > 0 && !fl?.slim && !(G.squeeze > 0); // no room to run in a slim passage
    if (G.squeeze > 0 && !inGap(p.x, p.y, T.playerRadius)) G.squeeze = Math.max(0, G.squeeze - (G.squeeze > 1 ? dt : 9)); else if (G.squeeze > 0) G.squeeze = 1; // it takes a moment to get in, and once through you are yourself again
    const sneaking = G.sneaking = !!input.sneak && !input.sprint || G.squeeze > 0, to = sneaking ? 1 : 0, most = dt / T.sneakTorch.secs; G.lowered += Math.max(-most, Math.min(most, to - G.lowered));
    if (sprinting) { G.stamina = Math.max(0, G.stamina - T.staminaDrainPerSec * dt); G.restT = T.staminaRestSecs; if (G.stamina <= 0) G.tired = true; }
    else if (G.restT > 0) G.restT -= dt; // out of breath: nothing comes back at first
    else G.stamina = Math.min(T.staminaMax, G.stamina + T.staminaRegenPerSec * (m > .1 ? .6 : 1.6) * dt);
    G.graceT = Math.max(0, G.graceT - dt); G.needleT = Math.max(0, G.needleT - dt); G.slowT = Math.max(0, G.slowT - dt); G.hitFlash = Math.max(0, G.hitFlash - dt / T.damageFlashSecs);
    const sp = T.playerSpeed * (fl?.speed ?? 1) * (sprinting ? swimming ? T.kickMult : T.sprintMult : G.squeeze > 0 ? T.gap.speed * T.sneakMult : sneaking ? T.sneakMult : 1) * (swimming ? T.swimMult : 1) * (1 + T.scaredSpeed * terror()) * (G.slowT > 0 ? T.hitSlowMult : 1) * (1 - slowdown()) * gripped(G.rotT, T.rot.least) * (G.webT > 0 ? 1 - T.webSlow : 1) * dt;
    if (m > 0) { const a = Math.sin(G.now * 2.6) * T.scaredWaver * terror(), x = ix; ix = x * Math.cos(a) - iy * Math.sin(a); iy = x * Math.sin(a) + iy * Math.cos(a); } // fear: not quite a straight line
    return { ix, iy, m, sp, fl, swimming, sprinting };
  }
  function turnTo(dt, input, { ix, iy, m, sprinting }) {
    G.face -= G.sway; const way = Math.atan2(iy, ix); // running turns you, and your torch, the way you go; a shove or throw still goes where you aim
    if (sprinting && !input.act && !(G.shoveT > 0)) { const off = wrap(way - G.face), most = T.runTurnPerSec * dt; G.face = wrap(G.face + Math.max(-most, Math.min(most, off))); }
    else if (input.aim != null) G.face = input.aim; else if (m > .1) G.face = way;
    G.sway = (Math.sin(G.now * 23) * .6 + Math.sin(G.now * 37 + 1) * .4) * T.scaredShake * terror(); G.face += G.sway; // the hand with the torch shakes
  }
  function bleed(dt) {
    const p = G.p; if (G.hp < T.healthMax && (G.bloodT -= dt) <= 0) { G.blood.push({ x: p.x + (rng() - .5) * .2, y: p.y + (rng() - .5) * .2, r: .04 + rng() * .05 }); if (G.blood.length > 120) G.blood.shift(); G.bloodT = T.bloodDripSecs; }
  }
  function stepPlayer(dt, input) { // false: this player's turn ended early (dived, surfaced or died)
    G.thumbs = !!input.thumbs; // on a touch screen
    if (G.cranking && !input.hold) G.cranking = false; if (G.cranking) crank(dt);
    const go = pace(dt, input), { ix, iy, m, sp, fl, swimming, sprinting } = go, p = G.p;
    G.pushing = null; if (G.grab && !input.hold) { if (G.grab.def.rolls && G.now - G.grabAt < T.roll.tapSecs) GEMS.roll(G.grab); G.grab = null; } // a tap, not a hold
    if (G.webT > 0) { G.webT -= dt; if (sprinting) G.webRun += dt; if (G.webT <= 0 || G.webRun >= T.webBreakSecs) { G.webT = G.webRun = 0; emit('unwebbed'); think('tornFree'); } } // running tears it
    const x0 = p.x, y0 = p.y; movePlayer(ix * sp, iy * sp); if (pitAt(p.x, p.y)) { if (sprinting && !spared()) { G.fell = true; die(pitRow.death, 'pit'); return false; } p.x = x0; p.y = y0; } if (m > 0 && !swimming) tremble(p.x, p.y, me, (p.x - x0) / dt, (p.y - y0) / dt); G.vx = (p.x - x0) / dt; G.vy = (p.y - y0) / dt; G.still = Math.hypot(G.vx, G.vy) > .3 ? 0 : G.still + dt;
    if (G.kb) { const x = p.x, y = p.y; move(p, G.kb.vx * dt, G.kb.vy * dt, T.playerRadius); if (pitAt(p.x, p.y)) { p.x = x; p.y = y; } if ((G.kb.t -= dt) <= 0) G.kb = null; } // nobody is ever thrown down a shaft

    // water
    G.switchCd = Math.max(0, G.switchCd - dt); G.fade = Math.max(0, G.fade - dt / T.layerFadeSecs);
    const here = tile(p.x, p.y);
    if (!swimming && floors[here]?.deep && G.switchCd <= 0) { switchLayer('under'); return false; }
    if (swimming) {
      if (here === 'x' && G.switchCd <= 0) { switchLayer('surf'); return false; }
      G.o2 = Math.max(0, Math.min(T.o2Max, G.o2 + (here === 'o' ? T.o2RefillPerSec : -T.o2DrainPerSec * (sprinting ? T.kickAir : 1)) * dt));
      if (here === 'o' && G.o2 < T.o2Max - 5) for (const w of G.wires) if (w.air?.some(([x, y]) => x === Math.floor(p.x) && y === Math.floor(p.y))) for (const q of w.devs) if (q.use === 'valve' && !(q.breath > G.now)) { q.breath = G.now + 4; for (const P of G.players) if (P !== me) send('chat', t('think.breathing'), P.i); emitAll('gurgle', { x: q.x, y: q.y }); } // the one at the valve hears it
      if (G.o2 <= 0) { die(t('death.drowned'), 'air'); return false; }
    } else G.o2 = Math.min(T.o2Max, G.o2 + T.o2RefillPerSec * dt);

    const hz = hazardAt(); if (hz && !G.kb && hurt('env', hz)) return false;
    bleed(dt); breathe(dt); treadRot(dt); PLANTS.clutch(dt, sprinting); if (G.state !== 'play') return false;

    // footsteps
    G.noise = Math.min(1, m); G.stepAcc += G.noise * sp;
    if (G.stepAcc > T.stepDistance) {
      G.stepAcc = 0;
      if (!swimming) {
        let loud = T.stepNoise * (G.sneaking ? fl?.sneakNoise ?? 0 : (fl?.noise ?? 1) * (sprinting ? T.sprintNoiseMult : 1)); // sneaking is silent, unless the floor says otherwise
        if (fl?.snap && !G.sneaking) { loud = fl.snap * T.stepNoise; G.map[Math.floor(p.y)][Math.floor(p.x)] = '.'; emit('texture'); tell('snap'); emit('step', 'twig'); }
        else emit('step', fl?.sound || (rotAt(G.rot, p.x, p.y) ? 'rot' : 'stone'));
        if (loud >= T.trailMinLoud) { G.trail.push({ x: p.x, y: p.y, t: T.trailSecs, n: ++G.trailN }); emitNoise(p.x, p.y, loud, { n: G.trailN, fast: sprinting, vx: G.vx, vy: G.vy }); } // loud steps leave a trail to follow
        else if (loud > 0) emitNoise(p.x, p.y, loud, { fast: sprinting, vx: G.vx, vy: G.vy });
      } else { const r = sprinting ? T.kickRipple : T.swimRipple; G.events.push({ x: p.x, y: p.y, r, t: T.noiseEventSecs, at: G.now, ripple: true, vx: G.vx, vy: G.vy }); if (sprinting) G.rings.push({ x: p.x, y: p.y, r, loud: .7, t: 0 }); } // under water nothing hears you, but it can feel you move
    }
    G.noiseLevel = Math.max(0, G.noiseLevel - T.noiseDecayPerSec * dt);

    // torch
    turnTo(dt, input, go);
    if (input.torch) { G.torchOn = !G.torchOn; emit('torch', G.torchOn); }
    if (beamOn()) G.battery = Math.max(0, G.battery - T.batteryDrainPerSec * dt);

    // free hand
    G.shoveT = Math.max(0, (G.shoveT || 0) - dt); G.calmT = Math.max(0, G.calmT - dt);
    if (input.act && !(G.shock > 0)) {
      const can = handAt();
      if (FITS[can?.do] && (!G.held || itemDefs[G.held].use === FITS[can.do])) pull(can.dev); // a key in the hand is what a lock wants
      else if (can?.oneHand) pull(can.dev);
      else if (G.held && gapAhead() && !inReach().length) think('handFull');
      else if (G.held) useHeld(input.aimDist);
      else if (can?.do === 'squeeze') { G.squeeze = T.gap.enterSecs; emit('squeeze'); }
      else if (['lever', 'rune', 'seal', 'sluice'].includes(can?.do)) pull(can.dev);
      else if (['turn', 'chime', 'strike'].includes(can?.do)) { if (!(G.shoveT > 0)) { G.shoveT = .25; GEMS.work(can.dev); } }
      else if (can?.do === 'cart') sendCart(can.o);
      else { G.grab = can?.o || null; G.grabAt = G.now; G.cranking = HELD.includes(can?.do); if (!G.grab && !G.cranking) shove(can?.wall); }
    }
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
      else { if (it.kind === 'diary') G.run.pages++; emitAll('pickup', it); emitAll('say', { t: it.text }); }
      return false;
    });
  }
  function step(dt, input) { // input: one player's, or a list with one for each
    if (G.state === 'play') { try { stepAll(dt, [input].flat()); } finally { look(); } }
  }
  function nerve(P) { // two players: fear climbs slower beside your partner and faster on your own. A player alone is used to it
    const far = Math.min(...G.players.filter(q => q !== P).map(q => (q.layer === P.layer ? dist(q.p, P.p) : Infinity))), { near, apart, calm, alone } = T.nerve;
    return G.players.length < 2 ? 1 : calm + (alone - calm) * Math.max(0, Math.min(1, (far - near) / (apart - near)));
  }
  function stepAll(dt, inputs) {
    G.now += dt; G.levelTime += dt; G.run.time += dt; stepFlood(dt); swimIn(dt);
    const up = []; for (const P of G.players) if (!isOut(P)) { me = P; if (stepPlayer(dt, inputs[P.i] || {})) up.push(P); if (G.state !== 'play') return; }
    if (!up.length) return;
    const places = [...new Set(up.map(P => P.layer))].map(l => up.filter(P => P.layer === l));
    for (const [first] of places) { me = first; stepShots(dt); if (G.state !== 'play') return; stepBlobs(dt); }
    for (const l of ['surf', 'under']) if (G.layers[l]?.rot.patches.length) { // it grows whether you are there or not
      const L = G.layers[l], on = up.filter(P => P.layer === l), bled = new Set(on.filter(P => P.hp < T.healthMax).map(P => rotAt(L.rot, P.p.x, P.p.y)?.i));
      me = on[0] || up[0]; for (const p of stepRot(L.rot, dt, { R: T.rot, rng, flares: L.flares, bled, open: (x, y) => rotFloor(L.map, x, y) })) emitAll('scorch', p);
    }
    for (const l of ['surf', 'under']) if (G.layers[l]) { me = up.find(P => P.layer === l) || up[0]; for (const p of PLANTS.grow(G.layers[l], dt, (x, y) => mossFloor(G.layers[l].map, x, y))) emitAll('scorch', p); }
    const free = up.filter(P => { me = P; return !atDoor(); }).find(P => P.layer === 'surf'); if (free) { me = free; stepPlates(); } me = up[0]; if (G.wires.length) stepWires(dt);

    // monsters
    for (const tm of G.timed) if (G.levelTime > tm.after && !tm.done) {
      const D = defById[tm.id]; tm.done = true; if (tm.it) { rouse(tm.it); continue; } G.layers.surf.creatures.push(mkCreature(D, ...G.startPos));
      emitAll('chat', says(D, 'arriveThought')); emitAll('say', { t: says(D, 'arrive'), s: D.text.secs });
    }
    for (const P of up) { me = P; G.torchDim = 0; for (const c of G.creatures) if (c.def.traits.includes('dimsTorch')) G.torchDim = Math.max(G.torchDim, Math.min(1, Math.max(0, 1 - (dist(c, P.p) - (c.size || 0)) / c.def.range)) * c.def.dim); }
    if (!G.cheat?.freeze) for (const group of places) for (const c of (G.layers[group[0].layer] || G.layers.surf).creatures) { afoot = walks(c); grounded = !c.def.floats; const over = moveCreature(c, dt, group); afoot = grounded = false; if (over) return; }
    if (!G.cheat?.freeze) stepCross(dt, up); for (const group of places) { me = group[0]; if (G.creatures.some(c => c.sings !== undefined || c.hid)) for (const c of G.creatures) if (!HIDES.some(k => c.def.traits.includes(k))) c.hid = SWIMMERS.hide(c, group); }
    for (const [first] of places) if (first.layer === 'surf') { me = first; stepBridges(dt); stepFalls(dt); }
    if (!places.some(([P]) => P.layer === 'surf')) { me = up[0]; me.layer = 'surf'; stepBridges(dt, true); me.layer = 'under'; } // planks go on falling over your head
    for (const q of G.remains) { if (q.eaters > 0) q.left -= dt; q.eaters = 0; }
    G.remains = G.remains.filter(q => q.left > 0);
    for (const P of up) {
      me = P; let threat = 0; // each monster frightens by how fearsome it is, less with distance, and only as far as you could walk to it if you cannot see it
      for (const c of G.creatures) {
        const s = scareOf(c), hunting = hunts(c, P), feel = d => { const near = Math.max(0, 1 - d / (T.fearRange * s)); return s * near * (hunting ? 1 + T.fearHunted * near : T.fearIdle); }, d = dist(c, P.p); // being hunted, up close, is by far the worst
        if (s > 0 && feel(d) > threat) threat = Math.max(threat, feel(hasLOS(P.p.x, P.p.y, c.x, c.y) ? d : Math.max(d, fieldAt(playerField(), c.x, c.y))));
      }
      for (const q of G.scares) { const near = 1 - dist(q, P.p) / T.scare.reach; if (near > 0 && hasLOS(P.p.x, P.p.y, q.x, q.y)) threat = Math.max(threat, q.scare * near); } // bone cairns and skull fetishes: things to be afraid of that do nothing at all
      const most = Math.min(1, threat * T.fearCeiling); G.fear = most > G.fear ? Math.min(most, G.fear + T.fearRisePerSec * nerve(P) * threat * dt) : Math.max(most, G.fear - T.fearFallPerSec * dt);
      if (G.calmT > 0) G.fear = 0;
    }
    for (const [first] of places) { me = first; G.events = G.events.filter(e => (e.t -= dt) > 0); }
    for (const P of up) { me = P; pickUp(); }

    const out = up.filter(P => { me = P; if (tile(P.p.x, P.p.y) !== 'E') return false; const w = wayOut(G.L, P.p.x, P.p.y)?.to; if (w && G.way && G.way !== w) { tell('otherWay'); return false; } G.way = w || null; return true; }); // where the road forks, the first one out chooses for both
    for (const P of out) if (out.length < up.length) { me = P; tell('leftFirst'); G.grab = null; P.layer = 'out'; for (const Q of up) if (Q !== P) { me = Q; tell('partnerOut'); } }
    if (out.length === up.length) { me = G.players[viewer]; if (!source) emitAll('left', { name: G.L.name, secs: G.levelTime }); const on = source ? G.level + 1 : nextLevel(data, G.level, G.way); if (G.way) G.run.took = [...(G.run.took || []), G.way]; if (!G.custom && on >= 0) load(on); else { G.state = 'win'; emitAll('win'); } }
  }
  // The screen of a player who joined someone else's game (coop.js). It moves you at once and lets what fades fade;
  // everything that matters is worked out on the other computer and arrives a moment later.
  function guess(dt, input) {
    if (G.state !== 'play') return;
    G.now += dt; G.levelTime += dt; if (me.i === viewer) { const go = pace(dt, input); const { x, y } = G.p; move(G.p, go.ix * go.sp, go.iy * go.sp, T.playerRadius); if (pitAt(G.p.x, G.p.y)) { G.p.x = x; G.p.y = y; } turnTo(dt, input, go); G.noise = Math.min(1, go.m); }
    for (const P of G.players) as(P.i, () => { bleed(dt); G.fade = Math.max(0, G.fade - dt / T.layerFadeSecs); });
    for (const c of G.creatures) drip(c, dt); for (const q of [...G.flares, ...G.trail, ...G.caps, ...G.lamps]) q.t -= dt; for (const q of G.rings) q.t += dt; for (const F of G.waters) F.t += dt;
  }

  const spawn = (id, x, y) => { G.creatures.push(mkCreature(defById[id], x, y)); }; // developer tools
  return { G, wound, spawn, get viewer() { return viewer; }, eyeOf, look, load, step, guess, setPlayers, as, strikeWall, dropPlanks, tideHeight, waterOn, mistOver, mistOn, coldAt: p => me.layer === 'surf' && coldAt(G.cold, p.x, p.y), slowdown, lights, handAt, saveRun, restore, setSource, solid, rockDist, opaque, gapTo, objectAt, tileSolid, rays: () => GEMS.rays(), inBeam, allThrown, dip, coneHalf, coneReach, weak, flowField, fieldAt, hasLOS, clearWalk, defById, tile, inCloud, mossHides: (x, y) => mossHides(G.moss, x, y), rotAt: (x, y) => rotAt(G.rot, x, y), webAt };
}

// Where a saved game goes on. Levels are found by name: new ones may have been put in before it since.
export function savedLevel(levels, s) { const i = levels.findIndex(L => L.name === s.name); return i >= 0 ? i : Math.min(levels.length - 1, Math.max(0, s.level | 0)); }
export function seededRng(seed) { // small repeatable random generator (mulberry32)
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
