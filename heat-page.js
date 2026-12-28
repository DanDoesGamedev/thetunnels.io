// The danger maps as a page of their own (heat.html): pick a level, let the bot play it, look. ?level=5 starts with that one.
import { FILES, keyFor, prepareData } from './content.js';
import { MAPS, colourOf, drawHeat, legend, measure, roomsOf, scoreOf } from './heat.js';

const $ = id => document.getElementById(id), raw = Object.fromEntries(await Promise.all(FILES.map(async f => [keyFor(f), await (await fetch(`data/${f}.json`)).json()])));
const data = prepareData(raw), words = data.t, H = data.tunables.heat, el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
for (const e of document.querySelectorAll('[data-t]')) e.textContent = words(e.dataset.t); document.title = words('heat.head');
data.levels.forEach((L, i) => $('level').append(new Option(`${i + 1}. ${L.title}`, i))); for (const d of data.difficulty) $('diff').append(new Option(d.name, d.id, d.default, d.default)); for (const n of [8, H.plays, 60]) $('plays').append(new Option(n, n, n === H.plays, n === H.plays));
let kind = 'danger', last = null, stop = () => {}; const at = +new URLSearchParams(location.search).get('level'); if (at) $('level').value = at - 1;

function reasons(s) { // the score in words
  const all = Object.values(s.bites).reduce((a, b) => a + b, 0), name = id => data.creatures.find(c => c.id === id)?.name || words('heat.hazard');
  return [words('heat.won', { n: s.won, of: s.plays }), words('heat.hits', { n: (s.hits / s.plays).toFixed(1) }), words('heat.time', { n: Math.round(s.time / s.plays) }), ...Object.entries(s.bites).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => words('heat.bites', { name: name(id), n: Math.round(n / all * 100) }))].join('\n');
}
function paint() {
  if (!last) return; const { L, s } = last, size = Math.max(10, Math.min(24, Math.floor(1050 * Math.min(2, devicePixelRatio) / L.map[0].length)));
  $('one').hidden = false; $('score').textContent = scoreOf(data, s); $('why').textContent = reasons(s);
  $('kinds').replaceChildren(...MAPS.map(m => { const b = el('button', words('heat.' + m)); b.type = 'button'; b.setAttribute('aria-pressed', m === kind); b.onclick = () => { kind = m; paint(); }; return b; }));
  $('key').replaceChildren(el('span', words(kind === 'torch' ? 'heat.empty' : 'heat.low')), ...legend(kind).map(c => { const i = el('i'); i.style.background = c; return i; }), el('span', words(kind === 'torch' ? 'heat.full' : 'heat.high')));
  for (const [id, rows, layer] of [['map', L.map, 's'], ['under', L.under, 'u']]) { $('underBox').hidden = !L.under; if (!rows) continue; const c = $(id); c.width = rows[0].length * size; c.height = rows.length * size; c.setAttribute('aria-label', words('heat.' + kind)); drawHeat(c.getContext('2d'), data, L, s, { map: kind, size, layer, rooms: layer === 's' && $('rooms').checked ? last.rooms : null }); }
}
$('rooms').onchange = paint;
function run(level, each, plays = +$('plays').value) { stop(); stop = measure({ raw, difficulty: $('diff').value, level, plays, phone: $('phone').checked, on: each }); }
$('ask').onsubmit = e => {
  e.preventDefault(); const level = +$('level').value, L = data.levels[level], rooms = roomsOf(L.map); $('every').hidden = true;
  run(level, (s, over, wrong) => { if (!s) return void ($('state').textContent = wrong); last = { L, s, rooms }; $('state').textContent = words(over ? 'heat.done' : 'heat.playing', { n: s.plays, of: $('plays').value, level: L.title }); paint(); });
};
$('all').onclick = () => { // one level after the other, the hardest standing out
  $('one').hidden = true; $('every').hidden = false; const head = el('tr'); head.append(...['level', 'score', 'wins', 'wounds'].map(k => el('th', words('heat.' + k)))); head.children[1].colSpan = 2; $('table').replaceChildren(head);
  const next = i => {
    if (i >= data.levels.length) return void ($('state').textContent = words('heat.doneAll')); const L = data.levels[i], row = el('tr'), b = el('button', `${i + 1}. ${L.title}`), bar = el('i'), n = el('td', '…'), w = el('td'), h = el('td'), cell = el('td'), box = el('td', null, 'bar');
    b.onclick = () => { $('level').value = i; $('ask').requestSubmit(); scrollTo(0, 0); }; cell.append(b); box.append(bar); row.append(cell, n, box, w, h); $('table').append(row); $('state').textContent = words('heat.playing', { n: i + 1, of: data.levels.length, level: L.title });
    run(i, (s, over, wrong) => { if (!s) return void ($('state').textContent = wrong); const v = scoreOf(data, s); n.textContent = v; bar.style.width = v + '%'; bar.style.background = colourOf('danger', .15 + v / 110); w.textContent = `${Math.round(s.won / s.plays * 100)}%`; h.textContent = (s.hits / s.plays).toFixed(1); if (over) next(i + 1); }, Math.min(12, +$('plays').value));
  }; next(0);
};
if (at) $('ask').requestSubmit();
