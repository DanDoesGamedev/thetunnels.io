// The level editor (editor.html?editor_enabled=true&id=...): draw, wire, test, share. It works on a row like those in
// data/levels.json, keeps it on this device (custom.js) and sends you into the game to play it. Words: text.json `editor`.
import { ALONE } from './gems.js';
import { FILES, keyFor, prepareData } from './content.js';
import { blank, cleanLevel, enabled, faults, fromCode, isBeaten, newId, playable, shelf, toCode } from './custom.js';
import { MAPS, drawHeat, legend, measure, scoreOf } from './heat.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), HOME = './?editor_enabled=true'; if (!enabled(location.search)) location.replace('./');
const raw = Object.fromEntries(await Promise.all(FILES.map(async f => [keyFor(f), await (await fetch(`data/${f}.json`)).json()]))), data = prepareData(raw), words = data.t, E = data.tunables.editor, books = shelf();
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, press = (label, onclick, props) => el('button', { type: 'button', textContent: label, onclick, ...props });
for (const e of document.querySelectorAll('[data-t]')) e.textContent = words(e.dataset.t); for (const e of document.querySelectorAll('[data-spoken]')) e.setAttribute('aria-label', words(e.dataset.spoken)); document.title = words('editor.head'); $('back').href = HOME + '&list=1';

let id = Q.get('id') || newId(), L = books.get(id)?.level, under = false, tool = 'paint', group = 'ground', piece = '.', wire = null, heat = null, panel = null, stop = () => {}, bad = [];
try { L = L && cleanLevel(data, L); } catch { L = null; } if (!L) L = blank(data, words('editor.unnamed'));
const rows = () => (under ? L.under : L.map), at = (x, y) => rows()[y]?.[x], set = (map, x, y, c) => { map[y] = map[y].slice(0, x) + c + map[y].slice(x + 1); };

// ---- keeping it: every change is a step you can take back, and is saved by itself ----
const past = [], future = []; let now = JSON.stringify(L), timer = 0;
function changed() { const next = JSON.stringify(L); if (next === now) return; past.push(now); if (past.length > E.undo) past.shift(); future.length = 0; now = next; heat = null; bad = []; after(); }
function after() { $('undo').disabled = !past.length; $('redo').disabled = !future.length; clearTimeout(timer); timer = setTimeout(save, 300); paint(); }
function save() { clearTimeout(timer); if (!books.put({ id, level: JSON.parse(now), own: true })) say(words('editor.notSaved')); }
function step(from, to) { if (!from.length) return; to.push(now); now = from.pop(); L = JSON.parse(now); if (under && !L.under) under = false; wire = null; heat = null; bad = []; $('name').value = L.name; tools(); after(); }
addEventListener('pagehide', save); $('undo').onclick = () => step(past, future); $('redo').onclick = () => step(future, past);
$('name').maxLength = E.nameLength; $('name').value = L.name; $('name').onchange = () => { L.name = $('name').value.trim() || words('editor.unnamed'); $('name').value = L.name; changed(); };
const say = text => { $('said').textContent = text || ''; };

