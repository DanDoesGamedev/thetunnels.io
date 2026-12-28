// The level rules of specs/level-rules.md that can be counted. A level with a `theme` in levels.json has been rebuilt to them, and breaking one is an error.
// The older levels are only listed. Run: node scripts/check-rules.mjs [--table: where everything first appears and returns] [--write: put that table in specs/level-rules.md]
import { readFileSync, writeFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { roads, routes } from '../story.js';
import { levelRules, mechanicsOf, whereabouts } from '../rules.js';
const data = loadData(), args = process.argv.slice(2), errors = [], notes = [];
data.levels.forEach((L, i) => { for (const e of levelRules(data, L)) (L.theme ? errors : notes).push(`${L.no} ${L.name}: ${e}`); });
const all = whereabouts(data), boss = new Set(roads(data).flat().flatMap(b => data.levels.findLast(L => L.biome.id === b).theme?.[0] || [])), told = new Set(); // whoever a last level is about may come only once
const note = s => { if (!told.has(s)) { told.add(s); notes.push(s); } };
for (const way of routes(data)) { // each way through the story has to keep the rules by itself
  const on = way.map(i => data.levels[i]), dark = on.findIndex((L, n) => n && ![L, on[n - 1]].some(q => mechanicsOf(data, q).some(m => m.light))); if (dark > 0) note(`${on[dark - 1].no} and ${on[dark].no}: nothing in either of them reacts to light`);
  for (const m of all) { const n = m.levels.filter(i => way.includes(i)); if (m.must && !boss.has(m.key) && n.length < 2 && !(m.levels.length > 1 && !n.length)) note(`${m.name}: ${n.length ? `only in ${data.levels[n[0]].name}` : 'in no level'} on the way through ${on.map(L => L.biome.name).filter((b, k, l) => l.indexOf(b) === k)[1]}, needs a second one`); }
}
if (data.levels.every(L => L.theme)) errors.push(...notes); // once every level is rebuilt, the rules for the whole story count too
if (args.includes('--table') || args.includes('--write')) {
  const rows = ['| What | First | Then |', '|---|---|---|', ...all.filter(m => m.levels.length).map(m => `| ${m.name} | ${data.levels[m.levels[0]].name} | ${m.levels.slice(1).map(l => data.levels[l].no).join(', ') || '**nowhere yet**'} |`)].join('\n');
  if (args.includes('--table')) console.log(rows + '\n\n' + notes.join('\n'));
  else { const f = 'specs/level-rules.md', s = readFileSync(f, 'utf8'); writeFileSync(f, s.slice(0, s.indexOf('<!-- table -->') + 14) + '\n' + rows + '\n'); }
}
if (errors.length) { console.error(errors.map(e => 'rules: ' + e).join('\n')); process.exit(1); }
console.log(`rules OK: ${data.levels.filter(L => L.theme).length} rebuilt levels, ${notes.length} notes on the older ones (--table shows them)`);
