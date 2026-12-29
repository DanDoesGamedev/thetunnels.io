// All canvas drawing for The Tunnels. Reads the simulation (sim.G) and never changes it.
//   const R = createRenderer(canvas, { T, floors, hazards, props }, sim); R.resize(); R.buildTexture(); R.draw(view)
import { RAYS, rayOf } from './mirror.js';
import { railSides } from './mine.js';
import { createHud, glyph, ringAlpha, drained, sputter } from './hud.js';
import { tameShape } from './content.js';
import { mist } from './iso-water.js';
import { DIRS4 } from './gems.js';
import { rayHue, reflect, twin } from './iso-gems.js';
import { eyesShut, gazes } from './forest.js';
export function createGoop(T) { // what a slimy monster leaves on the floor: only to look at, and soon gone. Both views draw it
  let last = new Map(), list = [];
  return { get list() { return list; }, step(creatures, now) {
    const seen = new Map(); for (const c of creatures) if (c.def.goop) { const p = last.get(c); if (!p || Math.hypot(p.x - c.x, p.y - c.y) > T.goop.gap) { if (p && !(Math.hypot(p.x - c.x, p.y - c.y) > 1)) list.push({ x: c.x + (Math.random() - .5) * .16, y: c.y + (Math.random() - .5) * .16, size: c.def.goop * (.7 + .5 * Math.random()), at: now }); seen.set(c, { x: c.x, y: c.y }); } else seen.set(c, p); }
    last = seen; list = list.filter(q => now >= q.at && now - q.at < T.goop.secs); for (const q of list) { const k = (now - q.at) / T.goop.secs; q.a = 1 - k * k; q.r = q.size * (1 - .3 * k); }
  } };
}
export function createRenderer(canvas, data, sim) {
const { T, floors, hazards, props, items: itemDefs, gates, t: words } = data;
const G = sim.G, mainCtx = canvas.getContext('2d'), fog = document.createElement('canvas'), fctx = fog.getContext('2d');
let ctx = mainCtx, W = 0, H = 0, scale = 1, dpr = 1, now = 0;
function resize() {
  dpr = devicePixelRatio || 1;
  W = canvas.width = fog.width = Math.floor(innerWidth * dpr);
  H = canvas.height = fog.height = Math.floor(innerHeight * dpr);
  scale = Math.min(W, H) / T.viewTiles; // px per tile
}
const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const goop = createGoop(T); let shown = { map: [], faces: [] }, tex = null, marks = null; const TS = 32;
function waterMarks() { // surfacing tiles (x) and air pockets (o) on this layer
  if (!marks) { marks = []; G.map.forEach((r, y) => r.forEach((ch, x) => { if (ch === 'x' || ch === 'o') marks.push({ ch, x: x + .5, y: y + .5 }); })); }
  return marks;
}
function buildTexture() {
  marks = null;
  tex = document.createElement('canvas'); tex.width = G.map[0].length * TS; tex.height = G.map.length * TS;
  shown = reflect(G.map, gates, sim.tileSolid); const t = tex.getContext('2d'), wall = (x, y) => shown.map[y]?.[x] === '#' || shown.map[y]?.[x] === undefined;
  for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[y].length; x++) {
    const px = x * TS, py = y * TS;
    if (wall(x, y)) { t.fillStyle = G.layer === 'under' ? '#0b1820' : '#17151a'; t.fillRect(px, py, TS, TS); continue; }
    const exit = G.map[y][x] === 'E', v = hash(x, y), U = G.layer === 'under';
    t.fillStyle = exit ? '#3a6b44' : `hsl(${G.L.biome?.hue ?? 28} ${10 + v * 8}% ${(22 + v * 7) * (G.L.biome?.shade ?? 1)}%)`; t.fillRect(px, py, TS, TS);
    for (let i = 0; i < 9; i++) { // pebbles, cracks, stains
      const a = hash(x, y, i + 1), b = hash(x, y, i + 20), r = 1 + hash(x, y, i + 40) * 3;
      t.fillStyle = U ? (i % 2 ? 'rgba(150,210,255,.12)' : 'rgba(0,0,0,.25)') : i % 3 === 0 ? 'rgba(0,0,0,.25)' : i % 3 === 1 ? 'rgba(160,140,110,.28)' : 'rgba(70,55,40,.4)';
      t.beginPath(); t.ellipse(px + a * TS, py + b * TS, r * 1.4, r, a * 6, 0, 7); t.fill();
    }
    if (exit) for (let i = 0; i < 4; i++) { t.fillStyle = `hsl(136 ${26 + i * 4}% ${24 + i * 9}%)`; t.fillRect(px + 3 + i * 3, py + 3 + i * 7, TS - 6 - i * 6, 6); } // steps up towards the light
    if (!U && wall(x, y - 1)) { const sh = t.createLinearGradient(0, py, 0, py + TS * .7); sh.addColorStop(0, 'rgba(0,0,0,.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); t.fillStyle = sh; t.fillRect(px, py, TS, TS * .7); } // rock overhead throws a shadow
    const hz = hazards[G.map[y][x]];
    const pl = data.floors[G.map[y][x]]; if (pl?.plant) { for (let i = 0; i < 6; i++) { t.fillStyle = i % 2 ? pl.color : '#2f5a22'; t.beginPath(); t.ellipse(px + TS / 2 + Math.cos(i * 1.05) * 8, py + TS / 2 + Math.sin(i * 1.05) * 8, 8, 5, i * 1.05, 0, 7); t.fill(); } t.fillStyle = pl.color; t.beginPath(); t.arc(px + TS / 2, py + TS / 2, 6, 0, 7); t.fill(); }
    if (hz?.kind === 'pit') { t.fillStyle = '#4a3520'; t.fillRect(px, py, TS, TS); t.fillStyle = '#020202'; const o = ([a, b]) => (hazards[G.map[y + b]?.[x + a]]?.kind === 'pit' ? 0 : 4), l = o([-1, 0]), u = o([0, -1]); t.fillRect(px + l, py + u, TS - l - o([1, 0]), TS - u - o([0, 1])); }
    if (gates[G.map[y][x]]?.reflects) { const g = t.createLinearGradient(px, py, px + TS, py + TS); for (const [k, a] of [[0, .05], [.45, .2], [.55, .2], [1, .05]]) g.addColorStop(k, `rgba(160,176,255,${a})`); t.fillStyle = g; t.fillRect(px, py, TS, TS); }
    if (hz?.look === 'crystal') { t.fillStyle = hz.color; for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (!sim.tileSolid(G.map[y + b]?.[x + a])) for (let i = 0; i < 4; i++) { const u = (i + .5) / 4 * TS - TS / 2, mx = px + TS / 2 + a * TS * .4 + b * u, my = py + TS / 2 + b * TS * .4 + a * u; t.beginPath(); t.moveTo(mx + b * 4, my + a * 4); t.lineTo(mx - b * 4, my - a * 4); t.lineTo(mx + a * TS * .5, my + b * TS * .5); t.fill(); } }
    if (hz?.trap) { t.fillStyle = hz.color; t.fillRect(px + 2, py + 2, TS - 4, TS - 4); t.fillStyle = '#111'; for (let i = 0; i < 9; i++) t.fillRect(px + 6 + (i % 3) * 9, py + 6 + Math.floor(i / 3) * 9, 3, 3); }
    else if (hz?.kind === 'floor') { t.fillStyle = hz.color; for (let i = 0; i < 5; i++) { const sx2 = px + 4 + (i % 3) * 10 + (i > 2 ? 5 : 0), sy2 = py + 8 + (i > 2 ? 14 : 0); t.beginPath(); t.moveTo(sx2 - 4, sy2 + 8); t.lineTo(sx2, sy2 - 5); t.lineTo(sx2 + 4, sy2 + 8); t.fill(); } }
    if (U && 'xo'.includes(G.map[y][x])) { // way up: shaft of daylight; air pocket: ring of bubbles
      const up = G.map[y][x] === 'x', g = t.createRadialGradient(px + TS / 2, py + TS / 2, 2, px + TS / 2, py + TS / 2, TS * .6);
      g.addColorStop(0, up ? 'rgba(225,245,255,.95)' : 'rgba(120,210,255,.6)'); g.addColorStop(1, 'rgba(120,210,255,0)'); t.fillStyle = g; t.fillRect(px - 8, py - 8, TS + 16, TS + 16);
    }
    const gt = gates[G.map[y][x]];
    if (gt?.look === 'trunk') { for (const [r, c] of [[.44, '#3a2a18'], [.38, '#a5854f'], [.26, '#7a5c38'], [.2, '#a5854f'], [.08, '#7a5c38']]) { t.fillStyle = c; t.beginPath(); t.arc(px + TS / 2, py + TS / 2, TS * r, 0, 7); t.fill(); } }
    else if (gt?.opens === 'shove') { t.fillStyle = '#2a2521'; t.fillRect(px, py, TS, TS); for (let i = 0; i < 9; i++) { t.fillStyle = i % 2 ? gt.color : '#7d7166'; t.beginPath(); t.ellipse(px + (i % 3 + .5) * TS / 3, py + (Math.floor(i / 3) + .5) * TS / 3, TS * .18, TS * .15, hash(x, y, i) * 3, 0, 7); t.fill(); } }
    if (gt?.opens === 'blast') { t.fillStyle = gt.color; t.fillRect(px, py, TS, TS); t.strokeStyle = '#0d0b0a'; t.lineWidth = 3; t.beginPath(); t.moveTo(px + 14, py); t.lineTo(px + 19, py + 9); t.lineTo(px + 11, py + 18); t.lineTo(px + 18, py + TS); t.moveTo(px + 11, py + 18); t.lineTo(px + 2, py + 24); t.stroke(); }
    if (gt?.look === 'warden') { t.fillStyle = '#3a342c'; t.beginPath(); t.ellipse(px + TS / 2, py + TS / 2, TS * .44, TS * .32, .5, 0, 7); t.fill(); t.fillStyle = gt.color; t.beginPath(); t.arc(px + TS * .72, py + TS * .68, TS * .14, 0, 7); t.fill(); t.strokeStyle = gt.color; t.lineWidth = 2; for (let i = 0; i < 3; i++) { t.beginPath(); t.moveTo(px + TS * (.28 + .12 * i), py + TS * .3); t.lineTo(px + TS * (.34 + .12 * i), py + TS * .55); t.stroke(); } }
    if (gt?.look === 'tree') { t.fillStyle = '#2c2116'; for (let i = 0; i < 7; i++) { t.beginPath(); t.ellipse(px + TS / 2 + Math.cos(i * .9) * TS * .3, py + TS / 2 + Math.sin(i * .9) * TS * .3, TS * .2, TS * .13, i * .9, 0, 7); t.fill(); } for (const [r, c] of [[.42, '#4a3a26'], [.32, '#6b5537'], [.2, '#4a3a26'], [.09, '#6b5537']]) { t.fillStyle = c; t.beginPath(); t.arc(px + TS / 2, py + TS / 2, TS * r, 0, 7); t.fill(); } }
    if (gt?.look === 'lattice') { t.strokeStyle = gt.color; t.lineWidth = 3; for (let i = -1; i < 3; i++) { t.beginPath(); t.moveTo(px + i * 12, py); t.lineTo(px + i * 12 + 20, py + TS); t.moveTo(px + i * 12 + 20, py); t.lineTo(px + i * 12, py + TS); t.stroke(); } }
    else if (gt?.window) { t.fillStyle = gt.color; t.fillRect(px, py, TS, TS); t.fillStyle = '#14110f'; for (const [a, b] of [[5, 5], [18, 5], [5, 18], [18, 18]]) t.fillRect(px + a, py + b, 9, 9); }
    if (gt?.tight) { t.fillStyle = gt.color; t.fillRect(px, py, TS, TS); t.fillStyle = '#0d0b0a'; const side = sim.tileSolid(G.map[y][x - 1]) && !gates[G.map[y][x - 1]]?.tight; side ? t.fillRect(px + 12, py, 8, TS) : t.fillRect(px, py + 12, TS, 8); }
    if (gt?.mirror) { const q = G.crystals.find(q => q.x === x + .5 && q.y === y + .5), pts = [[0, 0], [1, 0], [1, 1], [0, 1]].filter(([a, b]) => !q?.cut || (a - .5) * q.cut[0] + (b - .5) * q.cut[1] < .9); const shape = () => { t.beginPath(); for (const [a, b] of pts) t.lineTo(px + a * TS, py + b * TS); t.closePath(); }; shape(); t.fillStyle = gt.color; t.fill(); t.strokeStyle = '#e6dcff'; t.lineWidth = 2; t.stroke(); t.save(); shape(); t.clip(); t.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 3; i++) { t.beginPath(); t.moveTo(px + i * 12, py); t.lineTo(px + i * 12 + 6, py); t.lineTo(px + i * 12 - 10, py + TS); t.lineTo(px + i * 12 - 14, py + TS); t.fill(); } t.restore(); }
    if (gt?.opens === 'key') { t.fillStyle = gt.color; t.fillRect(px, py, TS, TS); t.fillStyle = '#3c2814'; for (let i = 0; i < 4; i++) t.fillRect(px + i * 8 + 6, py, 2, TS); t.fillStyle = '#8d8f96'; t.fillRect(px, py + 5, TS, 4); t.fillRect(px, py + 23, TS, 4); t.fillStyle = '#d6a748'; t.beginPath(); t.arc(px + 16, py + 16, 4, 0, 7); t.fill(); }
    else if (gt?.opens === 'plate') { t.fillStyle = 'rgba(0,0,0,.45)'; t.fillRect(px, py, TS, TS); t.fillStyle = gt.color; for (let i = 0; i < 4; i++) G.gateOpen ? t.fillRect(px + i * 8 + 2, py + 13, 5, 5) : t.fillRect(px + i * 8 + 2, py, 4, TS); if (!G.gateOpen) { t.fillStyle = '#525a64'; t.fillRect(px, py + 14, TS, 4); } }
    else if (gt?.opens === 'wire' || gt?.state) { t.fillStyle = 'rgba(0,0,0,.45)'; t.fillRect(px, py, TS, TS); t.fillStyle = gt.color; for (let i = 0; i < 3; i++) gt.state ? t.fillRect(px + i * 11 + 3, py + 13, 6, 6) : t.fillRect(px + i * 11 + 2, py, 6, TS); }
    else if (gt?.plate) { t.fillStyle = '#3b3626'; t.fillRect(px + 2, py + 2, TS - 4, TS - 4); t.fillStyle = G.gateOpen ? '#5d8a5c' : gt.color; t.fillRect(px + 5, py + 5, TS - 10, TS - 10); t.strokeStyle = 'rgba(0,0,0,.4)'; t.strokeRect(px + 9, py + 9, TS - 18, TS - 18); }
    const fl = floors[G.map[y][x]];
    if (fl?.echoes) { const long = G.halls.find(h => x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h)?.long; t.fillStyle = fl.color; long ? t.fillRect(px, py + 15, TS, 2) : t.fillRect(px + 15, py, 2, TS); }
    else if (fl?.spans) { t.fillStyle = '#0b1c28'; t.fillRect(px, py, TS, TS); const br = G.bridges.find(b => b.tiles.some(q => q.x === x && q.y === y)); t.fillStyle = fl.color; for (let i = 0; i < 4; i++) if (hash(x, y, i + 80) > (br?.worn ? .3 : .07)) br?.along === 'y' ? t.fillRect(px, py + i * TS / 4 + 1, TS, TS / 4 - 2) : t.fillRect(px + i * TS / 4 + 1, py, TS / 4 - 2, TS); }
    else if (fl?.rail) { const on = railSides(G.map, x, y, G.map[y][x]), mx = px + TS / 2, my = py + TS / 2; for (const [a, b] of on.length ? on : [[1, 0]]) { t.fillStyle = '#4a3520'; for (const k of [4, 12]) t.fillRect(mx + a * k - (a ? 2 : 11), my + b * k - (b ? 2 : 11), a ? 4 : 22, b ? 4 : 22); t.fillStyle = '#8d857a'; for (const q of [-8, 6]) t.fillRect(a ? Math.min(mx, mx + a * TS / 2) : mx + q, b ? Math.min(my, my + b * TS / 2) : my + q, a ? TS / 2 : 2, b ? TS / 2 : 2); } }
    else if (fl?.soft) { t.fillStyle = 'rgba(70,104,42,.85)'; t.fillRect(px, py, TS, TS); for (let i = 0; i < 14; i++) { t.fillStyle = i % 3 ? fl.color : '#7da24c'; t.beginPath(); t.arc(px + hash(x, y, i + 150) * TS, py + hash(x, y, i + 170) * TS, 3 + 4 * hash(x, y, i + 190), 0, 7); t.fill(); } }
    else if (fl?.shards) { t.fillStyle = 'rgba(40,34,70,.7)'; t.fillRect(px, py, TS, TS); for (let i = 0; i < 16; i++) { const a = hash(x, y, i + 90) * TS, b = hash(x, y, i + 110) * TS, r = 2 + 3 * hash(x, y, i + 130); t.fillStyle = i % 3 ? fl.color : '#e6dcff'; t.beginPath(); t.moveTo(px + a - r, py + b); t.lineTo(px + a + r * .4, py + b - r); t.lineTo(px + a + r, py + b + r * .6); t.fill(); } }
    else if (fl) { t.fillStyle = fl.color + 'cc'; t.beginPath(); t.ellipse(px + TS / 2, py + TS / 2, TS * .46, TS * .4, hash(x, y, 70) * 3, 0, 7); t.fill();
      t.strokeStyle = 'rgba(255,255,255,.15)'; t.beginPath(); t.ellipse(px + TS / 2, py + TS / 2, TS * .3, TS * .22, 0, 0, 7); t.stroke(); }
    t.strokeStyle = 'rgba(0,0,0,.3)'; t.lineWidth = 1; t.beginPath();
    const cx = px + hash(x, y, 60) * TS, cy = py + hash(x, y, 61) * TS; t.moveTo(cx, cy); t.lineTo(cx + (hash(x, y, 62) - .5) * 18, cy + (hash(x, y, 63) - .5) * 18); t.stroke();
  }
  // rock edges: lumpy blobs bleeding from wall tiles into neighbouring floor
  for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[y].length; x++) {
    if (!wall(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (wall(x + dx, y + dy)) continue;
      for (let i = 0; i < 6; i++) {
        const along = hash(x, y, i + dx * 7 + dy * 13) , r = 4 + hash(x, y, i + 90 + dx) * 8;
        const px = (x + .5 + dx * .5) * TS + (dy ? (along - .5) * TS : 0) - dx * r * .3, py = (y + .5 + dy * .5) * TS + (dx ? (along - .5) * TS : 0) - dy * r * .3;
        t.fillStyle = i % 2 ? '#2b2830' : '#38343d'; t.beginPath(); t.arc(px, py, r, 0, 7); t.fill();
      }
    }
  }
  for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[y].length; x++) { // sharp rock: red-edged shards on open sides
    if (hazards[G.map[y][x]]?.kind !== 'wall') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (wall(x + dx, y + dy)) continue;
      for (let i = 0; i < 5; i++) {
        const al = (i + .5) / 5, bx = (x + .5 + dx * .5) * TS + (dy ? (al - .5) * TS : 0), by = (y + .5 + dy * .5) * TS + (dx ? (al - .5) * TS : 0);
        t.fillStyle = i % 2 ? '#c9c9d2' : '#a33'; t.beginPath(); t.moveTo(bx - dy * 4, by - dx * 4); t.lineTo(bx + dx * 9, by + dy * 9); t.lineTo(bx + dy * 4, by + dx * 4); t.fill();
      }
    }
  }
  for (let y = 0; y < G.map.length; y++) for (let x = 0; x < G.map[y].length; x++) if (wall(x, y)) { // rock grain
    for (let i = 0; i < 4; i++) { t.fillStyle = 'rgba(255,255,255,.04)'; t.fillRect(x * TS + hash(x, y, i) * TS, y * TS + hash(x, y, i + 9) * TS, 6, 2); }
  }
}
const capped = s => { ctx.fillStyle = '#e0653a'; for (const [x, y, r] of [[-.12, .06, .09], [.04, -.08, .07], [-.22, -.05, .06]]) { ctx.beginPath(); ctx.arc(s * x, s * y, s * r, 0, 7); ctx.fill(); } }; // mushrooms on its back
const SHAPES = {
  weeper(c, s) { // tall hunched figure, drooping arms, G.face in hands
    ctx.beginPath(); ctx.ellipse(0, 0, s * .2, s * .32, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -s * .3, s * .12, 0, 7); ctx.fill();
    ctx.lineWidth = s * .06; ctx.strokeStyle = c.def.color; ctx.beginPath();
    ctx.moveTo(-s * .18, -s * .15); ctx.quadraticCurveTo(-s * .38, s * .1, -s * .3, s * .38);
    ctx.moveTo(s * .18, -s * .15); ctx.quadraticCurveTo(s * .38, s * .1, s * .3, s * .38); ctx.stroke();
  },
  hound(c, s) { // long low body, snout toward heading, four legs
    ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .36, s * .16, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * .3, -s * .1); ctx.lineTo(s * .55, 0); ctx.lineTo(s * .3, s * .1); ctx.fill();
    for (const [lx, ly] of [[.2, -.2], [.2, .2], [-.2, -.2], [-.2, .2]]) { ctx.beginPath(); ctx.arc(s * lx, s * ly, s * .06, 0, 7); ctx.fill(); }
  },
  moth(c, s) { // two flapping wings
    const f = Math.sin(now * 30) * .5 + .5, w = s * (.14 + .22 * f);
    ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .1, s * .06, 0, 0, 7); ctx.fill();
    ctx.globalAlpha *= .7; ctx.beginPath(); ctx.ellipse(-s * .02, -w * .8, s * .2, w, -.4, 0, 7); ctx.ellipse(-s * .02, w * .8, s * .2, w, .4, 0, 7); ctx.fill();
  },
  shade(c, s) { // ragged cloud with trailing tendrils
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.283, r = s * (.26 + .1 * Math.sin(a * 5 + now * 3) + .04 * Math.sin(now * 9 + i)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .04;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, s * .15); ctx.quadraticCurveTo(Math.sin(now * 2 + i) * s * .2, s * .4, (i - 1.5) * s * .15, s * .55); ctx.stroke(); }
  }
};
Object.assign(SHAPES, {
  wick(c, s) { const pr = 1 + Math.sin(now * 5) * .15; ctx.shadowColor = c.def.color; ctx.shadowBlur = s * .3;
    ctx.beginPath(); ctx.arc(0, 0, s * .12 * pr, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .03;
    ctx.beginPath(); ctx.arc(0, 0, s * .26 * pr, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, s * .12); ctx.quadraticCurveTo(s * .08 * Math.sin(now * 4), s * .3, 0, s * .42); ctx.stroke(); },
  warden(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(-s * .08, 0, s * .4, s * .34, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1a1614'; ctx.beginPath(); ctx.ellipse(-s * .1, 0, s * .32, s * .25, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .3, k * s * .06); ctx.quadraticCurveTo(s * .3, k * s * .34, s * .55, k * s * .28); ctx.stroke(); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(s * (-.28 + i * .13), k * s * .04); ctx.lineTo(s * (-.32 + i * .13), k * s * .22); ctx.stroke(); } } ctx.fillStyle = c.def.color; ctx.beginPath(); ctx.ellipse(s * .32, 0, s * .16, s * .09, 0, 0, 7); ctx.fill(); },
  hoarder(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.arc(s * .16, 0, s * .09, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .04; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .1, k * s * .08); ctx.lineTo(s * .36, k * s * .12); ctx.stroke(); } ctx.fillStyle = '#5b4a30'; ctx.beginPath(); ctx.arc(-s * .1, 0, s * .23, 0, 7); ctx.fill(); if (c.carry) { ctx.fillStyle = '#f5e9c0'; ctx.beginPath(); ctx.arc(s * .38, 0, s * .06, 0, 7); ctx.fill(); } },
  likeness(c, s) { ctx.fillStyle = '#5b5f4c'; ctx.beginPath(); ctx.arc(0, 0, s * .22, 0, 7); ctx.fill(); ctx.fillStyle = c.def.color; ctx.beginPath(); ctx.arc(0, 0, s * .11, 0, 7); ctx.fill(); }, // the coat and the head of a survivor, and nothing on it
  crystalline(c, s) { ctx.rotate(c.ang); ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, r = s * (i % 2 ? .27 : .2); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.moveTo(-s * .1, -s * .12); ctx.lineTo(s * .12, -s * .02); ctx.lineTo(-s * .04, s * .1); ctx.fill(); }, // a figure with edges
  sapphire(c, s) { SHAPES.crystalline(c, s * 1.15); },
  stonesiren(c, s) { ctx.beginPath(); ctx.arc(0, 0, s * .27, 0, 7); ctx.fill(); ctx.fillStyle = '#55614a'; ctx.beginPath(); ctx.arc(0, 0, s * .14, 0, 7); ctx.fill(); const shut = eyesShut(c); (c.gaze || [0, 1, 2, 3, 4].map(i => i * 1.257)).forEach((a, i) => { const w = a + .25 * Math.sin(now * 3 + i), x = Math.cos(a) * s * .44, y = Math.sin(a) * s * .44; ctx.strokeStyle = '#6f8f4c'; ctx.lineWidth = s * .07; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(w) * s * .25, Math.sin(w) * s * .25, x, y); ctx.stroke(); ctx.fillStyle = shut ? '#46513a' : '#9dff9a'; ctx.beginPath(); ctx.arc(x, y, s * .055, 0, 7); ctx.fill(); }); }, // no head, five snakes
  hivemind(c, s) { ctx.rotate(c.ang); ctx.fillStyle = '#8d8d92'; ctx.beginPath(); ctx.ellipse(-s * .05, 0, s * .16, s * .26, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#8d8d92'; ctx.lineWidth = s * .05; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, k * s * .22); ctx.quadraticCurveTo(s * .2, k * s * .48, s * .44, k * s * .3); ctx.stroke(); } const p = 1 + .06 * Math.sin(now * 2.2); ctx.fillStyle = c.def.color; for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * .04, k * s * .1, s * .2 * p, s * .13 * p, 0, 0, 7); ctx.fill(); } ctx.strokeStyle = '#8f4a5c'; ctx.lineWidth = s * .02; for (let i = -2; i < 3; i++) { ctx.beginPath(); ctx.moveTo(s * (.04 + i * .06), -s * .2); ctx.quadraticCurveTo(s * (.08 + i * .06), 0, s * (.04 + i * .06), s * .2); ctx.stroke(); } },
  shedder(c, s) { ctx.rotate(c.ang); ctx.fillStyle = '#5a5568'; ctx.beginPath(); ctx.ellipse(0, 0, s * .4, s * .28, 0, 0, 7); ctx.ellipse(s * .42, 0, s * .16, s * .12, 0, 0, 7); ctx.fill(); ctx.fillStyle = c.def.color; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = s * .055 * Math.sqrt(i), x = Math.cos(a) * r * 1.4 - s * .04, y = Math.sin(a) * r; ctx.beginPath(); ctx.moveTo(x - s * .12, y - s * .02); ctx.lineTo(x + s * .05, y - s * .05); ctx.lineTo(x + s * .05, y + s * .05); ctx.fill(); } },
  clicker(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .26, s * .2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .04;
    for (const k of [-1, 0, 1]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .08 * k, sd * s * .15); ctx.lineTo(s * (.12 * k + .05), sd * s * (.32 + .04 * Math.sin(now * 12 + k))); ctx.stroke(); }
    ctx.lineWidth = s * .06; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .2, k * s * .1); ctx.quadraticCurveTo(s * .4, k * s * .3, s * .54, k * s * .04); ctx.stroke(); } }, // two pincers, curving in
  fungalClicker(c, s) { SHAPES.clicker(c, s); capped(s); }, fungalScout(c, s) { SHAPES.scout(c, s); capped(s); },
  sondehound(c, s) { ctx.save(); SHAPES.hound(c, s); ctx.restore(); ctx.fillStyle = '#f07a2a'; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; ctx.beginPath(); ctx.ellipse(Math.cos(c.ang) * s * .22 + Math.cos(a) * s * .14, Math.sin(c.ang) * s * .22 + Math.sin(a) * s * .14, s * .09, s * .045, a, 0, 7); ctx.fill(); } }, // a ruff of petals
  scout(c, s) { ctx.rotate(c.ang); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .035; // an ant: three beads, six legs, two feelers
    for (const k of [-1, 0, 1]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * .16 * k, sd * s * .2); ctx.lineTo(s * (.28 * k + .03 * Math.sin(now * 6 + k)), sd * s * .36); ctx.stroke(); }
    for (const [x, a, b] of [[-.26, .2, .15], [0, .11, .08], [.2, .12, .11]]) { ctx.beginPath(); ctx.ellipse(s * x, 0, s * a, s * b, 0, 0, 7); ctx.fill(); }
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .28, k * s * .05); ctx.lineTo(s * .4, k * s * .18); ctx.lineTo(s * .6, k * s * (.16 + .04 * Math.sin(now * 5 + k))); ctx.moveTo(s * .3, k * s * .06); ctx.lineTo(s * .4, k * s * .02); ctx.stroke(); } },
  gloom(c, s) { ctx.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * 6.283, r = s * (.3 + .08 * Math.sin(a * 3 + now * 2) + .05 * Math.sin(a * 7 - now * 3)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.fill(); ctx.strokeStyle = '#8a77b5'; ctx.lineWidth = s * .02; ctx.stroke(); ctx.rotate(c.ang); ctx.lineCap = 'round'; ctx.lineWidth = s * .05; // it faces the room: arms along the rock behind it, two reaching out
    for (const sd of [-1, 1]) { for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-s * .12, sd * s * .1); ctx.quadraticCurveTo(-s * (.2 + .05 * i), sd * s * .3, -s * (.3 + .03 * Math.sin(now * 2 + i)), sd * s * (.66 - .15 * i)); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(s * .15, sd * s * .12); ctx.quadraticCurveTo(s * .4, sd * s * .3, s * .62, sd * s * (.14 + .06 * Math.sin(now * 2 + sd))); ctx.stroke(); }
    ctx.fillStyle = '#f0f0ff'; ctx.beginPath(); ctx.ellipse(s * .08, 0, s * .05, s * .09, 0, 0, 7); ctx.fill(); },
  serpent(c, s) { const pts = [{ x: c.x, y: c.y }, ...c.segs], sc = s, tile = s / c.def.size; ctx.setTransform(1, 0, 0, 1, 0, 0);
    // draw in screen space: translate back using the offsets stored by drawCreature
    const ox = c._sx - c.x * tile, oy = c._sy - c.y * tile;
    pts.forEach((q, i) => { const r = sc * .17 * (1.04 - .4 * (i / (pts.length - 1)) ** 2); ctx.fillStyle = i % 2 ? c.def.color : '#7aa85c'; ctx.beginPath(); ctx.arc(ox + q.x * tile, oy + q.y * tile, r, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#e8d34a'; const h = pts[0]; ctx.beginPath(); ctx.arc(ox + h.x * tile + Math.cos(c.ang) * sc * .08, oy + h.y * tile + Math.sin(c.ang) * sc * .08, sc * .04, 0, 7); ctx.fill(); },
  dread(c, s) { ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05; ctx.lineCap = 'round'; const sw = Math.sin(now * 3) * s * .05;
    ctx.beginPath(); ctx.moveTo(0, -s * .38); ctx.lineTo(0, s * .12); ctx.moveTo(0, -s * .22); ctx.quadraticCurveTo(-s * .3, -s * .02 + sw, -s * .38, s * .3); ctx.moveTo(0, -s * .22); ctx.quadraticCurveTo(s * .3, -s * .02 - sw, s * .38, s * .3);
    ctx.moveTo(0, s * .12); ctx.lineTo(-s * .12, s * .4); ctx.moveTo(0, s * .12); ctx.lineTo(s * .12, s * .4); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, -s * .44, s * .07, s * .11, 0, 0, 7); ctx.fill(); },
  hollow(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .13, s * .27, 0, 0, 7); ctx.fill(); if (c.folded > 0) return; ctx.strokeStyle = c.def.color; ctx.lineCap = 'round'; ctx.lineWidth = s * .06; // from above: shoulders, no head, both arms held out in front
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, k * s * .22); ctx.lineTo(s * .5, k * s * (.15 + .02 * Math.sin(now * 2 + k))); ctx.stroke(); }
    ctx.fillStyle = '#1a0d0c'; ctx.beginPath(); ctx.arc(0, 0, s * .07, 0, 7); ctx.fill(); },
  panther(c, s) { const one = (x, y, k) => { ctx.save(); ctx.translate(x, y); ctx.rotate(c.ang); ctx.globalAlpha *= k; ctx.beginPath(); ctx.ellipse(0, 0, s * .34, s * .11, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * .32, 0, s * .1, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .035;
      ctx.beginPath(); ctx.moveTo(-s * .3, 0); ctx.quadraticCurveTo(-s * .5, s * .12 * Math.sin(now * 3), -s * .62, 0); for (const k2 of [-1, 1]) { ctx.moveTo(s * .1, k2 * s * .08); ctx.quadraticCurveTo(s * .1, k2 * s * .42, s * .4, k2 * s * (.34 + .05 * Math.sin(now * 4 + k2))); } ctx.stroke(); ctx.restore(); };
    one(0, 0, 1); if (c.veil > 0) for (const g of c.ghosts) if (!data.floors[sim.tile(g.x, g.y)]?.deep) one((g.x - c.x) * s, (g.y - c.y) * s, c.veil * g.dim); },
  angler(c, s) { for (const b of c.beams || []) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r * s); g.addColorStop(0, '#ffdc8a66'); g.addColorStop(1, '#ffdc8a00'); const f = ctx.fillStyle; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, b.r * s, b.ang - b.half, b.ang + b.half); ctx.closePath(); ctx.fill(); ctx.fillStyle = f; }
    ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .36, s * .32, 0, 0, 7); ctx.fill(); for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * .1, k * s * .4, s * .16, s * .08, k * .5, 0, 7); ctx.fill(); } ctx.fillStyle = '#5a1418'; ctx.beginPath(); ctx.ellipse(s * .22, 0, s * .1, s * .24, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff0b8'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .36, k * s * .28, s * .06, 0, 7); ctx.fill(); } },
  ceiling(c, s) { const w = c.wind || 0; ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3 * Math.sin(now * 2), r = s * (.2 + .14 * w); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * .09, 0, 7); ctx.fill(); if (w) { ctx.strokeStyle = '#ff5a46'; ctx.beginPath(); ctx.arc(0, 0, s * (.75 - .5 * w), 0, 7); ctx.stroke(); } },
  bear(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.arc(-s * .06, 0, s * .32, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * .18, 0, s * .2, 0, 7); ctx.fill(); for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .1, k * s * .2, s * .08, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * (c.sit === false ? .38 : .2), k * s * .28, s * .16, s * .07, 0, 0, 7); ctx.fill(); } if (c.sit === false) { ctx.fillStyle = '#5a1418'; ctx.beginPath(); ctx.arc(s * .28, 0, s * .1, 0, 7); ctx.fill(); } },
  minotaur(c, s) { for (const b of c.beams || []) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r * s); g.addColorStop(0, '#ffc46a66'); g.addColorStop(1, '#ffc46a00'); const f = ctx.fillStyle; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, b.r * s, b.ang - b.half, b.ang + b.half); ctx.closePath(); ctx.fill(); ctx.fillStyle = f; }
    ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .34, s * .46, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = s * .07; const h = .3 + .15 * (c.rear || 0); for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .22, k * s * .12); ctx.quadraticCurveTo(s * h, k * s * .5, s * (h + .22), k * s * .36); ctx.stroke(); } const f = ctx.fillStyle; ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(s * h, 0, s * .12, 0, 7); ctx.fill(); ctx.fillStyle = f; },
  jabberwocky(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(-s * .1, 0, s * .32, s * .2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineCap = 'round'; ctx.lineWidth = s * .12; const n = .55 - .25 * (c.rear || 0); ctx.beginPath(); ctx.moveTo(s * .1, 0); ctx.quadraticCurveTo(s * .35, s * .12 * Math.sin(now * 3), s * n, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(s * n, 0, s * .12, 0, 7); ctx.fill(); ctx.lineWidth = s * .08; ctx.beginPath(); ctx.moveTo(-s * .35, 0); ctx.quadraticCurveTo(-s * .55, -s * .14 * Math.sin(now * 2), -s * .75, 0); ctx.stroke(); ctx.save(); ctx.globalAlpha *= .45; for (const k of [-1, 1]) for (const a of [.9, 1.8]) { ctx.beginPath(); ctx.ellipse(Math.cos(a) * s * .3 - s * .1, k * Math.sin(a) * s * .42, s * .4, s * .1, k * a, 0, 7); ctx.fill(); } ctx.restore(); ctx.fillStyle = '#ffd24a'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(s * (n + .05), k * s * .06, s * .035, 0, 7); ctx.fill(); } },
  razorback(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(-s * .04, 0, s * .32, s * .24, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * .3, 0, s * .15, s * .11, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = s * .03; const w = c.rear || 0; ctx.beginPath(); for (let i = 0; i < 15; i++) { const a = Math.PI + (i - 7) * (.2 + .1 * w), x = s * (.12 - .03 * (i % 4)); ctx.moveTo(x + Math.cos(a) * s * .12, Math.sin(a) * s * .16); ctx.lineTo(x + Math.cos(a) * s * (.44 + .14 * w), Math.sin(a) * s * (.38 + .2 * w)); } ctx.stroke(); }, // no face, all needles
  flenser(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(-s * .05, 0, s * .34, s * .27, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * .28, 0, s * .15, 0, 7); ctx.fill(); ctx.strokeStyle = '#e0d2ae'; ctx.lineWidth = s * .035; const w = (c.rear || 0) * .5; // skinned, with hooks too long for its paws
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(s * .16, k * s * (.26 + .05 * i + w * .3)); ctx.quadraticCurveTo(s * (.5 - w * .3), k * s * (.34 + .05 * i + w * .3), s * (.56 - w * .4), k * s * (.18 + .07 * i + w * .5)); ctx.stroke(); } },
  bat(c, s) { ctx.rotate(c.ang); const f = Math.sin(now * 17) * .1; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .12, 0); ctx.lineTo(s * .2, k * s * (.42 + f)); ctx.lineTo(0, k * s * (.62 + f)); ctx.lineTo(-s * .06, k * s * .36); ctx.lineTo(-s * .18, k * s * .3); ctx.lineTo(-s * .12, 0); ctx.fill(); } ctx.beginPath(); ctx.ellipse(s * .08, 0, s * .2, s * .11, 0, 0, 7); ctx.fill(); },
  lacewing(c, s) { ctx.rotate(c.ang); const f = Math.sin(now * 40) * .08; ctx.save(); ctx.globalAlpha *= .4; for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-s * .22, k * s * .22, s * .36, s * .12, k * (-.5 + f), 0, 7); ctx.fill(); } ctx.restore(); ctx.beginPath(); ctx.ellipse(-s * .05, 0, s * .32, s * .13, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05;
    ctx.beginPath(); ctx.moveTo(s * .24, 0); ctx.lineTo(s * .52, 0); ctx.stroke(); const w = c.rear || 0; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .16, k * s * .1); ctx.lineTo(s * (.3 - .2 * w), k * s * .36); ctx.quadraticCurveTo(s * (.55 - .2 * w), k * s * .36, s * (.52 - .1 * w), k * s * .1); ctx.stroke(); } }, // horn and scythes
  crab(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .22, s * .28, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .035;
    for (const k of [-1, 0, 1]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .08 * k, sd * s * .22); ctx.lineTo(s * (.14 * k - .04), sd * s * (.42 + .03 * Math.sin(now * 14 + k * 2))); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(s * .36, s * .16, s * .16, s * .1, -.3, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * .3, -s * .18, s * .08, s * .05, .3, 0, 7); ctx.fill(); }, // one great claw, one small
  spider(c, s) { ctx.rotate(c.ang); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05; ctx.lineJoin = 'round';
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const a = (.55 + i * .62) + .08 * Math.sin(now * 9 + i * 2 + sd); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s * .5, sd * Math.sin(a) * s * .5); ctx.lineTo(Math.cos(a) * s * .95, sd * Math.sin(a) * s * .8); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(-s * .4, 0, s * .36, s * .3, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(s * .08, 0, s * .22, s * .18, 0, 0, 7); ctx.fill(); },
  beetle(c, s) { ctx.rotate(c.ang); ctx.strokeStyle = '#4a3626'; ctx.lineWidth = s * .08; for (const k of [-1, 0, 1]) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .3 * k, sd * s * .4); ctx.lineTo(s * (.34 * k + .03 * Math.sin(now * 9 + k * 2 + sd)), sd * s * .62); ctx.stroke(); }
    ctx.fillStyle = '#9a6b2c'; ctx.beginPath(); ctx.ellipse(s * .48, 0, s * .2, s * .3, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#3f8f74'; ctx.beginPath(); ctx.ellipse(-s * .1, 0, s * .6, s * .5, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#1f5444'; ctx.lineWidth = s * .03; ctx.beginPath(); ctx.moveTo(-s * .7, 0); ctx.lineTo(s * .42, 0); ctx.stroke(); },
  vigil(c, s) { ctx.rotate(c.ang); const r = s * .36, open = c.gape != null ? .55 : 0; // from above: the eye looks where it is going, and opens on its teeth
    ctx.beginPath(); ctx.arc(0, 0, r, open, -open || 6.283); ctx.lineTo(-r * .3, 0); ctx.fill(); ctx.strokeStyle = '#a3262a'; ctx.lineWidth = s * .015; for (let i = 0; i < 7; i++) { const a = 1.5 + i * .55; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * .95, Math.sin(a) * r * .95); ctx.lineTo(Math.cos(a + .2) * r * .6, Math.sin(a + .2) * r * .6); ctx.stroke(); }
    if (open) { ctx.fillStyle = '#f0e2b8'; for (const q of [-1, 1]) for (let i = 1; i < 6; i++) { const k = r * i / 5.5, x = Math.cos(open) * k, y = q * Math.sin(open) * k; ctx.beginPath(); ctx.moveTo(x - s * .03, y); ctx.lineTo(x + s * .03, y); ctx.lineTo(x, y - q * s * .1); ctx.fill(); } }
    else { const look = c.broken ? 0 : Math.cos(now * 2) * .1; ctx.fillStyle = '#b98a1c'; ctx.beginPath(); ctx.arc(r * .55, r * look, r * .42, 0, 7); ctx.fill(); ctx.fillStyle = '#080605'; ctx.beginPath(); ctx.arc(r * .68, r * look, r * .2, 0, 7); ctx.fill(); } },
  mongilesis(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .3, s * .14, 0, 0, 7); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05; for (const k of [-1, 1]) for (const [x, r] of [[.16, .1], [-.18, -.08]]) { ctx.beginPath(); ctx.moveTo(s * x, k * s * .1); ctx.lineTo(s * (x + r), k * s * (.32 + .03 * Math.sin(now * 9 + k + x * 9))); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-s * .28, 0); ctx.quadraticCurveTo(-s * .5, Math.sin(now * 5) * s * .12, -s * .66, 0); ctx.stroke(); for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * .1, k * s * .12); ctx.lineTo(-s * .06, k * s * .3); ctx.lineTo(-s * .06, k * s * .1); ctx.fill(); } }, // a fish that has learned to walk
  aligrat(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(-s * .08, 0, s * .34, s * .22, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(s * .18, -s * .13); ctx.lineTo(s * .62, -s * .07); ctx.lineTo(s * .62, s * .07); ctx.lineTo(s * .18, s * .13); ctx.fill(); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .05; ctx.beginPath(); ctx.moveTo(-s * .4, 0); ctx.quadraticCurveTo(-s * .62, Math.sin(now * 4) * s * .14, -s * .85, 0); ctx.stroke();
    ctx.fillStyle = '#c99a8f'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .12, k * s * .19, s * .08, 0, 7); ctx.fill(); } }, // a rat's ears and tail, a crocodile's jaws
  pearlsiren(c, s) { ctx.rotate(c.ang); if (G.layer === 'under') { ctx.fillStyle = '#2f5a58'; ctx.beginPath(); ctx.moveTo(-s * .1, -s * .12); ctx.quadraticCurveTo(-s * .5, Math.sin(now * 3) * s * .1, -s * .72, -s * .16); ctx.lineTo(-s * .72, s * .16); ctx.quadraticCurveTo(-s * .5, Math.sin(now * 3) * s * .1, -s * .1, s * .12); ctx.fill(); } ctx.fillStyle = c.def.color; ctx.beginPath(); ctx.ellipse(0, 0, s * .12, s * .22, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(s * .04, 0, s * .12, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d2b2c'; ctx.beginPath(); ctx.ellipse(-s * .06, 0, s * .18, s * .13, 0, 0, 7); ctx.fill(); if (c.sings) { ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .02; for (let i = 0; i < 3; i++) { const k = (now * .5 + i / 3) % 1; ctx.save(); ctx.globalAlpha *= 1 - k; ctx.beginPath(); ctx.arc(0, 0, s * (.3 + .9 * k), 0, 7); ctx.stroke(); ctx.restore(); } } },
  wight(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.moveTo(s * .14, 0); ctx.quadraticCurveTo(0, -s * .3, -s * .42, -s * .26 + Math.sin(now * 2) * s * .03); for (let i = 0; i < 5; i++) ctx.lineTo(-s * (i % 2 ? .36 : .52), s * (-.18 + .1 * i)); ctx.quadraticCurveTo(0, s * .3, s * .14, 0); ctx.fill(); ctx.beginPath(); ctx.arc(s * .1, 0, s * .1, 0, 7); ctx.fill();
    ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .04; const w = c.rear || 0; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, k * s * .16); ctx.lineTo(s * (.3 + .2 * w), k * s * (.22 - .1 * w)); ctx.stroke(); } },
  undine(c, s) { for (let i = 0; i < 3; i++) { const k = (now * .6 + i / 3) % 1; ctx.save(); ctx.globalAlpha *= .5 * (1 - k); ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .04; ctx.beginPath(); ctx.arc(0, 0, s * (.25 + .4 * k), now * (i + 1), now * (i + 1) + 4.4); ctx.stroke(); ctx.restore(); } ctx.rotate(c.ang); ctx.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 16 * 6.283, r = s * (.24 + .03 * Math.sin(a * 4 + now * 5)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill();
    ctx.strokeStyle = c.def.color; ctx.lineWidth = s * .1; ctx.lineCap = 'round'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, k * s * .2); ctx.quadraticCurveTo(s * .25, k * s * .4, s * .48, k * s * (.2 + .06 * Math.sin(now * 3 + k))); ctx.stroke(); } ctx.fillStyle = '#eafaff'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .13, k * s * .07, s * .03, 0, 7); ctx.fill(); } },
  gill(c, s) { ctx.rotate(c.ang); ctx.beginPath(); ctx.ellipse(0, 0, s * .34, s * .12, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(-s * .3, 0); ctx.lineTo(-s * .5, -s * .14 + Math.sin(now * 8) * s * .05); ctx.lineTo(-s * .5, s * .14 + Math.sin(now * 8) * s * .05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -s * .1); ctx.lineTo(-s * .1, -s * .26); ctx.lineTo(s * .1, -s * .1); ctx.fill(); ctx.fillStyle = '#ff6a6a'; ctx.beginPath(); ctx.arc(s * .24, -s * .03, s * .03, 0, 7); ctx.fill(); }
});
function drawSmog(c, x, y, s) { // no body: a few dozen dark puffs turning round each other
  for (let i = 0; i < 26; i++) { const a = i * 2.4 + now * (.1 + .02 * (i % 5)) * (i % 2 ? 1 : -1), d = Math.sqrt((i + .5) / 26) * c.size * .85 * s, r = s * (.7 + .3 * Math.sin(now + i)), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, g = ctx.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, c.def.chills ? (i % 3 ? 'rgba(96,112,124,.45)' : 'rgba(190,208,220,.4)') : i % 3 ? 'rgba(20,19,23,.5)' : 'rgba(74,72,80,.4)'); g.addColorStop(1, c.def.chills ? 'rgba(96,112,124,0)' : 'rgba(20,19,23,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); }
}
function drawGems(sx, sy, s, echoes) { // the pieces of the crystal caves that move or shine
  const disc = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx(x), sy(y), r * s, 0, 7); ctx.fill(); }, S = G.gems, c = `rgb(${rayHue(T.ray, now).map(v => Math.round(v * 255))})`;
  for (const r of sim.rays()) for (const [w, a] of [[.22, .3], [.07, 1]]) { ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = s * w; ctx.beginPath(); for (const [x, y] of r.pts) ctx.lineTo(sx(x), sy(y)); ctx.stroke(); ctx.globalAlpha = 1; }
  for (const q of S.turners) { const [dx, dy] = DIRS4[q.dir]; disc(q.x, q.y, .34, '#4c4740'); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(sx(q.x + dx * .5), sy(q.y + dy * .5)); ctx.lineTo(sx(q.x - dx * .2 - dy * .24), sy(q.y - dy * .2 + dx * .24)); ctx.lineTo(sx(q.x - dx * .2 + dy * .24), sy(q.y - dy * .2 - dx * .24)); ctx.fill(); }
  if (G.layer === 'surf') for (const w of G.wires) for (const q of w.devs) if (q.use === 'receptor') { disc(q.x, q.y, .38, '#5a5560'); disc(q.x, q.y, .22, w.done || q.t > 0 ? c : '#22212b'); disc(q.x, q.y, .08, '#050508'); }
  for (const q of S.chimes) for (let i = 0; i < 6; i++) { const a = i * 1.047, k = q.t > 0 ? .03 * Math.sin(now * 61 + i * 2) : 0; disc(q.x + (i ? Math.cos(a) * .24 : 0) + k, q.y + (i ? Math.sin(a) * .24 : 0), .1, q.t > 0 ? '#ffffff' : '#9fd8e6'); }
  for (const q of G.traps) if (q.up > 0 && data.hazards[q.ch]) for (let i = 0; i < 9; i++) disc(q.x + .25 + .25 * (i % 3), q.y + .25 + .25 * Math.floor(i / 3), .07, '#d8d4cc');
  for (const q of G.lamps) if (q.use === 'strike') { disc(q.x, q.y, .36, '#5c4a2c'); disc(q.x, q.y, .28, q.t > 0 ? '#fff2c0' : '#b0925c'); }
  for (const o of S.thorns) for (const k of o.tiles) for (let i = 0; i < 7; i++) { const a = i * .9, r = .46 * (1 - .7 * Math.min(1, o.t / T.ray.openSecs)); ctx.strokeStyle = i % 2 ? '#e58ad8' : '#b85cb0'; ctx.lineWidth = s * .08; ctx.beginPath(); ctx.moveTo(sx(k.x + .5), sy(k.y + .5)); ctx.lineTo(sx(k.x + .5 + Math.cos(a) * r), sy(k.y + .5 + Math.sin(a) * r)); ctx.stroke(); }
  for (const q of S.glass) for (let i = 0; i < 6; i++) { const x = q.x + (hash(q.x * 2, q.y * 2, i) - .5) * .75, y = q.y + (hash(q.x * 2, q.y * 2, i + 9) - .5) * .75, a = i * 1.3; ctx.fillStyle = i % 2 ? '#d6f2fa' : '#8fc4d4'; ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + Math.cos(a) * .16), sy(y + Math.sin(a) * .16)); ctx.lineTo(sx(x + Math.cos(a + .6) * .08), sy(y + Math.sin(a + .6) * .08)); ctx.fill(); }
  for (const q of echoes) { const k = (now - q.at) / T.echo.secs; if (k > 1) continue; disc(q.sx + (q.x - q.sx) * k, q.sy + (q.y - q.sy) * k, .3, 'rgba(170,140,255,.5)'); }
}
function drawGazes(sx, sy, s) { // a Stonesiren's lights: weak, green, and only as far as rock lets them
  for (const b of G.creatures.filter(c => c.gaze).flatMap(gazes)) { const g = ctx.createRadialGradient(sx(b.x), sy(b.y), 0, sx(b.x), sy(b.y), b.r * s); g.addColorStop(0, 'rgba(110,240,130,.3)'); g.addColorStop(1, 'rgba(110,240,130,.04)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx(b.x), sy(b.y)); for (let i = 0; i <= 6; i++) { const a = b.ang + b.half * (i / 3 - 1); let d = .1; while (d < b.r && !sim.opaque(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d)) d += .15; ctx.lineTo(sx(b.x + Math.cos(a) * d), sy(b.y + Math.sin(a) * d)); } ctx.fill(); }
}
function drawPlants(sx, sy, s, view) { // moss, Wallcreepers, Mantrap Doors, smoke, and what has hold of you
  const disc = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx(x), sy(y), r * s, 0, 7); ctx.fill(); };
  for (const q of G.moss.cells.values()) { const lit = G.moss.glow.has(q.y * 4096 + q.x); if (sim.mossHides(q.x, q.y)) for (let i = 0; i < 4; i++) disc(q.x + .25 + .5 * (i % 2), q.y + (i < 2 ? .25 : .75), .34, i % 2 ? '#214a3c' : '#2a5a45'); else for (let i = 0; i < 4; i++) disc(q.x + .2 + .6 * (i % 2), q.y + (i < 2 ? .2 : .8), .07, lit ? '#8dffc8' : '#3f7a5e'); }
  for (const q of G.vines.cells.values()) for (let i = 0; i < 5; i++) disc(q.x + hash(q.x, q.y, i), q.y + hash(q.x, q.y, i + 9), .13, i % 2 ? '#5d8a2e' : '#93b844');
  for (const o of G.pods) if (o.plant === 'mantrap') for (const k of [-1, 1]) for (const [a, b] of [[k, 0], [0, k]]) disc(o.x + a * (o.open ? .42 : .2), o.y + b * (o.open ? .42 : .2), o.open ? .14 : .3, o.open ? '#c23a5a' : '#3f8f2c');
  for (const o of G.pods) if (o.plant === 'gunksprayer') for (let i = 0; i < 3; i++) disc(o.x + (i - 1) * .22, o.y + (i % 2 ? .12 : -.08), o.open ? .09 : .15, i % 2 ? '#7fae2c' : '#a8c93a');
  for (const q of [...G.players.filter(P => P.gunk && P.layer === G.layer).map(P => P.p), ...G.objects.filter(o => o.gunk > 0), ...G.items.filter(o => o.gunk > 0)]) disc(q.x, q.y, .6, '#7fae2c38'); for (const q of G.scent) disc(q.x, q.y, .22, `rgba(127,174,44,${.03 * q.t})`);
  for (const o of G.pods) if (o.plant === 'beam' && !o.open) { disc(o.x, o.y, .2, '#3a2a18'); disc(o.x, o.y, .14, '#8a683e'); }
  for (const o of G.pods) if (o.plant === 'reedling') for (let i = 0; i < 9; i++) { const k = o.open ? .12 : .01; disc(o.x + (hash(o.x, o.y, i) - .5) * .7 + Math.sin(now * 23 + i * 2) * k, o.y + (hash(o.x, o.y, i + 9) - .5) * .7 + Math.cos(now * 19 + i) * k, .08, i % 2 ? '#f0a8ea' : '#c79cf5'); }
  for (const o of G.pods) if (o.plant === 'sondebulb') { disc(o.x, o.y, o.open ? .3 : .2, '#7a2f7a'); disc(o.x, o.y, o.open ? .25 : .15, o.open ? '#ffd27a' : '#f08a3c'); } else if (o.plant === 'sondebloom') { for (let i = 0; i < 7; i++) disc(o.x + Math.cos(i * .9) * .62, o.y + Math.sin(i * .9) * .62, .34, o.open ? '#6b4326' : i % 2 ? '#f2a04a' : '#e07a2c'); disc(o.x, o.y, .34, o.open ? '#4a2e1c' : '#ffd27a'); } else if (o.plant === 'sondeclutch') for (let i = 0; i < 7; i++) disc(o.x + Math.cos(i * 2.4) * .1 * i + (o.open && !i ? Math.sin(now * 40) * .06 : 0), o.y + Math.sin(i * 2.4) * .1 * i, i ? .15 : .22, !i && o.open ? '#ffd27a' : '#e0702c');
  for (const m of view.mists || []) { const t = (now - m.at) / 4; if (t >= 0 && t < 1) disc(m.x, m.y, .5 + 2.6 * Math.sqrt(t), `rgba(240,130,40,${.3 * (1 - t)})`); }
  for (const P of G.players) if (P.vineN && P.layer === G.layer) { ctx.strokeStyle = '#7d9a3c'; ctx.lineWidth = s * .05 * P.vineN; ctx.beginPath(); ctx.moveTo(sx(P.vineX + .5), sy(P.vineY + .5)); ctx.lineTo(sx(P.p.x), sy(P.p.y)); ctx.stroke(); }
}
const drawPuffs = (sx, sy, s) => { for (const q of G.smoke) for (let i = 0; i < 14; i++) { const a = i * 2.4 + now * .2, d = Math.sqrt((i + .5) / 14) * q.r * .8; ctx.fillStyle = `rgba(80,190,70,${.22 * Math.min(1, q.t / 1.5)})`; ctx.beginPath(); ctx.arc(sx(q.x + Math.cos(a) * d), sy(q.y + Math.sin(a) * d), s * .7, 0, 7); ctx.fill(); } }; // green smoke: over everything that stands in it
function drawMist(view, sx, sy, s) { // over everything, as in the 3D view
  const col = T.iso.wet.mist.map(v => Math.round(v * 255)).join(), puff = (x, y, z, size, k) => { ctx.fillStyle = `rgba(${col},${T.iso.wet.mistAlpha * .6 * k})`; ctx.beginPath(); ctx.arc(sx(x), sy(y), size * .7 * s, 0, 7); ctx.fill(); };
  mist(G, sim, G.p, view.opts.calm ? now * .4 : now, T.iso.wet.mistReach, puff); if (G.fog > .02) for (let i = 0; i < 24; i++) { const a = i * 2.4 + now * .1, d = .4 + 3 * Math.sqrt((i + .5) / 24); puff(G.p.x + Math.cos(a) * d, G.p.y + Math.sin(a) * d, 0, 1.2, G.fog); }
}
function drawRot(sx, sy, s) {
  const at = (x, y) => sim.rotAt(x + .5, y + .5), h = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5; return v - Math.floor(v); };
  for (const q of G.rot?.cells.values() || []) { const x = sx(q.x + .5), y = sy(q.y + .5); ctx.fillStyle = q.d % 2 ? '#3c4432' : '#454b38'; ctx.beginPath(); ctx.arc(x, y, s * .56, 0, 7); ctx.fill(); ctx.strokeStyle = '#5b4a3c'; ctx.lineWidth = s * .07; for (const [a, b] of [[1, 0], [0, 1]]) if (at(q.x + a, q.y + b)) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * (a * .5 + b * .25), y + s * (b * .5 + a * .25), x + a * s, y + b * s); ctx.stroke(); } }
  for (const q of G.rot?.cells.values() || []) for (let k = 0; k < 3; k++) { const x = sx(q.x + .15 + .7 * h(q.x, q.y, k)), y = sy(q.y + .15 + .7 * h(q.x, q.y, k + 9)), r = s * (.07 + .06 * h(q.x, q.y, k + 20)); ctx.fillStyle = '#a7a78e'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = '#1c1f18'; ctx.beginPath(); ctx.arc(x, y, r * .45, 0, 7); ctx.fill(); }
}
function drawCreature(c, x, y, s) {
  if (c.hid) return; if (c.size) return drawSmog(c, x, y, s);
  c._sx = x; c._sy = y; if (c.linked) { const r = s * (.75 + .06 * Math.sin(now * 2.2)), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#f27aa455'); g.addColorStop(1, '#f27aa400'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } // one of the Hivemind's
  if (c.feed) { x += (Math.random() - .5) * s * .12; y += (Math.random() - .5) * s * .12; }
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = c.def.color; ctx.globalAlpha *= (c.within ? .3 : c.lit ? 1 : .85) * (typeof c.form === 'number' ? .1 + .7 * c.form : 1);
  if (c.def.aura) { // a mixed monster glows with its second half
    const g = ctx.createRadialGradient(0, 0, s * .1, 0, 0, s * .6); g.addColorStop(0, c.def.aura + 'aa'); g.addColorStop(1, c.def.aura + '00'); const f = ctx.fillStyle; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s * .6, 0, 7); ctx.fill(); ctx.fillStyle = f;
    for (let i = 0; i < 3; i++) { const a = now * 2 + i * 2.1; ctx.beginPath(); ctx.arc(Math.cos(a) * s * .42, Math.sin(a) * s * .42, s * .05, 0, 7); ctx.fill(); }
  }
  (SHAPES[tameShape(data, c.def)] || SHAPES.shade)(c, s * c.def.size); ctx.restore();
}
// small pictures for held and dropped items, shared by the world, the hand slot and the library
const ICONS = {
  stone(c, r) { c.fillStyle = '#9a968c'; c.beginPath(); c.ellipse(0, 0, r * .8, r * .6, .3, 0, 7); c.fill(); c.fillStyle = '#c7c3b8'; c.beginPath(); c.ellipse(-r * .2, -r * .18, r * .3, r * .16, .3, 0, 7); c.fill(); },
  flare(c, r) { c.rotate(-.6); c.fillStyle = '#c9402c'; c.fillRect(-r * .8, -r * .2, r * 1.3, r * .4); c.fillStyle = '#ffd27a'; c.beginPath(); c.arc(r * .65, 0, r * .28, 0, 7); c.fill(); },
  bait(c, r) { c.fillStyle = '#a8423c'; c.beginPath(); c.ellipse(-r * .15, 0, r * .6, r * .45, 0, 0, 7); c.fill(); c.fillStyle = '#ecdcc2'; c.fillRect(r * .3, -r * .1, r * .55, r * .2); c.beginPath(); c.arc(r * .85, -r * .12, r * .15, 0, 7); c.arc(r * .85, r * .12, r * .15, 0, 7); c.fill(); },
  bandage(c, r) { c.fillStyle = '#efe6d2'; c.beginPath(); c.ellipse(0, 0, r * .7, r * .55, 0, 0, 7); c.fill(); c.strokeStyle = '#b9ab8c'; c.lineWidth = r * .1; c.beginPath(); c.ellipse(0, 0, r * .38, r * .28, 0, 0, 7); c.stroke(); c.fillStyle = '#c4232b'; c.fillRect(-r * .08, -r * .5, r * .16, r * .32); c.fillRect(-r * .16, -r * .42, r * .32, r * .16); },
  tonic(c, r) { c.fillStyle = '#8fd3a8'; c.beginPath(); c.arc(0, r * .25, r * .55, 0, 7); c.fill(); c.fillRect(-r * .18, -r * .7, r * .36, r * .6); c.fillStyle = '#7a5a34'; c.fillRect(-r * .22, -r * .9, r * .44, r * .25); },
  airsack(c, r) { c.fillStyle = '#9adcf0'; c.beginPath(); c.ellipse(0, r * .1, r * .7, r * .6, 0, 0, 7); c.fill(); c.fillStyle = '#5f8ea0'; c.fillRect(-r * .13, -r * .85, r * .26, r * .4); },
  sigil(c, r) { c.fillStyle = '#8f8878'; c.beginPath(); c.arc(0, 0, r * .72, 0, 7); c.fill(); c.strokeStyle = '#2b2721'; c.lineWidth = r * .13; c.beginPath(); c.arc(0, 0, r * .46, 0, 7); c.moveTo(0, -r * .46); c.lineTo(0, r * .46); c.moveTo(-r * .4, r * .22); c.lineTo(0, -r * .1); c.lineTo(r * .4, r * .22); c.stroke(); },
  key(c, r) { c.strokeStyle = '#d6a748'; c.lineWidth = r * .24; c.beginPath(); c.arc(-r * .45, 0, r * .32, 0, 7); c.moveTo(-r * .1, 0); c.lineTo(r * .8, 0); c.moveTo(r * .5, 0); c.lineTo(r * .5, r * .35); c.moveTo(r * .76, 0); c.lineTo(r * .76, r * .3); c.stroke(); }
};
function drawItem(c, def, x, y, r) { c.save(); c.translate(x, y); (ICONS[def.id] || ICONS.stone)(c, r); c.restore(); }
const OBJECTS = {
  magnet(o, s) { const w = o.def.w * s / 2; ctx.fillStyle = '#4c4740'; ctx.fillRect(-w, -w, w * 2, w * 2); ctx.fillStyle = o.def.color; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = w * (i % 2 ? .55 : .98); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); },
  prism(o, s) { const w = o.def.w * s / 2, h = o.def.h * s / 2, v = h > w; ctx.fillStyle = o.def.color; ctx.fillRect(-w, -h, w * 2, h * 2); const k = ((v ? o.x : o.y) * 1.4 % 1 + 1) % 1; ctx.fillStyle = 'rgba(255,255,255,.28)'; for (const q of [k, (k + .5) % 1]) v ? ctx.fillRect(-w + q * w * 1.6, -h, w * .35, h * 2) : ctx.fillRect(-w, -h + q * h * 1.6, w * 2, h * .35); },
  boulder(o, s) { const w = o.def.w * s / 2; ctx.fillStyle = '#4c4740'; ctx.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * 6.283, r = w * (.93 + .07 * Math.sin(i * 2.7)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill();
    ctx.fillStyle = o.def.color; ctx.beginPath(); ctx.ellipse(-w * .08, -w * .1, w * .76, w * .72, 0, 0, 7); ctx.fill(); const roll = (o.x + o.y) * 1.2; ctx.strokeStyle = '#3f3a34'; ctx.lineWidth = s * .04;
    for (let i = 0; i < 3; i++) { const a = roll + i * 2.1; ctx.beginPath(); ctx.moveTo(Math.cos(a) * w * .2, Math.sin(a) * w * .2); ctx.lineTo(Math.cos(a + .3) * w * .62, Math.sin(a + .3) * w * .62); ctx.stroke(); } },
  cart(o, s) { const w = o.def.w * s / 2; ctx.fillStyle = '#2f2a28'; ctx.fillRect(-w, -w, w * 2, w * 2); ctx.fillStyle = o.def.color; ctx.fillRect(-w * .92, -w * .92, w * 1.84, w * 1.84); ctx.fillStyle = '#1d1613'; ctx.fillRect(-w * .72, -w * .72, w * 1.44, w * 1.44); },
  crate(o, s) { const w = o.def.w * s / 2; ctx.fillStyle = '#4a3519'; ctx.fillRect(-w, -w, w * 2, w * 2); ctx.fillStyle = o.def.color; for (let i = 0; i < 3; i++) ctx.fillRect(-w * .9, -w * .88 + i * w * .62, w * 1.8, w * .52); ctx.strokeStyle = '#a37d4a'; ctx.lineWidth = s * .05; ctx.strokeRect(-w * .9, -w * .9, w * 1.8, w * 1.8); ctx.beginPath(); ctx.moveTo(-w * .85, -w * .85); ctx.lineTo(w * .85, w * .85); ctx.stroke(); },
  log(o, s) { const v = o.def.h > o.def.w; if (v) ctx.rotate(Math.PI / 2); const w = Math.max(o.def.w, o.def.h) * s / 2, h = Math.min(o.def.w, o.def.h) * s / 2; ctx.fillStyle = '#3f2a16'; ctx.fillRect(-w, -h, w * 2, h * 2); ctx.fillStyle = o.def.color; ctx.fillRect(-w, -h * .8, w * 2, h * 1.4); ctx.strokeStyle = '#4f361d'; ctx.lineWidth = s * .03; for (let i = -1; i < 2; i++) { ctx.beginPath(); ctx.moveTo(-w * .9, i * h * .4); ctx.lineTo(w * .7, i * h * .4 + h * .1); ctx.stroke(); }
    ctx.fillStyle = '#b58a55'; ctx.beginPath(); ctx.ellipse(w * .95, 0, h * .35, h * .85, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#7d5a30'; ctx.beginPath(); ctx.ellipse(w * .95, 0, h * .17, h * .45, 0, 0, 7); ctx.stroke(); }
};
function drawPlayer(view, x, y, s) {
  const ph = view.breathPhase, inf = T.breath.inhaleFrac, br = ph < inf ? Math.sin(ph / inf * Math.PI / 2) : Math.cos((ph - inf) / (1 - inf) * Math.PI / 2);
  const hurt = G.hp < T.healthMax, walking = G.noise > .1, gait = Math.sin(now * 10 * (G.sprinting ? 1.4 : 1)), swing = walking ? gait * s * .13 : 0, skin = '#d8d2c4', blood = '#9b1118';
  const blob = (bx, by, rx, ry, col, rot = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, rot, 0, 7); ctx.fill(); };
  ctx.save(); ctx.translate(x, y - (walking ? Math.abs(gait) * s * .03 : 0)); ctx.rotate(G.face);
  if (G.graceT > 0 && (view.opts.calm || Math.floor(now * 14) % 2)) ctx.globalAlpha = .5;
  blob(swing, s * .11, s * .13, s * .07, '#6b675e');
  blob(-swing, -s * .11, s * .13, s * .07, '#6b675e');
  blob(0, 0, s * (.2 + br * view.breathAmp * .8), s * (.26 + br * view.breathAmp), skin);
  if (hurt && G.lost === 'chunk') { // a bite out of the back
    blob(-s * .13, s * .1, s * .12, s * .1, '#3a0508'); ctx.strokeStyle = blood; ctx.lineWidth = s * .035; ctx.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * 4.4 - .9, r = s * (i % 2 ? .1 : .15); ctx.lineTo(-s * .13 + Math.cos(a) * r, s * .1 + Math.sin(a) * r * .85); } ctx.stroke(); }
  else blob(s * .05, s * .24, s * .1, s * .06, skin);
  blob(s * .05, -s * .24, s * .1, s * .06, skin);
  if (hurt && !G.lost) blob(-s * .04, -s * .02, s * .1, s * .08, blood);
  if (G.bandaged && !hurt) { ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = s * .06; ctx.beginPath(); const by = -s * .02; ctx.moveTo(-s * .14, by - s * .06); ctx.lineTo(s * .08, by + s * .04); ctx.moveTo(-s * .12, by + s * .05); ctx.lineTo(s * .08, by - s * .05); ctx.stroke(); }
  blob(s * .04, 0, s * .12, s * .12, '#e9c9a0'); blob(s * .0, 0, s * .1, s * .115, '#4a3a2c');
  if (G.stone > .02) { ctx.globalAlpha *= G.stone * 1.7; blob(0, 0, s * .23, s * .28, '#8a8d82'); ctx.globalAlpha = 1; } // going grey
  ctx.fillStyle = '#f5c542'; ctx.fillRect(s * .16, s * .1, s * .22, s * .07); // torch in hand
  if (G.shoveT > 0) { const k = Math.sin(G.shoveT / .25 * Math.PI); blob(s * (.2 + .25 * k), -s * .14, s * .1, s * .06, '#e9c9a0'); blob(s * (.2 + .25 * k), s * .02, s * .1, s * .06, '#e9c9a0'); }
  if (G.held) drawItem(ctx, itemDefs[G.held], s * .26, -s * .18, s * .14);
  ctx.restore();
}
function drawChunk(s) { // what was torn out of you
  ctx.fillStyle = '#d8c3a0'; ctx.beginPath(); ctx.ellipse(0, 0, s * .12, s * .09, .4, 0, 7); ctx.fill(); ctx.fillStyle = '#8a1018'; ctx.beginPath(); ctx.arc(0, 0, s * .06, 0, 7); ctx.fill();
}
function draw(view) {
  now = view.now;
  ctx.fillStyle = T.background; ctx.fillRect(0, 0, W, H);
  if (!G.map) return;
  const calm = view.opts.calm, u = hudUnit(view), shake = view.opts.shake ? view.shake * view.shake * T.shakePx * dpr : 0; // u: one HUD pixel
  ctx.save(); if (shake) ctx.translate(Math.sin(now * 71) * shake, Math.cos(now * 57) * shake);
  const s = scale, ox = W / 2 - G.p.x * s, oy = H / 2 - G.p.y * s;
  const sx = x => x * s + ox, sy = y => y * s + oy;
  ctx.drawImage(tex, sx(0), sy(0), G.map[0].length * s, G.map.length * s);
  const tag = (x, y, text) => { // small label so pickups and props explain themselves when you get close
    if (Math.hypot(x - G.p.x, y - G.p.y) > 3) return;
    ctx.font = `${11 * u}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = '#f5e9c0'; ctx.fillText(text, sx(x), sy(y) - s * .3);
  };
  for (const it of G.items) {
    const r = s * .18, X = sx(it.x), Y = sy(it.y);
    if (it.kind === 'item') { drawItem(ctx, it.def, X, Y, s * .2); if (it !== G.near) tag(it.x, it.y, it.def.name[0].toUpperCase() + it.def.name.slice(1)); }
    else if (it.kind === 'battery') { ctx.fillStyle = '#5be37a'; ctx.fillRect(X - r * .7, Y - r, r * 1.4, r * 2); ctx.fillRect(X - r * .3, Y - r * 1.3, r * .6, r * .3); }
    else { ctx.fillStyle = '#e8d9a8'; ctx.fillRect(X - r, Y - r, r * 2, r * 2); ctx.fillStyle = '#8a7a55'; for (let i = 0; i < 3; i++) ctx.fillRect(X - r * .7, Y - r * .6 + i * r * .6, r * 1.4, r * .15); }
    if (it.kind !== 'item') tag(it.x, it.y, words('tags.' + it.kind));
  }
  for (const q of G.trail) { ctx.strokeStyle = `rgba(170,205,255,${.5 * Math.min(1, q.t / T.trailSecs)})`; ctx.lineWidth = 1.5 * dpr; for (const r of [.1, .2]) { ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), s * r * (1.6 - q.t / T.trailSecs * .6), 0, 7); ctx.stroke(); } } // echoes of loud steps
  if (G.layer === 'surf') for (const n of G.cold.rooms) { const x = n % G.cold.W, y = Math.floor(n / G.cold.W); ctx.fillStyle = `rgba(190,215,235,${.16 + .14 * hash(x, y, 77)})`; ctx.fillRect(sx(x), sy(y), s + 1, s + 1); } // rime
  drawRot(sx, sy, s); drawPlants(sx, sy, s, view); for (const q of G.webs) { const X = sx(q.x), Y = sy(q.y), a0 = hash(q.x * 9 | 0, q.y * 7 | 0, 1) * 6, w = s * T.webSize / 1.05; if (data.tame) { ctx.fillStyle = '#b8761c70'; ctx.beginPath(); ctx.ellipse(X, Y, w * 1.1, w, a0, 0, 7); ctx.fill(); continue; }
    ctx.strokeStyle = 'rgba(225,225,215,.35)'; ctx.lineWidth = dpr; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = a0 + i / 9 * 6.283; ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(a) * w * 1.1, Y + Math.sin(a) * w * 1.1); } for (const r of [.35, .65, .95]) for (let i = 0; i <= 9; i++) { const a = a0 + i / 9 * 6.283; ctx[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * w * r, Y + Math.sin(a) * w * r); } ctx.stroke(); }
  ctx.fillStyle = data.tame ? '#d99a35' : '#e6e6dc'; for (const b of G.blobs) if (b.dart) { ctx.strokeStyle = '#ffe9b4'; ctx.lineWidth = s * .07; ctx.beginPath(); ctx.moveTo(sx(b.x - Math.cos(b.ang) * .5), sy(b.y - Math.sin(b.ang) * .5)); ctx.lineTo(sx(b.x), sy(b.y)); ctx.stroke(); } else { ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), s * .17, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#7a0d12'; for (const b of G.blood) { ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), b.r * s, 0, 7); ctx.fill(); }
  if (G.layer === 'surf') for (const L of G.L.lights || []) { // wall torches
    let ox = 0, oy = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.map[Math.floor(L.y) + dy]?.[Math.floor(L.x) + dx] === '#') { ox = dx * .42; oy = dy * .42; }
    const fx = sx(L.x + ox), fy = sy(L.y + oy), fl = 1 + Math.sin(now * 13 + L.x) * .15;
    ctx.fillStyle = '#4a3320'; ctx.fillRect(fx - s * .05, fy - s * .02, s * .1, s * .14); ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.ellipse(fx, fy - s * .08, s * .07 * fl, s * .12 * fl, 0, 0, 7); ctx.fill();
    tag(L.x, L.y, data.t('tags.wallTorch'));
  }
  for (const q of G.remains) { ctx.save(); ctx.translate(sx(q.x), sy(q.y)); const k = Math.max(.25, q.left / T.devourSecs); ctx.scale(k, k);
    ctx.fillStyle = q.sap ? '#f0a030' : '#8a1018'; ctx.beginPath(); ctx.ellipse(0, 0, s * .26, s * .18, .4, 0, 7); ctx.fill();
    if (q.sap) { /* only a pool */ } else if (q.kind === 'bait') { ctx.fillStyle = '#ecdcc2'; ctx.fillRect(s * .05, -s * .04, s * .22, s * .08); } else if (!view.gibs.some(g => g.home === q)) drawChunk(s);
    ctx.restore(); }
  goop.step(G.creatures, now); for (const q of goop.list) { ctx.fillStyle = `rgba(150,146,84,${.5 * q.a})`; ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), q.r * s, 0, 7); ctx.fill(); }
  for (const w of G.walls) if (w.hits > 0) for (const q of w.tiles) { ctx.strokeStyle = '#15110e'; ctx.lineWidth = s * .05; ctx.beginPath(); for (let i = 0; i < 1 + (1 - w.hits / w.of) * 6; i++) { const a = hash(q.x, q.y, i) * 6.28; ctx.moveTo(sx(q.x + .5), sy(q.y + .5)); ctx.lineTo(sx(q.x + .5 + Math.cos(a) * .25), sy(q.y + .5 + Math.sin(a) * .3)); ctx.lineTo(sx(q.x + .5 + Math.cos(a + .5) * .48), sy(q.y + .5 + Math.sin(a + .5) * .48)); } ctx.stroke(); } // cracks
  for (const q of G.caps) if (q.t > 0) { ctx.fillStyle = T.iso.glowcap; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(sx(q.x + (hash(q.x, q.y, i) - .5) * .6), sy(q.y + (hash(q.x, q.y, i + 9) - .5) * .6), s * .09, 0, 7); ctx.fill(); } }
  if (G.layer === 'surf') for (const w of G.wires) for (const q of w.devs) if (q.use !== 'plate' && q.use !== 'receptor') { const X = sx(q.x), Y = sy(q.y), a = q.t * 3; ctx.fillStyle = '#3a342c'; ctx.fillRect(X - s * .32, Y - s * .32, s * .64, s * .64); ctx.fillStyle = w.done || q.t > 0 ? '#ffd27a' : G.L.biome?.switches || gates[sim.tile(q.x, q.y)]?.color || '#888'; ctx.beginPath(); if (q.use === 'lock') ctx.rect(X - s * .15, Y - s * .2, s * .3, s * .4); else ctx.arc(X, Y, s * .2, 0, 7); ctx.fill(); ctx.strokeStyle = '#d6a748'; ctx.lineWidth = s * .06; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(a) * s * .3, Y + Math.sin(a) * s * .3); ctx.stroke(); }
  drawGems(sx, sy, s, view.echoes || []); drawGazes(sx, sy, s);
  for (const q of G.lamps) if (q.use !== 'strike') { const X = sx(q.x), Y = sy(q.y); ctx.fillStyle = '#4b4238'; ctx.beginPath(); ctx.arc(X, Y, s * .36, 0, 7); ctx.fill(); ctx.fillStyle = q.t > 0 ? '#ffe2a0' : '#8a7a58'; ctx.beginPath(); ctx.arc(X, Y, s * .2, 0, 7); ctx.fill(); const a = q.t * 5; ctx.strokeStyle = '#d6a748'; ctx.lineWidth = s * .07; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(a) * s * .42, Y + Math.sin(a) * s * .42); ctx.stroke(); }
  for (const o of G.objects) { ctx.save(); ctx.translate(sx(o.x), sy(o.y)); (OBJECTS[o.def.id] || (o.def.wood ? OBJECTS.log : o.def.pole ? OBJECTS.magnet : o.def.rolls ? OBJECTS.prism : OBJECTS.crate))(o, s); if (o === G.grab) { ctx.strokeStyle = '#f5c542aa'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(-o.def.w * s / 2, -o.def.h * s / 2, o.def.w * s, o.def.h * s); } ctx.restore(); }
  for (const f of G.flares) { const fl = (f.flame ? 3 : 1) + Math.sin(now * 31) * .25; ctx.fillStyle = '#ff6b4a'; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), s * .13 * fl, 0, 7); ctx.fill(); ctx.fillStyle = '#ffe2a8'; ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), s * .06 * fl, 0, 7); ctx.fill(); }
  for (const c of G.creatures) if (c.def.traits.includes('amphibious') && data.floors[sim.tile(c.x, c.y)]?.deep) { ctx.strokeStyle = '#7fb6c0'; ctx.lineWidth = s * .03; for (let i = 0; i < 3; i++) { const k = (now * .7 + i / 3) % 1; ctx.globalAlpha = .45 * (1 - k); ctx.beginPath(); ctx.arc(sx(c.x), sy(c.y), s * (.25 + .8 * k), 0, 7); ctx.stroke(); } ctx.globalAlpha = 1; } // a swimmer stirs the pool
  for (const c of G.creatures) drawCreature(c, sx(c.x), sy(c.y), s);
  for (const q of G.shots) { ctx.save(); ctx.translate(sx(q.x), sy(q.y) - s * .15 * Math.sin(Math.min(1, q.left / 3) * Math.PI)); ctx.rotate(now * 14); drawItem(ctx, q.def, 0, 0, s * .16); ctx.restore(); }
  for (const P of G.players) if (P.i !== G.i && P.layer === G.layer) sim.as(P.i, () => drawPlayer(view, sx(P.p.x), sy(P.p.y), s));
  for (const [q, draw] of shown.faces.length ? [...G.creatures.map(c => [c, (x, y) => drawCreature(c, x, y, s)]), [G.p, (x, y) => drawPlayer(view, x, y, s)]] : []) { const at = twin(shown.faces, G.map, gates, q, T.mirrorRock.seesTiles); if (!at) continue; ctx.save(); ctx.globalAlpha = T.mirrorRock.alpha * (.3 + .7 * at.near); const flip = at.x !== q.x; ctx.translate(sx(flip ? at.x : q.x), sy(flip ? q.y : at.y)); ctx.scale(flip ? -1 : 1, flip ? 1 : -1); draw(0, 0); ctx.restore(); } // Mirror Rock
  drawPlayer(view, sx(G.p.x), sy(G.p.y), s);

  for (const g of view.gibs) { // the lost part flies off, spinning, and lands where the eaters will find it
    ctx.save(); ctx.translate(sx(g.x), sy(g.y) - s * 1.1 * Math.sin(g.t * Math.PI)); ctx.rotate(g.t * 9); if (g.kind) drawChunk(s); else { ctx.fillStyle = '#a3131b'; ctx.beginPath(); ctx.arc(0, 0, s * g.r, 0, 7); ctx.fill(); } ctx.restore();
  }
  drawPuffs(sx, sy, s); drawMist(view, sx, sy, s);
  // fog: darken everything, then cut out ambient glow + raycast torch cone
  fctx.globalCompositeOperation = 'source-over'; fctx.clearRect(0, 0, W, H);
  fctx.fillStyle = `rgba(0,0,0,${T.fogAlpha - view.opts.brightness * T.brightnessMax - .03 * ((G.L.biome?.light ?? 1) - 1)})`; fctx.fillRect(0, 0, W, H);
  fctx.globalCompositeOperation = 'destination-out';
  const cx = W / 2, cy = H / 2; let beam = null, beamR = 0;
  let g = fctx.createRadialGradient(cx, cy, 0, cx, cy, T.ambientRadius * (1 - G.torchDim * .5) * s);
  g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  fctx.fillStyle = g; fctx.beginPath(); fctx.arc(cx, cy, T.ambientRadius * s, 0, 7); fctx.fill();
  if (G.layer === 'surf') for (const L of G.L.lights || []) { // dim ambient glow, player's torch still dominates
    const fl = 1 + Math.sin(now * 9 + L.x * 3) * .08, lx = sx(L.x), ly = sy(L.y), lr = L.r * s * fl;
    if (lx < -lr || lx > W + lr || ly < -lr || ly > H + lr) continue;
    const lg = fctx.createRadialGradient(lx, ly, 0, lx, ly, lr); lg.addColorStop(0, `rgba(0,0,0,${T.lightGlow})`); lg.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = lg; fctx.beginPath(); fctx.arc(lx, ly, lr, 0, 7); fctx.fill();
  }
  for (const P of G.players) if (P.i !== G.i && P.layer === G.layer) { // your partner's torch
    const px = sx(P.p.x), py = sy(P.p.y), on = P.torchOn && P.battery > 0, [h, far] = sim.as(P.i, () => [sim.coneHalf(), sim.coneReach()]), r = (on ? far : T.ambientRadius) * s, lg = fctx.createRadialGradient(px, py, 0, px, py, r); lg.addColorStop(0, `rgba(0,0,0,${.9 * (on ? sputter(T, P.battery, now, calm) : 1)})`); lg.addColorStop(1, 'rgba(0,0,0,0)'); fctx.fillStyle = lg; fctx.beginPath(); fctx.moveTo(px, py);
    if (on) for (let i = 0; i <= 32; i++) { const a = P.face - h + 2 * h * i / 32, ux = Math.cos(a), uy = Math.sin(a); let d = .2; while (d < far && !sim.opaque(P.p.x + ux * d, P.p.y + uy * d)) d += .1; fctx.lineTo(px + ux * d * s, py + uy * d * s); } else fctx.arc(px, py, r, 0, 7);
    fctx.fill();
  }
  for (const f of [...G.flares, ...G.caps.filter(q => q.t > 0).map(q => ({ ...q, r: T.glowcap.range * .9 })), ...G.pods.filter(o => o.plant === 'reedling').map(o => ({ x: o.x, y: o.y, r: T.reedling.glow * .6, t: 9 })), ...G.lamps.filter(q => q.t > 0).map(q => ({ ...q, r: (q.use === 'strike' ? T.percussion : T.crank).range * .9 })), ...G.pods.filter(o => o.plant === 'synaestheacite').map(o => ({ x: o.x, y: o.y, r: T.synaestheacite.glow * .6, t: 9 })), ...sim.rays().flatMap(r => r.pts.flatMap(([x, y], i) => { if (!i) return []; const [a, b] = r.pts[i - 1], n = Math.ceil(Math.hypot(x - a, y - b)); return Array.from({ length: n + 1 }, (_, k) => ({ x: a + (x - a) * k / n, y: b + (y - b) * k / n, r: .8, t: 9 })); }))]) {
    const lx = sx(f.x), ly = sy(f.y), lr = f.r * 1.5 * s * (1 + Math.sin(now * 23) * .05) * Math.min(1, f.t / 2 + .3), lg = fctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
    lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(.6, 'rgba(0,0,0,.7)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); fctx.fillStyle = lg; fctx.beginPath(); fctx.arc(lx, ly, lr, 0, 7); fctx.fill();
  }
  if (G.layer === 'under') for (const m of waterMarks()) {
    const lx = sx(m.x), ly = sy(m.y), lr = (m.ch === 'x' ? 2.6 : 1.5) * s * (1 + Math.sin(now * 2 + m.x) * .08);
    if (lx < -lr || lx > W + lr || ly < -lr || ly > H + lr) continue;
    const lg = fctx.createRadialGradient(lx, ly, 0, lx, ly, lr); lg.addColorStop(0, 'rgba(0,0,0,.85)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = lg; fctx.beginPath(); fctx.arc(lx, ly, lr, 0, 7); fctx.fill();
  }
  if (G.torchOn && G.battery > 0) {
    const robbed = drained(T, view), flicker = sputter(T, G.battery, now, calm) * (1 - robbed * (calm ? .5 : .35 + .6 * Math.random())) * sim.dip('power');
    const reach = sim.coneReach();
    g = fctx.createRadialGradient(cx, cy, 0, cx, cy, reach * s);
    g.addColorStop(0, `rgba(0,0,0,${flicker})`); g.addColorStop(.7, `rgba(0,0,0,${flicker*.85})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g; const cone = beam = new Path2D(); beamR = reach * s; cone.moveTo(cx, cy);
    const N = 48, h = sim.coneHalf();
    for (let i = 0; i <= N; i++) {
      const a = G.face - h + 2 * h * i / N, ux = Math.cos(a), uy = Math.sin(a);
      let d = 0.2; while (d < reach && !sim.opaque(G.p.x + ux * d, G.p.y + uy * d)) d += .1; if (d < reach && gates[sim.tile(G.p.x + ux * d, G.p.y + uy * d)]?.reflects) d += T.mirrorRock.seesTiles;
      cone.lineTo(cx + ux * d * s, cy + uy * d * s);
    }
    cone.closePath(); fctx.fill(cone);
  }
  for (const { beam: b, P } of sim.allThrown()) { // light off crystal: each run of neighbouring rays is one patch
    const at = (i, d) => { const a = rayOf(b, i); return [sx(b.x + Math.cos(a) * d), sy(b.y + Math.sin(a) * d)]; }; fctx.fillStyle = `rgba(0,0,0,${.8 * (P ? sim.as(P.i, () => sim.dip('power')) : 1)})`;
    for (let i = 0; i < RAYS;) { let j = i; while (j + 1 < RAYS && b.far[j] && b.far[j + 1] && Math.abs(b.near[j] - b.near[j + 1]) < 1) j++; if (b.far[i] && j > i) { fctx.beginPath(); for (let k = i; k <= j; k++) fctx.lineTo(...at(k, b.near[k])); for (let k = j; k >= i; k--) fctx.lineTo(...at(k, b.far[k] - .15)); fctx.closePath(); fctx.fill(); } i = j + 1; }
  }
  if (!view.nofog) ctx.drawImage(fog, 0, 0);
  if (beam) { // warm light and drifting dust inside the beam
    const under = G.layer === 'under', tint = under ? '120,200,255' : '255,196,110', w = ctx.createRadialGradient(cx, cy, 0, cx, cy, beamR); w.addColorStop(0, `rgba(${tint},${T.beamWarmth})`); w.addColorStop(1, `rgba(${tint},0)`);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = w; ctx.fill(beam); ctx.clip(beam); const n = Math.ceil(beamR / s);
    for (let ty = Math.floor(G.p.y) - n; ty <= G.p.y + n; ty++) for (let tx = Math.floor(G.p.x) - n; tx <= G.p.x + n; tx++) for (let i = 0; i < T.dustPerTile; i++) {
      const x = tx + (hash(tx, ty, i + 200) + now * .03 * (hash(tx, ty, i + 210) + .3)) % 1, y = ty + (hash(tx, ty, i + 220) + Math.sin(now * .4 + tx) * .12 + 1) % 1, d = Math.hypot(x - G.p.x, y - G.p.y) * s; if (d > beamR || d < s * .5) continue;
      ctx.fillStyle = `rgba(${tint},${.5 * (1 - d / beamR) * (.4 + .6 * hash(tx, ty, i + 230))})`; ctx.beginPath(); ctx.arc(sx(x), sy(y), s * (.012 + .016 * hash(tx, ty, i + 240)), 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  if (G.layer === 'under') for (const m of waterMarks()) { // bubbles rise from both, so they read in the dark
    const col = m.ch === 'x' ? '225,245,255' : '120,210,255';
    for (let i = 0; i < 5; i++) { const k = (now * .5 + hash(m.x * 2, m.y * 2, i)) % 1; ctx.strokeStyle = `rgba(${col},${.8 * (1 - k)})`; ctx.lineWidth = dpr; ctx.beginPath(); ctx.arc(sx(m.x + (hash(m.x * 2, i, 3) - .5) * .7), sy(m.y + .3 - k * .9), s * (.04 + .04 * k), 0, 7); ctx.stroke(); }
    tag(m.x, m.y, words(m.ch === 'x' ? 'tags.wayUp' : 'tags.air'));
  }
  for (const q of G.rings) { // noise you can see: pale for sounds, red for a monster calling others
    const k = q.t / T.ringSecs; ctx.strokeStyle = `rgba(${q.call ? '255,70,60' : q.echo ? '200,160,255' : '190,215,255'},${ringAlpha(T, q)})`; ctx.lineWidth = ((q.call ? 2 : 1) + Math.min(1, q.loud)) * dpr;
    ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), q.r * s * Math.sqrt(k), 0, 7); ctx.stroke();
  }
  for (const c of G.creatures) if (c.woke > 0 && Math.hypot(c.x - G.p.x, c.y - G.p.y) < T.eyeRange * 1.6) { ctx.font = `bold ${s * .5}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = `rgba(255,80,60,${Math.min(1, c.woke)})`; ctx.fillText('!', sx(c.x), sy(c.y) - s * .45); }
  // eyes in the dark
  for (const c of G.creatures) {
    const d = Math.hypot(c.x - G.p.x, c.y - G.p.y);
    if (!c.hid && !(c.form < .3) && (!c.lit || sim.mistOver(c) > .4 && d > 2) && d < T.eyeRange * (!c.def.floats && floors[sim.tile(c.x, c.y)]?.soft ? T.soft.eyes : 1)) {
      ctx.fillStyle = c.def.color; ctx.globalAlpha = .9 * (1 - d / T.eyeRange);
      const r = s * .05, ex = sx(c.x), ey = sy(c.y); if ((now * .37 + c.def.speed * 7 + c.def.id.charCodeAt(0) * .13) % 1 > .96) { ctx.globalAlpha = 1; continue; } // they blink
      ctx.fillRect(ex - r * 3, ey - r, r * 2, r * 2); ctx.fillRect(ex + r, ey - r, r * 2, r * 2); ctx.globalAlpha = 1;
    }
  }
  if (G.layer === 'under') { ctx.fillStyle = 'rgba(20,90,140,.16)'; ctx.fillRect(0, 0, W, H); }
  if (G.hp < T.healthMax || G.hitFlash > 0) { // pulsing red border, in time with the ECG beep
    const a = (G.hp < T.healthMax ? T.damageBorderBase + T.damageBorderPulse * (calm ? .4 : view.beatPulse) : 0) + (calm ? 0 : G.hitFlash * T.damageFlashAlpha);
    const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .28, W / 2, H / 2, Math.hypot(W, H) * .55);
    gr.addColorStop(0, 'rgba(160,0,10,0)'); gr.addColorStop(1, `rgba(190,0,15,${Math.min(.9, a)})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  hud(view);
}
const hudUnit = view => Math.max(1, Math.min(view.opts.hud, W / dpr / 300, H / dpr / 330)) * dpr; // one HUD pixel
const paint = createHud({ T, itemDefs, G, drawItem, words: (id, v) => words('hud.' + id, v) }), hud = (view, cx = W / 2, cy = H / 2, s = scale) => paint(ctx, W, H, hudUnit(view), view, cx, cy, s); // everything pinned to the screen (hud.js); iso.js draws it too
// a creature portrait for the library
function portrait(c2, def, size) {
  ctx = c2; try { drawCreature({ def, ang: 0, lit: true, x: 0, y: 0, segs: Array.from({ length: def.segments || 0 }, (_, i) => ({ x: -def.segmentGap * (i + 1), y: 0 })) }, size / 2, size / 2, size * .86 / def.size); } finally { ctx = mainCtx; }
}
function helpIcon(c, id, n) { // simple pictures for the how-to-play cards
  c.fillStyle = '#1b130d'; c.fillRect(0, 0, n, n); c.save(); c.translate(n / 2, n / 2); c.scale(n / 128, n / 128); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = '#e6ecff'; c.fillStyle = '#e6ecff';
  const P = (...pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
  if (id === 'exit') { const g = c.createLinearGradient(0, -56, 0, 40); g.addColorStop(0, '#cfeeff'); g.addColorStop(1, '#9fdcff00'); c.fillStyle = g; P([-14, -56], [30, -56], [46, 30], [-30, 30]); c.fill(); c.fillStyle = '#e8dfc4'; for (let i = 0; i < 5; i++) c.fillRect(-40 + i * 16, 30 - i * 13, 80 - i * 16, 11); }
  else if (id === 'meters') { glyph(c, 'stamina', -54, -40, 30); c.fillStyle = '#9cab62'; c.fillRect(-14, -32, 40, 14); c.strokeStyle = '#e8dfc4'; c.lineWidth = 3; c.strokeRect(-18, -36, 66, 22); glyph(c, 'noise', -50, 0, 44, .5); glyph(c, 'fear', 4, 0, 44, .8, true); }
  else if (id === 'torch') { const g = c.createRadialGradient(-30, 0, 4, -30, 0, 84); g.addColorStop(0, '#fff1b8'); g.addColorStop(1, '#f5c54200'); c.fillStyle = g; P([-26, -6], [54, -40], [54, 40], [-26, 6]); c.fill(); c.fillStyle = '#f5c542'; c.fillRect(-52, -8, 28, 16); }
  else if (id === 'move') { c.fillStyle = '#e6ecff'; for (const [x, y, r] of [[-20, 26, -.3], [16, 4, .3], [-16, -24, -.3]]) { c.save(); c.translate(x, y); c.rotate(r); c.beginPath(); c.ellipse(0, 0, 9, 16, 0, 0, 7); c.ellipse(0, 22, 7, 7, 0, 0, 7); c.fill(); c.restore(); } }
  else if (id === 'hand') { drawItem(c, { id: 'stone' }, 0, -14, 30); P([-34, 10], [-22, 34], [22, 34], [34, 10]); c.stroke(); }
  else if (id === 'heart') { c.fillStyle = '#c4232b'; c.beginPath(); c.moveTo(0, 36); c.bezierCurveTo(-64, -6, -26, -48, 0, -18); c.bezierCurveTo(26, -48, 64, -6, 0, 36); c.fill(); c.strokeStyle = '#14161c'; c.lineWidth = 6; P([4, -26], [-8, -6], [8, 6], [-2, 32]); c.stroke(); }
  else if (id === 'page') { c.fillStyle = '#e8d9a8'; c.fillRect(-28, -38, 56, 76); c.fillStyle = '#8a7a55'; for (let i = 0; i < 5; i++) c.fillRect(-19, -26 + i * 12, i === 4 ? 22 : 38, 5); }
  else if (id === 'air') { c.strokeStyle = '#9adcf0'; for (const [x, y, r] of [[-8, 22, 18], [16, -8, 12], [-6, -32, 8]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); } }
  c.restore();
}
return { resize, buildTexture, helpIcon, draw, hud, hudUnit, portrait, drawItem, get W() { return W; }, get H() { return H; }, get scale() { return scale; } };
}
