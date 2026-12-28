// The Underground Forest: the minds of the Stonesiren and the Hivemind, and what their lights and links do. Like mimics.js: no drawing,
// sound or DOM. The soft moss, the trees and the log pillars are rows in floors.json, gates.json and objects.json.
// Numbers: tunables.json `stone` (what her lights do to you) and `hive` (how the linked ones act), the rest on the creatures' own rows.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- the Stonesiren's five snakes. `gaze`: which way each looks. Shut while she is held by a light, just after, and while she feeds ----
export const eyesShut = c => !!(c.shut || c.dark > 0 || c.full > 0 || c.feed || c.busy > 0);
export const gazes = c => (c.gaze && !eyesShut(c) ? c.gaze.map(ang => ({ x: c.x + Math.cos(ang) * .25, y: c.y + Math.sin(ang) * .25, r: c.def.gazeTiles, half: c.def.gazeHalf * Math.PI / 180, ang })) : []);
export const inGaze = (b, p) => Math.hypot(p.x - b.x, p.y - b.y) < b.r && Math.abs(wrap(Math.atan2(p.y - b.y, p.x - b.x) - b.ang)) < b.half;

// ---- who the Hivemind can use: whatever hunts people on foot or wing. The rest it links, sees through, and leaves as they are ----
const ROOTED = ['clingsToWalls', 'crossesWalls', 'hangsFromCeiling', 'weaves', 'guardsGround', 'feelsMotion', 'relentless', 'linksOthers'];
export const joins = def => (def.touch === 'kill' || def.traits.includes('throwsNeedles')) && !ROOTED.some(k => def.traits.includes(k));

