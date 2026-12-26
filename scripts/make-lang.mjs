// Makes or refreshes a translation file. Keeps what is translated, adds what is new, and blanks what the English has changed under.
// Run: node scripts/make-lang.mjs fr   then fill in every empty "to" in data/lang/fr.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readData } from './lib/bot.mjs';
import { titled } from '../content.js';
import { wordsIn } from '../lang.js';
const id = process.argv[2]; if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(id || '') || id === 'en') { console.error('Which language? For example: node scripts/make-lang.mjs fr'); process.exit(1); }
const file = `data/lang/${id}.json`, was = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, raw = titled(readData()), out = {}; let left = 0;
for (const [k, en] of Object.entries(wordsIn(raw, raw.lang.words))) { const same = was[k]?.en === en; out[k] = { en, to: same ? was[k].to : '' }; if (!same && was[k]?.to) out[k].was = was[k].to; if (!out[k].to) left++; }
mkdirSync('data/lang', { recursive: true }); writeFileSync(file, '{\n' + Object.entries(out).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
console.log(`${file}: ${Object.keys(out).length} lines, ${left} to translate`);
