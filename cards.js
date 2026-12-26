// The pictures on the level select: an ink sketch of the tunnel, with the shadows of what waits in it. Drawn from the level's
// own rows, so a level or a monster that changes changes its picture. The outlines come from scripts/art/make-portraits.py.
import { tameShape } from './content.js';
const INK = '38, 24, 14', TAU = Math.PI * 2;
const seeded = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9 | 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; }; };

export function monstersIn(data, L) { // the ids in a level, the ones met here for the first time in front
  const inside = q => { const n = new Map(), add = id => { if (data.creatures.some(c => c.id === id)) n.set(id, (n.get(id) || 0) + 1); }; for (const r of [...q.map, ...(q.under || [])]) for (const ch of r) add(ch); for (const [, , ch] of q.with?.[1] || []) add(ch); for (const t of [...(q.timed || []), ...(q.strays || [])]) add(t.id); return n; };
  const here = inside(L), before = new Set(data.levels.slice(0, data.levels.indexOf(L)).flatMap(q => [...inside(q).keys()])), fresh = id => (before.has(id) ? 0 : 1); return [...here.keys()].sort((a, b) => fresh(b) - fresh(a) || here.get(b) - here.get(a));
}

export function createCards(data, art) {
  const strip = new Image(), ready = new Promise(done => { strip.onload = () => done(true); strip.onerror = () => done(false); }); strip.src = art.folder + art.silhouettes.file;
  function shadow(c, id, x, foot, tall, alpha, rnd, flip) {
    const def = data.creatures.find(q => q.id === id), name = art.creatures[tameShape(data, def)], n = art.silhouettes.order.indexOf(name), px = art.silhouettes.px; c.save(); c.globalAlpha = alpha; c.fillStyle = c.strokeStyle = `rgb(${INK})`; c.translate(x, foot);
    if (def.cloud || n < 0) { for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI, r = tall * (.2 + .4 * rnd()); c.globalAlpha = alpha * .3; c.beginPath(); c.arc(Math.cos(a) * r * 1.5, -Math.sin(a) * r - tall * .1, tall * (.12 + .16 * rnd()), 0, TAU); c.fill(); } }
    else if (art.sprites[name]?.spine) { c.lineCap = 'round'; for (let i = 0; i < 40; i++) { const t = i / 40, r = tall * .15 * Math.min(1, 1.5 - t * 1.4, .5 + t * 9); c.beginPath(); c.arc((t - .42) * tall * 2.3, -r - tall * .14 - Math.sin(t * 9) * tall * .15 * (1 - t * .4) - (t < .12 ? tall * .2 * (1 - t / .12) : 0), r, 0, TAU); c.fill(); } } // the long one: its sheet has only a head
    else { const k = tall / px * 1.75; if (flip) c.scale(-1, 1); if (art.sprites[name]?.hangs) { c.translate(0, -tall * 1.05); c.fillRect(-1, -tall * .9, 2, tall * .6); } c.drawImage(strip, n * px, 0, px, px, -px * k / 2, -px * k, px * k, px * k); }
    c.restore();
  }
  return async function card(canvas, L) {
    await ready; const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, rnd = seeded(L.name), kind = L.biome.id, tint = kind === 'flooded' ? '52, 84, 92' : kind === 'crystal' ? '92, 70, 122' : kind === 'mines' ? '122, 78, 36' : '110, 84, 52'; c.clearRect(0, 0, W, H);
    const cx = W * (.44 + .12 * rnd()), floor = H * .84, mouth = (k, rough) => { const pts = [], n = 40; for (let i = 0; i <= n; i++) { const a = Math.PI - i / n * Math.PI, j = 1 + (rnd() - .5) * rough; pts.push([cx + Math.cos(a) * W * .4 * k * j, floor - Math.sin(a) * H * .7 * k * j]); } return pts; };
    const round = (pts, fill) => { c.beginPath(); c.rect(0, 0, W, H); c.moveTo(...pts[0]); pts.forEach(p => c.lineTo(...p)); c.lineTo(pts.at(-1)[0] + W * .05, floor + H * .06 * rnd()); c.lineTo(pts[0][0] - W * .05, floor + H * .05); c.closePath(); c.fillStyle = fill; c.fill('evenodd'); };
    const glow = c.createRadialGradient(cx, floor - H * .3, 0, cx, floor - H * .3, W * .5); glow.addColorStop(0, `rgba(${tint}, .06)`); glow.addColorStop(1, `rgba(${tint}, .62)`); c.fillStyle = glow; c.fillRect(0, 0, W, H);
    for (const [k, r, a] of [[.62, .16, .16], [.82, .2, .3], [1.04, .24, .55], [1.2, .2, .6]]) round(mouth(k, r), `rgba(${INK}, ${a})`); // nearer rock is darker
    c.strokeStyle = `rgba(${INK}, .55)`; c.lineWidth = W / 260; for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI, k = .84 + rnd() * .3, x = cx + Math.cos(a) * W * .4 * k, y = floor - Math.sin(a) * H * .7 * k, l = W * (.015 + .03 * rnd()); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l + l * .5, y - Math.sin(a) * l + l * .4); c.stroke(); } // pen strokes
    const ground = c.createLinearGradient(0, floor - H * .05, 0, H); ground.addColorStop(0, `rgba(${INK}, .25)`); ground.addColorStop(1, `rgba(${INK}, .85)`); c.fillStyle = ground; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 24; i++) c.lineTo(i / 24 * W, floor + (rnd() - .5) * H * .03); c.lineTo(W, H); c.fill();
    if (kind === 'mines') { c.fillStyle = `rgba(${INK}, .8)`; const w = W * .29, t = H * .66; for (const q of [-1, 1]) { c.save(); c.translate(cx + q * w, floor); c.rotate(q * .06); c.fillRect(-W * .014, -t, W * .028, t); c.restore(); } c.save(); c.translate(cx, floor - t); c.rotate((rnd() - .5) * .07); c.fillRect(-w * 1.16, -H * .035, w * 2.32, H * .055); c.restore(); }
    if (kind === 'crystal') for (let i = 0; i < 11; i++) { const a = .1 + rnd() * 2.95, x = cx + Math.cos(a) * W * .36, y = floor - Math.sin(a) * H * .62, l = H * (.1 + .16 * rnd()), b = Math.atan2(floor - H * .3 - y, cx - x) + (rnd() - .5) * .7, w = l * .2; c.save(); c.translate(x, y); c.rotate(b); c.beginPath(); c.moveTo(-l * .3, -w); c.lineTo(l * .6, -w * .8); c.lineTo(l, 0); c.lineTo(l * .6, w * .8); c.lineTo(-l * .3, w); c.closePath(); c.fillStyle = `rgba(214, 196, 236, .8)`; c.fill(); c.strokeStyle = `rgba(${INK}, .8)`; c.stroke(); c.beginPath(); c.moveTo(-l * .3, 0); c.lineTo(l, 0); c.stroke(); c.restore(); }
    if (kind === 'tunnels') { c.fillStyle = `rgba(${INK}, .72)`; for (let i = 0; i < 9; i++) { const a = .5 + rnd() * 2.1, x = cx + Math.cos(a) * W * .37, y = floor - Math.sin(a) * H * .7, l = H * (.08 + .16 * rnd()); c.beginPath(); c.moveTo(x - l * .2, y - l * .3); c.lineTo(x + l * .2, y - l * .3); c.lineTo(x + l * .02, y + l); c.fill(); } }
    monstersIn(data, L).slice(0, 3).reverse().forEach((id, i, all) => { const front = i === all.length - 1; shadow(c, id, cx + (front ? 0 : (i % 2 ? 1 : -1) * W * .17), front ? floor + H * .05 : floor - H * .03, H * (front ? .56 : .36), front ? .95 : .5, rnd, i % 2 === 1); });
    if (kind === 'flooded') { c.fillStyle = 'rgba(58, 96, 104, .62)'; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 40; i++) c.lineTo(i / 40 * W, floor - H * .015 + Math.sin(i * .9) * H * .008); c.lineTo(W, H); c.fill(); c.strokeStyle = 'rgba(232, 226, 200, .55)'; for (let i = 0; i < 12; i++) { const x = rnd() * W, y = floor + H * .03 + rnd() * H * .11, l = W * (.03 + .07 * rnd()); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - H * .014, x + l, y); c.stroke(); } }
  };
}
