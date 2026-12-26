// Settings. Each <section id="set-…" data-title="…"> in index.html becomes a tab; one with `hidden` stays out of the row until something shows it.
// data-k: a sound setting (audio.js). data-o: an option (OPTIONS below, read as view.opts). Keys and mouse buttons, and the developer tools, are built here.
import { make } from './menu.js';
const $ = id => document.getElementById(id);

export const optionDefaults = calm => ({ touchAim: true, hints: true, brightness: 0, hud: 1, shake: !calm, calm, captions: false, noSpiders: false, plainFont: false, contrast: false, speed: 1, toggleSprint: false, toggleSneak: false, vibrate: true, detail: 1, lefty: false, buttons: 1, dev: false });
export const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], torch: ['Space', 'KeyF'], sprint: ['ShiftLeft', 'ShiftRight'], sneak: ['ControlLeft', 'ControlRight', 'KeyC'], act: ['KeyE', 'Mouse0'], drop: ['KeyQ'], pause: ['KeyP', 'Escape'] };
const isMouse = c => c.startsWith('Mouse');

export function loadKeys(store) {
  const BIND = structuredClone(KEYS), saved = store.get('keys', {}); if (saved.act && !saved.mouse) saved.act = [...saved.act, 'Mouse0']; // saved before the mouse button could be changed
  for (const k in BIND) if (Array.isArray(saved[k])) BIND[k] = saved[k]; else BIND[k] = BIND[k].filter(c => !Object.values(saved).flat().includes(c)); return BIND; // an action newer than your saved keys does not take one of them
}

