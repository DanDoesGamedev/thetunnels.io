// Headless player for the playtest and difficulty tests. It drives the real rules (sim.js).
// Policies: person (careful, but only knows what it has seen or heard, reacts late, aims badly and gets lost: used for difficulty),
// careful (uses the monsters' rules and sees everything: used to prove a level can be finished), torch (just points the torch at the nearest monster), rush (sprints for the exit).
// No file reading here, so the browser can run it too (heat.js). Scripts get it with the data loader from scripts/lib/bot.mjs.
import { createSim, seededRng, dist } from './sim.js';
import { floodedMaps, route, sluiceWires, turnFor } from './route.js';

const harmless = c => ['drain', 'none'].includes(c.def.touch); // slows you down, but does not bite

export function play(data, { level, seed = 1, policy = 'careful', maxSecs = 420, dt = 1 / 30, battery = 100, trace, person, ghost, mate, phone, each } = {}) { // each(G): called after every step; phone: { lag, help }: thumbs on a touch screen, every press `lag` seconds late, with or without the half second of grace; mate: a second player who walks in the first one's footsteps
  const rng = seededRng(seed * 7919 + level * 101), T = data.T, log = [];
  let finished = false;
  const levels = data.levels, sim = createSim(data, { rng, emit: (t, v) => { if (trace) log.push([sim?.G.levelTime.toFixed(1), t, v?.t || v]); if (t === 'win') finished = true; } });
  if (phone) { const step = sim.step, late = []; let turn = null; sim.step = (dt, q) => { late.push(q); const now = late.length > phone.lag / dt ? late.shift() : {}; if (now.aim != null) turn = turn === null ? now.aim : turn + Math.atan2(Math.sin(now.aim - turn), Math.cos(now.aim - turn)) * Math.min(1, dt / .12); step(dt, { ...now, aim: now.aim == null ? now.aim : turn, thumbs: phone.help }); }; } // the thumb also swings the torch round, instead of pointing it
  const { G } = sim, steps = []; if (mate) sim.setPlayers(2); sim.load(level); G.battery = battery;
  const human = policy === 'person', care = human || policy === 'careful', H = human && { react: .3, sight: 6.5, hear: 3.5, sway: .28, turn: 5, ...person }, seen = new Map(), res = { hits: 0 }; let solving = false, bleeding = false; let path = null, planT = 0, stuckT = 0, actT = 0, lastPos = { x: 0, y: 0 }, aimT = 0, face = 0, minB = 100;
  const lightRule = c => c.def.traits.includes('freezeWhenLit') || c.def.traits.includes('fleeWhenLit');
  // The ones that care where you look: a Phanthom waits while you face it, an Angler charges if you do. And how wide a berth each one wants.
  const watch = c => c.def.traits.includes('stalksUnseen'), shy = c => c.def.traits.includes('chargesWhenSeen'), berth = c => (c.def.traits.includes('screams') && c.sit !== false ? c.def.wakeRange + 1 : 3.2);
  const sway = rng() * 6, detours = [];
  if (human) { // rooms looked into before finding the way
    const floor = []; G.map.forEach((r, y) => r.forEach((c, x) => { if (c === '.') floor.push([x, y]); }));
    for (let i = 0; i < (H.detours ?? Math.round(floor.length / 110)); i++) detours.push({ at: floor[Math.floor(rng() * floor.length)], secs: 14 });
  }
  let t = 0, hp = G.hp;
  // Two players and the crate is beyond the grate: the second one stands on the plate while the first fetches it, and steps aside as it arrives
  const letters = G.map.flatMap((r, y) => r.flatMap((c, x) => (data.gates[c]?.plate ? [{ x: x + .5, y: y + .5 }] : []))), forKey = !!G.L.solve?.some(q => q.hold === 'key'), plate = mate && (forKey || G.L.with?.[2]?.some(([, , c]) => data.objects[c])) && letters[0]; let fetched = !plate, walk = null; // or it waits there until the key is out
  const crateAt = () => (G.layers.surf.objects.filter(o => o.def.id === 'crate').map(o => dist(o, plate)).sort((a, b) => a - b)[0]), cleared = () => !(G.L.solve || []).some(q => q.clears && G.layers.surf.map.slice(q.clears[1], q.clears[1] + q.clears[3]).some(r => r.slice(q.clears[0], q.clears[0] + q.clears[2]).some(c => data.hazards[c])));
  const holdPlate = () => sim.as(1, () => { // what the second player presses meanwhile
    const p = G.p; if (!forKey && crateAt() < 1.4) { const o = G.objects.find(o => dist(o, plate) < 1.4), side = p.y >= o.y ? 1 : -1; return Math.abs(p.y - o.y) < 1.1 ? { iy: side } : {}; }
    if (dist(p, plate) < .15) return eyes() || {}; walk = route(sim, data, { goal: (l, x, y) => l === 'surf' && x + .5 === plate.x && y + .5 === plate.y })?.path; if (!walk) return null; const q = walk[1] || plate, d = dist(q, p) || 1; return { ix: (q.x - p.x) / d, iy: (q.y - p.y) / d };
  });
  // `solve` step {"send": "f"}: put a flare in the mine cart and shove it, to set off what waits at the end of the rails
  const load = care && (G.L.solve || []).find(q => q.send), cart = load && G.layers.surf.objects.find(o => o.def.rides); let sent = !cart; const loaded = () => G.flares.some(f => f.on);
  // A level's `solve` for two that need each other: a list of errands for each. `until`: how many errands the other one must have finished first
  let idle = false; const errands = mate && G.L.solve?.find(q => q.first), done = [0, 0], ripe = (i, e) => !(done[1 - i] < e.until);
  const undone = q => (q.turn ? G.layers.surf.gems.turners.some(o => o.x === q.turn[0] + .5 && o.y === q.turn[1] + .5 && o.dir !== q.dir) : q.wire != null && !G.wires[q.wire].up); // a `solve` step: a wire to work, or a beam crystal ({ turn, dir, use }) to point the right way
  const errand = i => { // what player i presses, or null once the list is finished. While the first one still has to walk there, { go } for the usual careful walk
    const e = (i ? errands.second : errands.first)[done[i]]; if (!e) return null; const p = G.p, [x, y] = e.to || e.take, layer = e.under ? 'under' : 'surf', dev = (e.press || e.hold) && sim.handAt()?.dev;
    if (e.take ? data.items[G.held]?.use === 'key' : !e.press && !e.hold && !e.breathe && G.layer === layer && dist(p, { x: x + .5, y: y + .5 }) < .5 && ripe(i, e) || e.hold && e.was && ripe(i, e) || e.press && e.was) { e.was = false; done[i]++; return errand(i); }
    if (G.layer !== layer || dist(p, { x: x + .5, y: y + .5 }) > (dev ? .5 : .12)) return { go: (l, a, b) => l === layer && a === x && b === y };
    if (e.breathe) { if (G.o2 > 95) { done[i]++; return errand(i); } return {}; }
    if ((e.press || e.hold) && !dev) return {}; // something with teeth is within reach
    if (e.hold) { if (G.held) return { drop: true }; e.was = true; return { hold: true, act: !G.cranking }; }
    if (e.press && ripe(i, e)) { e.was = true; return { act: true }; } return {};
  };
  const puzzleStep = () => { // what a stone door still wants: a sigil to fetch, a socket to fill, a stone to turn or the one to press
    const surf = G.layers.surf, w = G.wires.find(w => !w.done && w.devs.some(q => q.use === 'socket' || q.use === 'seal')); if (!w) return null; const near = list => list.sort((a, b) => dist(a, G.p) - dist(b, G.p))[0];
    if (w.code) return w.devs.filter(q => q.use === 'rune').find((q, i) => q.t !== w.code[i]) || w.devs.find(q => q.use === 'seal');
    return data.items[G.held]?.use === 'sigil' ? near(w.devs.filter(q => !q.t)) : near(surf.items.filter(i => i.def?.use === 'sigil').map(i => ({ x: i.x, y: i.y, item: true })));
  };
  // Nothing it wants can be reached: the water has to go up or down somewhere first. Which wheel, and the way there
  let wheel = null, wheelFor = ''; const waterNow = () => [G.held, G.layer, G.basins.map(F => F.phase), G.wires.map(w => w.up), G.wires.flatMap(w => w.devs.map(q => q.t))].join();
  const glassBy = (x, y, near) => G.gems.glass.some(g => Math.abs(g.x - x) < near && Math.abs(g.y - y) < near && Math.hypot(g.x - G.p.x, g.y - G.p.y) < 6); // glass it is near enough to see
  const podBy = (x, y) => G.pods.some(o => o.plant.startsWith('sonde') && Math.hypot(o.x - x, o.y - y) < T.noiseRange * .46); // near enough for a step to wake it
  const bleedWay = (cut, danger) => { // to the thorn and onto it, and then up to the bud, which smells the blood
    const p = G.p, [x, y] = cut.bleed; if (G.hp < T.healthMax) return route(sim, data, { danger, solved: true, goal: (l, a, b) => l === 'surf' && G.layers.surf.map[b][a] === 'E' })?.path;
    return dist(p, { x: x + .5, y: y + .5 }) < .6 ? [{ layer: 'surf', x: x + .5 + cut.dir[0], y: y + .5 + cut.dir[1] }] : route(sim, data, { goal: (l, a, b) => l === 'surf' && a === x && b === y })?.path;
  }, budBy = p => G.pods.some(o => o.plant === 'mantrap' && o.open && dist(o, p) < 2.2);
  const wheelPath = danger => {
    const by = q => (l, x, y) => l === 'surf' && Math.abs(x + .5 - q.x) + Math.abs(y + .5 - q.y) < 1.1, at = i => (l, x, y) => l === 'surf' ? G.layers.surf.items.some(q => i(q) && Math.floor(q.x) === x && Math.floor(q.y) === y) : G.layers.under.items.some(q => i(q) && Math.floor(q.x) === x && Math.floor(q.y) === y);
    const now = waterNow(); if (now === wheelFor && wheel) { const r = route(sim, data, { danger, goal: by(wheel) })?.path; if (r) return r; }
    const step = puzzleStep(), lift = (G.L.solve || []).find(q => q.use && undone(q)), key = data.items[G.held]?.use === 'key', wants = [(l, x, y) => l === 'surf' && G.layers.surf.map[y][x] === 'E', step && (step.item ? at(q => q.def?.use === 'sigil') : by(step)), !key && at(q => q.def?.use === 'key'), lift && ((l, x, y) => l === 'surf' && x === lift.use[0] && y === lift.use[1])].filter(Boolean);
    const still = [{ layer: G.layer, x: G.p.x, y: G.p.y }], moving = G.basins.some(F => F.phase !== (F.want ? 'full' : 'dry')); if (moving) { const water = floodedMaps(sim, data, sluiceWires(G).map(({ w }) => w.devs.some(q => q.use === 'sluice' && q.t > 0))); if (wants.some(goal => route(sim, data, { water, goal }))) return still; } // the water is on its way: wait for it
    wheel = null; wheelFor = now; for (const goal of wants) if ((wheel = turnFor(sim, data, { goal })?.q)) break; return wheel && route(sim, data, { danger, goal: by(wheel) })?.path || (moving ? still : null);
  };
  const errandWalk = i => sim.as(i, () => {
    const p = G.p, look = eyes(), e = errand(i); if (e && !e.go) return { ...look, ...e, act: e.act || look?.act }; const r = route(sim, data, { goal: e?.go || ((l, x, y) => l === 'surf' && G.layers.surf.map[y][x] === 'E') })?.path; if (!r) return {}; const q = r.length > 1 && r[1].layer !== G.layer ? r[0] : r[1] || r[0], d = dist(q, p) || 1; return { ...look, ix: (q.x - p.x) / d, iy: (q.y - p.y) / d }; });
  const eyes = () => { // the second one keeps its light on whatever light holds, and shoves what gets close
    const p = G.p, foe = G.creatures.map(c => ({ c, d: dist(c, p) })).filter(q => q.d < 8 && (lightRule(q.c) || q.d < 1.1)).sort((a, b) => a.d - b.d)[0]; return foe && { aim: Math.atan2(foe.c.y - p.y, foe.c.x - p.x), torch: !G.torchOn, ...(foe.d < 1.1 && !G.held && G.stamina > T.shoveCost && !(G.shoveT > 0) && { act: true }) };
  };
  let upT = 0, up = null; const after = gap => sim.as(1, () => { // the second one comes along behind. Left alone in the water, or a long way back, it finds its own way
    const [a, b] = G.players, to = steps[0] || { ...a.p, layer: a.layer }, gone = !G.layers[a.layer], far = gone || to.layer !== b.layer || dist(to, b.p) > 1.6; if (!(b.layer === 'under' && a.layer !== 'under') && !far) { up = null; return { ...eyes(), ...follow(steps, G.players, gap) }; }
    if (!up || (upT -= dt) <= 0) { upT = .3; up = route(sim, data, { goal: gone ? (l, x, y) => l === 'surf' && G.layers.surf.map[y][x] === 'E' : (l, x, y) => l === a.layer && Math.floor(a.p.x) === x && Math.floor(a.p.y) === y })?.path || b.layer === 'under' && route(sim, data, { goal: l => l === 'surf' })?.path || (G.L.solve || []).filter(q => q.bleed).map(q => bleedWay(q))[0] || []; }
    while (up.length > 1 && up[0].layer === b.layer && (dist(up[0], b.p) < .2 || up[1].layer === b.layer && Math.hypot(up[1].x - b.p.x, up[1].y - b.p.y) < 1)) up.shift(); const q = up[0]; steps.length = 0; if (!q) return eyes() || {}; const d = dist(q, b.p) || 1; return { ...eyes(), ix: (q.x - b.p.x) / d, iy: (q.y - b.p.y) / d, sprint: budBy(b.p) };
  });
  const tiptoe = q => { const w = through(q); return G.layer === 'surf' && G.players[1].layer === 'surf' && G.gems.glass.some(g => Math.abs(g.x - G.players[1].p.x) < 1 && Math.abs(g.y - G.players[1].p.y) < 1) ? { ...w, sprint: false, sneak: true } : w; };
  const through = q => sim.as(1, () => (q.ix === undefined || G.squeeze > 0 || G.held || !data.gates[sim.tile(G.p.x + q.ix * .6, G.p.y + q.iy * .6)]?.tight ? q : { ...q, act: true, sprint: false, aim: Math.atan2(q.iy, q.ix) })); // the second one squeezes through a tight gap too
  for (; t < maxSecs && G.state === 'play' && G.level === level && !finished; t += dt) {
    const p = G.p; let near = G.creatures.filter(c => c.def.touch !== 'none').map(c => ({ c, d: bodyGap(c, p) })).sort((a, b) => a.d - b.d);
    if (human) near = near.filter(({ c, d }) => { // noticed after a moment, remembered for a few seconds
      const now = d < H.hear || (d < H.sight && (c.lit || d < H.sight * .6) && sim.hasLOS(p.x, p.y, c.x, c.y)), m = seen.get(c) || { t: 0, last: -9 };
      if (now) { m.t += dt; m.last = t; } else if (t - m.last > 3) m.t = 0; seen.set(c, m); return m.t > H.react;
    });
    const todo = errands && errand(0); if (todo && !todo.go !== idle) { idle = !todo.go; path = null; }
    if ((planT -= dt) <= 0 || !path) {
      planT = care ? .3 : .6;
      const other = G.layer === 'surf' ? G.layers.under : G.layers.surf, across = (other?.creatures || []).filter(c => !human || seen.has(c)).map(c => ({ c, d: dist(c, p) })).sort((a, b) => a.d - b.d);
      const danger = !care || ghost ? undefined : (l, x, y) => { let k = 0; for (const { c, d } of l === G.layer ? near : across) { if (d > 11) break; const q = bodyGap(c, { x, y }); const r = berth(c); if (q < r) k += (harmless(c) ? 3 : 10) * (r - q) * (lightRule(c) && c.lit ? .5 : 1); } if (l === 'surf' && sim.rotAt(x, y)) k += 1.5; if (l === 'surf' && G.layer === 'surf' && glassBy(x, y, .2)) k += 4; return k; };
      path = null; const early = (G.L.solve || []).find(q => q.early && undone(q)); if (early) path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && x === early.use[0] && y === early.use[1] })?.path;
      if (todo) { path = todo.go && route(sim, data, { danger, goal: todo.go })?.path; if (!path) path = [{ layer: G.layer, x: p.x, y: p.y }]; }
      if (care && G.battery < 60 && G.layer === 'surf') { const r = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && G.items.some(i => i.kind === 'battery' && Math.floor(i.x) === x && Math.floor(i.y) === y) }); if (r && r.cost < 14 && r.path.every(q => q.layer === 'surf')) path = r.path; }
      if (!path && detours.length && G.layer === 'surf') { const [tx, ty] = detours[0].at; path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && x === tx && y === ty })?.path; if (!path || path.length > 45 || Math.hypot(tx + .5 - p.x, ty + .5 - p.y) < 1 || (detours[0].secs -= planT) < 0) { detours.shift(); path = null; } }
      if (!path && !sent && (G.held === load.send || loaded())) path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && Math.abs(x + .5 - cart.x) + Math.abs(y + .5 - cart.y) < 1.1 })?.path;
      else if (!path && !sent) { path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && G.items.some(i => i.ch === load.send && Math.floor(i.x) === x && Math.floor(i.y) === y) })?.path; if (!path) sent = true; } // none left: by hand, then
      path ??= route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && (G.layer === 'surf' ? G.map : G.layers.surf.map)[y][x] === 'E' })?.path;
      if (!fetched && !forKey && cleared()) path = null;
      if (!path) { const q = puzzleStep(); if (q) path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && (q.item ? Math.floor(q.x) === x && Math.floor(q.y) === y : Math.abs(x + .5 - q.x) + Math.abs(y + .5 - q.y) < 1.1) })?.path; }
      if (!path && !(data.items[G.held]?.use === 'key')) { // locked in: fetch the key
        const lies = (x, y) => i => i.def?.use === 'key' && Math.floor(i.x) === x && Math.floor(i.y) === y, laden = G.layers.surf.creatures.filter(c => c.carry && !c.carry.loose).map(c => ({ ...c.carry.q, x: c.x, y: c.y })); // a Hoarder may have it
        path = route(sim, data, { danger, goal: (l, x, y) => !!G.layers[l]?.items.some(lies(x, y)) || l === 'surf' && laden.some(lies(x, y)) })?.path;
      }
      for (const lift of (G.L.solve || []).filter(q => q.use && undone(q))) if (path || !lift.use) break; else path = route(sim, data, { danger, goal: (l, x, y) => l === 'surf' && x === lift.use[0] && y === lift.use[1] })?.path; // the first thing on a wire that is shut and can be reached
      if (!path && G.basins.length) path = wheelPath(danger);
      const cut = (G.L.solve || []).find(q => q.bleed); bleeding = !path && !!cut; // a bud that opens only for blood: tread on a thorn first, and leave the bandage for later
      if (bleeding) path = bleedWay(cut, danger);
      if (!path) { // something heavy has to move: do the level's first unfinished `solve` step
        const surf = G.layer === 'surf' ? G : G.layers.surf, down = surf.objects.some(q => data.gates[surf.map[Math.floor(q.y)][Math.floor(q.x)]]?.plate);
        const st = (G.L.solve || []).filter(q => !q.hold && !q.send && !q.use && !q.first && !q.turn && !q.bleed).find(q => q.wire != null ? !G.wires[q.wire].up : q.clears ? surf.map.slice(q.clears[1], q.clears[1] + q.clears[3]).some(r => r.slice(q.clears[0], q.clears[0] + q.clears[2]).some(c => data.hazards[c])) : !down || !G.gateOpen), o = st && surf.objects.find(q => q.def.id === (st.push || 'crate'));
        if (o) { const [vx, vy] = st.dir, bx = o.x - vx * (o.def.w / 2 + .5), by = o.y - vy * (o.def.h / 2 + .5); if (G.layer === 'surf' && (Math.hypot(bx - p.x, by - p.y) < .35 || solving === st)) { solving = st; path = [{ layer: 'surf', x: p.x + vx, y: vy ? p.y + vy : o.y }, { layer: 'surf', x: p.x + vx, y: vy ? p.y + vy : o.y }]; planT = .05; }
          else { const how = { danger, goal: (l, x, y) => l === 'surf' && Math.floor(bx) === x && Math.floor(by) === y }; path = (route(sim, data, how) || route(sim, data, { ...how, walls: true }))?.path.concat({ layer: 'surf', x: bx, y: by }); } } // through a loose wall, if that is what it takes
      } else solving = false;
      if (!path && fetched && G.walls.some(w => w.hits)) path = route(sim, data, { danger, walls: true, goal: (l, x, y) => l === 'surf' && (G.layer === 'surf' ? G.map : G.layers.surf.map)[y][x] === 'E' })?.path; // nothing else for it
      if (!path && !fetched) path = [{ layer: G.layer, x: p.x, y: p.y }]; // wait for the grate
      if (!path && G.flood && G.flood.phase !== 'dry') path = route(sim, data, { goal: (l, x, y) => l === 'surf' && !G.flood.at.has(y * 1000 + x) && !data.floors[G.layers.surf.map[y][x]]?.deep })?.path || [{ layer: G.layer, x: p.x, y: p.y }]; // what it needs is under water: wait for it on dry ground
      if (!path && G.wires.some(w => w.jam > 0)) path = [{ layer: G.layer, x: p.x, y: p.y }]; // something leans on a gate. Not for long
      if (!path) { res.stuck = 'no route to the exit'; break; }
    }
    // follow: aim for the furthest visible point of the path
    while (!solving && path.length > 1 && path[0].layer === G.layer && Math.hypot(path[0].x - p.x, path[0].y - p.y) < .3) path.shift();
    let k = 0; while (k + 1 < path.length && k < 4 && path[k + 1].layer === G.layer && safeLine(sim, data, p, path[k + 1])) k++;
    if (k === 0 && path[1]?.layer === G.layer && Math.abs(path[1].y === path[0].y ? path[0].y - p.y : path[0].x - p.x) < .25) k = 1; // lined up with the next tile, and the next one is right behind something heavy: lean on it
    const wp = path[path[0].layer === G.layer ? k : 0], dx = wp.x - p.x, dy = wp.y - p.y, d = Math.hypot(dx, dy) || 1;
    let ix = dx / d, iy = dy / d; if (d < .12) ix = iy = 0;
    if (dist(p, lastPos) < .01 && !G.pushing) stuckT += dt; else stuckT = 0; lastPos = { x: p.x, y: p.y };
    if (stuckT > .6) { const a = rng() * 6.28; ix = Math.cos(a); iy = Math.sin(a); if (stuckT > .9) { stuckT = 0; planT = 0; } }
    // torch
    let want = true, aimAt = null; const threat = near.find(n => n.d < 8 && (care ? lightRule(n.c) : true));
    if (care) {
      const hates = near.find(n => n.d < 10 && ['drawnToLight', 'seeksLight', 'drainsTorch', 'engulfs', 'chargesLight'].some(k => n.c.def.traits.includes(k)));
      want = !!threat || (G.battery > 45 && !hates); if (threat && threat.d < 8) aimAt = threat.c; const behind = near.find(n => n.d < 8 && watch(n.c) && !(n.c.fleeT > 0)); if (behind && !(aimAt && threat.d < 3)) aimAt = behind.c;
    } else if (policy === 'torch') aimAt = near[0]?.d < 9 ? near[0].c : null;
    const target = aimAt ? Math.atan2(aimAt.y - p.y, aimAt.x - p.x) : Math.atan2(iy, ix) + (human ? Math.sin(t * 1.9 + sway) * H.sway : 0); // turn like a hand on a mouse, not instantly
    const lamp = care && near.find(n => n.d < 8 && shy(n.c)), off = lamp ? Math.atan2(Math.sin(target - Math.atan2(lamp.c.y - p.y, lamp.c.x - p.x)), Math.cos(target - Math.atan2(lamp.c.y - p.y, lamp.c.x - p.x))) : 9, away = Math.abs(off) < .5 ? target + (off < 0 ? -.5 : .5) - off : target; // look past an Angler, not at it
    const turn = Math.atan2(Math.sin(away - face), Math.cos(away - face)); face += Math.sign(turn) * Math.min(Math.abs(turn), (human ? H.turn : 7) * dt);
    const chased = near.find(n => n.c.go && n.d < 3.2 && !harmless(n.c) && !(lightRule(n.c) && n.c.lit));
    const felt = G.layer === 'under' && near.some(n => n.c.def.traits.includes('feelsMotion')); // a kick calls the whole pack
    const sprint = policy === 'rush' || G.vineN > 0 || care && budBy(p) || (care && !!chased && G.stamina > 5 && !(felt && chased.d > 1.6));
    const coil = care && !solving && near.find(n => n.c.segs && n.d < 2.1 && !(n.c.full > 0)); // a long body in the way: let it go by
    if (coil) { const q = [coil.c, ...coil.c.segs].sort((a, b) => dist(a, p) - dist(b, p))[0], ax = (p.x - q.x) / coil.d, ay = (p.y - q.y) / coil.d; if (coil.d < 1.5) { ix = ax; iy = ay; } else if (ix * ax + iy * ay < -.2) ix = iy = 0; stuckT = 0; }
    const dart = care && G.blobs.filter(b => b.dart && dist(b, p) < 6 && (b.vx * (p.x - b.x) + b.vy * (p.y - b.y)) > 0 && Math.abs(b.vx * (p.y - b.y) - b.vy * (p.x - b.x)) / Math.hypot(b.vx, b.vy) < .7).sort((a, b) => dist(a, p) - dist(b, p))[0]; let dodging = false;
    if (dart && !(solving && G.pushing)) { const v = Math.hypot(dart.vx, dart.vy), side = [[-dart.vy / v, dart.vx / v], [dart.vy / v, -dart.vx / v]].filter(([a, b]) => safeLine(sim, data, p, { x: p.x + a, y: p.y + b })).sort((a, b) => b[0] * ix + b[1] * iy - a[0] * ix - a[1] * iy)[0]; if (side) { [ix, iy] = side; stuckT = 0; dodging = true; } } // needles coming: across their way
    // the free hand
    let act = false, drop = false, aim = face; const foe = near.find(n => !harmless(n.c) && !(n.c.stun > 0) && !n.c.feed), use = data.items[G.held]?.use;
    if (G.near?.def.use === 'sigil' && use !== 'sigil' && puzzleStep()?.item) drop = true;
    if (G.near?.def.use === 'key' && use !== 'key' || !sent && G.near?.ch === load.send && G.held !== load.send) drop = true;
    if (care && (actT -= dt) <= 0) {
      if (!G.held && foe && foe.d < 1.15 && !foe.c.def.heavy && !(foe.c.shoveCd > 0) && G.stamina >= T.shoveCost && !G.tired) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if (G.held === 's' && foe && foe.d < 3.5 && !(lightRule(foe.c) && foe.c.lit)) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if ((G.held === 'm' || G.held === 'f' && sent && !G.airs.some(q => q.tiles.some(k => Math.hypot(k.x + .5 - p.x, k.y + .5 - p.y) < 3))) && foe?.c.go && foe.d < 4) { act = true; aim = Math.atan2(foe.c.y - p.y, foe.c.x - p.x); actT = .5; }
      else if (use === 'heal' && G.hp < T.healthMax && !bleeding) act = true;
      else if (use === 'drink' && G.fear > .5 && foe?.d < 6) act = true;
      else if (use === 'breathe' && G.layer === 'under' && G.o2 < 30) act = true;
    }
    if (!sent && !act && sim.gapTo(cart) < T.grabReach && (loaded() ? !G.held : G.held === load.send)) { if (!sprint) { act = true; aim = Math.atan2(cart.y - p.y, cart.x - p.x); } } if (cart?.path) sent = true;
    const wx = p.x + dx / d * .6, wy = p.y + dy / d * .6; if (data.gates[sim.tile(wx, wy)]?.opens === 'shove') { stuckT = 0; aim = face = Math.atan2(dy, dx); if (G.held) drop = true; else act = !(G.shoveT > 0) && G.stamina >= T.wallShoveCost && !G.tired; } // in the way: break it down
    if (data.gates[sim.tile(wx, wy)]?.tight && !(G.squeeze > 0)) { stuckT = 0; aim = face = Math.atan2(dy, dx); if (G.held) drop = true; else act = true; } // sideways, with nothing in the hand
    if (ghost) for (const P of G.players) if (G.layers[P.layer]) { P.graceT = 9; if (bleeding) P.hp = T.healthMax - 1; const L = G.layers[P.layer]; L.creatures = L.creatures.filter(c => dist(c, P.p) > T.shoveRange); } // cannot be hurt, nor pinned at a winch: proves the map itself can be finished
    const sneak = G.vineN > 0 ? false : care && !sprint && near.some(n => n.d < 7 && !n.c.go && n.c.def.hearMult > 1) || care && G.layer === 'surf' && (glassBy(p.x, p.y, 1) || podBy(p.x, p.y)); // on tiptoe past the ones that listen, over glass and through what repeats every step; but held by a vine, tear loose first
    const mine = { ix, iy, aim, sprint: sprint && !sneak, sneak, torch: want !== G.torchOn, act, drop, hold: false };
    if (!fetched && (forKey ? !G.layers.surf.map.some(r => r.some(c => data.gates[c]?.opens === 'key')) : crateAt() < .5)) { fetched = true; steps.length = 0; }
    const second = !fetched && cleared() && holdPlate(); if (fetched && plate && !walk?.done) { walk = sim.as(1, () => route(sim, data, { danger: (l, x, y) => (dist({ x, y }, plate) < 1.6 ? 9 : 0), goal: (l, x, y) => l === G.players[0].layer && x === Math.floor(p.x) && y === Math.floor(p.y) }))?.path || []; steps.push(...walk); walk.done = true; }
    const at = !errands && (G.L.solve || []).find(q => q.use && dist({ x: q.use[0] + .5, y: q.use[1] + .5 }, p) < .5 && (q.turn ? undone(q) : !(G.wires[q.wire].up && G.wires[q.wire].devs.every(o => o.use !== 'winch' || G.wires[q.wire].open > .98)))), can = at && sim.handAt();
    if (can?.dev) { mine.ix = mine.iy = 0; stuckT = 0; const spare = G.held && !(can.do === 'lock' && data.items[G.held].use === 'key'); mine.drop = !!spare; mine.act = !spare && !G.cranking; mine.hold = true; }
    if (wheel && G.layer === 'surf' && !errands && wheelFor === waterNow() && sim.handAt()?.dev === wheel) { mine.ix = mine.iy = 0; stuckT = 0; mine.act = true; planT = 0; }
    { const q = G.layer === 'surf' && !errands && puzzleStep(), c = q && !q.item && sim.handAt(); if (c?.dev === q && q) { mine.ix = mine.iy = 0; stuckT = 0; const spare = G.held && data.items[G.held].use !== c.takes; mine.drop = !!spare; mine.act = !spare; planT = 0; } }
    if (G.layer === 'under' && G.o2 < 90 && sim.tile(p.x, p.y) === 'o') mine.ix = mine.iy = 0; // breathe
    if (todo && !todo.go) { Object.assign(mine, { ix: 0, iy: 0 }, todo); stuckT = 0; if (data.items[G.held]?.use === 'key') mine.drop = false; }
    if (dodging && G.layer === 'surf') Object.assign(mine, { ix, iy, hold: false, act: false });
    if (errands) sim.step(dt, [mine, through(errandWalk(1))]); else sim.step(dt, second ? [mine, second] : mate ? [mine, tiptoe(G.map[Math.floor(p.y)][Math.floor(p.x)] === 'E' && G.layer === 'surf' ? after(0) : after(1.2))] : mine);
    if (each && G.level === level) each(G);
    if (G.hp < hp) res.hits++; if (G.level === level) { hp = G.hp; minB = Math.min(minB, G.battery); }
  }
  res.won = finished || G.level !== level; res.time = t; res.cause = res.won ? null : res.stuck || (G.state === 'dead' ? G.killer : 'time'); res.minBattery = minB; res.battery = G.battery; if (trace) res.log = log, res.at = [G.layer, G.p.x.toFixed(1), G.p.y.toFixed(1)];
  return res;
}
const bodyGap = (c, q) => { let m = Math.min(Infinity, dist(c, q)); if (c.segs) for (const s of c.segs) m = Math.min(m, dist(s, q)); return m; }; // how far from any part of it
function follow(steps, [a, b], gap) { // what the second player presses to come after the first
  const last = steps.at(-1); if (!last || last.layer !== a.layer || dist(last, a.p) > .15) steps.push({ x: a.p.x, y: a.p.y, layer: a.layer });
  while (steps.length > 1 && (steps[0].layer !== b.layer ? steps[1].layer === b.layer : dist(steps[0], b.p) < .2)) steps.shift();
  if (dist(a.p, b.p) < gap && a.layer === b.layer) return {}; const q = steps[0], d = dist(q, b.p) || 1; return { ix: (q.x - b.p.x) / d, iy: (q.y - b.p.y) / d, sprint: dist(a.p, b.p) > 3 };
}
function safeLine(sim, data, a, b) { // straight walk that also keeps clear of spikes and sharp rock
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
  for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    for (const [ox, oy] of [[-.42, -.42], [.42, -.42], [-.42, .42], [.42, .42]]) { const c = sim.tile(x + ox, y + oy); if (i > 1 && sim.objectAt(x + ox, y + oy) || sim.tileSolid(c) && !(data.gates[c]?.opens === 'key' && data.items[sim.G.held]?.use === 'key') || c === undefined || c === '#' || data.hazards[c] || (sim.G.layer === 'surf' && data.floors[c]?.deep)) return false; } }
  return true;
}