// ---- the pieces ---- (rooms that flood and their wheels need `basins`, which only the built levels have)
const some = (file, test = () => true) => Object.entries(data[file]).filter(([k, q]) => k.length === 1 && !q.state && !q.sluiced && q.use !== 'sluice' && test(q)).map(([ch, q]) => ({ ch, name: q.name, rule: q.rule, color: q.color || '#7a6f60' }));
const beasts = data.creatures.filter(c => !c.parts && !c.born).map(c => ({ ch: c.id, name: c.name, rule: c.lore, beast: true })).sort((a, b) => a.name.localeCompare(b.name)), plain = (ch, k, color) => ({ ch, name: words(`editor.piece.${k}`), rule: words(`editor.about.${k}`), color });
const GROUPS = { ground: [plain('.', 'floor', '#8d8272'), plain('#', 'rock', '#2e2924'), plain('S', 'start', '#cfeeff'), plain('E', 'exit', '#9fdcff'), ...some('floors')], hazards: some('hazards'), doors: some('gates'), beasts, items: [plain('B', 'battery', '#7cc25a'), ...some('items')], objects: some('objects') };
const BELOW = [plain('.', 'swim', '#3d6f80'), plain('#', 'rock', '#2e2924'), plain('o', 'air', '#9adcf0'), plain('x', 'wayUp', '#cfeeff'), ...beasts.filter(b => data.generator.monsters[b.ch]?.water), plain('B', 'battery', '#7cc25a'), ...some('items')], all = new Map([...Object.values(GROUPS).flat(), ...BELOW.slice(2, 4)].map(p => [p.ch, p]));
const chip = p => { const i = el('i', { textContent: p.beast ? p.name.slice(0, 2) : '' }); i.style.background = p.beast ? '#1d1d1b' : p.color; if (p.beast) i.className = 'beast'; return i; };
function pieces() {
  const list = under ? BELOW : GROUPS[group]; if (!list.some(p => p.ch === piece)) piece = list[0].ch; $('groups').hidden = under; $('groups').replaceChildren(...Object.keys(GROUPS).map(g => press(words('editor.group.' + g), () => { group = g; use('paint'); }, { ariaPressed: String(g === group) })));
  $('pieces').replaceChildren(...list.map(p => { const b = el('button', { type: 'button', ariaPressed: String(p.ch === piece) }, chip(p), p.name); b.onclick = () => { piece = p.ch; use('paint'); }; return b; })); $('about').textContent = tool === 'paint' || tool === 'box' ? list.find(p => p.ch === piece).rule || '' : words('editor.tip.' + tool);
}
const TOOLS = ['paint', 'box', 'move', 'wire', 'note', 'light'];
function tools() { $('tools').replaceChildren(...TOOLS.map(k => press(words('editor.tool.' + k), () => use(k), { ariaPressed: String(k === tool) })), press(words(under ? 'editor.above' : 'editor.below'), () => { if (!L.under) { L.under = L.map.map((r, y) => [...r].map((_, x) => (L.map[y][x] === 'w' ? 'x' : '#')).join('')); changed(); } under = !under; wire = null; tools(); paint(); }, { ariaPressed: String(under) })); $('board').classList.toggle('moving', tool === 'move'); pieces(); }
function use(k) { tool = k; if (k !== 'wire') wire = null; if (panel === 'wire' || panel === 'note') show(null); say(''); tools(); paint(); }

