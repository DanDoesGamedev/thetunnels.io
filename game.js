// The Tunnels: browser shell. Input, menus, sound and presentation around the rules in sim.js.
// Content is in data/*.json, feel in data/tunables.json, drawing in iso.js (isometric) with render.js for the HUD and as the flat fallback.
import * as A from './audio.js';
import { createSim } from './sim.js';
import { createRenderer } from './render.js';
import { createIsoRenderer } from './iso.js';
import { createMap } from './map.js';
import { glyph } from './hud.js';
import { generateLevel } from './gen.js';
import { prepareData, applyDifficulty } from './content.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search); // dev flags: ?level=N, ?flat=1 (the flat view), ?nofog (flat view only)
const store = { // localStorage can be missing or blocked (private mode, embedded frames)
  get(k, d) { try { return JSON.parse(localStorage.getItem('tunnels.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tunnels.' + k, JSON.stringify(v)); } catch { /* not saved */ } },
  del(k) { try { localStorage.removeItem('tunnels.' + k); } catch { /* nothing to clear */ } },
};
const names = ['tunables', 'levels', 'creatures', 'diary', 'floors', 'hazards', 'props', 'items', 'objects', 'gates', 'traits', 'help', 'difficulty', 'audio', 'generator'];
const data = prepareData(Object.fromEntries(await Promise.all(names.map(async n => [n, await fetch(`data/${n}.json`).then(r => r.json())]))));
const T = data.T;
const { creatures: creatureDefs, floors, hazards, props, items: itemDefs, objects: objectDefs, gates } = data;

// ---- what the player sees and hears beyond the rules ----
const view = { hint: '', hintT: 0, now: 0, banner: '', bannerT: 0, chat: [], ecg: [], beatPulse: 0, breathPhase: 0, breathAmp: .02, stick: null, gibs: [], nofog: Q.has('nofog') };
const calmer = matchMedia('(prefers-reduced-motion: reduce)').matches; view.shake = 0; view.caps = [];
view.opts = Object.assign({ touchAim: true, hints: true, brightness: 0, hud: 1, shake: !calmer, calm: calmer, captions: false }, store.get('options', {})); // settings that change how the game shows or controls
let lastLevel = 0;
const say = (t, s = T.bannerSecs, head = '') => { view.banner = t; view.bannerT = s; view.bannerHead = head; };
const chatSay = t => { view.chat.push({ t, age: 0 }); if (view.chat.length > 5) view.chat.shift(); };
function caption(name, dx, dist, range) { // sounds as text, with an arrow to where they came from
  const text = data.audio.captions[name]; if (!view.opts.captions || !text || dist > range) return;
  view.caps = view.caps.filter(c => c.text !== text).slice(-2); view.caps.push({ text: dx < -1 ? `◀ ${text}` : dx > 1 ? `${text} ▶` : text, age: 0 });
}
const lib = Object.assign({ seen: {}, read: {}, env: {} }, store.get('library', {}));
const saveLib = () => store.set('library', lib);

const on = {
  say: ({ t, s }) => say(t, s),
  chat: chatSay,
  texture: () => { R.buildTexture(); view.map?.stale(); },
  step: floor => A.footstep(floor),
  torch: on => A.click(on),
  hurt: () => { A.hurt(); view.shake = 1; if (R.iso) view.stop = T.iso.hitStopSecs; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, d = .4 + Math.random() * .9; view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: G.p.x + Math.cos(a) * d, y1: G.p.y + Math.sin(a) * d, r: .03 + Math.random() * .04, t: 0, secs: .4 + Math.random() * .25 }); } },
  limb: kind => { const q = G.remains.at(-1); view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: q.x, y1: q.y, kind, t: 0, secs: T.limbFlySecs, home: q }); },
  drain: ({ had }) => { view.drain = { had, at: view.now }; A.drained(); },
  voice: ({ c, alert }) => { caption(c.def.sound.voice, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), T.monsterVoiceRange); A.monsterVoice(c.def.sound, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), T.monsterVoiceRange, !!alert); },
  call: ({ c, woken }) => { caption('call', c.x - G.p.x, 0, 1); if (woken) caption('answer', 0, 0, 1); A.monsterCall(c.def.sound, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.call); if (woken) chatSay(woken > 1 ? 'It called the others...' : 'Something answered it...'); },
  level: ({ level, L }) => { if (state === 'play' && G.levelTime === 0 && level > lastLevel) A.levelDone(); lastLevel = level; view.caps = []; view.shake = 0; view.lowT = false; hintsSeen.clear(); view.hintT = 0; if (state === 'play' && !G.endless && !Q.has('level') && level > 0 && level >= (store.get('save', null)?.level ?? 0)) store.set('save', { ...sim.saveRun(), difficulty: data.currentDifficulty.id }); view.gibs = []; R.buildTexture(); exitSeen = false; say(props.exit.goal, T.goalSecs, `${G.endless ? `Depth ${level + 1}: ` : ''}${L.name}`); if (G.endless && level + 1 > bestDepth()) store.set('best', { ...store.get('best', {}), [data.currentDifficulty.id]: level + 1 }); A.startMusic(L.music, T); },
  shove: hit => A.thud(hit ? .8 : .3), throw: () => A.whoosh(), land: ({ def, wet }) => (wet ? A.footstep('water') : def.light ? A.fizz() : A.thud(.7)), hitCreature: () => A.thud(1),
  grab: def => { A.pickup(); lib.env[def.id] = 1; saveLib(); }, drop: () => A.thud(.25), drink: () => A.pickup(), heal: () => A.scrape(.35),
  scrape: def => { A.scrape(def.noise); lib.env[def.id] = 1; saveLib(); }, crush: () => A.thud(1), door: () => A.door(), locked: () => A.thud(.4), gate: () => A.door(), splash: to => A.splash(to === 'under'),
  pickup: it => { A.pickup(); if (it.creature) { lib.read[it.creature] = 1; saveLib(); } },
  dead: () => { if (!R.deathSecs) return setState('dead'); A.hurt(); setTimeout(() => { if (G.state === 'dead' && state === 'play') setState('dead'); }, R.deathSecs * 1000); },
  win: () => { store.del('save'); store.set('finished', true); setState('win'); },
};
A.useManifest(data.audio); $('audioCredit').textContent = data.audio.credit;
const bestDepth = (id = data.currentDifficulty.id) => store.get('best', {})[id] || 0;
const hintsSeen = new Set(); let exitSeen = false; // told about the stairs yet?
const sim = createSim(data, { emit: (type, v) => { on[type]?.(v); R.event?.(type, v); } }), G = sim.G;
const canvas = $('game'), flat = createRenderer(canvas, data, sim), R = !Q.has('flat') && await createIsoRenderer(canvas, data, sim, flat).catch(e => { console.warn('Flat view:', e); return null; }) || flat;
view.map = createMap(data, sim); view.squash = R.squash;
addEventListener('resize', R.resize); R.resize();

