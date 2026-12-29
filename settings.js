// Audio, Controls and Settings. Each <section id="set-…" data-group="…" data-title="…"> in index.html belongs to one of the three, and becomes a tab if its group has more than one; one with `hidden` stays out until something shows it.
// data-k: a sound setting (audio.js). data-o: an option (OPTIONS below, read as view.opts). Keys and mouse buttons, and the developer tools, are built here.
import { make } from './menu.js';
import { pack, unpack } from './backup.js';
import { drawTouchGuide } from './stick.js';
const $ = id => document.getElementById(id);

export const optionDefaults = calm => ({ touchAim: true, hints: true, brightness: 0, hud: 1, shake: !calm, calm, captions: false, noSpiders: false, plainFont: false, contrast: false, speed: 1, toggleSprint: false, toggleSneak: false, vibrate: true, detail: 1, lefty: false, buttons: 1, dev: false });
export const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], torch: ['KeyF', 'Tab'], sprint: ['Space'], sneak: ['Shift', 'KeyC'], act: ['KeyE', 'Mouse0'], drop: ['KeyQ'], pause: ['KeyP'] }; // up to two for each action. Escape always opens the menu, so it is in none
const SLOTS = 2, isMouse = c => c.startsWith('Mouse'), BEFORE = { up: 'KeyW,ArrowUp', down: 'KeyS,ArrowDown', left: 'KeyA,ArrowLeft', right: 'KeyD,ArrowRight', torch: 'Space,KeyF', sprint: 'ShiftLeft,ShiftRight', sneak: 'ControlLeft,ControlRight,KeyC', act: 'KeyE,Mouse0', drop: 'KeyQ', pause: 'KeyP,Escape' }; // the defaults up to 2.5
export const keyCode = c => c.replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1'); // the left and the right one are the same key

export function loadKeys(store) {
  const BIND = structuredClone(KEYS), saved = store.get('keys', {}); if (saved.act && !saved.mouse) saved.act = [...saved.act, 'Mouse0']; // saved before the mouse button could be changed
  if (!saved.slots) for (const k in BEFORE) { // saved up to 2.5: what you never changed gets the new default, and sneaking leaves Ctrl, because Ctrl+W closes the tab
    if (!Array.isArray(saved[k])) continue; if (String(saved[k]) === BEFORE[k]) { delete saved[k]; continue; }
    saved[k] = [...new Set(saved[k].map(keyCode))].filter(c => c !== 'Escape' && !(k === 'sneak' && c === 'Control')).slice(0, SLOTS); if (k === 'sneak' && !saved[k].length) delete saved[k];
  }
  for (const k in BIND) if (Array.isArray(saved[k])) BIND[k] = saved[k]; else BIND[k] = BIND[k].filter(c => !Object.values(saved).flat().includes(c)); return BIND; // an action newer than your saved keys does not take one of them
}

