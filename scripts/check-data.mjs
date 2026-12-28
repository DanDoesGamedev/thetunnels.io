// Everything a designer changes must live in data/. Run: node scripts/check-data.mjs
// Words: every one the code asks for is in data/text.json, none there is unused, and no sentence is written in the code.
// Monsters: every stat in creatures.json is one the game knows (so a typo cannot pass silently) and is the right kind of value.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readData } from './lib/bot.mjs';
import { titled } from '../content.js';
import { eachWord, wordsIn } from '../lang.js';
const J = n => JSON.parse(readFileSync(`data/${n}.json`, 'utf8')), files = ['game', 'sim', 'gems', 'iso-gems', 'mimics', 'forest', 'iso-forest', 'gen', 'hud', 'render', 'iso', 'content', 'map', 'mine', 'coop', 'link', 'rot', 'hunters', 'beasts', 'swimmers', 'cold', 'mirror', 'lang', 'library', 'cinema', 'title', 'menu', 'settings', 'look', 'cards', 'readouts', 'stick', 'climb', 'bot', 'rules', 'plants', 'iso-plants', 'fungal', 'iso-fungal', 'heat', 'heat-page', 'custom', 'editor'], errors = [];
const code = Object.fromEntries(files.map(f => [f, readFileSync(f + '.js', 'utf8').replace(/^\s*\/\/.*$/gm, '')])), all = Object.values(code).join('\n') + ['index.html', 'heat.html', 'editor.html'].map(f => readFileSync(f, 'utf8')).join('\n'), text = J('text');

