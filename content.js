// Turns the raw data/*.json rows into what the rules use. Shared by the browser and the test bot.
import { translate } from './lang.js';
import { numbered } from './story.js';

// Every file in data/ that the game reads. The browser, the test bot and the translation script all use this list; a new file goes here. `creature-defaults` is read as data.creatureDefaults
export const exitOf = (data, L) => { const all = data.exits.rows, own = all.filter(e => e.biomes.includes(L.biome?.id)); return L.exit?.id ? L.exit : all.find(e => e.id === L.exit) || (own.length ? own : all)[[...(L.name || L.title || '')].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7) % (own.length || all.length)]; }; // a level's kind of way out: its own, or one that fits its biome
export const FILES = ['tunables', 'levels', 'level-order', 'route', 'creatures', 'creature-defaults', 'diary', 'floors', 'hazards', 'props', 'items', 'objects', 'gates', 'biomes', 'exits', 'traits', 'help', 'difficulty', 'audio', 'generator', 'text', 'coop', 'phobia', 'looks', 'library', 'cinematics', 'credits', 'lang'];
export const keyFor = file => (file === 'creature-defaults' ? 'creatureDefaults' : file);

// A level's `name` is how other files find it, so it never changes. `title` is what the player reads: the same, unless translated. A diary page without an `id` is called after its level: "Footfalls/2"
export function titled(raw) {
  const n = {}; return { ...raw, levels: raw.levels.map(L => ({ ...L, title: L.title ?? L.name })), diary: raw.diary.map(d => { n[d.level] = (n[d.level] || 0) + 1; return { ...d, id: d.id ?? `${d.level}/${n[d.level]}` }; }) };
}

// Where a level's diary entries lie: the first parts near the way in, the later ones further off, and what two people left each other last of all. `D` on the map marks the places, `part` and `slip` in diary.json the order
export const pagesOf = (diary, n) => diary.filter(d => d.level === n).sort((a, b) => !!a.slip - !!b.slip || (a.part || 1) - (b.part || 1) || !a.creature - !b.creature);
export function pageSpots(rows) { // [[x, y]], in steps from the start. What cannot be walked to comes last
  const spots = [], steps = new Map(); let q = []; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'D') spots.push([x, y]); else if (c === 'S') { q.push([x, y]); steps.set(x + ',' + y, 0); } }));
  for (const [x, y] of q) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const c = rows[b]?.[a], k = a + ',' + b; if (!c || '#v/8ØДβδζρχφωσπЩЦ'.includes(c) || steps.has(k)) continue; steps.set(k, steps.get(x + ',' + y) + 1); q.push([a, b]); }
  const at = p => steps.get(p.join()) ?? 1e6; return spots.sort((a, b) => at(a) - at(b));
}

export const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m); // "{name} drained you" + { name } -> words
export function talker(data) { // t('think.air') -> the words in data/text.json. A list there means: pick one at random
  return (id, v) => { const q = id.split('.').reduce((o, k) => o?.[k], data.text); if (q === undefined) { console.error(`text.json has no "${id}"`); return id; } return fill(Array.isArray(q) ? q[Math.floor(Math.random() * q.length)] : q, v); };
}
export const fullCreature = (c, data) => ({ ...data.creatureDefaults, ...c, text: { ...data.creatureDefaults.text, ...c.text } }); // what a monster does not set comes from data/creature-defaults.json

// Settings > Arachnophobia (data/phobia.json). `data.tame` is this screen's own choice: only words and pictures change, never the rules, so two players can differ.
export const tameShape = (data, def) => (data.tame && data.phobia.shapes[def.shape]) || def.shape;
export function tameWords(data, text) {
  if (!data.tame || !text) return text; const W = data.phobia.words;
  return text.replace(/\p{L}+/gu, w => { const to = W[w.toLowerCase()]; return !to ? w : w[0] === w[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to; });
}

export function traitConflicts(traits, table) { // pairs that cannot live in one body
  const out = [];
  for (const a of traits) {
    if (!table[a]) out.push(`${a} (unknown trait)`);
    for (const b of traits) if (a < b && (table[a]?.conflicts.includes(b) || table[b]?.conflicts.includes(a) || table[a]?.alone && !table[b]?.body || table[b]?.alone && !table[a]?.body)) out.push(`${a} + ${b}`);
    if (table[a]?.needs && !traits.includes(table[a].needs)) out.push(`${a} needs ${table[a].needs}`);
  }
  return out;
}

const blend = (a, b) => '#' + [1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');

// Two monsters in one body: every trait of both. Looks and sounds like the first, glows like the second.
export function combine(a, b, table, extra = {}) {
  const traits = [...new Set([...a.traits, ...b.traits])];
  if (traitConflicts(traits, table).length) return null;
  return { ...b, ...a, id: extra.id ?? a.id + b.id, color: blend(a.color, b.color), aura: b.color, speed: Math.round((a.speed + b.speed) * 5) / 10,
    rule: traits.map(t => table[t].text).join(' '), touch: ['kill', 'drain', 'bump'].find(t => a.touch === t || b.touch === t), eats: (a.eats !== false || b.eats !== false), wakes: a.wakes !== false && b.wakes !== false,
    call: Math.max(a.call || 0, b.call || 0), ...Object.fromEntries(['lightSight', 'darkSight', 'hearMult'].map(k => [k, Math.max(a[k] || 0, b[k] || 0)])), // the better of the two
    ...extra, traits, parts: [a.id, b.id] };
}

// Difficulty presets are rows of overrides for tunables.json (data/difficulty.json). T is changed in place, so everything reading it follows.
export function applyDifficulty(data, id, extra) { // extra: more overrides on top, e.g. co-op's
  const d = data.difficulty?.find(q => q.id === id) || data.difficulty?.find(q => q.default); if (!d) return null;
  for (const k in data.T) delete data.T[k];
  Object.assign(data.T, data.tunables, d.tunables, extra); data.currentDifficulty = d; return d;
}

export function prepareData(raw, difficulty, words) { // words: a translation (lang.js)
  raw = titled(raw); if (words) { const plain = prepareData(raw, difficulty), data = prepareData(translate(raw, words), difficulty); data.plain = plain; return data; } // `plain`: what two players in different languages have in common
  const data = { ...raw, T: { ...raw.tunables } }; data.t = talker(data); const base = Object.fromEntries(raw.creatures.map(c => [c.id, c]));
  data.creatures = raw.creatures.map(c => {
    if (!c.mix) return c;
    const made = combine(base[c.mix[0]], base[c.mix[1]], raw.traits, c); if (!made) throw new Error(`creatures.json: ${c.name} mixes traits that conflict`);
    return made;
  });
  // The order levels are played in is a list of names (data/level-order.json), and a diary page names its level, so a new one moves nothing else
  const at = L => { const i = (raw['level-order'] || []).indexOf(L.name); return i < 0 ? Infinity : i; }; data.levels = [...raw.levels].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
  data.levels = data.levels.map(L => ({ ...L, biome: raw.biomes.rows.find(b => b.levels.includes(L.name)) || raw.biomes.rows[0] }));
  numbered(data).forEach((no, i) => { data.levels[i].no = no; });
  data.diary = raw.diary.map(d => { const level = data.levels.findIndex(L => L.name === d.level); if (level < 0) throw new Error(`diary.json: there is no level called "${d.level}"`); return { ...d, level }; });
  applyDifficulty(data, difficulty);
  return data;
}
