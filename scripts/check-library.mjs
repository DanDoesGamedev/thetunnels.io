// The library must be fillable in one run: every creature is met in some level, has a diary page at or before the first
// level it appears in, and every page placed on a map has its own text. Also: every sound in audio.json has its file and a use. Run: node scripts/check-library.mjs
import { existsSync, readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { hintFor, rate } from '../library.js';
const { levels, creatures, diary } = loadData(), errors = [], count = (L, ch) => [...L.map, ...(L.under || [])].join('').split(ch).length - 1;
for (const c of creatures) {
  const first = levels.findIndex(L => count(L, c.id) || (L.timed || []).some(t => t.id === c.id)), page = Math.min(...diary.filter(d => d.creature === c.id).map(d => d.level));
  if (first < 0) errors.push(`${c.name} is never met`);
  if (page === Infinity) errors.push(`${c.name} has no diary page`);
  else if (first >= 0 && page > first) errors.push(`${c.name} is met in level ${first + 1} but its page is in level ${page + 1}`);
}
const all = loadData(), told = [...creatures, ...['items', 'objects', 'gates', 'floors', 'hazards', 'props'].flatMap(f => Object.values(all[f])), ...levels.filter(L => L.with?.[2] || L.with?.[1])]; // the Library says what a second player changes
for (const q of told) if (!q.two && !q.state && !q.mix && !q.parts) errors.push(`${q.name}: no "two", the line in the Library on what changes for two players`);
levels.forEach((L, i) => { const pages = diary.filter(d => d.level === i).length, spots = count(L, 'D'); if (pages !== spots) errors.push(`${L.name}: ${spots} page(s) on the map, ${pages} in diary.json`); });
// Every greyed-out entry hints at what it is without naming it, and every rating is a word
for (const file of ['creatures', 'items', 'objects', 'gates', 'floors', 'hazards', 'props']) for (const [ch, q] of Object.entries(all[file])) if (!q.state && !q.parts) { const hint = hintFor(all, file, q.id || ch, q); if (!hint) errors.push(`${q.name}: no "hint", the line its Library entry shows before you have met it`); else if (file === 'creatures' && hint.toLowerCase().includes(q.name.toLowerCase())) errors.push(`${q.name}: its hint gives away its name`); }
for (const [file, rows] of Object.entries(all.library.hints)) for (const k of Object.keys(rows)) if (!Object.entries(all[file]).some(([ch, q]) => (q.id || ch) === k)) errors.push(`library.json: a hint for ${file} "${k}", which does not exist`);
const D = creatures[0]; for (const s of all.library.stats) for (const f of s.from) if (typeof all.creatureDefaults[f.stat || f] !== 'number' && typeof D[f.stat || f] !== 'number') errors.push(`library.json: ${s.name} is worked out from "${f.stat || f}", which is not a number in the monster data`);
for (const s of all.library.stats) { const bands = new Set(creatures.map(c => rate(all, c).find(q => q.id === s.id).band)); for (const b of bands) if (!all.library.bands[b]) errors.push(`library.json: ${s.name} has no word for "${b}"`); if (bands.size < 2) errors.push(`library.json: every monster has the same ${s.name}`); }
const { sounds } = JSON.parse(readFileSync('data/audio.json', 'utf8')), names = new Set(['call', 'scrape', 'door', 'splash', 'cave', 'step.stone', ...creatures.map(c => 'voice.' + c.sound.voice), ...Object.values(loadData().floors).map(f => 'step.' + f.sound)]);
for (const [n, s] of Object.entries(sounds)) { if (!existsSync(s.file)) errors.push(`audio.json: ${s.file} does not exist`); if (!names.has(n)) errors.push(`audio.json: nothing plays "${n}"`); }
if (errors.length) { errors.forEach(e => console.error('library: ' + e)); process.exit(1); }
console.log(`library OK: ${creatures.length} creatures, ${diary.length} diary pages`);
