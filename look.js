// What a player looks like: the choices in data/looks.json, and the big picture of them in the character editor.
// The game's own sprites take the same choices in iso.js. A look is plain data, so it can be saved and sent to a partner:
// { name, body, skin, hair, hairColor, beard, hat }, each the id of a row.
export function cleanLook(data, q) { // anything saved or received becomes a look this game can draw
  const D = data.looks, out = { name: String(q?.name ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, D.nameLength) };
  for (const [g, rows] of Object.entries(D.groups)) out[g] = rows.some(r => r.id === q?.[g]) ? q[g] : D.default[g]; return out;
}
export const choice = (data, look, group) => data.looks.groups[group].find(r => r.id === look[group]);
export const nameOf = (data, look) => look?.name || data.t('look.nameless');
export function randomLook(data, name) { const out = { name }; for (const [g, rows] of Object.entries(data.looks.groups)) out[g] = rows[Math.floor(Math.random() * rows.length)].id; if (out.body === 'f') out.beard = 'none'; return out; }

// What lies over the bare body, from the bottom up: [drawing, colour, the paleness it was drawn at]. blank: the Likeness, which has no face to put anything on
export function layersOf(data, look, blank = false) {
  const B = data.looks.base, hair = choice(data, look, 'hairColor').color, hat = choice(data, look, 'hat'), out = [];
  if (!blank) { out.push(['face', null]); const b = choice(data, look, 'beard').sheet; if (b) out.push([b, hair, B.hair]); }
  const h = choice(data, look, 'hair').sheet; if (h) out.push([h, hair, B.hair]); if (hat.sheet) out.push([hat.sheet, hat.color, B.hat]); return out;
}
export const skinOf = (data, look, blank = false) => [blank ? data.looks.likeness : choice(data, look, 'skin').color, data.looks.base.skin];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
export const toneOf = (color, base) => { const b = rgb(base); return rgb(color).map((v, i) => v / b[i]); }; // how much to multiply a pale drawing by

export function createPreview(canvas, data, folder = 'assets/iso/') { // the big picture: eight ways round, one strip of pictures for each thing worn
  const strips = new Map(), WAYS = 8; let look = null, way = 7, job = 0;
  const strip = n => { if (!strips.has(n)) strips.set(n, new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => { strips.delete(n); no(new Error(n)); }; i.src = `${folder}look-${n}.webp`; })); return strips.get(n); };
  const pad = document.createElement('canvas'), pen = pad.getContext('2d', { willReadFrequently: true });
  async function draw() {
    if (!look) return; const mine = ++job, want = [['body-' + look.body, null], ['skin-' + look.body, ...skinOf(data, look)], ...layersOf(data, look)], got = await Promise.all(want.map(([n]) => strip(n).catch(() => null))); if (mine !== job) return;
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height; ctx.clearRect(0, 0, W, H); const px = 420; pad.width = pad.height = px;
    got.forEach((img, i) => {
      if (!img) return; pen.clearRect(0, 0, px, px); pen.drawImage(img, way * px, 0, px, px, 0, 0, px, px); const [, color, base] = want[i];
      if (color) { const im = pen.getImageData(0, 0, px, px), d = im.data, m = toneOf(color, base); for (let k = 0; k < d.length; k += 4) if (d[k + 3]) { d[k] *= m[0]; d[k + 1] *= m[1]; d[k + 2] *= m[2]; } pen.putImageData(im, 0, 0); }
      const s = Math.min(W / 250, H / 372); ctx.drawImage(pad, 85, 16, 250, 388, (W - 250 * s) / 2, H - 388 * s + 8 * s, 250 * s, 388 * s);
    });
  }
  return { show(q) { look = q; draw(); }, turn(n) { way = (way + n + WAYS) % WAYS; draw(); } };
}
