// Languages. The words of the game stay in data/*.json, in English, next to what they describe. data/lang.json says where they are.
// A translation is one file, data/lang/<id>.json: { "creatures.W.rule": { "en": "Freezes when...", "to": "Se fige..." } }
// `en` is the English it was made from. If the English has changed since, the English is shown until someone translates it again.

const keyOf = (row, i) => row?.id ?? row?.icon ?? row?.name ?? i; // a row in a list goes by its id, so moving rows changes nothing

export function eachWord(raw, words, f) { // f(key, text, put) for every piece of text in the data
  const walk = (o, path, key, put) => {
    if (o === undefined || o === null) return;
    if (!path.length || path[0] === '**' && typeof o !== 'object') { if (typeof o === 'string' && o) f(key, o, put); return; }
    if (typeof o !== 'object') return;
    const [k, ...rest] = path, step = i => walk(o[i], k === '**' ? path : rest, `${key}.${Array.isArray(o) ? keyOf(o[i], i) : i}`, v => { o[i] = v; });
    if (k === '*' || k === '**') Object.keys(o).forEach(step); else step(k);
  };
  for (const [file, paths] of Object.entries(words)) for (const p of paths) walk(raw[file], p.split('.'), file, v => { raw[file] = v; });
}

export const wordsIn = (raw, words) => { const out = {}; eachWord(raw, words, (k, t) => { out[k] = t; }); return out; };

export function translate(raw, table) { // a copy of the data in another language
  const out = structuredClone(raw); eachWord(out, raw.lang.words, (k, t, put) => { const to = typeof table === 'function' ? table(t) : table[k]?.en === t && table[k].to; if (to) put(to); }); return out;
}

// ?lang=test marks every word that went through here, so plain English on the screen is a word somebody left in the code
export const marked = t => t.split(/(\{\w+\})/).map((s, i) => (i % 2 ? s : s.replace(/[aeiou]/gi, v => 'àéîõüÀÉÎÕÜ'['aeiouAEIOU'.indexOf(v)]))).join('');