export function createForest(q) { // q: what sim.js lends (see the call there)
  const { G, T, rng, emit, dist, hasLOS, walkTowards, flowField, fieldAt, playerField, prowl, pace, sight, hunts, as, think, coughs, me } = q;
  const heading = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), caught = (b, p) => inGaze(b, p) && hasLOS(b.x, b.y, p.x, p.y);

  // Five lights go round, each its own way. The first to find somebody calls the others over, and she follows them
  function gaze(c, dt, { here }) {
    const D = c.def, N = D.snakes; c.gaze ??= Array.from({ length: N }, (_, i) => wrap(rng() * .8 + i * Math.PI * 2 / N)); c.dark = Math.max(0, (c.dark || 0) - dt);
    if (c.lit && !c.dim) { c.dark = D.relightSecs; c.prey = null; c.known = 0; return false; } // held by a light, and hers are out
    const beams = gazes(c), P = here.filter(P => beams.some(b => caught(b, P.p))).sort((a, b) => dist(a.p, c) - dist(b.p, c))[0];
    if (P && !(c.known > 0)) emit('gazeFinds', { x: c.x, y: c.y }); if (P) { c.known = D.searchSecs; c.prey = P; c.seen = { x: P.p.x, y: P.p.y }; } else c.known = Math.max(0, (c.known || 0) - dt);
    c.gaze = c.gaze.map((a, i) => { if (!(c.known > 0)) return wrap(a + (i % 2 ? -1 : 1) * D.sweep * (1 + .25 * i) * dt); const off = wrap(heading(c, c.seen) + (i - (N - 1) / 2) * D.gazeSpread - a), most = D.gazeTurn * dt; return wrap(a + Math.max(-most, Math.min(most, off))); });
    if (!(c.known > 0)) { prowl(c, D.speed * pace() * dt, dt); return false; }
    c.stroll = null; const at = c.prey && here.includes(c.prey) ? c.prey : here[0]; if (dist(c, at.p) > D.touchRange * .8) walkTowards(c, at.p.x, at.p.y, as(at.i, playerField), D.speed * pace() * dt); return true;
  }
  function petrify(dt) { // for the player whose turn it is: how much of them is stone. Two lights are twice as bad as one
    const R = T.stone, on = G.creatures.some(c => c.gaze) ? G.creatures.flatMap(gazes).filter(b => caught(b, G.p)).length : 0, to = Math.min(R.most, on * R.each), was = G.stone;
    G.stone = to > was ? Math.min(to, was + R.sets * dt) : Math.max(to, was - R.thaws * dt); if (!on) { G.stoneT = Math.min(G.stoneT, R.coughSecs[0] * .5); return; }
    if (was < R.each * .5 && G.stone >= R.each * .5) think('stone.0'); if (was < R.each * 3 && G.stone >= R.each * 3) think('stone.1');
    if ((G.stoneT -= dt) <= 0) { const [a, b] = R.coughSecs; G.stoneT = a + rng() * (b - a); coughs(R.coughNoise); }
  }

  // ---- the Hivemind: it cannot see. It takes the nearest creature into its mind, then the nearest to that one, and so on, for good ----
  const others = c => G.creatures.filter(o => o !== c && !o.dead && !(o.folded > 0) && !o.def.traits.includes('relentless')), linked = c => others(c).filter(o => o.linked);
  const reach = (c, o) => Math.min(dist(c, o), ...linked(c).map(k => dist(k, o)));
  function next(c) { let best = null, near = c.def.linkTiles; for (const o of others(c)) if (!o.linked) { const d = reach(c, o); if (d < near) { near = d; best = o; } } return best; }
  function alarm(c, p) { c.alarm = T.hive.alarmSecs; if (!c.spot || Math.hypot(c.spot.x - p.x, c.spot.y - p.y) > 1) c.spot = { x: p.x, y: p.y, f: flowField(p.x, p.y) }; }
  function link(c, dt, { here }) {
    const D = c.def, H = T.hive; c.mull ??= 0; if (c.daze > 0) { c.daze -= dt; c.mull = 0; return false; }
    c.alarm = Math.max(0, (c.alarm || 0) - dt); const apart = here.length > 1 && dist(here[0].p, here[1].p) > H.apart ? H.apartMult : 1; // it has two of you to think about
    const seer = linked(c).find(o => o.go && here.some(P => hunts(o, P))); if (seer) { const P = here.filter(P => hunts(seer, P)).sort((a, b) => dist(seer, a.p) - dist(seer, b.p))[0]; if (!(c.alarm > 0)) emit('hiveCalls', { x: seer.x, y: seer.y }); alarm(c, P.p); }
    const o = c.at && !c.at.linked && !c.at.dead && G.creatures.includes(c.at) ? c.at : (c.at = next(c));
    if (o) { c.mull = Math.min(1, c.mull + dt / (D.linkSecs * apart)); if (c.mull >= 1) { o.linked = true; c.at = null; c.mull = 0; emit('linked', { c: o }); if (o.def.wakes !== false && joins(o.def)) o.woke = o.def.wokenSecs; for (const P of here) as(P.i, () => linked(c).length < 2 && think('linked')); } } else c.mull = 0;
    if (!c.whole && !others(c).some(o => !o.linked && joins(o.def))) { c.whole = true; emit('hiveWhole', { c }); for (const P of here) as(P.i, () => think('hiveWhole')); }
    if (c.whole) { const P = me(); alarm(c, P.p); walkTowards(c, P.p.x, P.p.y, playerField(), D.rageSpeed * pace() * dt); return true; } // every eye in the place is its own now
    if (c.alarm > 0) { walkTowards(c, c.spot.x, c.spot.y, c.spot.f, D.speed * pace() * dt); return false; }
    prowl(c, D.speed * pace() * dt, dt); return false;
  }
  function jolt(c) { if (!c.def.traits.includes('linksOthers')) return; if (!(c.daze > 0)) for (const P of G.players) if (P.layer === me().layer) as(P.i, () => think('jolted')); c.daze = c.def.joltSecs; c.mull = 0; c.at = null; emit('jolted', { x: c.x, y: c.y }); } // its brain has nothing round it: a stone there and it has to begin again
  function called(c, dt, path) { // a linked creature that has not noticed you itself goes to where another one has. Close by, its own senses take over
    const h = c.linked && G.creatures.find(o => o.alarm > 0); if (!h || !joins(c.def) || !h.spot || path < sight(c, me())) return false; const s = h.spot, d = Math.hypot(s.x - c.x, s.y - c.y); if (d < T.hive.nearTiles) return false;
    if (c.lit && !c.dim && ['freezeWhenLit', 'fleeWhenLit', 'gazes'].some(k => c.def.traits.includes(k))) return false; c.stroll = c.search = null;
    return walkTowards(c, s.x, s.y, s.f, c.def.speed * T.hive.speed * pace() * dt);
  }
  return { minds: [['gazes', gaze], ['linksOthers', link]], petrify, jolt, called };
}
