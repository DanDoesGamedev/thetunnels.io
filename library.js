// The Library: what you have met, and what you have learned about it. What it rates and hints at is in data/library.json.
// An entry starts greyed out with a hint. Seeing the thing gives its picture and name. Its diary page gives the rest.

import { fullCreature } from './content.js';
import { inked } from './hud.js';

export function rate(data, row) { // [{ id, name, band, sight }]: a monster's stats as none, low, medium or high, worked out from its real numbers
  const def = fullCreature(row, data), has = t => def.traits.includes(t);
  return data.library.stats.map(({ id, icon, name, sight, from, bands: [low, high], fixed = {} }) => {
    const set = fixed[def.touch] || Object.entries(fixed).find(([t]) => has(t))?.[1], v = Math.max(...from.map(f => (f.stat ? (f.with.some(has) ? def[f.stat] : 0) : def[f])));
    return { id, icon, name, sight: !!sight, band: set || (!v ? 'none' : v < low ? 'low' : v < high ? 'medium' : 'high') };
  });
}
export const tagsOf = (data, row, def = fullCreature(row, data)) => data.library.tags.filter(t => (t.trait ? def.traits.includes(t.trait) : def[t.if])).map(t => t.name);
export const hintFor = (data, file, key, row) => row.hint || data.library.hints[file]?.[key] || '';
export const pageFound = (lib, d) => !!(lib.pages[d.id] || d.creature && lib.read[d.creature]); // `read` alone: a Library saved before pages were counted one by one

// `lib`: { seen, read, env, places, pages }. `reached`: how many levels in you have been. `more`: tabs from elsewhere, { id, name, draw(list) }
export function createLibrary({ tabs, list, data, lib, reached, art, say: tame, more = [] }) {
  const words = data.t, el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = tame(text); return e; }, big = s => s[0].toUpperCase() + s.slice(1), unknown = () => words('library.unknown');
  const dark = c => { c.fillStyle = '#1b130d'; c.fillRect(0, 0, 128, 128); };

  function entry({ title, picture, look, text, two, stats, tags, page }) { // look: '' known, 'shape' only its outline, 'dim' a dark picture, 'blank' nothing to show
    const d = el('article', 'lib' + (look ? ` locked ${look}` : '')), plate = el('div', 'plate'), cv = el('canvas'), t = el('div'); cv.width = cv.height = 128; cv.setAttribute('aria-hidden', 'true'); picture?.(cv.getContext('2d')); plate.append(cv);
    t.append(el('b', '', title)); if (text) t.append(el('small', '', text));
    if (page) t.append(el('small', 'page', page));
    if (stats) { const dl = el('dl', 'stats'); for (const s of stats) { const r = el('div', s.band || 'hidden'), dt = el('dt'), cv = el('canvas'), band = s.band ? data.library.bands[s.band] : unknown(); cv.width = cv.height = 48; cv.setAttribute('aria-hidden', 'true'); inked(cv.getContext('2d'), s.icon, 0, 0, 48); dt.append(cv, el('span', 'heard', s.name)); r.title = `${s.name}: ${band}`; r.append(dt, el('dd', '', band)); dl.append(r); } t.append(dl); }
    if (tags?.length) { const box = el('p', 'tags'); box.append(...tags.map(q => el('span', '', q))); t.append(box); }
    if (two) t.append(el('small', 'two', words('library.two', { text: two })));
    d.append(plate, t); list.append(d);
  }
  const heading = text => list.append(el('h3', '', text)), note = text => list.append(el('small', 'note', text));

  function monsters() {
    note(words('library.progress', { n: data.creatures.filter(c => lib.seen[c.id] && lib.read[c.id]).length, of: data.creatures.length }));
    for (const def of data.creatures) {
      const seen = lib.seen[def.id], read = lib.read[def.id], full = seen && read, page = read && data.diary.find(d => d.creature === def.id)?.text;
      entry({
        title: seen ? def.name : unknown(), look: seen ? '' : def.cloud ? 'dim' : 'shape', picture: c => art.portrait(c, def, 128), page,
        text: full ? `${def.rule} ${def.lore}` : seen ? words('library.needsPage') : hintFor(data, 'creatures', def.id, def) || words('library.unseen'),
        stats: seen && rate(data, def).map(s => (full || s.sight ? s : { name: s.name, icon: s.icon })), tags: full && tagsOf(data, def), two: full && def.two,
      });
    }
  }
  function environment() {
    for (const { name, from } of data.library.sections) {
      heading(name); const done = new Set(); // a log comes in two directions, but is one entry
      for (const file of from) for (const [ch, e] of Object.entries(data[file])) {
        const key = e.id || ch; if (done.has(key) || e.state) continue; done.add(key); // state: the same thing, open
        const got = lib.env[key];
        entry({ title: got ? big(e.name) : unknown(), look: got ? '' : 'dim', text: got ? e.rule : hintFor(data, file, key, e) || words('library.unfound'), two: got && e.two,
          picture: c => { dark(c); if (art.picture) art.picture(c, key, 128); else if (!got) return; else if (e.use) art.drawItem(c, e, 64, 64, 44); else { c.fillStyle = e.color; c.fillRect(0, 0, 128, 128); } } });
      }
    }
  }
  function diary() {
    const pages = data.diary, found = pages.filter(d => pageFound(lib, d)), far = reached();
    note(words('library.pages', { n: found.length, of: pages.length }));
    data.levels.forEach((L, i) => {
      const here = pages.filter(d => d.level === i), got = here.filter(d => pageFound(lib, d)), missed = here.length - got.length, been = i <= far || lib.places[L.name];
      for (const d of got) { const def = data.creatures.find(c => c.id === d.creature); entry({ title: L.title, page: d.text, picture: c => { dark(c); if (def && lib.seen[def.id]) art.portrait(c, def, 128); else art.helpIcon(c, 'page', 128); } }); }
      if (missed && been) entry({ title: unknown(), look: 'dim', text: words(missed > 1 ? 'library.missedMany' : 'library.missedOne', { n: missed, level: L.title }), picture: c => art.helpIcon(c, 'page', 128) });
    });
  }
  function places() {
    const far = reached();
    data.levels.forEach((L, i) => {
      const got = i <= far || lib.places[L.name], w = L.map[0].length, k = 116 / Math.max(w, L.map.length);
      entry({ title: got ? L.title : unknown(), look: got ? '' : 'blank', text: got ? words('library.place', { biome: L.biome.name, n: i + 1 }) : words('library.unfound'), two: got && (L.two || words('library.samePlace')),
        picture: c => { dark(c); if (!got) return; c.fillStyle = `rgb(${L.biome.tint.map(q => Math.min(255, Math.round(150 * q)))})`; L.map.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '#' && q !== 'v') c.fillRect(64 + (x - w / 2) * k, 64 + (y - L.map.length / 2) * k, k + .5, k + .5); })); } });
    });
  }

  const all = [{ id: 'mon', name: 'library.monsters', draw: monsters }, { id: 'env', name: 'library.environment', draw: environment }, { id: 'diary', name: 'library.diary', draw: diary }, { id: 'lev', name: 'library.places', draw: places }, ...more];
  const buttons = all.map(t => { const b = el('button', 'sec', words(t.name)); b.type = 'button'; b.addEventListener('click', () => open(t.id)); return b; }); tabs.replaceChildren(...buttons);
  function open(id = 'mon') { all.forEach((t, i) => { buttons[i].classList.toggle('on', t.id === id); buttons[i].setAttribute('aria-pressed', t.id === id); }); list.replaceChildren(); all.find(t => t.id === id).draw(list); }
  return { open };
}
