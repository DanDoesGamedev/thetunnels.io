// The Fungal Creep: Sondebulbs that repeat what they hear, the Sondebloom one of them turns into, the clutch of eggs that leaves, the
// Sondehound that comes out of it, and the Fungal Clickers. A level's `grows` says how far it goes there: 1 bulbs only, 2 as far as eggs that never hatch. Each step is made by noise, so a player who sneaks meets none of it. No drawing
// or DOM. Which tile is which plant is data (floors.json, gates.json: `plant`). Numbers: tunables.json `sondebulb`, `sondebloom`, `sondeclutch`, `fungal`.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], RING = [[-1, -1], [0, -1], [1, -1], [2, -1], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [-1, 2], [-1, 1], [-1, 0]]; // the twelve tiles round a 2x2, in order
export const newSonde = () => ({ queue: [], patches: [], heard: 0 }); // echoes on their way, and how much each patch of bulbs has heard

// A bloom or a clutch drawn on a map takes up several tiles, but it is one plant: it stands in the middle of them
export function gather(pods) {
  const out = [], done = new Set(); for (const o of pods) {
    if (!['sondebloom', 'sondeclutch'].includes(o.plant)) { out.push(o); continue; } if (done.has(o)) continue; const all = [o]; done.add(o);
    for (const a of all) for (const b of pods) if (b.plant === o.plant && !done.has(b) && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) { done.add(b); all.push(b); }
    const xs = all.map(q => q.x), ys = all.map(q => q.y); out.push({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, plant: o.plant });
  } return out;
}

