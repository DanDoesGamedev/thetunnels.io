// The level rules of specs/level-rules.md that can be counted. A level with a `theme` in levels.json has been rebuilt to them, and breaking one is an error.
// The older levels are only listed. Run: node scripts/check-rules.mjs [--table: where everything first appears and returns] [--write: put that table in specs/level-rules.md]
import { readFileSync, writeFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { levelRules, mechanicsOf, whereabouts } from '../rules.js';
const data = loadData(), args = process.argv.slice(2), errors = [], notes = [];
data.levels.forEach((L, i) => { for (const e of levelRules(data, L)) (L.theme ? errors : notes).push(`${i + 1} ${L.name}: ${e}`); });
const all = whereabouts(data), dark = data.levels.findIndex((L, i) => i && ![L, data.levels[i - 1]].some(q => mechanicsOf(data, q).some(m => m.light))); if (dark > 0) notes.push(`${dark} and ${dark + 1}: nothing in either of them reacts to light`);
const once = all.filter(m => m.must && m.levels.length < 2); for (const m of once) notes.push(`${m.name}: ${m.levels.length ? `only in ${data.levels[m.levels[0]].name}` : 'in no level'}, needs a second one`);
if (data.levels.every(L => L.theme)) errors.push(...notes); // once every level is rebuilt, the rules for the whole story count too
if (args.includes('--table') || args.includes('--write')) {
  const rows = ['| What | First | Then |', '|---|---|---|', ...all.filter(m => m.levels.length).map(m => `| ${m.name} | ${data.levels[m.levels[0]].name} | ${m.levels.slice(1).map(l => l + 1).join(', ') || '**nowhere yet**'} |`)].join('\n');
  if (args.includes('--table')) console.log(rows + '\n\n' + notes.join('\n'));
  else { const f = 'specs/level-rules.md', s = readFileSync(f, 'utf8'); writeFileSync(f, s.slice(0, s.indexOf('<!-- table -->') + 14) + '\n' + rows + '\n'); }
}
if (errors.length) { console.error(errors.map(e => 'rules: ' + e).join('\n')); process.exit(1); }
console.log(`rules OK: ${data.levels.filter(L => L.theme).length} rebuilt levels, ${notes.length} notes on the older ones (--table shows them)`);
