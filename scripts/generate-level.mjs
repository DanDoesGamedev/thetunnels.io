// Prints a generated level. Run: node scripts/generate-level.mjs [depth] [seed] [--json]
// --json prints a row ready to paste into data/levels.json. The rules are in data/generator.json.
import { loadData } from './lib/bot.mjs';
import { generateLevel } from '../gen.js';
const args = process.argv.slice(2), [depth = 1, seed = 1] = args.filter(a => /^\d+$/.test(a)).map(Number), L = generateLevel(loadData(), { depth, seed });
if (args.includes('--json')) console.log(JSON.stringify(L, null, 1));
else { console.log(`${L.name} (depth ${depth}, seed ${seed}, found on try ${L.tries})\n${L.map.join('\n')}`); if (L.under) console.log('\nunder water\n' + L.under.join('\n')); if (L.timed.length) console.log('late arrivals:', L.timed); if (L.hints) console.log(L.hints[0].text); }
