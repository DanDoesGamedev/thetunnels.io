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
// Diary entries. One is about one thing, `creature` or `about` (a tile's letter, or the id of an item or object), and is one `part` of what there is to know
export const entriesOf = (data, key) => data.diary.filter(d => !d.slip && (d.creature || d.about) === key).sort((a, b) => a.part - b.part);
// A later page has the earlier ones tucked inside it: the two ways at a fork each hold pages the other never passes. Returns how many came with it
export function takePage(data, lib, id) {
  const d = data.diary.find(q => q.id === id), with_ = !d || d.slip ? [] : entriesOf(data, d.creature || d.about).filter(q => q.part < d.part && !lib.pages[q.id]);
  lib.pages[id] = 1; for (const q of with_) lib.pages[q.id] = 1; return with_.map(q => q.id);
}
export function partsOf(data, lib, key) { const all = entriesOf(data, key), got = all.filter(d => lib.pages[d.id]).length; return { all, got, of: all.length, full: got === all.length }; }
// What stands where a page is missing: once you have left its level, it says which one
export function missing(data, d, done) { const L = data.levels[d.level]; return L && done.has(L.name) ? data.t('library.foundIn', { level: L.title }) : data.t('library.torn'); }
export function splitPages(data, lib) { // a Library from before the entries were split (2.5): one found page, or a studied monster, counts as every part
  if (lib.split) return; lib.split = 1;
  for (const key of new Set(data.diary.map(d => d.creature || d.about))) { const all = entriesOf(data, key); if (lib.read[key] || all.some(d => lib.pages[d.id])) for (const d of all) lib.pages[d.id] = 1; }
  lib.read = {};
}

