// The library must be fillable in one run: every creature is met in some level, has a diary page at or before the first
// level it appears in, and every page placed on a map has its own text. Also: every sound in audio.json has its file and a use. Run: node scripts/check-library.mjs
import { existsSync, readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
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
const { sounds } = JSON.parse(readFileSync('data/audio.json', 'utf8')), names = new Set(['call', 'scrape', 'door', 'splash', 'cave', 'step.stone', ...creatures.map(c => 'voice.' + c.sound.voice), ...Object.values(loadData().floors).map(f => 'step.' + f.sound)]);
for (const [n, s] of Object.entries(sounds)) { if (!existsSync(s.file)) errors.push(`audio.json: ${s.file} does not exist`); if (!names.has(n)) errors.push(`audio.json: nothing plays "${n}"`); }
if (errors.length) { errors.forEach(e => console.error('library: ' + e)); process.exit(1); }
console.log(`library OK: ${creatures.length} creatures, ${diary.length} diary pages`);