// ---- the board ----
const board = $('board'), c = board.getContext('2d'); let z = 0, ox = 0, oy = 0, hover = null;
function fit() { const r = board.getBoundingClientRect(); z = Math.max(8, Math.min(40, (r.width - 16) / L.map[0].length, (r.height - 16) / L.map.length)); ox = (r.width - z * L.map[0].length) / 2; oy = (r.height - z * L.map.length) / 2; paint(); }
function text(s, x, y, size, color, back) { c.font = `700 ${size}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; if (back) { c.lineWidth = size / 3; c.strokeStyle = back; c.lineJoin = 'round'; c.strokeText(s, x, y); } c.fillStyle = color; c.fillText(s, x, y); }
function paint() {
  const r = board.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; if (board.width !== Math.round(r.width * d) || board.height !== Math.round(r.height * d)) { board.width = Math.round(r.width * d); board.height = Math.round(r.height * d); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0c0a08'; c.fillRect(0, 0, board.width, board.height); c.setTransform(d, 0, 0, d, ox * d, oy * d);
  rows().forEach((row, y) => [...row].forEach((ch, x) => {
    const p = all.get(ch), X = x * z, Y = y * z, ground = under ? '#3d6f80' : '#8d8272'; c.fillStyle = ch === '#' ? '#2e2924' : p?.beast || data.items[ch] || data.objects[ch] || 'SB'.includes(ch) ? ground : p?.color || ground; if (under && ch === '.') c.fillStyle = ground; c.fillRect(X, Y, z - .5, z - .5); if ('.#'.includes(ch)) return;
    const mx = X + z / 2, my = Y + z / 2; if (p?.beast) { c.beginPath(); c.arc(mx, my, z * .46, 0, 7); c.fillStyle = '#1d1d1b'; c.fill(); text(p.name.slice(0, 2), mx, my + z * .04, z * .5, '#fff'); }
    else if (data.items[ch] || ch === 'B') { c.beginPath(); c.arc(mx, my, z * .3, 0, 7); c.fillStyle = p.color; c.fill(); c.lineWidth = Math.max(1, z * .06); c.strokeStyle = '#1d1d1b'; c.stroke(); } else if (data.objects[ch]) { c.fillStyle = '#5a3d22'; c.fillRect(X + z * .12, Y + z * .12, z * .76, z * .76); text(p.name[0].toUpperCase(), mx, my, z * .5, '#fff'); }
    else if (ch === 'S' || ch === 'E') text(ch === 'S' ? '▼' : '▲', mx, my, z * .7, ch === 'S' ? '#1d3a4a' : '#0f4d68'); else if (data.hazards[ch] || data.gates[ch]) text(p.name[0].toUpperCase(), mx, my, z * .52, '#fff', '#0009');
  }));
  if (heat) { c.globalAlpha = .82; drawHeat(c, data, playable(data, L), heat.s, { map: heat.map, size: z, layer: under ? 'u' : 's', plan: false }); c.globalAlpha = 1; }
  const line = (a, b, on) => { c.beginPath(); c.moveTo((a[0] + .5) * z, (a[1] + .5) * z); c.lineTo((b[0] + .5) * z, (b[1] + .5) * z); c.lineWidth = Math.max(1.5, z * (on ? .16 : .09)); c.strokeStyle = on ? '#ffb052' : '#ffd99a99'; c.stroke(); };
  if (!heat) for (const w of L.wires || []) { const to = (under ? w.air : w.opens) || [], end = to.length && [to.reduce((s, q) => s + q[0], 0) / to.length, to.reduce((s, q) => s + q[1], 0) / to.length]; for (const q of w.by) { if (end) line(q, end, w === wire); if (w === wire) { c.strokeRect(q[0] * z + 1, q[1] * z + 1, z - 2, z - 2); } } if (!under) (w.signs || []).forEach(([x, y], i) => { c.fillStyle = '#9ec7db'; c.fillRect((x + .15) * z, (y + .15) * z, z * .7, z * .7); text(String(i + 1), (x + .5) * z, (y + .52) * z, z * .5, '#17242b'); }); }
  if (!under) { for (const q of L.lights || []) { c.beginPath(); c.arc(q.x * z, q.y * z, q.r * z, 0, 7); c.strokeStyle = '#ffb05266'; c.lineWidth = 1; c.stroke(); text('✹', q.x * z, q.y * z, z * .8, '#ffb052', '#0009'); } for (const h of L.hints || []) { c.beginPath(); c.arc(h.x * z, h.y * z, h.r * z, 0, 7); c.strokeStyle = '#fff7'; c.setLineDash([4, 4]); c.lineWidth = 1; c.stroke(); c.setLineDash([]); text('?', h.x * z, h.y * z, z * .8, '#fff', '#000b'); } }
  for (const [x, y] of bad) { c.lineWidth = 2; c.strokeStyle = '#ff5a4d'; c.strokeRect(x * z - 2, y * z - 2, z + 4, z + 4); } if (hover) { c.lineWidth = 1.5; c.strokeStyle = '#fff'; const b = box && tool === 'box' ? { x: Math.min(box[0], hover[0]), y: Math.min(box[1], hover[1]), w: Math.abs(box[0] - hover[0]) + 1, h: Math.abs(box[1] - hover[1]) + 1 } : { x: hover[0], y: hover[1], w: 1, h: 1 }; c.strokeRect(b.x * z, b.y * z, b.w * z, b.h * z); }
}
// the outer edge stays rock, and there is one way in
function put(x, y, ch = piece) { const m = rows(), W = m[0].length, H = m.length; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || m[y][x] === ch) return; if (ch === 'S') L.map = L.map.map(r => r.replace('S', '.')); set(rows(), x, y, ch); if (!under) { if (ch === 'w' && !L.under) L.under = L.map.map(r => '#'.repeat(r.length)); if (L.under && ch === 'w' && L.under[y][x] === '#') set(L.under, x, y, 'x'); L = cleanLevel(data, L); if (wire) wire = null; } }
function path(a, b) { const n = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), 1); return Array.from({ length: n + 1 }, (_, i) => [Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n)]); }

const near = ([x, y]) => (q => q && Math.hypot(q.x - x - .5, q.y - y - .5) < .8);
function tap(p) { // the tools that work on one tile
  const [x, y] = p, ch = at(x, y); if (!ch || x < 1 || y < 1) return;
  if (tool === 'light') { const old = (L.lights ||= []).find(near(p)); L.lights = old ? L.lights.filter(q => q !== old) : [...L.lights, { x: x + .5, y: y + .5, r: 3 }]; if (!L.lights.length) delete L.lights; return changed(); }
  if (tool === 'note') { const old = (L.hints || []).find(near(p)); return show('note', old || { x: x + .5, y: y + .5, r: 2, text: '' }); }
  const g = !under && data.gates[ch], wired = g && (g.use && !ALONE.includes(g.use) || g.plate), has = q => String(q) === String(p), other = (L.wires || []).find(w => [...w.by, ...(w.opens || [])].some(has));
  if (wired) { if (wire && !other && wire.by.length) wire.by.push([x, y]); else if (other) wire = other; else { wire = { by: [[x, y]] }; (L.wires ||= []).push(wire); } }
  else if (wire && g?.opens === 'wire') { const tiles = [[x, y]]; for (const [a, b] of tiles) for (const q of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (L.map[q[1]][q[0]] === ch && !tiles.some(t => String(t) === String(q))) tiles.push(q); const mine = wire.opens?.some(has); wire.opens = mine ? wire.opens.filter(q => !tiles.some(t => String(t) === String(q))) : [...(wire.opens || []), ...tiles]; if (!wire.opens.length) delete wire.opens; }
  else if (wire && under && '.o'.includes(ch)) { const mine = wire.air?.some(has); wire.air = mine ? wire.air.filter(q => !has(q)) : [...(wire.air || []), [x, y]]; if (!wire.air.length) delete wire.air; }
  else if (wire && !under && ch === '.' && runesOf(wire)) { const mine = wire.signs?.some(has); wire.signs = mine ? wire.signs.filter(q => !has(q)) : [...(wire.signs || []), [x, y]].slice(0, runesOf(wire)); if (!wire.signs.length) delete wire.signs; } else if (other) wire = other;
  changed(); show(wire ? 'wire' : null); paint();
}
const runesOf = w => w.by.filter(([x, y]) => data.gates[L.map[y][x]]?.use === 'rune').length;

// one finger or the left button draws; two fingers, the wheel or the other buttons move the map
const down = new Map(); let last = null, box = null, pinch = null; const tileOf = e => { const r = board.getBoundingClientRect(); return [Math.floor((e.clientX - r.x - ox) / z), Math.floor((e.clientY - r.y - oy) / z)]; };
const zoom = (k, x, y) => { const was = z; z = Math.max(6, Math.min(64, z * k)); ox = x - (x - ox) * z / was; oy = y - (y - oy) * z / was; paint(); };
board.addEventListener('pointerdown', e => {
  board.setPointerCapture(e.pointerId); board.focus({ preventScroll: true }); down.set(e.pointerId, [e.clientX, e.clientY]); const p = tileOf(e); hover = p;
  if (down.size === 2) { if (last || box) { L = JSON.parse(now); wire = null; last = box = null; } pinch = null; return paint(); } // the first finger had begun to draw: take that back
  if (e.button || tool === 'move') { last = null; return; } if (tool === 'box') { box = p; return paint(); } if (tool !== 'paint') return; last = p; put(...p); paint();
});
board.addEventListener('pointermove', e => {
  const p = tileOf(e), was = down.get(e.pointerId); if (p.join() !== hover?.join()) { hover = p; const q = all.get(at(...p)); if (!was) say(q && at(...p) !== '#' ? q.name : ''); paint(); } if (!was) return; const go = [e.clientX - was[0], e.clientY - was[1]]; down.set(e.pointerId, [e.clientX, e.clientY]);
  if (down.size === 2) { const [a, b] = [...down.values()], r = board.getBoundingClientRect(), mid = [(a[0] + b[0]) / 2 - r.x, (a[1] + b[1]) / 2 - r.y], far = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { ox += mid[0] - pinch.mid[0]; oy += mid[1] - pinch.mid[1]; zoom(far / pinch.far, ...mid); } pinch = { mid, far }; return; }
  if (tool === 'move' || e.buttons & 6) { ox += go[0]; oy += go[1]; return paint(); } if (last) { for (const q of path(last, p)) put(...q); last = p; paint(); }
});
const up = e => { if (!down.delete(e.pointerId)) return; const p = tileOf(e), one = !down.size && !pinch; if (!down.size) pinch = null; if (box && one) { for (let y = Math.min(box[1], p[1]); y <= Math.max(box[1], p[1]); y++) for (let x = Math.min(box[0], p[0]); x <= Math.max(box[0], p[0]); x++) put(x, y); box = null; changed(); } else if (last) { last = null; changed(); } else if (one && e.button === 0 && ['wire', 'note', 'light'].includes(tool)) tap(p); box = null; paint(); };
board.addEventListener('pointerup', up); board.addEventListener('pointercancel', e => { down.delete(e.pointerId); last = box = pinch = null; L = JSON.parse(now); paint(); }); board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('wheel', e => { e.preventDefault(); const r = board.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.x, e.clientY - r.y); }, { passive: false });
board.addEventListener('keydown', e => { // without a mouse: arrows move the square, Enter draws
  const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (way) { e.preventDefault(); const m = rows(); hover = hover ? [Math.max(0, Math.min(m[0].length - 1, hover[0] + way[0])), Math.max(0, Math.min(m.length - 1, hover[1] + way[1]))] : [1, 1]; say(`${hover[0]}, ${hover[1]}: ${all.get(at(...hover))?.name || ''}`); paint(); }
  else if ((e.key === 'Enter' || e.key === ' ') && hover) { e.preventDefault(); if (['wire', 'note', 'light'].includes(tool)) tap(hover); else { put(...hover); changed(); } }
});
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.target.matches('input, textarea')) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); k === 'y' || e.shiftKey ? step(future, past) : step(past, future); } });
new ResizeObserver(() => paint()).observe(board);

// ---- the panel under the pieces: a wire, a note, what is wrong, the danger map, sharing, and the rest ----
const field = (label, input) => el('label', {}, label, input), pick = (value, options, onchange) => { const s = el('select', { onchange: () => onchange(s.value) }); for (const [v, t] of options) s.append(new Option(t, v, v === value, v === value)); return s; };
function show(k, extra) {
  panel = k; const P = $('panel'), close = press(words('editor.close'), () => { stop(); heat = null; bad = []; if (k === 'wire') wire = null; show(null); paint(); }); P.hidden = !k; if (!k) return P.replaceChildren(); const put = (...kids) => P.replaceChildren(el('h2', { textContent: words('editor.panel.' + k) }), ...kids, close);
  if (k === 'wire') {
    const uses = new Set(wire.by.map(([x, y]) => data.gates[L.map[y][x]].use)), secs = (key, label, or) => { const i = el('input', { type: 'number', min: .5, max: 60, step: .5, value: wire[key] ?? or, onchange: () => { wire[key] = Math.max(.5, Math.min(60, +i.value || or)); changed(); } }); return field(words(label), i); }, tick = (key, label) => { const i = el('input', { type: 'checkbox', checked: !!wire[key], onchange: () => { if (i.checked) wire[key] = true; else delete wire[key]; changed(); } }); return el('label', {}, i, ' ' + words(label)); };
    put(el('p', { textContent: words(uses.has('rune') ? 'editor.wire.runes' : uses.has('valve') ? 'editor.wire.valve' : 'editor.wire.gate', { n: runesOf(wire) - (wire.signs || []).length }) }), ...(uses.has('lever') ? [secs('secs', 'editor.wire.secs', data.tunables.wire.leverSecs)] : []), ...(uses.has('winch') ? [secs('fallSecs', 'editor.wire.fall', data.tunables.wire.fallSecs)] : []), ...(uses.has('lever') || uses.has('valve') ? [tick('stays', 'editor.wire.stays')] : []), ...(wire.by.length > 1 && !uses.has('rune') && !uses.has('socket') ? [tick('any', 'editor.wire.any')] : []), press(words('editor.wire.remove'), () => { L.wires = L.wires.filter(w => w !== wire); if (!L.wires.length) delete L.wires; wire = null; changed(); show(null); }));
  }
  if (k === 'note') { const t = el('textarea', { value: extra.text, maxLength: E.hintLength }), keep = () => { const old = (L.hints || []).filter(h => h !== extra); extra.text = t.value.trim(); L.hints = extra.text ? [...old, extra] : old; if (!L.hints.length) delete L.hints; changed(); }; put(field(words('editor.note'), t), pick(String(extra.players || ''), [['', words('editor.for.all')], ['1', words('editor.for.one')], ['2', words('editor.for.two')]], v => { if (v) extra.players = +v; else delete extra.players; keep(); })); t.onchange = keep; t.focus(); }
  if (k === 'faults') { const list = faults(data, L); bad = list.filter(q => q.at).map(q => q.at); put(list.length ? el('ul', {}, ...list.map(q => el('li', { className: q.stop ? 'stop' : '' }, q.at ? press(q.text, () => { const r = board.getBoundingClientRect(); z = Math.max(z, 22); ox = r.width / 2 - q.at[0] * z; oy = r.height / 2 - q.at[1] * z; paint(); }) : q.text))) : el('p', { textContent: words('editor.noFaults') })); paint(); }
  if (k === 'heat') {
    const s = heat?.s; put(el('p', { textContent: extra || words('editor.heatWait') }), ...(s ? [el('b', { className: 'score', textContent: words('editor.score', { n: scoreOf(data, s) }) }), el('p', { textContent: words('editor.heatSum', { won: s.won, of: s.plays, hits: (s.hits / s.plays).toFixed(1), secs: Math.round(s.time / s.plays) }) }), el('div', { className: 'row' }, ...MAPS.map(m => press(words('heat.' + m), () => { heat.map = m; show('heat', extra); paint(); }, { ariaPressed: String(m === heat.map) }))), el('div', { className: 'key' }, words(heat.map === 'torch' ? 'heat.empty' : 'heat.low'), ...legend(heat.map).map(q => { const i = el('i'); i.style.background = q; return i; }), words(heat.map === 'torch' ? 'heat.full' : 'heat.high'))] : []));
  }
  if (k === 'share') {
    save(); const done = isBeaten({ ...books.get(id) }), out = el('textarea', { readOnly: true, hidden: true }), note = el('p', { textContent: words(done ? 'editor.canShare' : 'editor.beatFirst') }), give = async t => { out.hidden = false; out.value = t; try { await navigator.clipboard.writeText(t); note.textContent = words('editor.copied'); } catch { out.select(); note.textContent = words('editor.copyByHand'); } };
    put(note, press(words('editor.copyCode'), async () => give(await toCode(L)), { disabled: !done, className: 'main' }), out, press(words('editor.copyRow'), () => give(JSON.stringify(L, null, 1))));
  }
  if (k === 'more') {
    const W = el('input', { type: 'number', min: 12, max: E.most, value: L.map[0].length }), H = el('input', { type: 'number', min: 10, max: E.most, value: L.map.length }), size = () => { const w = Math.max(12, Math.min(E.most, +W.value | 0)), h = Math.max(10, Math.min(E.most, +H.value | 0)), cut = m => Array.from({ length: h }, (_, y) => { const r = (m[y] || '').padEnd(w, '#').slice(0, w); return !y || y === h - 1 ? '#'.repeat(w) : '#' + r.slice(1, -1) + '#'; }); L.map = cut(L.map); if (L.under) L.under = cut(L.under); L = cleanLevel(data, L); wire = null; changed(); fit(); show('more'); }; W.onchange = H.onchange = size;
    const code = el('textarea', { placeholder: words('editor.pasteHere') }), note = el('p', { role: 'status' }), swap = (level, own) => { save(); id = newId(); past.length = future.length = 0; L = level; now = ''; wire = heat = null; under = false; $('name').value = L.name; now = JSON.stringify(L); history.replaceState(null, '', `?editor_enabled=true&id=${id}`); show(null); tools(); fit(); after(); };
    put(el('div', { className: 'two' }, field(words('editor.width'), W), field(words('editor.height'), H)), field(words('editor.biome'), pick(L.biome, data.biomes.rows.map(b => [b.id, b.name]), v => { L.biome = v; changed(); })), field(words('editor.exit'), pick(L.exit || '', [['', words('editor.exitAuto')], ...data.exits.rows.map(e => [e.id, e.name])], v => { if (v) L.exit = v; else delete L.exit; changed(); })),
      field(words('editor.from'), pick('', [['', words('editor.fromNone')], ...data.levels.map((q, i) => [String(i), `${q.no} ${q.title}`])], v => { if (v) swap(cleanLevel(data, data.levels[+v])); })), field(words('editor.paste'), code), press(words('editor.open'), async () => { try { swap(await fromCode(data, code.value)); } catch (e) { note.textContent = words('editor.' + (e.message === 'badLevel' ? 'badLevel' : 'badCode')); } }), note, press(words('editor.new'), () => swap(blank(data, words('editor.unnamed')))));
  }
}
$('btnFaults').onclick = () => show('faults'); $('btnShare').onclick = () => show('share'); $('btnMore').onclick = () => show('more');
$('btnHeat').onclick = () => { stop(); const stops = faults(data, L).filter(q => q.stop); if (stops.length) return show('faults'); heat = null; show('heat'); stop = measure({ raw, level: 0, L: playable(data, L), plays: E.plays, on: (s, over, wrong) => { if (panel !== 'heat') return stop(); if (!s) return show('heat', wrong); heat = { map: heat?.map || 'danger', s }; show('heat', words(over ? 'heat.done' : 'heat.playing', { level: L.name, n: s.plays, of: E.plays })); paint(); } }); };
$('play').onclick = () => { if (faults(data, L).some(q => q.stop)) return show('faults'); save(); location.assign(`${HOME}&custom=${id}&from=editor`); };
tools(); fit(); after(); window.__editor = { get L() { return L; }, get id() { return id; }, use, tap, put(x, y, ch) { put(x, y, ch); changed(); }, get wire() { return wire; } }; // for tests