export function createSettings({ data, words, store, view, A, BIND, G, sim, on }) { // on: { option(key), language(id), wiped(), finish() }
  const box = $('settings'), sections = () => [...box.querySelectorAll('section')], defaults = optionDefaults(matchMedia('(prefers-reduced-motion: reduce)').matches); let open = 'set-game';
  // ---- tabs ----
  function tab(id) {
    if (!$(id) || $(id).dataset.off) id = 'set-game'; open = id; for (const s of sections()) s.hidden = s.id !== id; for (const b of $('setTabs').children) { b.setAttribute('aria-selected', b.dataset.id === id); b.tabIndex = b.dataset.id === id ? 0 : -1; } $('btnResetSection').hidden = !$(id).querySelector('[data-k], [data-o], [data-fx]'); if (id === 'set-dev') tools();
  }
  const FIRST = { audio: 'set-sound', controls: 'set-controls', settings: 'set-game' };
  function show(id = 'set-game') { // a section, or one of the three
    id = FIRST[id] || id; const group = $(id).dataset.group; $('setHead').textContent = words('menu.' + group); on.prepare(); $('set-extras').dataset.off = $('set-extras').hidden ? 1 : ''; $('set-dev').dataset.off = view.opts.dev ? '' : 1; $('setTabs').replaceChildren(...sections().filter(s => !s.dataset.off && s.dataset.group === group).map(s => { const b = make('button', { textContent: words(s.dataset.title) }); b.dataset.id = s.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', s.id); b.addEventListener('click', () => { A.ui(); tab(s.id); }); return b; })); for (const s of sections()) s.setAttribute('role', 'tabpanel'); $('setTabs').hidden = $('setTabs').children.length < 2; tab(id);
  }
  function back() { if (open !== 'set-test') return false; show('set-sound'); $('btnSoundTest').focus(); return true; } // the sound test is a page under Sound
  $('btnSoundTest').addEventListener('click', () => { A.ui(); show('set-test'); });
  $('setTabs').addEventListener('keydown', e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = [...$('setTabs').children]; if (!n) return; e.preventDefault(); e.stopPropagation(); const to = all[(all.findIndex(b => b.dataset.id === open) + n + all.length) % all.length]; tab(to.dataset.id); to.focus(); });

  // ---- switches and levels ----
  for (const [id, rows] of [['sounds', data.audio.mix.sounds], ['ambience', data.audio.mix.ambience]]) $(id).replaceChildren(...rows.map(([k, name]) => { // one row for each kind of sound: a switch and a level
    const chk = make('input', { type: 'checkbox' }), range = make('input', { type: 'range', min: 0, max: 1, step: .05 }); chk.dataset.k = k + 'On'; range.dataset.k = k; range.setAttribute('aria-label', words('settings.volume', { name })); return make('div', { className: 'mix' }, make('label', {}, name, chk), range);
  }));
  // ---- the sound test: every sound by name (audio.json), with a play button and a level of its own ----
  const groups = [...data.audio.mix.sounds, ...data.audio.mix.ambience];
  $('soundTest').replaceChildren(...groups.flatMap(([bus, group]) => { const rows = Object.entries(data.audio.sounds).filter(([, s]) => s.bus === bus); return rows.length ? [make('h3', { textContent: group }), ...rows.map(([id, s]) => {
    const play = make('button', { type: 'button', className: 'ink play', textContent: '▶' }), range = make('input', { type: 'range', min: 0, max: 2, step: .05 }), out = make('output', { className: 'pc' }), read = () => { range.value = A.settings.fx[id] ?? 1; out.value = Math.round(range.value * 100) + '%'; };
    play.setAttribute('aria-label', words('settings.testPlay', { name: s.name })); range.setAttribute('aria-label', words('settings.volume', { name: s.name })); range.dataset.fx = id; read();
    play.addEventListener('click', () => A.test(id)); range.addEventListener('input', () => { if (+range.value === 1) delete A.settings.fx[id]; else A.settings.fx[id] = +range.value; read(); A.saveSettings(); });
    return make('div', { className: 'fx' }, play, make('span', { textContent: s.name }), range, out);
  })] : []; }));
  // ---- export and import (backup.js) ----
  const note = id => { $('backupNote').textContent = id ? words('settings.' + id, { file: FILE }) : ''; }, FILE = 'tunnels-settings.json';
  $('btnExport').addEventListener('click', () => { A.ui(); const a = make('a', { download: FILE, href: URL.createObjectURL(new Blob([JSON.stringify(pack({ sound: A.settings, options: view.opts, keys: BIND, language: store.get('lang', 'en') }), null, 1)], { type: 'application/json' })) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); note('exported'); });
  $('btnImport').addEventListener('click', () => { A.ui(); if (on.playing()) return note('importInGame'); $('importFile').click(); });
  $('importFile').addEventListener('change', async () => {
    const file = $('importFile').files[0]; $('importFile').value = ''; if (!file) return;
    const got = unpack(await file.text().catch(() => ''), { sound: A.defaults, options: defaults, keys: KEYS, sounds: Object.keys(data.audio.sounds), languages: data.lang.languages.map(l => l.id) }); if (!got) return note('importBad');
    Object.assign(A.settings, got.sound); A.saveSettings(); store.set('options', { ...view.opts, ...got.options }); if (got.keys) store.set('keys', { ...got.keys, mouse: true, slots: true }); if (got.language) store.set('lang', got.language); location.reload(); // everything reads them again from the start
  });
  const fields = [...box.querySelectorAll('[data-k], [data-o]')].map(el => {
    const sound = el.dataset.k, k = sound || el.dataset.o, from = sound ? A.settings : view.opts, first = sound ? A.defaults[k] : defaults[k], chk = el.type === 'checkbox', out = chk ? null : make('output', { className: 'pc' }); if (out) el.after(out);
    const read = () => { if (chk) el.checked = from[k]; else { el.value = from[k]; out.value = Math.round(from[k] * 100) + '%'; } if (chk) el.closest('.mix')?.classList.toggle('off', !el.checked); }; read();
    el.addEventListener('input', () => { from[k] = chk ? el.checked : +el.value; read(); if (sound) A.saveSettings(); else { store.set('options', view.opts); on.option(k); if (k === 'dev') show('set-game'); } }); return { el, k, from, first, chk };
  });
  $('btnResetSection').addEventListener('click', () => { A.ui(); for (const f of fields) if (f.el.closest('section').id === open && f.from[f.k] !== f.first) { if (f.chk) f.el.checked = f.first; else f.el.value = f.first; f.el.dispatchEvent(new Event('input')); } if (open === 'set-test') for (const r of $('soundTest').querySelectorAll('[data-fx]')) { r.value = 1; r.dispatchEvent(new Event('input')); } if (open === 'set-controls') { Object.assign(BIND, structuredClone(KEYS)); store.del('keys'); waiting = null; warn(''); keys(); } });
  const langs = data.lang.languages; if (langs.length > 1) { $('langRow').hidden = false; $('langPick').replaceChildren(...langs.map(l => new Option(l.name, l.id))); $('langPick').value = store.get('lang', 'en'); $('langPick').addEventListener('change', () => on.language($('langPick').value)); }

  // ---- keys and mouse buttons: choose an action, then press what should do it ----
  let waiting = null;
  const keyName = c => (isMouse(c) ? words('settings.mouse', { n: words('settings.' + (['mouseLeft', 'mouseMiddle', 'mouseRight'][c.slice(5)] || 'mouseOther')) }) : c.replace(/^(Key|Digit|Arrow)/, '').replace(/^Control$/, 'Ctrl').replace(/^(Up|Down|Left|Right)$/, m => ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[m]));
  const is = (a, slot) => waiting?.a === a && waiting.slot === slot, warn = id => { $('keysNote').textContent = id ? words('settings.' + id) : ''; };
  function keys() { // two buttons for each action
    $('keys').replaceChildren(...Object.entries(data.text.controls).map(([a, label]) => make('div', { className: 'keyrow' }, make('span', { textContent: label }), ...Array.from({ length: SLOTS }, (_, slot) => {
      const code = BIND[a][slot], b = make('button', { className: 'ink keybtn' + (is(a, slot) ? ' wait' : code ? '' : ' none'), textContent: is(a, slot) ? words('settings.pressKey') : code ? keyName(code) : words('settings.noKey') }); b.dataset.a = a; b.dataset.slot = slot; b.setAttribute('aria-label', words('settings.keyFor', { action: label, n: slot + 1, key: b.textContent }));
      b.addEventListener('click', () => { if (skip) { skip = false; return; } waiting = { a, slot }; keys(); $('keys').querySelector('.wait').focus(); }); return b;
    }))));
  }
  let skip = false; // the click that comes after a mouse button was chosen
  function bind(code) { // one key does one thing: it leaves the action that had it
    const { a, slot } = waiting; waiting = null; if (code !== 'Escape') { const had = BIND[a][slot]; for (const k of Object.keys(BIND)) if (k !== a) BIND[k] = BIND[k].filter(c => c !== code); const row = [...BIND[a]], twin = row.indexOf(code); if (twin >= 0 && twin !== slot) row[twin] = had; row[slot] = code; BIND[a] = [...new Set(row.filter(Boolean))]; store.set('keys', { ...BIND, mouse: true, slots: true }); warn(code === 'Control' ? 'ctrlWarning' : ''); }
    keys(); ($('keys').querySelector(`[data-a=${a}][data-slot="${slot}"]`))?.focus();
  }
  addEventListener('keydown', e => { if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); bind(keyCode(e.code)); } }, true);
  addEventListener('pointerdown', e => { if (!waiting || e.pointerType !== 'mouse') return; if (e.button || is(e.target.dataset?.a, +e.target.dataset?.slot)) { e.preventDefault(); skip = !e.button; setTimeout(() => { skip = false; }, 400); bind('Mouse' + e.button); } else { waiting = null; keys(); } }, true); // the left button counts only on the row that is waiting: elsewhere it is a click like any other
  $('keys').addEventListener('contextmenu', e => e.preventDefault()); keys();
  const phone = () => { const o = view.opts; $('touchGuide').replaceChildren(drawTouchGuide(data, words, o)); }; phone(); for (const f of fields) if (['lefty', 'touchAim'].includes(f.k)) f.el.addEventListener('input', phone);

  // ---- developer tools: Settings > Game > Developer tools, then this tab, or the ` key in play. What is changed here lasts until the page is closed ----
  const cheat = {}, changed = {}; G.cheat = null; let built = false; const leaves = (o, path = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'number' ? [path + k] : v && typeof v === 'object' ? leaves(v, `${path}${k}.`) : [])), hold = (o, path) => { const p = path.split('.'), last = p.pop(); return [p.reduce((q, k) => q[k], o), last]; };
  const using = () => { G.cheat = view.opts.dev && Object.values(cheat).some(Boolean) ? cheat : null; if (G.cheat && Object.entries(cheat).some(([k, v]) => v && k !== 'fps') && G.run) G.run.debug = true; };
  const touched = () => { if (G.run) G.run.debug = true; };
  function tools() {
    if (built) return; built = true; const dev = $('set-dev'), row = (...kids) => { const d = make('div', { className: 'devline' }, ...kids); dev.append(d); return d; }, button = (id, f) => { const b = make('button', { className: 'ink', textContent: words('dev.' + id) }); b.addEventListener('click', () => { A.ui(); f(b); }); return b; }, label = id => make('span', { textContent: words('dev.' + id) }), named = (el, id) => { el.setAttribute('aria-label', words('dev.' + id)); return el; }, inPlay = f => b => { if (!on.playing()) { note.textContent = words('dev.needsGame'); return; } note.textContent = ''; touched(); f(b); };
    const note = make('small', { textContent: words('dev.about') }); note.setAttribute('role', 'status'); dev.append(note);
    for (const id of ['god', 'torch', 'freeze', 'map', 'fps']) { const c = make('input', { type: 'checkbox' }); c.addEventListener('input', () => { cheat[id] = c.checked; using(); }); dev.append(make('label', { className: 'row' }, label(id), c)); }
    { const c = make('input', { type: 'checkbox', checked: store.get('unlocked', false) }); c.addEventListener('input', () => { store.set('unlocked', c.checked); on.unlocked(); }); dev.append(make('label', { className: 'row' }, label('unlock'), c)); }
    { const r = make('input', { type: 'range', min: .25, max: 3, step: .25, value: 1 }), o = make('output', { className: 'pc', value: '100%' }); r.addEventListener('input', () => { cheat.speed = +r.value === 1 ? 0 : +r.value; o.value = Math.round(r.value * 100) + '%'; using(); }); dev.append(make('label', { className: 'row' }, label('speed'), r, o)); }
    const beast = named(make('select', {}, ...data.creatures.map(c => new Option(c.name, c.id))), 'monster'), thing = named(make('select', {}, ...Object.values(data.items).map(i => new Option(i.name, i.id))), 'item');
    row(label('monster'), beast, button('put', inPlay(() => { for (let d = 5; d > 0; d -= .5) { const x = G.p.x + Math.cos(G.face) * d, y = G.p.y + Math.sin(G.face) * d; if (!sim.solid(x, y) && sim.hasLOS(G.p.x, G.p.y, x, y) || d === .5) { sim.spawn(beast.value, x, y); break; } } })));
    row(label('item'), thing, button('give', inPlay(() => { G.held = Object.keys(data.items).find(k => data.items[k].id === thing.value); }))); row(button('win', inPlay(() => on.finish())));
    const pick = named(make('select', {}, ...leaves(data.tunables).filter(k => !k.startsWith('title.')).map(k => new Option(k, k))), 'tunable'), val = named(make('input', { type: 'number', step: 'any' }), 'value'), load = () => { const [o, k] = hold(data.T, pick.value); val.value = o[k]; }; pick.addEventListener('input', load); load();
    val.addEventListener('input', () => { if (val.value === '' || !Number.isFinite(+val.value)) return; for (const T of [data.tunables, data.T]) { const [o, k] = hold(T, pick.value); o[k] = +val.value; } changed[pick.value] = +val.value; touched(); }); row(label('tunable'), pick, val, button('copy', async b => { const text = JSON.stringify(changed, null, 1); try { await navigator.clipboard.writeText(text); b.textContent = words('dev.copied'); } catch { note.textContent = text; } }));
    let sure = false; row(button('wipe', b => { if (!sure) { sure = true; b.textContent = words('dev.wipeSure'); return; } on.wipe(); }));
  }
  return { show, tab, back, keyName, get waiting() { return !!waiting; }, using };
}