export function createSettings({ data, words, store, view, A, BIND, G, sim, on }) { // on: { option(key), language(id), wiped(), finish() }
  const box = $('settings'), sections = () => [...box.querySelectorAll('section')], defaults = optionDefaults(matchMedia('(prefers-reduced-motion: reduce)').matches); let open = 'set-sound';
  // ---- tabs ----
  function tab(id) {
    if (!$(id) || $(id).dataset.off) id = 'set-sound'; open = id; for (const s of sections()) s.hidden = s.id !== id; for (const b of $('setTabs').children) { b.setAttribute('aria-selected', b.dataset.id === id); b.tabIndex = b.dataset.id === id ? 0 : -1; } $('btnResetSection').hidden = !$(id).querySelector('[data-k], [data-o]'); if (id === 'set-dev') tools();
  }
  function show(id = open) {
    on.prepare(); $('set-extras').dataset.off = $('set-extras').hidden ? 1 : ''; $('set-dev').dataset.off = view.opts.dev ? '' : 1; $('setTabs').replaceChildren(...sections().filter(s => !s.dataset.off).map(s => { const b = make('button', { textContent: words(s.dataset.title) }); b.dataset.id = s.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', s.id); b.addEventListener('click', () => { A.ui(); tab(s.id); }); return b; })); for (const s of sections()) s.setAttribute('role', 'tabpanel'); tab(id);
  }
  $('setTabs').addEventListener('keydown', e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = [...$('setTabs').children]; if (!n) return; e.preventDefault(); e.stopPropagation(); const to = all[(all.findIndex(b => b.dataset.id === open) + n + all.length) % all.length]; tab(to.dataset.id); to.focus(); });

  // ---- switches and levels ----
  for (const [id, rows] of [['sounds', data.audio.mix.sounds], ['ambience', data.audio.mix.ambience]]) $(id).replaceChildren(...rows.map(([k, name]) => { // one row for each kind of sound: a switch and a level
    const chk = make('input', { type: 'checkbox' }), range = make('input', { type: 'range', min: 0, max: 1, step: .05 }); chk.dataset.k = k + 'On'; range.dataset.k = k; range.setAttribute('aria-label', words('settings.volume', { name })); return make('div', { className: 'mix' }, make('label', {}, name, chk), range);
  }));
  const fields = [...box.querySelectorAll('[data-k], [data-o]')].map(el => {
    const sound = el.dataset.k, k = sound || el.dataset.o, from = sound ? A.settings : view.opts, first = sound ? A.defaults[k] : defaults[k], chk = el.type === 'checkbox', out = chk ? null : make('output', { className: 'pc' }); if (out) el.after(out);
    const read = () => { if (chk) el.checked = from[k]; else { el.value = from[k]; out.value = Math.round(from[k] * 100) + '%'; } if (chk) el.closest('.mix')?.classList.toggle('off', !el.checked); }; read();
    el.addEventListener('input', () => { from[k] = chk ? el.checked : +el.value; read(); if (sound) A.saveSettings(); else { store.set('options', view.opts); on.option(k); if (k === 'dev') show('set-game'); } }); return { el, k, from, first, chk };
  });
  $('btnResetSection').addEventListener('click', () => { A.ui(); for (const f of fields) if (f.el.closest('section').id === open && f.from[f.k] !== f.first) { if (f.chk) f.el.checked = f.first; else f.el.value = f.first; f.el.dispatchEvent(new Event('input')); } if (open === 'set-controls') { Object.assign(BIND, structuredClone(KEYS)); store.del('keys'); waiting = null; keys(); } });
  const langs = data.lang.languages; if (langs.length > 1) { $('langRow').hidden = false; $('langPick').replaceChildren(...langs.map(l => new Option(l.name, l.id))); $('langPick').value = store.get('lang', 'en'); $('langPick').addEventListener('change', () => on.language($('langPick').value)); }

  // ---- keys and mouse buttons: choose an action, then press what should do it ----
  let waiting = null;
  const keyName = c => (isMouse(c) ? words('settings.mouse', { n: words('settings.' + (['mouseLeft', 'mouseMiddle', 'mouseRight'][c.slice(5)] || 'mouseOther')) }) : c.replace(/^(Key|Digit|Arrow)/, '').replace(/^Shift(Left|Right)$/, 'Shift').replace(/^Control(Left|Right)$/, 'Ctrl').replace(/^(Up|Down|Left|Right)$/, m => ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[m]));
  function keys() {
    $('keys').replaceChildren(...Object.entries(data.text.controls).map(([a, label]) => { const b = make('button', { className: 'ink keybtn' + (waiting === a ? ' wait' : BIND[a].length ? '' : ' none'), textContent: waiting === a ? words('settings.pressKey') : [...new Set(BIND[a].map(keyName))].join(' / ') || words('settings.noKey') }); b.dataset.a = a; b.setAttribute('aria-label', `${label}: ${b.textContent}`); b.addEventListener('click', () => { if (skip) { skip = false; return; } waiting = a; keys(); $('keys').querySelector('.wait').focus(); }); return make('div', { className: 'keyrow' }, make('span', { textContent: label }), b); }));
  }
  let skip = false; // the click that comes after a mouse button was chosen
  function bind(code) {
    const a = waiting; waiting = null; if (code !== 'Escape') { for (const k of Object.keys(BIND)) BIND[k] = BIND[k].filter(c => c !== code && (k !== a || isMouse(c) !== isMouse(code))); BIND[a] = [...BIND[a], code].sort((x, y) => isMouse(x) - isMouse(y)); store.set('keys', { ...BIND, mouse: true }); } // one key does one thing. An action can have a key and a mouse button
    keys(); $('keys').querySelector(`[data-a=${a}]`)?.focus();
  }
  addEventListener('keydown', e => { if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); bind(e.code); } }, true);
  addEventListener('pointerdown', e => { if (!waiting || e.pointerType !== 'mouse') return; if (e.button || e.target.dataset?.a === waiting) { e.preventDefault(); skip = !e.button; setTimeout(() => { skip = false; }, 400); bind('Mouse' + e.button); } else { waiting = null; keys(); } }, true); // the left button counts only on the row that is waiting: elsewhere it is a click like any other
  $('keys').addEventListener('contextmenu', e => e.preventDefault()); keys();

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
  return { show, tab, keyName, get waiting() { return !!waiting; }, using };
}
