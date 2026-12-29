// The library must be fillable in one run: every creature is met in some level, has a diary page at or before the first
// level it appears in, and every page placed on a map has its own text. Also: every sound in audio.json has its file and a use. Run: node scripts/check-library.mjs
import { existsSync, readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { entriesOf, hintFor, rate } from '../library.js';
import { routes } from '../story.js';
import { bornIn } from '../rules.js';
const all = loadData(), { levels, creatures, diary } = all, errors = [], count = (L, ch) => [...L.map, ...(L.under || [])].join('').split(ch).length - 1;
for (const c of creatures) {
  if (c.endlessOnly) { if (levels.some(L => count(L, c.id))) errors.push(`${c.name} is in a level now: take "endlessOnly" off its row, and give it its diary pages`); continue; } // waiting for the levels of its biome
  const first = levels.findIndex(L => count(L, c.id) || (L.timed || []).some(t => t.id === c.id) || bornIn(all, L).includes(c.id)), page = Math.min(...diary.filter(d => d.creature === c.id).map(d => d.level));
  if (first < 0) errors.push(`${c.name} is never met`);
  if (page === Infinity) errors.push(`${c.name} has no diary page`);
  else if (first >= 0 && page > first) errors.push(`${c.name} is met in level ${first + 1} but its page is in level ${page + 1}`);
}
const ways = routes(all), sameWay = (a, b) => ways.some(w => w.includes(a) && w.includes(b)), things = new Set([...creatures.map(c => c.id), ...['items', 'objects', 'gates', 'floors', 'hazards', 'props'].flatMap(f => Object.entries(all[f]).map(([ch, q]) => q.id || ch))]);
// An entry is about one thing, its parts are numbered from 1, and a part never lies in an earlier level than the one before it. Monsters have two or three
for (const d of diary) { const key = d.creature || d.about; if (!things.has(key)) errors.push(`diary.json: ${d.id} is about "${key}", which does not exist`); if (!d.slip && !d.part) errors.push(`diary.json: ${d.id} has no "part"`); }
for (const key of things) { const e = entriesOf(all, key); e.forEach((d, i) => { if (d.part !== i + 1) errors.push(`diary.json: the parts about "${key}" are not 1 to ${e.length}`); if (i && d.level < e[i - 1].level && sameWay(d.level, e[i - 1].level)) errors.push(`diary.json: ${d.id} lies before the part it follows`); }); }
for (const c of creatures) if (!c.endlessOnly && entriesOf(all, c.id).length < 2) errors.push(`${c.name} has fewer than two diary entries`);
// The days written in the pages never run backwards on any way through the story (one day of give inside a level)
for (const way of ways) { let last = 0; for (const i of way) { const days = diary.filter(d => d.level === i).map(d => +(d.text.match(/^Day (\d+)/)?.[1] ?? NaN)).filter(n => !Number.isNaN(n)); if (days.length && Math.min(...days) < last) errors.push(`diary.json: ${levels[i].name} is dated Day ${Math.min(...days)}, after Day ${last}`); last = Math.max(last, ...days); } }
levels.forEach((L, i) => { const pages = diary.filter(d => d.level === i).length, spots = count(L, 'D'); if (pages !== spots) errors.push(`${L.name}: ${spots} page(s) on the map, ${pages} in diary.json`); });
// Every greyed-out entry hints at what it is without naming it, and every rating is a word
for (const file of ['creatures', 'items', 'objects', 'gates', 'floors', 'hazards', 'props']) for (const [ch, q] of Object.entries(all[file])) if (!q.state && !q.parts) { const hint = hintFor(all, file, q.id || ch, q); if (!hint) errors.push(`${q.name}: no "hint", the line its Library entry shows before you have met it`); else if (file === 'creatures' && hint.toLowerCase().includes(q.name.toLowerCase())) errors.push(`${q.name}: its hint gives away its name`); }
for (const [file, rows] of Object.entries(all.library.hints)) for (const k of Object.keys(rows)) if (!Object.entries(all[file]).some(([ch, q]) => (q.id || ch) === k)) errors.push(`library.json: a hint for ${file} "${k}", which does not exist`);
const D = creatures[0]; for (const s of all.library.stats) for (const f of s.from) if (typeof all.creatureDefaults[f.stat || f] !== 'number' && typeof D[f.stat || f] !== 'number') errors.push(`library.json: ${s.name} is worked out from "${f.stat || f}", which is not a number in the monster data`);
for (const s of all.library.stats) { const bands = new Set(creatures.map(c => rate(all, c).find(q => q.id === s.id).band)); for (const b of bands) if (!all.library.bands[b]) errors.push(`library.json: ${s.name} has no word for "${b}"`); if (bands.size < 2) errors.push(`library.json: every monster has the same ${s.name}`); }
const audio = JSON.parse(readFileSync('data/audio.json', 'utf8')), { sounds } = audio;
for (const [n, s] of Object.entries(sounds)) { if (s.file && !existsSync(s.file)) errors.push(`audio.json: ${s.file} does not exist`); if (!s.name || !s.bus) errors.push(`audio.json: "${n}" needs a name and a bus`); }
// every name the code or the data asks for has a row, so it shows in the sound test
const asked = [...creatures.map(c => 'voice.' + c.sound.voice), ...Object.values(loadData().floors).map(f => 'step.' + f.sound), ...Object.values(audio.cast).flatMap(c => [c.voice, c.alert, c.roar, c.wall, ...(c.step || []), ...(c.charge || [])]).filter(Boolean), ...[...readFileSync('audio.js', 'utf8').matchAll(/(?:sample|made|heard|once)\('([a-z][a-z.]*)'[,)]/g)].map(m => m[1])];
for (const n of new Set(asked)) if (!n.endsWith('.') && !sounds[n]) errors.push(`audio.json: no row for "${n}"`);
if (errors.length) { errors.forEach(e => console.error('library: ' + e)); process.exit(1); }
console.log(`library OK: ${creatures.length} creatures, ${diary.length} diary pages`);
