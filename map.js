// The small map in the corner: line art, turned the same way as the view. What it shows is set by the difficulty row
// (data/difficulty.json): `map` is "full", "explored" or "none"; `mapEntities` adds you (circle) and the monsters (x).
// Colours and sizes are in data/tunables.json `minimap`. Reads sim.G and never changes it.
export function createMap(data, sim) {
  const G = sim.G, T = data.T, seen = new Map(); let sheet = null, box = null, sig = '', wait = 0; // seen: level map -> tiles looked at. Kept when you retry a level
  const rules = () => (G.cheat?.map ? { map: 'full', mapEntities: true } : data.currentDifficulty), plan = () => (G.layer === 'under' ? G.L.under : G.L.map), floor = (x, y) => { const c = G.map[y]?.[x]; return c !== undefined && (!sim.tileSolid(c) || !!data.gates[c]); };
  const known = () => { const k = plan(); if (!seen.has(k)) seen.set(k, { n: 0, at: new Uint8Array(G.map.length * G.map[0].length) }); return seen.get(k); };
  function look(dt) { // what the torch or your eyes have reached
    if (rules().map !== 'explored' || (wait -= dt) > 0) return; wait = .15;
    const K = known(), w = G.map[0].length, p = G.p, R = T.minimap.seeTiles, mark = (x, y) => { if (!K.at[y * w + x] && floor(x, y)) { K.at[y * w + x] = 1; K.n++; } };
    for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(G.map.length - 1, p.y + R); y++) for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(w - 1, p.x + R); x++) {
      const cx = x + .5, cy = y + .5, d = Math.hypot(cx - p.x, cy - p.y); if (d < 1.6 || d < R && (d < T.minimap.nearTiles || sim.inBeam(cx, cy)) && sim.hasLOS(p.x, p.y, cx, cy)) mark(x, y);
    }
  }
  const forget = () => seen.clear(), stale = () => { sig = ''; }; // stale: a door opened
  function draw(ctx, W, H, u, view) {
    const mode = rules().map || 'none', M = T.minimap; if (mode === 'none' || G.state === 'win') return null;
    const dpr = devicePixelRatio || 1, tall = W < H, pad = 14 * dpr, h = G.map.length, w = G.map[0].length, sq = view.squash || 0; // squash 0: the flat view, seen from straight above
    const X = (x, y) => (sq ? x - y : x), Y = (x, y) => (sq ? (x + y) * sq : y);
    if (box?.of !== G.map || box.sq !== sq) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (floor(x, y)) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = X(x + a, y + b), r = Y(x + a, y + b); x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, r); y1 = Math.max(y1, r); } box = { of: G.map, sq, x0, x1, y0, y1 }; }
    const { x0, x1, y0, y1 } = box;
    const wide = Math.min((view.touch ? M.widthTouch : M.width) * u, W * .3), high = (view.touch ? M.heightTouch : M.height) * u, in_ = 5 * u, k = Math.min((wide - in_ * 2) / (x1 - x0), (high - in_ * 2) / (y1 - y0)), bw = (x1 - x0) * k + in_ * 2, bh = (y1 - y0) * k + in_ * 2;
    const left = W - pad - bw, top = view.touch || tall ? pad + M.topTouch * u : H - pad - M.foot * u - bh, at = (x, y) => [in_ + (X(x, y) - x0) * k, in_ + (Y(x, y) - y0) * k];
    const K = mode === 'full' ? null : known(), show = (x, y) => floor(x, y) && (!K || K.at[y * w + x]), now = [bw | 0, bh | 0, K?.n, G.gateOpen, G.layer, G.level, mode].join();
    if (now !== sig || sheet?.of !== G.map) { // the drawing itself changes rarely
      sig = now; sheet = document.createElement('canvas'); sheet.of = G.map; sheet.width = Math.ceil(bw); sheet.height = Math.ceil(bh); const c = sheet.getContext('2d'), line = (a, b) => { c.moveTo(...a); c.lineTo(...b); };
      const each = f => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (show(x, y)) f(x, y, G.map[y][x]); }, tile = (x, y) => { c.beginPath(); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) c.lineTo(...at(x + a, y + b)); c.closePath(); };
      c.strokeStyle = M.grid; c.lineWidth = .6 * u; c.beginPath(); each((x, y) => { if (show(x + 1, y)) line(at(x + 1, y), at(x + 1, y + 1)); if (show(x, y + 1)) line(at(x, y + 1), at(x + 1, y + 1)); }); c.stroke();
      c.strokeStyle = M.wall; c.lineWidth = 1.1 * u; c.lineCap = 'round'; c.beginPath(); each((x, y) => { for (const [dx, dy, a, b, e, f] of [[-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1], [0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1]]) if (!floor(x + dx, y + dy)) line(at(x + a, y + b), at(x + e, y + f)); }); c.stroke(); // only real walls: an open edge means there is more to see
      each((x, y, ch) => { if (sim.tileSolid(ch)) { tile(x, y); c.fillStyle = data.gates[ch]?.mirror ? T.iso.crystal : M.door; c.fill(); } else if (ch === 'E' || ch === 'x') { tile(x, y); c.fillStyle = M.exit; c.fill(); } });
      const glow = document.createElement('canvas'); glow.of = G.map; glow.width = sheet.width; glow.height = sheet.height; const g = glow.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 4 * u; g.drawImage(sheet, 0, 0); sheet = glow; // a dark edge round the lines in place of a background
    }
    ctx.save(); ctx.globalAlpha = M.alpha; ctx.drawImage(sheet, left, top); ctx.globalAlpha = 1; ctx.translate(left, top); ctx.lineWidth = 1.6 * u; ctx.lineCap = 'round';
    if (!view.opts.calm) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (G.map[y][x] === 'E' && show(x, y) && G.map[y - 1]?.[x] !== 'E' && G.map[y][x - 1] !== 'E') { const f = view.now * .7 % 1, [a, b] = at(x + .5, y + .5); ctx.strokeStyle = M.exit; ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.arc(a, b, (2 + 6 * f) * u, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1; } // the goal pulses
    if (rules().mapEntities) {
      const r = 2.2 * u; ctx.strokeStyle = M.monster; ctx.beginPath(); for (const c of G.creatures) { const [a, b] = at(c.x, c.y); ctx.moveTo(a - r, b - r); ctx.lineTo(a + r, b + r); ctx.moveTo(a + r, b - r); ctx.lineTo(a - r, b + r); } ctx.stroke();
      const [a, b] = at(G.p.x, G.p.y); ctx.strokeStyle = M.you; ctx.beginPath(); ctx.arc(a, b, 2.7 * u, 0, 6.2832); ctx.stroke();
    }
    for (const P of G.players) if (P.i !== G.i && P.layer === G.layer) { const [a, b] = at(P.p.x, P.p.y); ctx.strokeStyle = M.partner; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.arc(a, b, 2.7 * u, 0, 6.2832); ctx.stroke(); } // on any map there is: you have to be able to find each other
    ctx.restore(); return { left, top, width: bw, height: bh };
  }
  return { look, draw, forget, stale, known: () => known().n };
}