// q: what sim.js lends (see the call there)
export function createFungal(q) {
  const { G, T, rng, gates, floors, hazards, emit, think, dist, move, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, search, sight, solid, blockedAt, tile, unstick, mapChanged, bodies, posOf, knock, hatch, me } = q;
  const B = T.sondebulb, L = T.sondebloom, C = T.sondeclutch, F = T.fungal, [BLOOM] = Object.entries(gates).find(([, g]) => g.plant === 'sondebloom');
  const kind = k => G.pods.filter(o => o.plant === k), here = () => G.players.filter(P => P.layer === q.layer()), fungal = c => c.def.traits.includes('darts');

  // ---- Sondebulbs: every noise, once for each bulb, handed on from bulb to bulb and quieter every time ----
  function patchOf(o) { // bulbs near each other are one patch, and it remembers what it has heard
    if (!o.patch) { const p = o.patch = { n: 0, last: null, at: -9 }, all = [o]; for (const a of all) for (const b of kind('sondebulb')) if (!b.patch && dist(a, b) <= B.patchTiles) { b.patch = p; all.push(b); } } return o.patch;
  }
  function ask(at, r, sonde, most) { // the bulbs that hear this and have not said it yet: the nearest ones say it next
    if (r < B.least) return; const near = G.pods.filter(o => o.plant === 'sondebulb' && !sonde.said.has(o) && dist(o, at) <= Math.min(r, B.hearsTiles)).sort((a, b) => dist(a, at) - dist(b, at)).slice(0, most);
    for (const o of near) { sonde.said.add(o); G.sonde.queue.push({ o, r: r * B.gain, t: B.afterSecs, sonde }); }
  }
  function say(s) {
    const { o, r, sonde } = s; if (o.gone) return; o.open = true; o.sayT = B.glowSecs; const e = { x: o.x, y: o.y, r, t: T.noiseEventSecs, at: G.now, from: sonde.from, echo: true, sonde }; G.events.push(e);
    G.rings.push({ x: o.x, y: o.y, r, loud: r / T.noiseRange, t: 0, echo: true }); emit('sondeEcho', { x: o.x, y: o.y, r, loud: r / T.noiseRange }); feed(e); count(o, sonde); ask(o, r, sonde, B.next);
  }
  function count(o, sonde) { // steps by the same feet are one noise, until they have been still for a moment
    const p = patchOf(o); if (sonde.counted === p) return; sonde.counted = p; if (G.L.grows === 1) return; const same = p.last === sonde.who && G.now - p.at < B.sameSecs; p.last = sonde.who; if (same) return; p.at = G.now; p.n++;
    if (p.n > B.enough && rng() < B.chance && grow(o)) p.n = 0;
  }
  function room(x, y) { // may a bloom stand with its corner here? It never blocks a way: the open ground round it must hang together
    const plain = (a, b) => { const c = G.map[b]?.[a]; return c === '.' || !!floors[c] && !floors[c].deep && !floors[c].floods && !floors[c].spans && !(floors[c].plant && floors[c].plant !== 'sondebulb'); }, open = RING.map(([a, b]) => !solid(x + a + .5, y + b + .5) && !hazards[G.map[y + b]?.[x + a]]);
    if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => !plain(x + a, y + b) || solid(x + a + .5, y + b + .5) || G.items.some(i => Math.floor(i.x) === x + a && Math.floor(i.y) === y + b))) return false;
    if (G.objects.some(o => Math.abs(o.x - x - 1) < o.def.w / 2 + 1.1 && Math.abs(o.y - y - 1) < o.def.h / 2 + 1.1)) return false; return open.filter((v, i) => v && !open[(i + 11) % 12]).length < 2;
  }
  function grow(o) { // one bulb swells to four tiles. It crushes the bulbs beside it, and whoever stands there is pushed aside
    if (kind('sondebloom').some(b => here().some(P => dist(b, P.p) < T.viewTiles))) return false; const [x, y] = [Math.floor(o.x), Math.floor(o.y)], at = [[0, 0], [-1, 0], [0, -1], [-1, -1]].find(([a, b]) => room(x + a, y + b)); if (!at) return false;
    const bloom = { x: x + at[0] + 1, y: y + at[1] + 1, plant: 'sondebloom', fed: 0, young: L.growSecs }; for (const b of kind('sondebulb')) if (Math.max(Math.abs(b.x - bloom.x), Math.abs(b.y - bloom.y)) < 1 + L.crush) { b.gone = true; G.map[Math.floor(b.y)][Math.floor(b.x)] = '.'; }
    G.pods = G.pods.filter(b => !b.gone); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) G.map[y + at[1] + b][x + at[0] + a] = BLOOM; G.pods.push(bloom); mapChanged(); emit('texture');
    for (const b of bodies()) { const p = posOf(b); if (Math.max(Math.abs(p.x - bloom.x), Math.abs(p.y - bloom.y)) < 1.3) { unstick(p); knock(b, Math.atan2(p.y - bloom.y, p.x - bloom.x), .4, L.push); } }
    emit('blooms', { x: bloom.x, y: bloom.y }); think('blooms'); return true;
  }

  // ---- noise feeds a Sondebloom until it drops its sap, and then the eggs it leaves behind ----
  function feed(e) { for (const o of G.pods) if ((o.plant === 'sondebloom' && !o.open && !(o.young > 0) || o.plant === 'sondeclutch' && !o.open && !(o.young > 0)) && dist(o, e) < e.r + 1) { o.fed = (o.fed || 0) + e.r / T.noiseRange; o.woke = [e.x, e.y]; } }
  function stepBloom(o, dt) {
    if (o.open) { if ((o.wilt -= dt) > 0) return; const [x, y] = [o.x - 1, o.y - 1]; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) G.map[y + b][x + a] = '.'; o.gone = true; G.pods.push({ x: o.x, y: o.y, plant: 'sondeclutch', fed: 0, young: C.restSecs }); mapChanged(); emit('texture'); emit('wilts', { x: o.x, y: o.y }); return; }
    if (o.fed < L.enough) return; o.open = true; o.wilt = L.wiltSecs; const near = here()[0].p, spots = RING.map(([a, b]) => ({ x: o.x - .5 + a, y: o.y - .5 + b })).filter(p => !solid(p.x, p.y) && !blockedAt(p.x, p.y, .28)).sort((a, b) => dist(b, near) - dist(a, near)), p = spots[0] || { x: o.x, y: o.y + 1.5 }; // on the side away from you
    G.remains.push({ x: p.x, y: p.y, left: L.sapSecs, full: L.sapSecs, kind: 'bait', sap: true, eaters: 0 }); emit('sap', p); think('sapDrops');
  }
  function stepClutch(o, dt) {
    if (o.open) { if ((o.shake -= dt) > 0) return; o.gone = true; const [x, y] = [Math.floor(o.x - .01), Math.floor(o.y - .01)]; for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (floors[G.map[j]?.[i]]?.plant === 'sondeclutch') G.map[j][i] = '.'; emit('texture'); const c = hatch(o.x, o.y); if (o.woke) c.target = { x: o.woke[0], y: o.woke[1], k: 6, f: flowField(...o.woke) }; emit('hatches', { x: o.x, y: o.y }); think('hatches'); mist(c); return; }
    if (o.fed < C.enough || G.L.grows === 2 || G.creatures.some(c => c.def.traits.includes('hatched'))) return; o.open = true; o.shake = C.shakeSecs; emit('eggShakes', { x: o.x, y: o.y, secs: C.shakeSecs }); think('eggShakes');
  }
  function mist(c) { // no sound at all. Every Fungal Clicker for a long way round comes to where it was, and takes its time
    c.mistT = F.mistEverySecs; emit('orangeMist', { x: c.x, y: c.y }); for (const o of G.creatures) if (fungal(o) && dist(o, c) < F.mistTiles) o.bidden = { x: c.x, y: c.y, f: flowField(c.x, c.y), t: F.bidSecs };
  }
  function step(dt) { // everything on one layer
    if (!G.pods.some(o => o.plant.startsWith('sonde'))) { G.sonde.queue = []; return; }
    for (const e of G.events) if (!e.sonde && !e.ripple && !e.signal) { e.sonde = { said: new Set(), from: e.from, who: e.from || (e.thrown ? e : e.n ? 'feet' + me().i : e.fast !== undefined ? 'feet' : e) }; feed(e); ask(e, Math.min(e.r * B.first, B.most), e.sonde, 1); }
    const due = []; G.sonde.queue = G.sonde.queue.filter(s => (s.t -= dt) > 0 || !due.push(s)); due.forEach(say);
    for (const o of [...G.pods]) {
      if (o.young > 0) o.young -= dt; if (o.plant === 'sondebulb') { if (o.sayT > 0 && (o.sayT -= dt) <= 0) o.open = false; continue; }
      if (!['sondebloom', 'sondeclutch'].includes(o.plant)) continue; o.fed = Math.max(0, (o.fed || 0) - F.forgets * dt); if (o.plant === 'sondebloom') stepBloom(o, dt); else stepClutch(o, dt);
    }
    if (G.pods.some(o => o.gone)) G.pods = G.pods.filter(o => !o.gone);
  }

  // ---- the Fungal Clickers: the same ears as the others, but they go in darts, left and right, with a stop in between ----
  function dart(c, dt, go) { // go(times the usual speed) moves it. True while it moves
    if ((c.dartT = (c.dartT ?? 0) - dt) <= 0) { c.halt = !c.halt; c.dartT = c.halt ? F.pauseSecs : F.dartSecs[0] + rng() * (F.dartSecs[1] - F.dartSecs[0]); if (!c.halt) c.lean = (c.lean > 0 ? -1 : 1) * (.5 + rng() * .5); }
    if (c.halt) return true; const x = c.x, y = c.y; if (go(F.quick) === false) return false; const dx = c.x - x, dy = c.y - y, k = F.sway * c.lean, ang = c.ang; if (!dx && !dy) return true; move(c, -dy * k, dx * k, .28); c.ang = ang + Math.atan(k); return true;
  }
  function leverNear(c) { // one it can walk to in a few steps, that is not down already
    if (q.layer() !== 'surf') return null; let best = null; for (const w of G.wires) if (!w.done) for (const d of w.devs) if (d.use === 'lever' && !(d.t > 0) && dist(d, c) < (best ? dist(best, c) : F.leverTiles)) best = d; return best;
  }
  function pack(c, dt, { speed }) {
    c.bored = Math.max(0, (c.bored || 0) - dt); c.keen = Math.max(0, (c.keen || 0) - dt); if (c.target) c.keen = F.keenSecs; // it has heard something, so it is awake
    const lever = c.keen > 0 && !(c.bored > 0) && leverNear(c); if (lever) { // a handle: it has never been able to leave one alone
      const side = SIDES.map(([a, b]) => ({ x: lever.x + a, y: lever.y + b })).filter(p => !solid(p.x, p.y)).sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (dist(lever, c) < F.leverReach) { c.bored = F.boredSecs; c.target = null; c.ang = Math.atan2(lever.y - c.y, lever.x - c.x); q.pull(lever); if (dist(lever, me().p) < T.viewTiles) think('leverPulled'); return true; }
      if (side) { if (c.toLever?.d !== lever) c.toLever = { d: lever, f: flowField(side.x, side.y) }; if (dart(c, dt, k => walkTowards(c, side.x, side.y, c.toLever.f, speed * k))) return true; }
    }
    if (c.target) { if (dist(c.target, c) < 1) { if (!walkTowards(c, c.target.x, c.target.y, c.target.f, speed)) c.target = null; } else if (!dart(c, dt, k => walkTowards(c, c.target.x, c.target.y, c.target.f, speed * k))) c.target = null; c.bidden = null; return true; }
    const b = c.bidden; if (b) { if ((b.t -= dt) <= 0 || dist(b, c) < 1.2 || dart(c, dt, k => walkTowards(c, b.x, b.y, b.f, speed * F.bidMult * k)) === false) { c.bidden = null; c.home = [c.x, c.y]; c.homeF = null; } return false; }
    if (c.search) search(c, speed, dt); else dart(c, dt, k => { prowl(c, speed * k, dt); }); return false;
  }

  // ---- the Sondehound: only ever out of an egg. Light blinds it. It runs from the light, and comes back from the other side ----
  function somewhere(c, from, near, far, ok) { // open ground so many steps from it, the best of a few tries
    const f = flowField(c.x, c.y); let best = null, bk = -Infinity; for (let i = 0; i < 40; i++) { const a = rng() * Math.PI * 2, d = near + rng() * (far - near), x = Math.floor(from.x + Math.cos(a) * d) + .5, y = Math.floor(from.y + Math.sin(a) * d) + .5; if (blockedAt(x, y, .3) || fieldAt(f, x, y) > far * 3) continue; const k = ok(x, y); if (k > bk) { bk = k; best = { x, y }; } } return best && { ...best, f: flowField(best.x, best.y) };
  }
  const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function hound(c, dt, { by, speed, path }) {
    const D = c.def, p = me().p, sees = path < sight(c, me()), k = D.rageSpeed / D.speed; if ((c.mistT = (c.mistT ?? F.mistEverySecs) - dt) <= 0 && (sees || c.target)) mist(c);
    if (c.lit && !c.dim) { if (!(c.blind > 0)) { const from = by ? by.p : c, out = Math.atan2(c.y - from.y, c.x - from.x); emit('blinded', { c }); c.lost = { x: from.x, y: from.y, a: out }; c.away = somewhere(c, c, 6, D.fleeTiles[1], (x, y) => dist({ x, y }, from) + rng() * 5 - (apart(Math.atan2(y - c.y, x - c.x), out) > 1.6 ? 12 : 0)); } c.blind = D.blindSecs; }
    if (c.blind > 0) { c.blind -= dt; c.harmless = true; c.target = null; c.grudge = D.searchSecs; const a = c.away; if (!a || dist(a, c) < .6 || !walkTowards(c, a.x, a.y, a.f, speed * k)) c.away = null; if (!c.away) c.away = somewhere(c, c, 3, 8, (x, y) => dist({ x, y }, c.lost) + rng() * 4); return false; }
    c.harmless = false; if (c.grudge > 0) { // it knows where you were, and it has time to go round
      c.grudge -= dt; if (!c.round) c.round = somewhere(c, p, 4, 8, (x, y) => apart(Math.atan2(y - p.y, x - p.x), c.lost.a) * 4 + (hasLOS(x, y, p.x, p.y) ? 0 : 1) + rng()) || {}; const r = c.round;
      if (r.f && dist(r, c) > .8 && walkTowards(c, r.x, r.y, r.f, speed)) return true; c.grudge = 0; c.round = null; c.target = { x: p.x, y: p.y, k: 9, f: flowField(p.x, p.y) }; }
    if (sees) { c.target = null; return walkTowards(c, p.x, p.y, playerField(), speed); }
    q.seekNoise(c, dt); if (c.target && walkTowards(c, c.target.x, c.target.y, c.target.f, speed)) return true; c.target = null; prowl(c, speed, dt); return false;
  }
  return { step, grow, mist, minds: [['darts', pack], ['hatched', hound]] };
}
