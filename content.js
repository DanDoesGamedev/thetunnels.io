// Turns the raw data/*.json rows into what the rules use. Shared by the browser and the test bot.

export function traitConflicts(traits, table) { // pairs that cannot live in one body
  const out = [];
  for (const a of traits) {
    if (!table[a]) out.push(`${a} (unknown trait)`);
    for (const b of traits) if (a < b && (table[a]?.conflicts.includes(b) || table[b]?.conflicts.includes(a))) out.push(`${a} + ${b}`);
    if (table[a]?.needs && !traits.includes(table[a].needs)) out.push(`${a} needs ${table[a].needs}`);
  }
  return out;
}

const blend = (a, b) => '#' + [1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');

// Two monsters in one body: every trait of both. Looks and sounds like the first, glows like the second.
export function combine(a, b, table, extra = {}) {
  const traits = [...new Set([...a.traits, ...b.traits])];
  if (traitConflicts(traits, table).length) return null;
  return { ...b, ...a, id: extra.id ?? a.id + b.id, name: `${b.name}-${a.name}`, color: blend(a.color, b.color), aura: b.color, speed: Math.round((a.speed + b.speed) * 5) / 10,
    rule: traits.map(t => table[t].text).join(' '), lore: `Part ${a.name}, part ${b.name}.`, touch: a.touch === 'kill' || b.touch === 'kill' ? 'kill' : 'drain', eats: a.eats !== false || b.eats !== false, wakes: a.wakes !== false && b.wakes !== false,
    call: Math.max(a.call || 0, b.call || 0), ...extra, traits, parts: [a.id, b.id] };
}

// Difficulty presets are rows of overrides for tunables.json (data/difficulty.json). T is changed in place, so everything reading it follows.
export function applyDifficulty(data, id) {
  const d = data.difficulty?.find(q => q.id === id) || data.difficulty?.find(q => q.default); if (!d) return null;
  for (const k in data.T) delete data.T[k];
  Object.assign(data.T, data.tunables, d.tunables); data.currentDifficulty = d; return d;
}

export function prepareData(raw, difficulty) {
  const data = { ...raw, T: { ...raw.tunables } }, base = Object.fromEntries(raw.creatures.map(c => [c.id, c]));
  data.creatures = raw.creatures.map(c => {
    if (!c.mix) return c;
    const made = combine(base[c.mix[0]], base[c.mix[1]], raw.traits, c); if (!made) throw new Error(`creatures.json: ${c.name} mixes traits that conflict`);
    return made;
  });
  applyDifficulty(data, difficulty);
  return data;
}