const has = id => id.split('.').reduce((o, k) => o?.[k], text) !== undefined, need = (id, where) => { if (!has(id)) errors.push(`${where} asks for "${id}", which is not in text.json`); };
const calls = (src, name) => [...src.matchAll(new RegExp(`\\b${name}\\(([^()]*(?:\\([^()]*\\))?[^()]*)`, 'g'))].flatMap(m => [...m[1].split('{')[0].replace(/=== '\w+'/g, '').matchAll(/'([\w.]+)'(?!\s*\+)/g)].map(q => q[1]));
for (const f of files) for (const n of ['data\\.t', 'words', 't']) for (const id of calls(code[f], n)) if (f !== 'hud' && Object.keys(text).includes(id.split('.')[0]) && id.includes('.') && !id.endsWith('.')) need(id, f + '.js');
for (const id of calls(code.sim, 'think')) need('think.' + id, 'sim.js'); for (const id of calls(code.sim, 'tell')) need('tell.' + id, 'sim.js'); for (const id of calls(code.hud, 'words')) need('hud.' + id, 'hud.js');
for (const m of all.matchAll(/data-(?:t|spoken)="([\w.]+)"/g)) need(m[1], 'index.html');
for (const [group, rows] of Object.entries(text)) if (!['controls', 'screens', 'readouts', 'runes', 'rules'].includes(group)) for (const k of Object.keys(rows)) if (!new RegExp(`['".]${k}['".]`).test(all)) errors.push(`text.json: nothing uses ${group}.${k}`);
for (const [f, src] of Object.entries(code)) for (const line of src.split('\n')) if (!/console\.|new Error/.test(line)) for (const [q] of line.matchAll(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g)) if (/^.[A-Z*][\w*']*[!.?,:]? .*[a-z]{2}/.test(q)) errors.push(`${f}.js has words in the code: ${q.slice(0, 50)}`);

for (const [f, src] of Object.entries(code)) for (const [q] of src.matchAll(/(?:textContent|innerText|placeholder|title|alt)(?: = |: )(?:'[^']*[A-Za-z]{2}[^']*'|"[^"]*[A-Za-z]{2}[^"]*")|setAttribute\('aria-label', '[^']+'/g)) errors.push(`${f}.js types a word a player sees: ${q.slice(0, 60)}`);
{ const page = readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<(head|script|style)[\s\S]*?<\/\1>/g, '').replace('<p id="loading">Loading…</p>', ''); // shown before any word has loaded
  for (const [, q] of page.matchAll(/>([^<>]*[A-Za-z][^<>]*)</g)) errors.push(`index.html types a word a player sees: ${q.trim().slice(0, 50)}`); for (const [q] of page.matchAll(/\s(?:placeholder|title|alt|aria-label)="[^"]*[A-Za-z][^"]*"/g)) errors.push(`index.html types a word a player sees:${q}`); }

const D = J('creature-defaults'), REQUIRED = { id: 'string', name: 'string', color: 'string', shape: 'string', touch: 'string', rule: 'string', lore: 'string', speed: 'number', lightSight: 'number', darkSight: 'number', hearMult: 'number', traits: 'object', sound: 'object' }, OTHER = ['mix', 'timed', 'two', 'hint'], traits = J('traits'), kind = v => (Array.isArray(v) ? 'list' : typeof v);
for (const c of J('creatures')) {
  if (!c.mix) for (const [k, t] of Object.entries(REQUIRED)) if (typeof c[k] !== t) errors.push(`${c.name}: "${k}" is missing or not a ${t}`);
  for (const [k, v] of Object.entries(c)) if (k in D) { if (D[k] !== null && kind(v) !== kind(D[k])) errors.push(`${c.name}: "${k}" should be a ${kind(D[k])}`); } else if (!(k in REQUIRED) && !OTHER.includes(k)) errors.push(`${c.name}: the game does not know a stat called "${k}"`);
  for (const k of Object.keys(c.text || {})) if (!(k in D.text)) errors.push(`${c.name}: no message called "${k}"`);
  if (c.touch && !['kill', 'drain', 'bump', 'none'].includes(c.touch)) errors.push(`${c.name}: touch is "kill" (it bites), "drain" (it takes torch charge) "bump" (it knocks you) or "none"`);
}
for (const k of Object.keys(D)) if (k !== 'text' && k !== 'endlessOnly' && !new RegExp(`\\b(D|def|c)\\.${k}\\b`).test(code.sim + code.iso + code.game + code.hunters + code.beasts + code.swimmers + code.mimics + code.fungal + code.rules + code.forest + code.render)) errors.push(`creature-defaults.json: nothing uses "${k}"`);
for (const k of Object.keys(traits)) if (k !== 'amphibious' && k !== 'drawnToLight' && !all.includes(`'${k}'`)) errors.push(`traits.json: nothing uses "${k}"`);
for (const L of J('levels')) for (const s of L.strays || []) { const c = J('creatures').find(q => q.id === s.id); if (!c?.traits?.includes('amphibious')) errors.push(`${L.name}: only an amphibious monster can crawl out of the water, not ${c?.name || s.id}`); if (L.map[s.y]?.[s.x] !== '.') errors.push(`${L.name}: the stray ${c?.name} is not on open floor`); }
// Every sentence in the data can be translated: data/lang.json says where they all are, and it names no place that is empty
const raw = titled(readData()), told = new Set(), { words, languages } = raw.lang; eachWord(raw, words, k => told.add(k));
{ const silent = structuredClone(raw); eachWord(silent, words, (k, t, put) => put('')); delete silent.lang; const look = (o, at) => { if (typeof o === 'string') { if (/[a-z]{2} [a-z]/i.test(o)) errors.push(`${at} looks like words, but data/lang.json does not list it: ${o.slice(0, 40)}`); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['note', '_about', 'map', 'under', 'id', 'name', 'level', 'levels', 'level-order'].includes(k)) look(v, `${at}.${k}`); }; look(silent, 'data'); }
for (const [f, paths] of Object.entries(words)) for (const p of paths) if (!p.endsWith('hint') && !Object.keys(wordsIn(raw, { [f]: [p] })).length) errors.push(`lang.json: there are no words at ${f} ${p}`);
for (const { id } of languages) if (id !== 'en') { if (!existsSync(`data/lang/${id}.json`)) { errors.push(`lang.json: data/lang/${id}.json does not exist`); continue; } const table = JSON.parse(readFileSync(`data/lang/${id}.json`, 'utf8')); let left = 0; eachWord(raw, words, (k, t) => { const q = table[k]; if (q?.en !== t || !q.to) return left++; for (const [hole] of t.matchAll(/\{\w+\}/g)) if (!q.to.includes(hole)) errors.push(`${id}: ${k} has lost ${hole}`); }); if (left) console.log(`${id}: ${left} lines not translated yet, shown in English`); }
for (const f of existsSync('data/lang') ? readdirSync('data/lang') : []) if (!languages.some(l => f === l.id + '.json')) errors.push(`data/lang/${f}: lang.json does not list this language`);
if (errors.length) { errors.forEach(e => console.error('data: ' + e)); process.exit(1); }
console.log(`data OK: ${Object.values(text).reduce((n, g) => n + Object.keys(g).length, 0)} texts, ${Object.keys(D).length + 3} monster stats, none in the code; ${told.size} lines to translate per language`);
