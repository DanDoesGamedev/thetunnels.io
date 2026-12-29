// Traps built into the Blackstone floor and walls (#143), all data rows with a `trap` of their own:
//   "stand" a spike plate: safe until you stand on it. It clicks, and a moment later the spikes are up.
//   "wrong" sprung by a wrong rune combination, close to the judging stone: spikes at once, or a bolt out of a hidden slot.
// Feel is in tunables `traps`. Nothing here draws.
export function createTraps({ G, T, hazards, gates, hurt, emit, emitNoise, tile }) {
  const rowOf = q => hazards[q.ch] || gates[q.ch], here = (P, q) => P.layer === 'surf' && Math.floor(P.p.x) === q.x && Math.floor(P.p.y) === q.y;
  function step(dt) {
    for (const q of G.traps) {
      const row = rowOf(q);
      if (q.up > 0) { q.up = Math.max(0, q.up - dt); if (!q.up && row.trap === 'stand') q.rest = T.traps.restSecs; continue; }
      if (q.rest > 0) { q.rest -= dt; continue; }
      if (q.arm > 0) { if ((q.arm -= dt) > 0) continue; q.arm = 0; if (row.bolt) fire(q, row); else spring(q, T.traps.upSecs); continue; }
      if (row.trap === 'stand' && G.players.some(P => here(P, q))) { q.arm = T.traps.armSecs; emit('arm', { x: q.x + .5, y: q.y + .5 }); emitNoise(q.x + .5, q.y + .5, T.traps.armNoise); }
    }
  }
  function spring(q, secs) { q.up = secs; emit('spring', { x: q.x + .5, y: q.y + .5 }); emitNoise(q.x + .5, q.y + .5, T.traps.springNoise); }
  function fire(q, row) { // at where you stood when you pressed: step away and it misses
    const x = q.x + .5, y = q.y + .5, d = Math.hypot(q.tx - x, q.ty - y) || 1, ux = (q.tx - x) / d, uy = (q.ty - y) / d, out = .75;
    q.rest = T.traps.restSecs; emit('needles', { x, y });
    G.blobs.push({ x: x + ux * out, y: y + uy * out, vx: ux * T.traps.boltSpeed, vy: uy * T.traps.boltSpeed, left: T.traps.boltRange, dart: 1, ang: Math.atan2(uy, ux), from: { x, y, def: { ...row, id: q.ch, damage: 1 } } });
  }
  function wrong(stone) { // the judging stone was pressed with a rune out of place
    for (const q of G.traps) {
      const row = rowOf(q); if (row.trap !== 'wrong' || Math.hypot(q.x + .5 - stone.x, q.y + .5 - stone.y) > T.traps.reach) continue;
      if (row.bolt) { if (!(q.arm > 0) && !(q.rest > 0)) Object.assign(q, { arm: T.traps.tellSecs, tx: G.p.x, ty: G.p.y }); } else spring(q, T.traps.upSecs);
    }
  }
  const down = (x, y) => { const h = hazards[tile(x, y)]; return !!h?.trap && !G.traps.some(q => q.x === Math.floor(x) && q.y === Math.floor(y) && q.up > 0); }; // spikes still in the floor hurt nobody
  return { step, wrong, down };
}
// Every trap on a map, as text
export const findTraps = (rows, hazards, gates) => rows.flatMap((r, y) => [...r].flatMap((ch, x) => (hazards[ch]?.trap || gates[ch]?.trap ? [{ ch, x, y, arm: 0, up: 0, rest: 0 }] : [])));