// `lib`: { seen, env, places, pages }. `reached`: a set of the levels you may start from. `more`: tabs from elsewhere, { id, name, icon, draw(list) }.
// `levelNow()`: what is in the level you paused in, or null; `here`: the box that keeps the list to that
export function createLibrary({ tabs, list, here, levelNow, data, lib, reached, cleared = () => new Set(), art, say: tame, more = [] }) {
  const words = data.t, el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = tame(text); return e; }, big = s => s[0].toUpperCase() + s.slice(1), unknown = () => words('library.unknown');
  const dark = c => { c.fillStyle = '#1b130d'; c.fillRect(0, 0, 128, 128); }, sketch = icon => { const cv = el('canvas'); cv.width = cv.height = 48; cv.setAttribute('aria-hidden', 'true'); inked(cv.getContext('2d'), icon, 0, 0, 48); return cv; };
  let tab = 'mon', tip = null, done = new Set(); const box = here.querySelector('input'), shown = key => here.hidden || !box.checked || levelNow().has(key);

  function entry({ title, picture, look, text, line, stats, tags, pages }) { // look: '' known, 'shape' only its outline, 'dim' a dark picture, 'blank' nothing to show. The words run round the picture and on below it
    const d = el('article', 'lib' + (look ? ` locked ${look}` : '')), plate = el('div', 'plate'), cv = el('canvas'); cv.width = cv.height = 128; cv.setAttribute('aria-hidden', 'true'); picture?.(cv.getContext('2d')); plate.append(cv);
    d.append(plate, el('b', '', title));
    if (stats) { const dl = el('dl', 'stats'); for (const s of stats) { const r = el('div', s.band || 'hidden'), dt = el('dt'), band = s.band ? data.library.bands[s.band] : unknown(); dt.append(sketch(s.icon), el('span', 'heard', s.name)); r.title = `${s.name}: ${band}`; r.append(dt, el('dd', '', band)); dl.append(r); } d.append(dl); }
    if (line) d.append(line); if (text) d.append(el('small', '', text));
    if (pages?.got) { d.append(el('small', 'count', words('library.parts', { n: pages.got, of: pages.of }))); for (const q of pages.all) d.append(el('small', 'page', lib.pages[q.id] ? q.text : missing(data, q, done))); }
    if (tags?.length) { const row = el('p', 'tags'); row.append(...tags.map(q => el('span', '', q))); d.append(row); }
    list.append(d);
  }
  const heading = text => list.append(el('h3', '', text)), note = text => list.append(el('small', 'note', text));

  function monsters() {
    const done = data.creatures.filter(c => lib.seen[c.id] && partsOf(data, lib, c.id).full).length; note(words('library.progress', { n: done, of: data.creatures.length }));
    for (const def of data.creatures) if (shown(def.id)) {
      const seen = lib.seen[def.id], pages = partsOf(data, lib, def.id), full = seen && pages.full;
      entry({
        title: seen ? def.name : unknown(), look: seen ? '' : def.cloud ? 'dim' : 'shape', picture: c => art.portrait(c, def, 128), pages,
        text: full ? `${def.rule} ${def.lore}` : seen ? (pages.got ? '' : words('library.needsPage')) : hintFor(data, 'creatures', def.id, def) || words('library.unseen'),
        stats: seen && rate(data, def).map(s => (pages.got || s.sight ? s : { name: s.name, icon: s.icon })), tags: full && tagsOf(data, def),
      });
    }
  }
  const things = () => data.library.sections.flatMap(({ name, from }) => { const done = new Set(); return from.flatMap(file => Object.entries(data[file]).map(([ch, e]) => ({ name, file, ch, e, key: e.id || ch }))).filter(q => !q.e.state && !done.has(q.key) && done.add(q.key)); }); // state: the same thing, open. A log comes in two directions, but is one entry
  const photo = ({ key, e }) => c => { dark(c); if (art.picture) art.picture(c, key, 128); else if (!lib.env[key]) return; else if (e.use) art.drawItem(c, e, 64, 64, 44); else { c.fillStyle = e.color; c.fillRect(0, 0, 128, 128); } };
  function environment() {
    let under = ''; for (const q of things()) {
      const { name, file, e, key, ch } = q, got = lib.env[key]; if (!shown(ch) && !shown(key)) continue; if (name !== under) heading(under = name);
      entry({ title: got ? big(e.name) : unknown(), look: got ? '' : 'dim', text: got ? e.rule : hintFor(data, file, key, e) || words('library.unfound'), picture: photo(q), pages: partsOf(data, lib, key) });
    }
  }

  // ---- the diary: a small page for each thing it is about. Hover, focus or tap one to read what you have ----
  const untip = () => { tip?.remove(); tip = null; };
  function read(card, lines) { // lines: [class, words]
    untip(); tip = el('div', 'paper excerpt'); tip.setAttribute('role', 'tooltip'); for (const [cls, text] of lines) tip.append(el('p', cls, text)); document.body.append(tip);
    const a = card.getBoundingClientRect(), b = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, a.left + a.width / 2 - b.width / 2)) + 'px'; tip.style.top = (a.bottom + b.height + 8 < innerHeight ? a.bottom + 4 : Math.max(8, a.top - b.height - 4)) + 'px';
  }
  function explain(b, lines) {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') read(b, lines); }); b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') untip(); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) read(b, lines); }); b.addEventListener('blur', untip); b.addEventListener('click', () => read(b, lines));
  }
  function leaf(grid, { title, small, look, lines }) {
    const b = el('button', 'leaflet' + (look ? ' ' + look : '')); b.type = 'button'; b.append(el('b', '', title), el('small', '', small)); b.setAttribute('aria-label', [title, ...lines.map(l => l[1])].join('. '));
    explain(b, lines); grid.append(b);
  }
  function diary() {
    const all = data.diary.filter(d => !d.slip), name = key => { const c = data.creatures.find(q => q.id === key); return c ? c.name : big(things().find(q => q.key === key).e.name); }, known = key => lib.seen[key] || lib.env[key] || partsOf(data, lib, key).got;
    const n = all.filter(d => lib.pages[d.id]).length, pct = Math.floor(n * 100 / all.length), lines = [['count', words('library.pages', { n, of: all.length })], ['', words('library.tallyNote')]];
    const tally = el('button', 'tally'), bar = el('progress'); tally.type = 'button'; bar.max = all.length; bar.value = n; tally.append(bar, el('b', '', words('library.tally', { n: pct }))); tally.setAttribute('aria-label', [words('library.tally', { n: pct }), ...lines.map(l => l[1])].join('. ')); explain(tally, lines); list.append(tally);
    note(lines[0][1]); const grid = el('div', 'leaves'); list.append(grid);
    for (const key of new Set([...data.creatures.map(c => c.id), ...things().map(q => q.key)])) {
      const p = partsOf(data, lib, key); if (!p.of) continue;
      leaf(grid, { title: known(key) ? name(key) : unknown(), small: `${p.got}/${p.of}`, look: p.full ? 'full' : p.got ? '' : 'none', lines: [['count', words('library.parts', { n: p.got, of: p.of })], ...p.all.map(d => ['', lib.pages[d.id] ? d.text : missing(data, d, done)])] });
    }
    const slips = data.diary.filter(d => d.slip && lib.pages[d.id]); if (!slips.length) return; // two people were here before you. Not counted, and not mentioned until you find one
    heading(words('library.slips')); const more = el('div', 'leaves'); list.append(more); for (const d of slips) leaf(more, { title: known(d.creature) ? name(d.creature) : unknown(), small: '', look: 'old', lines: [['', d.text]] });
  }
  function places() {
    const far = reached();
    data.levels.forEach((L, i) => {
      const got = far.has(i) || lib.places[L.name], w = L.map[0].length, k = 116 / Math.max(w, L.map.length);
      entry({ title: got ? L.title : unknown(), look: got ? '' : 'blank', text: got ? words('library.place', { biome: L.biome.name, n: L.no }) : words('library.unfound'),
        picture: c => { dark(c); if (!got) return; c.fillStyle = `rgb(${L.biome.tint.map(q => Math.min(255, Math.round(150 * q)))})`; L.map.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '#' && q !== 'v') c.fillRect(64 + (x - w / 2) * k, 64 + (y - L.map.length / 2) * k, k + .5, k + .5); })); } });
    });
  }

  const all = [{ id: 'mon', name: 'library.monsters', icon: 'beast', draw: monsters }, { id: 'env', name: 'library.environment', icon: 'cave', draw: environment }, { id: 'diary', name: 'library.diary', icon: 'page', draw: diary }, { id: 'lev', name: 'library.places', icon: 'stairs', draw: places }, ...more];
  const buttons = all.map(t => { const b = el('button', 'sec'); b.append(sketch(t.icon), el('span', '', words(t.name))); b.type = 'button'; b.addEventListener('click', () => open(t.id)); return b; }); tabs.replaceChildren(...buttons);
  function open(id = 'mon') { untip(); tab = id; done = cleared(); here.hidden = !levelNow() || !['mon', 'env'].includes(id); all.forEach((t, i) => { buttons[i].classList.toggle('on', t.id === id); buttons[i].setAttribute('aria-pressed', t.id === id); }); list.replaceChildren(); list.scrollTop = 0; all.find(t => t.id === id).draw(list); if (!list.querySelector('.lib, .leaves, table, p')) note(words('library.nothingHere')); }
  box.addEventListener('change', () => open(tab)); list.addEventListener('scroll', untip, { passive: true }); addEventListener('pointerdown', e => { if (!e.target.closest?.('.leaflet, .tally')) untip(); }, true);
  return { open, entry };
}