// ---- input: keys, mouse aim, touch stick ----
const keys = new Set();
let torchPressed = false, actPressed = false, actHeld = false, dropPressed = false, sprintHeld = false, mouse = null, mouseAt = -99, stick = null, aimStick = null, touchAim = 0, touchAimAt = -99, state = 'title';
const BIND = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], torch: ['Space', 'KeyF'], sprint: ['ShiftLeft', 'ShiftRight'], act: ['KeyE'], drop: ['KeyQ'], pause: ['KeyP', 'Escape'] };
const DEFAULT_BIND = structuredClone(BIND);
{ const saved = store.get('keys', {}); for (const k in BIND) if (Array.isArray(saved[k])) BIND[k] = saved[k]; }
const down = a => BIND[a].some(k => keys.has(k));
let capturing = null; // action being rebound
addEventListener('keydown', e => {
  if (capturing) { e.preventDefault(); rebind(e.code); return; }
  if (BIND.torch.includes(e.code) && state === 'play') { if (!e.repeat) torchPressed = true; e.preventDefault(); }
  if (BIND.act.includes(e.code) && !e.repeat) actPressed = true;
  if (BIND.drop.includes(e.code) && !e.repeat) dropPressed = true;
  if (BIND.pause.includes(e.code)) { if (state === 'play') window.DDGDMenu?.open(); else if (state === 'pause') setState('play'); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousemove', e => { mouse = [e.offsetX * devicePixelRatio, e.offsetY * devicePixelRatio]; mouseAt = view.now; });
const freshStick = e => ({ id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && state === 'play') { if (e.button === 0) actPressed = actHeld = true; return; }
  if (e.pointerType === 'mouse' || state !== 'play') return;
  // left half steers, right half aims the torch; further fingers are ignored
  if (view.opts.touchAim && e.clientX > innerWidth / 2) { if (aimStick) return; aimStick = freshStick(e); } else { if (stick) return; stick = freshStick(e); }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const s = [stick, aimStick].find(q => q?.id === e.pointerId); if (!s) return;
  const dx = e.clientX - s.ox, dy = e.clientY - s.oy, m = Math.hypot(dx, dy), r = 50;
  s.x = m > 6 ? dx / Math.max(m, r) : 0; s.y = m > 6 ? dy / Math.max(m, r) : 0;
  if (s === aimStick && m > 6) { { const [x, y] = R.ground ? R.ground(dx, dy) : [dx, dy]; touchAim = Math.atan2(y, x); } touchAimAt = view.now; }
});
const endStick = e => { if (stick?.id === e.pointerId) stick = null; if (aimStick?.id === e.pointerId) aimStick = null; };
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') actHeld = false; });
canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
$('btnSprint').addEventListener('pointerdown', e => { e.preventDefault(); sprintHeld = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('btnSprint').addEventListener(ev, () => { sprintHeld = false; });
$('btnTorch').addEventListener('pointerdown', e => { e.preventDefault(); torchPressed = true; });
$('btnAct').addEventListener('pointerdown', e => { e.preventDefault(); actPressed = actHeld = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('btnAct').addEventListener(ev, () => { actHeld = false; });
$('btnDrop').addEventListener('pointerdown', e => { e.preventDefault(); dropPressed = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') window.DDGDMenu?.open(); });
const letGo = () => { sprintHeld = actHeld = actPressed = dropPressed = torchPressed = false; stick = aimStick = null; keys.clear(); };
addEventListener('blur', letGo);
function readInput() {
  let ix = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), iy = (down('down') ? 1 : 0) - (down('up') ? 1 : 0);
  if (R.turn) [ix, iy] = R.turn(ix, iy); // isometric: keys follow the tunnels
  if (stick) { const [x, y] = R.ground ? R.ground(stick.x, stick.y) : [stick.x, stick.y]; ix += x; iy += y; }
  const mouseLive = view.now - mouseAt < T.mouseAimTimeoutSecs && mouse, [mx, my] = !mouse ? [0, 0] : R.aimAt ? R.aimAt(...mouse) : [(mouse[0] - R.W / 2) / R.scale, (mouse[1] - R.H / 2) / R.scale]; // tiles from the player
  const touchLive = aimStick?.x || aimStick?.y || view.now - touchAimAt < T.touchAimHoldSecs;
  const input = { ix, iy, aim: touchLive ? touchAim : mouseLive ? Math.atan2(my, mx) : null, aimDist: mouseLive ? Math.hypot(mx, my) : undefined, sprint: down('sprint') || sprintHeld, torch: torchPressed, act: actPressed, hold: down('act') || actHeld, drop: dropPressed };
  torchPressed = actPressed = dropPressed = false;
  return input;
}

// ---- screens ----
function setState(s) {
  state = s; document.body.classList.toggle('playing', s === 'play'); document.body.classList.toggle('title', s === 'title');
  const titles = { title: ['THE TUNNELS', 'Your torch is dying. Every creature has a rule. Learn it.', 'Play'],
    pause: ['Paused', '', 'Resume'], dead: ['You were taken', '', 'Try again'], win: ['You made it out', '', 'Play again'] };
  $('overlay').hidden = s === 'play';
  if (s === 'play') { document.activeElement?.blur(); return; }
  const [h, sub, b] = titles[s];
  const deep = s === 'dead' && G.endless;
  $('ovTitle').textContent = deep ? `You reached depth ${G.level + 1}` : h;
  $('ovSub').textContent = s === 'dead' ? G.deathNote : s === 'win' ? 'Daylight. You had forgotten the colour of it.' : sub;
  $('difficulty').hidden = s !== 'title'; $('btnTitle').hidden = s !== 'dead' && s !== 'win';
  const over = s === 'win' || s === 'dead'; $('stats').hidden = !over; $('btnShare').hidden = s !== 'win' && !deep; $('btnShare').textContent = 'Share'; if (over) renderStats();
  const save = s === 'title' && !Q.has('level') ? store.get('save', null) : null, ok = save && data.levels[save.level]; // furthest level reached
  $('btnContinue').hidden = !ok; if (ok) $('btnContinue').textContent = `Continue: ${save.level + 1}. ${data.levels[save.level].name}` + (save.difficulty && save.difficulty !== 'normal' ? ` (${data.difficulty.find(d => d.id === save.difficulty)?.name})` : '');
  const open = store.get('finished', false); $('btnEndless').hidden = s !== 'title'; $('btnEndless').disabled = !open; $('btnEndless').textContent = !open ? 'Endless: finish the story first' : 'Endless' + (bestDepth(difficulty.id) ? ` (best: depth ${bestDepth(difficulty.id)})` : '');
  $('btnPlay').disabled = false; $('btnPlay').textContent = ok ? 'New game' : deep ? 'New run' : b; $('btnPlay').classList.toggle('sec', !!ok);
  showPanel(null);
}
// ---- difficulty (data/difficulty.json) ----
let difficulty = data.difficulty.find(d => d.id === store.get('difficulty', null)) || data.difficulty.find(d => d.default);
function pickDifficulty(d) { difficulty = d; store.set('difficulty', d.id); renderDifficulty(); setState('title'); }
function mapPicture(c, d) { // the map you get, in miniature
  const at = ([x, y]) => [44 + (x - y) * 9, 6 + (x + y) * 5], line = (pts, dash) => { c.setLineDash(dash ? [2, 6] : []); c.beginPath(); pts.forEach(p => c.lineTo(...at(p))); c.stroke(); }, room = [[0, 1], [3, 1], [3, 0], [5, 0], [5, 3], [3, 3], [3, 5], [1, 5], [1, 3], [0, 3], [0, 1]];
  c.lineCap = c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = '#e8dfc4'; if (d.map === 'none') { c.globalAlpha = .28; line(room, true); return; }
  if (d.map === 'explored') { line(room.slice(5)); c.globalAlpha = .3; line(room.slice(0, 6), true); return; } line(room);
  if (d.mapEntities) { let [x, y] = at([4, 1.5]); c.strokeStyle = '#ff5a4d'; c.beginPath(); c.moveTo(x - 5, y - 5); c.lineTo(x + 5, y + 5); c.moveTo(x + 5, y - 5); c.lineTo(x - 5, y + 5); c.stroke(); [x, y] = at([1.6, 3]); c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke(); }
}
function renderDifficulty() {
  $('diffButtons').replaceChildren(...data.difficulty.map(d => { const b = document.createElement('button'); b.className = 'sec' + (d === difficulty ? ' on' : ''); const pic = document.createElement('canvas'); pic.width = 96; pic.height = 60; mapPicture(pic.getContext('2d'), d); b.append(pic, d.name); b.setAttribute('aria-pressed', d === difficulty); b.addEventListener('click', () => { pickDifficulty(d); A.ui(); }); return b; }));
  $('diffBlurb').textContent = difficulty.blurb;
}
renderDifficulty();
// ---- results ----
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const pagesTotal = data.levels.reduce((n, L) => n + L.map.join('').split('D').length - 1, 0);
function renderStats() {
  const r = G.run, rows = [[`Time (${data.currentDifficulty.name})`, clock(r.time)], G.endless ? ['Best depth', bestDepth()] : ['Pages', `${r.pages}/${pagesTotal}`], G.endless ? ['Depth', G.level + 1] : ['Deaths', r.deaths], ['Hits taken', r.hits], ['Items used', r.used], ['Torch left', Math.round(G.battery) + '%']];
  $('stats').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), n = document.createElement('dd'); t.textContent = k; n.textContent = v; d.append(t, n); return d; }));
}
$('btnShare').addEventListener('click', async () => {
  const r = G.run, url = location.origin + location.pathname;
  const text = G.endless ? `I reached depth ${G.level + 1} in The Tunnels (Endless, ${data.currentDifficulty.name}) before something found me.` : `I made it out of The Tunnels in ${clock(r.time)} on ${data.currentDifficulty.name}. Pages ${r.pages}/${pagesTotal}, deaths ${r.deaths}, hits taken ${r.hits}.`;
  try {
    if (navigator.share) return await navigator.share({ title: 'The Tunnels', text, url });
    await navigator.clipboard.writeText(`${text} ${url}`); $('btnShare').textContent = 'Copied to clipboard';
  } catch (e) { if (e?.name !== 'AbortError') $('btnShare').textContent = 'Could not share here'; }
});
const ACTIONS = [['up', 'Move up'], ['down', 'Move down'], ['left', 'Move left'], ['right', 'Move right'], ['torch', 'Torch'], ['sprint', 'Sprint'], ['act', 'Use item / shove'], ['drop', 'Drop / swap'], ['pause', 'Pause']];
const keyName = c => c.replace(/^Key/, '').replace(/^Arrow/, '').replace(/^Shift(Left|Right)$/, 'Shift').replace(/^(Up|Down|Left|Right)$/, m => ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[m]);
function renderKeys() {
  const box = $('keys'); box.innerHTML = '';
  for (const [a, label] of ACTIONS) {
    const row = document.createElement('label'); row.textContent = label + ' ';
    const b = document.createElement('button'); b.className = 'sec keybtn'; b.dataset.a = a;
    b.textContent = capturing === a ? 'Press a key…' : [...new Set(BIND[a].map(keyName))].join(' / ') || 'Not set';
    b.addEventListener('click', () => { capturing = capturing === a ? null : a; renderKeys(); });
    row.append(b); box.append(row);
  }
}
function rebind(code) {
  const a = capturing; capturing = null;
  if (code !== 'Escape') {
    for (const k of Object.keys(BIND)) if (k !== a) BIND[k] = BIND[k].filter(c => c !== code); // no double-binding
    BIND[a] = [code]; store.set('keys', BIND);
  }
  renderKeys();
}
$('btnResetKeys').addEventListener('click', () => { Object.assign(BIND, structuredClone(DEFAULT_BIND)); store.del('keys'); capturing = null; renderKeys(); });
renderKeys();
// panels that replace the card's main buttons: settings, library, how to play
const panel = $('settings'), PANELS = { settings: () => {}, library: () => renderLibrary('mon'), help: renderHelp };
function showPanel(name) {
  for (const id in PANELS) $(id).hidden = id !== name;
  $('overlay').classList.toggle('panel', !!name); $('overlay').scrollTop = 0;
  if (name) { A.init(); PANELS[name](); }
}
for (const [btn, name] of [['btnSettings', 'settings'], ['btnLibrary', 'library'], ['btnHelp', 'help']]) $(btn).addEventListener('click', () => showPanel(name));
for (const btn of ['btnBack', 'btnLibBack', 'btnHelpBack']) $(btn).addEventListener('click', () => { showPanel(null); A.ui(); });
const isTouch = () => matchMedia('(pointer: coarse)').matches;
function renderHelp() { // data/help.json; {act} becomes the key it is bound to
  const list = $('helpList'); list.innerHTML = '';
  for (const h of data.help) {
    const d = document.createElement('div'); d.className = 'lib'; const cv = document.createElement('canvas'); cv.width = cv.height = 128; R.helpIcon(cv.getContext('2d'), h.icon, 128);
    const t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'); b.textContent = h.title;
    const line = isTouch() && h.touch || h.text;
    line.split(/(\{\w+\})/).forEach(part => { const m = part.match(/^\{(\w+)\}$/); if (!m) return s.append(part); const k = document.createElement('kbd'); k.textContent = keyName(BIND[m[1]]?.[0] || '?'); s.append(k); });
    t.append(b, s); if (h.more) { const m = document.createElement('small'); m.className = 'more'; m.textContent = h.more; t.append(m); }
    d.append(cv, t); list.append(d);
  }
}
for (const [id, rows] of [['sounds', data.audio.mix.sounds], ['ambience', data.audio.mix.ambience]]) $(id).replaceChildren(...rows.map(([k, name]) => { // one row per kind of sound: a switch and a level
  const row = document.createElement('div'), label = document.createElement('label'), chk = document.createElement('input'), range = document.createElement('input'); row.className = 'mix';
  chk.type = 'checkbox'; chk.dataset.k = k + 'On'; range.type = 'range'; range.min = 0; range.max = 1; range.step = .05; range.dataset.k = k; range.setAttribute('aria-label', `${name} volume`); label.append(chk, ' ' + name); row.append(label, range); return row;
}));
panel.querySelectorAll('[data-k]').forEach(el => {
  const k = el.dataset.k, chk = el.type === 'checkbox', dim = () => { if (chk && k !== 'mute') el.closest('.mix').classList.toggle('off', !el.checked); }; el.addEventListener('input', dim); queueMicrotask(dim);
  chk ? (el.checked = A.settings[k]) : (el.value = A.settings[k]);
  el.addEventListener('input', () => { A.settings[k] = chk ? el.checked : +el.value; A.saveSettings(); });
});
panel.querySelectorAll('[data-o]').forEach(el => { // options: checkboxes and ranges stored in view.opts
  const k = el.dataset.o, chk = el.type === 'checkbox'; chk ? (el.checked = view.opts[k]) : (el.value = view.opts[k]);
  el.addEventListener('input', () => { view.opts[k] = chk ? el.checked : +el.value; store.set('options', view.opts); });
});
function renderLibrary(tab) {
  $('tabMon').classList.toggle('on', tab === 'mon'); $('tabEnv').classList.toggle('on', tab === 'env');
  const list = $('libList'); list.innerHTML = '';
  const row = (draw, title, text, locked) => {
    const d = document.createElement('div'); d.className = 'lib' + (locked ? ' locked' : '');
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d'));
    const t = document.createElement('div'); t.innerHTML = '<b></b><small></small>'; t.querySelector('b').textContent = title; t.querySelector('small').textContent = text;
    d.append(cv, t); list.append(d);
  };
  const plate = (c2, col) => { c2.fillStyle = col; c2.fillRect(0, 0, 128, 128); };
  if (tab === 'mon') {
    const n = creatureDefs.filter(c => lib.seen[c.id] && lib.read[c.id]).length;
    const h = document.createElement('small'); h.textContent = `Fully studied: ${n}/${creatureDefs.length}. Meet a monster, then find its diary page.`; list.append(h);
    for (const def of creatureDefs) {
      const seen = lib.seen[def.id], full = seen && lib.read[def.id];
      row(c2 => { plate(c2, seen ? '#14161c' : '#2a2d36'); if (seen) R.portrait(c2, def, 128); },
        full ? def.name : seen ? def.name + ' (unstudied)' : '???',
        full ? `${def.rule} ${def.lore}` : seen ? 'You have seen it. Find the diary page that explains it.' : 'Not yet encountered.', !seen);
    }
  } else {
    const seenOnce = new Map(); // logs come in two directions but are one entry
    for (const [ch, e] of [...Object.entries(floors), ...Object.entries(hazards), ...Object.entries(gates), ...Object.entries(props), ...Object.values(itemDefs).map(d => [d.id, d]), ...Object.values(objectDefs).map(d => [d.id, d])]) {
      if (seenOnce.has(ch)) continue; seenOnce.set(ch, 1);
      const got = lib.env[ch];
      row(c2 => { if (got && e.use) { plate(c2, '#14161c'); R.drawItem(c2, e, 64, 64, 44); return; } plate(c2, got ? e.color : '#2a2d36'); if (got && e.kind) { c2.fillStyle = '#c9c9d2'; for (let i = 0; i < 4; i++) { c2.beginPath(); c2.moveTo(16 + i * 28, 100); c2.lineTo(30 + i * 28, 30); c2.lineTo(44 + i * 28, 100); c2.fill(); } } },
        got ? e.name[0].toUpperCase() + e.name.slice(1) : '???', got ? e.rule : 'Not yet discovered.', !got);
    }
  }
}
$('tabMon').addEventListener('click', () => renderLibrary('mon'));
$('tabEnv').addEventListener('click', () => renderLibrary('env'));
$('btnContinue').addEventListener('click', () => { const s = store.get('save', null); A.init(); A.ui(); if (!s) return setState('title'); setState('play'); view.map.forget(); applyDifficulty(data, s.difficulty); sim.setSource(null); sim.restore(s); });
// Endless: generated levels, deeper each time. One life. Every level is checked to be solvable before you enter it.
function startEndless() {
  const seed = Math.floor(Math.random() * 1e6); setState('play'); view.map.forget(); applyDifficulty(data, difficulty.id);
  sim.setSource(n => generateLevel(data, { depth: n + 1, seed })); sim.load(0);
}
$('btnEndless').addEventListener('click', () => { A.init(); A.ui(); startEndless(); });
$('btnTitle').addEventListener('click', () => { A.ui(); setState('title'); });
$('btnPlay').addEventListener('click', () => {
  A.init(); A.ui();
  if (state === 'pause') return setState('play');
  if (state === 'dead' && G.endless) return startEndless();
  const retry = state === 'dead'; setState('play'); sim.setSource(null);
  if (retry) sim.load(G.level, true); else { view.map.forget(); applyDifficulty(data, difficulty.id); sim.load(+Q.get('level') || 0); }
});

// ---- presentation that follows the simulation: heartbeat, breath, library sightings ----
let ecgT = 0, beatT = 0, panic = 0, breathPeriod = 4, lastSight = -99;
const fillKeys = t => t.replace(/\{(\w+)\}/g, (_, a) => `‹${keyName(BIND[a]?.[0] || '?')}›`); // hud.js draws ‹E› as a key
function showHints(dt) { // levels.json `hints`: a line of advice when you first come near a spot
  if (view.hintT > 0) view.hintT -= dt;
  if (!view.opts.hints || G.layer !== 'surf') { if (!view.opts.hints) view.hintT = 0; return; }
  for (const h of G.L.hints || []) if (!hintsSeen.has(h) && Math.hypot(h.x - G.p.x, h.y - G.p.y) < h.r) {
    hintsSeen.add(h); view.hint = fillKeys(isTouch() && h.touch || h.text); view.hintT = T.hintSecs; return;
  }
}
function present(dt) {
  showHints(dt);
  view.shake = Math.max(0, view.shake - dt / T.shakeSecs); view.caps = view.caps.filter(c => (c.age += dt) < T.captionSecs);
  A.tickAmbience(dt, T.ambience, G.layer === 'under');
  const low = G.battery < T.batteryWarnAt; if (low && !view.lowT) { A.lowBattery(); chatSay(G.battery > 0 ? 'The torch is dying...' : 'The torch is dead.'); } view.lowT = low;
  const wounded = G.hp < T.healthMax;
  view.beatPulse = Math.max(0, view.beatPulse - dt * 2.2); if (view.bannerT > 0) view.bannerT -= dt;
  view.chat = view.chat.filter(c => (c.age += dt) < T.chatSecs);
  for (const g of view.gibs) { g.t += dt / g.secs; const k = Math.min(1, g.t); g.x = g.x0 + (g.x1 - g.x0) * k; g.y = g.y0 + (g.y1 - g.y0) * k; if (g.t >= 1 && !g.kind) G.blood.push({ x: g.x1, y: g.y1, r: g.r }); }
  view.gibs = view.gibs.filter(g => g.t < 1);
  // ECG: sample a trace at 90Hz; beep on each R-spike
  ecgT += dt; const per = wounded ? T.ecgWoundedSecs : T.ecgNormalSecs;
  while (ecgT > 1 / 90) {
    ecgT -= 1 / 90; beatT += 1 / 90;
    if (beatT > per * (wounded ? .75 + Math.random() * .5 : 1)) { beatT = 0; A.beep(wounded ? 620 : 880); view.beatPulse = 1; }
    const ph = beatT / per; let y = wounded ? (Math.random() - .5) * .25 : 0;
    if (ph < .06) y += ph / .06; else if (ph < .12) y += 1 - (ph - .06) / .06 * 1.6; else if (ph < .18) y += -.6 + (ph - .12) / .06 * .6; else if (ph > .3 && ph < .45) y += Math.sin((ph - .3) / .15 * Math.PI) * .25;
    view.ecg.push(y); if (view.ecg.length > 140) view.ecg.shift();
  }
  // breathing: one smoothed panic value drives breath speed, depth, loudness, rasp and the chest animation
  const B = T.breath, target = Math.min(1, Math.max(G.fear, G.noise > .1 ? B.movePanic : 0, G.sprinting ? B.sprintPanic : 0, G.tired ? B.tiredPanic : 0, wounded ? .3 : 0, G.layer === 'under' && G.o2 < 30 ? 1 - G.o2 / 30 : 0));
  panic += (target - panic) * Math.min(1, dt * (target > panic ? B.panicRise : B.panicFall));
  view.breathPhase += dt / breathPeriod;
  if (view.breathPhase >= 1) { // start the next breath
    view.breathPhase -= 1; const j = 1 + (Math.random() - .5) * 2 * B.jitterAtPanic * panic, gasp = panic > B.gaspAbove && Math.random() < .3;
    breathPeriod = (B.calmPeriod + (B.panicPeriod - B.calmPeriod) * Math.pow(panic, .8)) * j * (gasp ? .7 : 1);
    view.breathAmp = .02 + .07 * panic;
    A.breath({ inhale: breathPeriod * B.inhaleFrac * (gasp ? .6 : 1), exhale: breathPeriod * (1 - B.inhaleFrac) * .9, vol: B.calmVol + (B.panicVol - B.calmVol) * panic, panic, gasp });
  }
  A.tickMusic(dt);
  // library sightings
  const p = G.p; let dirty = false;
  for (const c of G.creatures) if (!lib.seen[c.def.id] && (c.lit || Math.hypot(c.x - p.x, c.y - p.y) < T.eyeRange && sim.hasLOS(p.x, p.y, c.x, c.y))) {
    lib.seen[c.def.id] = 1; dirty = true;
    if (view.now - lastSight > 4) { chatSay(lib.read[c.def.id] ? `A ${c.def.name}!` : "Something's there..."); lastSight = view.now; }
  }
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const ch = sim.tile(p.x + ox, p.y + oy); if ((floors[ch] || hazards[ch] || gates[ch]) && !lib.env[ch]) { lib.env[ch] = 1; dirty = true; } }
  if (!lib.env.torch && G.layer === 'surf' && (G.L.lights || []).some(L => Math.hypot(L.x - p.x, L.y - p.y) < 4)) { lib.env.torch = 1; dirty = true; }
  if (!exitSeen && G.layer === 'surf') for (let y = 0; y < G.map.length && !exitSeen; y++) for (let x = 0; x < G.map[y].length; x++) if (G.map[y][x] === 'E' && Math.hypot(x + .5 - p.x, y + .5 - p.y) < T.exitSeenTiles && sim.hasLOS(p.x, p.y, x + .5, y + .5)) { exitSeen = true; say(props.exit.seen, 4); if (!lib.env.exit) { lib.env.exit = 1; dirty = true; } break; }
  if (dirty) saveLib(); view.map.look(dt);
}

const keyLabel = a => (isTouch() ? { act: 'Act', drop: 'Drop' }[a] : keyName(BIND[a][0] || '?'));
function actionLabel() { const it = itemDefs[G.held]; if (it) return it.verb; return G.objects.some(o => sim.gapTo(o) < T.grabReach) ? 'Hold to drag' : 'Shove'; }
let btnSig = '';
const face = (id, text, draw) => { const b = $(id), cv = b.querySelector('canvas'), c = cv.getContext('2d'); c.clearRect(0, 0, 72, 72); c.save(); c.translate(36, 36); draw(c); c.restore(); b.lastElementChild.textContent = text; };
function handUi() { // what your hand can do: key caps on a computer, the pictures on the buttons on a touch screen
  const label = actionLabel(), held = itemDefs[G.held], drag = label === 'Hold to drag', lit = G.torchOn && G.battery > 0; view.dropKey = keyLabel('drop');
  view.actKeys = [label && [keyLabel('act'), label], held && [keyLabel('drop'), G.near ? 'Swap' : 'Drop']].filter(Boolean);
  const sig = [label, G.held, !!G.near, lit, G.tired].join(); if (sig === btnSig) return; btnSig = sig; const g = (n, ...a) => c => glyph(c, n, -30, -30, 60, ...a);
  face('btnAct', drag ? 'Drag' : label || 'Use', held ? c => R.drawItem(c, held, 0, 0, 29) : g('hand')); face('btnDrop', G.near ? 'Swap' : 'Drop', g(G.near ? 'swap' : 'drop')); face('btnTorch', 'Torch', g('torch', lit)); face('btnSprint', 'Run', g('run'));
  $('btnDrop').classList.toggle('off', !held); $('btnTorch').classList.toggle('lit', lit); $('btnSprint').classList.toggle('dim', G.tired);
}
let last = performance.now();
function frame(t) {
  const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
  if (state === 'play') { const slow = view.stop > 0 ? .06 : 1; view.stop = Math.max(0, (view.stop || 0) - dt); view.now += dt * slow; sim.step(dt * slow, readInput()); present(dt * slow); }
  view.title = state === 'title'; view.touch = isTouch(); view.stick = stick; view.aimStick = aimStick; handUi(); R.draw(view);
  requestAnimationFrame(frame);
}
sim.load(0); view.chat = []; setState('title'); requestAnimationFrame(frame);
window.__tunnels = { sim, G, data, view, get state() { return state; }, get panic() { return panic; }, R };

// a wedged boulder or crate must never end a run: start the level again (Endless has one life, so there it ends the run)
const restartLevel = () => { if (G.endless) { G.deathNote = 'You sat down in the dark and gave up.'; setState('dead'); } else sim.load(G.level, true); };
window.DDGDMenu?.setup({
  playing: () => state === 'play',
  onPause: letGo,
  // the game's own settings screen sits on its pause card
  settings: [['Sound, screen and controls', 'settings'], ['How to play', 'help'], ['Library', 'library']].map(([label, name]) => ({ label: () => label, close: true, click: () => { setState('pause'); showPanel(name); } })).concat({ label: () => (G.endless ? 'End this run' : 'Restart level'), close: true, click: restartLevel }),
});
