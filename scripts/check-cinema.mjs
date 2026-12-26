// The intro and the outro: every picture, figure, sound and voice exists, every line has its words, panels stay on their page,
// and the one and two-player stories both run to the end. Run: node scripts/check-cinema.mjs
import { existsSync, readFileSync } from 'node:fs';
import { timeline, lookAt } from '../cinema.js';
const J = n => JSON.parse(readFileSync(`data/${n}.json`, 'utf8')), C = J('cinematics'), said = J('text').cinema.lines, sounds = readFileSync('audio.js', 'utf8'), errors = [], used = new Set();
const pic = n => { if (!existsSync(`assets/cinema/${n}.webp`)) errors.push(`assets/cinema/${n}.webp is missing`); };
for (const p of C.poses) for (const b of ['m', 'f']) pic(`figure-${p}-${b}`);
for (const [name, S] of Object.entries(C.scenes)) {
  if (S.card && !J('text').cinema[S.card.words]) errors.push(`text.json has no cinema.${S.card.words}`);
  for (const p of S.panels) {
    const [x, y, w, h] = p.box; pic(p.image); if (x < 0 || y < 0 || x + w > S.page[0] || y + h > S.page[1]) errors.push(`${p.id} is off the page`);
    if (Math.abs(w / h - p.size[0] / p.size[1]) > .02) errors.push(`${p.id}: the box is not the shape of its picture`);
    if (p.sound && !sounds.includes(`export function ${p.sound}(`)) errors.push(`${p.id}: audio.js has no sound "${p.sound}"`);
    for (const f of p.figures) if (!C.poses.includes(f.pose) || !['you', 'partner'].includes(f.who)) errors.push(`${p.id}: unknown figure ${f.who} ${f.pose}`);
    for (const l of p.lines) { used.add(l.id); if (!said[l.id]) errors.push(`text.json has no cinema.lines.${l.id}`); for (const f of Object.values(l.voice || {})) if (!existsSync(f)) errors.push(`${l.id}: ${f} is missing`); if (l.voice && !(l.voice.m && l.voice.f)) errors.push(`${l.id}: a voice needs both "m" and "f"`); }
    for (const [W, H] of [[390, 844], [844, 390], [1280, 720], [2560, 1080]]) for (const look of [p.from, p.to]) { const c = lookAt(p.box, look, W, H); if (!(c.s > 0) || c.x < x || c.x > x + w || c.y < y || c.y > y + h) errors.push(`${p.id}: the camera looks off the picture`); }
  }
  for (const n of [1, 2]) { const T = timeline(C, S, n); let at = 0; for (const p of T.panels) { if (p.start !== at || p.end <= p.open) errors.push(`${name}: ${p.id} is out of order`); at = p.end; for (const l of p.lines) if (l.to > p.end) errors.push(`${l.id} is cut off`); if (!p.figures.length) errors.push(`${p.id}: nobody is in it with ${n} player(s)`); } }
}
for (const id in said) if (!used.has(id)) errors.push(`text.json: nobody says cinema.lines.${id}`);
if (errors.length) { errors.forEach(e => console.error('cinema: ' + e)); process.exit(1); }
console.log('cinema OK: ' + Object.entries(C.scenes).map(([n, S]) => `${n} ${S.panels.length} pictures, ${[1, 2].map(p => Math.round(timeline(C, S, p).end)).join(' / ')} s`).join(', '));
