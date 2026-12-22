// The library must be fillable in one run: every creature is met in some level, has a diary page at or before the first
// level it appears in, and every page placed on a map has its own text. Run: node scripts/check-library.mjs
import { loadData } from './lib/bot.mjs';
const { levels, creatures, diary } = loadData(), errors = [], count = (L, ch) => [...L.map, ...(L.under || [])].join('').split(ch).length - 1;
for (const c of creatures) {
  const first = levels.findIndex(L => count(L, c.id) || (L.timed || []).some(t => t.id === c.id)), page = Math.min(...diary.filter(d => d.creature === c.id).map(d => d.level));
  if (first < 0) errors.push(`${c.name} is never met`);
  if (page === Infinity) errors.push(`${c.name} has no diary page`);
  else if (first >= 0 && page > first) errors.push(`${c.name} is met in level ${first + 1} but its page is in level ${page + 1}`);
}
levels.forEach((L, i) => { const pages = diary.filter(d => d.level === i).length, spots = count(L, 'D'); if (pages !== spots) errors.push(`${L.name}: ${spots} page(s) on the map, ${pages} in diary.json`); });
if (errors.length) { errors.forEach(e => console.error('library: ' + e)); process.exit(1); }
console.log(`library OK: ${creatures.length} creatures, ${diary.length} diary pages`);
