// The Tunnels: browser shell. Input, menus, sound and presentation around the rules in sim.js.
// Content is in data/*.json, feel in data/tunables.json, drawing in iso.js (isometric) with render.js for the HUD and as the flat fallback.
import * as A from './audio.js';
import { createSim, savedLevel } from './sim.js';
import { createRenderer } from './render.js';
import { createIsoRenderer } from './iso.js';
import { createMap } from './map.js';
import { glyph } from './hud.js';
import { gaitFor } from './stick.js';
import { generateLevel } from './gen.js';
import { FILES, keyFor, prepareData, applyDifficulty, fill, tameWords } from './content.js';
import { marked } from './lang.js';
import { createHost, createGuest, fingerprint, isWorld } from './coop.js';
import { createCinema } from './cinema.js';
import { connect, newCode, cleanCode } from './link.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search); // dev flags: ?level=N, ?flat=1 (the flat view), ?nofog (flat view only)
const store = { // localStorage can be missing or blocked (private mode, embedded frames)
  get(k, d) { try { return JSON.parse(localStorage.getItem('tunnels.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tunnels.' + k, JSON.stringify(v)); } catch { /* not saved */ } },
  del(k) { try { localStorage.removeItem('tunnels.' + k); } catch { /* nothing to clear */ } },
};
const read = async file => { const r = await fetch(`data/${file}.json`); if (!r.ok) throw new Error(`data/${file}.json: ${r.status}`); return r.json(); };
const raw = Object.fromEntries(await Promise.all(FILES.map(async f => [keyFor(f), await read(f)]))), lang = Q.get('lang') || store.get('lang', 'en'); // ?lang=test marks every word that can be translated
const foreign = lang === 'test' ? marked : lang !== 'en' && raw.lang.languages.some(l => l.id === lang) ? await read('lang/' + lang).catch(() => null) : null;
const data = prepareData(raw, undefined, foreign), words = data.t; if (foreign && lang !== 'test') document.documentElement.lang = lang;
const T = data.T;
const { creatures: creatureDefs, floors, hazards, props, items: itemDefs, objects: objectDefs, gates } = data;

for (const el of document.querySelectorAll('[data-t]')) el.textContent = words(el.dataset.t); // the words in index.html
for (const el of document.querySelectorAll('[data-spoken]')) el.setAttribute('aria-label', words(el.dataset.spoken)); // for screen readers

// ---- what the player sees and hears beyond the rules ----
const view = { hint: '', hintT: 0, now: 0, banner: '', bannerT: 0, chat: [], ecg: [], beatPulse: 0, breathPhase: 0, breathAmp: .02, stick: null, gibs: [], nofog: Q.has('nofog') };
const calmer = matchMedia('(prefers-reduced-motion: reduce)').matches; view.shake = 0; view.caps = [];
view.opts = Object.assign({ touchAim: true, hints: true, brightness: 0, hud: 1, shake: !calmer, calm: calmer, captions: false, noSpiders: false }, store.get('options', {})); // settings that change how the game shows or controls
const tame = t => tameWords(data, t), setTame = () => { data.tame = view.opts.noSpiders; }; setTame(); // everything the game says goes through tame()
let lastLevel = 0;
const say = (t, s = T.bannerSecs, head = '') => { view.banner = tame(t); view.bannerT = s; view.bannerHead = tame(head); };
const chatSay = t => { view.chat.push({ t: tame(t), age: 0 }); if (view.chat.length > 5) view.chat.shift(); };
function caption(name, dx, dist, range) { // sounds as text, with an arrow to where they came from
  const text = tame(data.audio.captions[name]); if (!view.opts.captions || !text || dist > range) return;
  view.caps = view.caps.filter(c => c.text !== text).slice(-2); view.caps.push({ text: dx < -1 ? `◀ ${text}` : dx > 1 ? `${text} ▶` : text, age: 0 });
}
const lib = Object.assign({ seen: {}, read: {}, env: {}, places: {} }, store.get('library', {}));
const saveLib = () => store.set('library', lib);

const nearness = v => Math.max(0, 1 - Math.hypot(v.x - G.p.x, v.y - G.p.y) / 11);
const on = {
  say: ({ t, s }) => say(t, s),
  chat: chatSay,
  texture: () => { R.buildTexture(); view.map?.stale(); },
  step: floor => A.footstep(floor, G.sneaking && floor !== 'twig' ? T.sneakStepVol : 1),
  torch: on => A.click(on),
  hurt: () => { A.hurt(); view.shake = 1; if (R.iso) view.stop = T.iso.hitStopSecs; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, d = .4 + Math.random() * .9; view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: G.p.x + Math.cos(a) * d, y1: G.p.y + Math.sin(a) * d, r: .03 + Math.random() * .04, t: 0, secs: .4 + Math.random() * .25 }); } },
  limb: kind => { const q = G.remains.at(-1); view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: q.x, y1: q.y, kind, t: 0, secs: T.limbFlySecs, home: q }); },
  drain: ({ had }) => { view.drain = { had, at: view.now }; A.drained(); },
  maul: ({ c, x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); if (d > T.noiseRange * 1.5) return; caption('maul', x - G.p.x, d, T.noiseRange * 1.5); A.monsterVoice(c.def.sound, x - G.p.x, d, T.noiseRange * 1.5, true); A.thud(1 - d / T.noiseRange / 1.5); },
  voice: ({ c, alert, loud, wail }) => { const sound = wail ? { ...c.def.sound, voice: 'wail' } : c.def.sound; caption(alert && c.def.touch === 'none' ? 'cry' : sound.voice, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.voiceRange); A.monsterVoice(sound, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.voiceRange, !!alert, loud); },
  call: ({ c, woken }) => { caption('call', c.x - G.p.x, 0, 1); if (woken) caption('answer', 0, 0, 1); A.monsterCall(c.def.sound, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.call); if (woken) chatSay(words(woken > 1 ? 'think.calledMany' : 'think.calledOne')); },
  left: ({ name, secs }) => { // a story level is done: its time
    const at = party ? 'timesCoop' : 'times', id = data.currentDifficulty.id, all = store.get(at, {}), was = all[id]?.[name], best = !(was <= secs); runTimes = { ...runTimes, [name]: { secs, best: best && was > 0 } }; if (best) store.set(at, { ...all, [id]: { ...all[id], [name]: Math.round(secs * 100) / 100 } });
  },
  level: ({ level, L }) => { if (level === 0) runTimes = {}; if (state === 'play' && G.levelTime === 0 && level > lastLevel) A.levelDone(); lastLevel = level; if (state === 'play' && !G.endless) { lib.places[L.name] = 1; saveLib(); } view.caps = []; view.shake = 0; view.lowT = false; hintsSeen.clear(); view.hintT = 0; if (party) { if (level > store.get('coopLevel', 0)) store.set('coopLevel', level); } else if (state === 'play' && !G.endless && !Q.has('level') && level > 0 && level >= savedAt()) store.set('save', { ...sim.saveRun(), times: runTimes, difficulty: data.currentDifficulty.id }); view.gibs = []; R.buildTexture(); exitSeen = false; const place = L.biome ? ` · ${L.biome.name}` : ''; say(props.exit.goal, T.goalSecs, G.endless ? words('endless.depth', { n: level + 1, name: L.title })  + place : L.title + place); if (G.endless && level + 1 > bestDepth()) store.set('best', { ...store.get('best', {}), [data.currentDifficulty.id]: level + 1 }); A.startMusic(L.music, T); },
  wall: ({ x, y, fell }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 12); A.thud((fell ? 1.4 : .9) * near); A.scrape((fell ? 1 : .5) * near); if (fell) view.shake = Math.max(view.shake, .7 * near); }, glow: () => A.glow(), crank: ({ x, y, soft }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14) * (soft ? .3 : 1); A.scrape(near); A.thud(.35 * near); },
  lever: ({ x, y, use }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14); A.thud(near); if (use === 'lock') A.scrape(near); }, tick: ({ x, y, last }) => { const near = 1 - Math.hypot(x - G.p.x, y - G.p.y) / 24; if (near > 0) A.tock(last, near); }, valve: () => A.splash(true), gurgle: () => { A.splash(true); caption('gurgle', 0, 0, 1); },
  echo: ({ x, y, r }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), range = r + T.rustleHear; caption('echo', x - G.p.x, d, range); if (d < range) A.echo(1 - d / range, (x - G.p.x) / 6); },
  rustle: ({ x, y, floor, r }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), range = r + T.rustleHear; caption('rustle', x - G.p.x, d, range); if (d < range) A.footstep(floor, 1 - d / range, (x - G.p.x) / 6); },
  scream: ({ c }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); caption('scream', c.x - G.p.x, d, c.def.screamNoise * T.noiseRange); A.scream(c.x - G.p.x, d, c.def.screamNoise * T.noiseRange); if (G.shock > 0) { view.shake = 1; chatSay(words('think.frozen')); } },
  crash: ({ c, soft }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y), k = Math.max(0, 1 - d / 12) * (soft ? .5 : 1); caption('crash', c.x - G.p.x, d, 12); A.thud(1.3 * k); if (!soft) { A.scrape(k); view.shake = Math.max(view.shake, k * .8); } },
  snatch: ({ c }) => { A.whoosh(); caption(c.def.sound.voice, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), 9); },
  strain: ({ x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); caption('strain', x - G.p.x, d, 12); A.strain(Math.max(.15, 1 - d / 12)); },
  planks: ({ x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), near = Math.max(.15, 1 - d / 14); caption('planks', x - G.p.x, d, 14); A.planks(near); view.shake = Math.max(view.shake, .4 * near); }, plank: ({ x, y }) => A.planks(.4 * Math.max(.1, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14)),
  fellIn: ({ x, y, out }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); caption(out ? 'crawlsOut' : 'fellIn', x - G.p.x, d, 14); if (d < 14) A.splash(!out); }, tide: phase => { caption({ rise: 'tideRise', full: 'tideFull', drain: 'tideDrain' }[phase], 0, 0, 1); A.tide(phase); },
  cart: ({ x, y, end }) => { const near = Math.max(.1, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14); caption('cart', x - G.p.x, 0, 1); if (end) { A.thud(1.3 * near); view.shake = Math.max(view.shake, .5 * near * near); } else A.rattle(near, (x - G.p.x) / 6); },
  hiss: ({ x }) => { caption('air', x - G.p.x, 0, 1); A.fizz(); },
  blast: ({ x, y }) => { const near = Math.max(.25, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 16); caption('blast', x - G.p.x, 0, 1); A.blast(near); view.shake = Math.max(view.shake, near); },
  knocked: () => { A.thud(1); view.shake = Math.max(view.shake, .6); chatSay(words('think.knocked')); },
  bump: () => { A.thud(.6); view.shake = Math.max(view.shake, .5); if (Math.random() < .5) chatSay(words('think.bumped')); },
  cough: () => { A.cough(); caption('cough', 0, 0, 1); view.shake = Math.max(view.shake, .25); }, creak: k => { A.creak(k); caption('creak', 0, 0, 1); }, lash: () => A.lash(),
  scatter: ({ c }) => A.whoosh(c.size), scorch: () => A.fizz(),
  spit: v => A.spit(nearness(v)), splat: v => A.splat(nearness(v)), webbed: () => { A.splat(1); view.shake = Math.max(view.shake, .4); }, unwebbed: () => A.tear(),
  shove: hit => A.thud(hit ? .8 : .3), throw: () => A.whoosh(), land: ({ def, wet }) => (wet ? A.footstep('water') : def.light ? A.fizz() : A.thud(.7)), hitCreature: () => A.thud(1),
  grab: def => { A.pickup(); lib.env[def.id] = 1; saveLib(); }, drop: () => A.thud(.25), drink: () => A.pickup(), heal: () => A.scrape(.35),
  scrape: def => { A.scrape(def.noise); lib.env[def.id] = 1; saveLib(); }, crush: () => A.thud(1), door: () => A.door(), locked: () => A.thud(.4), gate: () => A.door(), splash: to => A.splash(to === 'under'),
  pickup: it => { A.pickup(); if (it.creature) { lib.read[it.creature] = 1; saveLib(); } },
  dead: () => { if (!R.deathSecs) return setState('dead'); A.hurt(); setTimeout(() => { if (G.state === 'dead' && state === 'play') setState('dead'); }, R.deathSecs * 1000); },
  win: () => { if (!party) store.del('save'); store.set('finished', true); setState('win'); playFilm('outro', { done: () => $(party ? 'btnPlay' : 'btnEndless').focus({ preventScroll: true }) }); },
};
A.useManifest(data.audio); $('audioCredit').textContent = data.audio.credit;
const bestDepth = (id = data.currentDifficulty.id) => store.get('best', {})[id] || 0;
const savedAt = () => { const s = store.get('save', null); return s ? savedLevel(data.levels, s) : 0; };
const hintsSeen = new Set(); let exitSeen = false; // told about the stairs yet?
let runTimes = {}; // this run's level times, by name
let party = null; // the game you are playing with someone else, if you are: see "playing together"
function show(type, v, who) { // who it happened to: yours, everyone's, or something you see your partner do
  if (who < 0 || who === sim.viewer || isWorld(type)) return sim.as(sim.viewer, () => { on[type]?.(v); R.event?.(type, v); });
  if (type === 'hurt') chatSay(words('think.partnerHurt'));
  if (['hurt', 'splash', 'step', 'shove', 'throw'].includes(type) && G.players[who].layer === G.layer) sim.as(who, () => R.event?.(type, v));
}
const sim = createSim(data, { emit: (type, v, who) => { party?.host?.event(type, v, who); show(type, v, who); } }), G = sim.G;
const canvas = $('game'), flat = createRenderer(canvas, data, sim), R = !Q.has('flat') && await createIsoRenderer(canvas, data, sim, flat).catch(e => { console.warn('Flat view:', e); return null; }) || flat;
view.map = createMap(data, sim); view.squash = R.squash;
addEventListener('resize', R.resize); R.resize();

// ---- input: keys, mouse aim, touch stick ----
const keys = new Set();
let torchPressed = false, actPressed = false, actHeld = false, dropPressed = false, mouse = null, mouseAt = -99, stick = null, aimStick = null, touchAim = 0, touchAimAt = -99, state = 'title';
const BIND = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], torch: ['Space', 'KeyF'], sprint: ['ShiftLeft', 'ShiftRight'], sneak: ['ControlLeft', 'ControlRight', 'KeyC'], act: ['KeyE'], drop: ['KeyQ'], pause: ['KeyP', 'Escape'] };
const DEFAULT_BIND = structuredClone(BIND);
{ const saved = store.get('keys', {}); for (const k in BIND) if (Array.isArray(saved[k])) BIND[k] = saved[k]; else BIND[k] = BIND[k].filter(c => !Object.values(saved).flat().includes(c)); } // an action newer than your saved keys does not take one of them
const down = a => BIND[a].some(k => keys.has(k));
let capturing = null; // action being rebound
addEventListener('keydown', e => {
  if (capturing) { e.preventDefault(); rebind(e.code); return; }
  if (e.ctrlKey && state === 'play' && Object.values(BIND).flat().includes(e.code)) e.preventDefault(); // sneaking with Ctrl: no bookmarks or save dialogs
  if (BIND.torch.includes(e.code) && state === 'play') { if (!e.repeat) torchPressed = true; e.preventDefault(); }
  if (BIND.act.includes(e.code) && !e.repeat) actPressed = true;
  if (BIND.drop.includes(e.code) && !e.repeat) dropPressed = true;
  if (BIND.pause.includes(e.code)) { if (state === 'play') window.DDGDMenu?.open(); else if (state === 'pause') setState('play'); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('beforeunload', e => { if (state === 'play' && [...keys].some(k => k.startsWith('Control'))) { letGo(); e.preventDefault(); } }); // no page may block Ctrl+W, so the browser asks before it closes the tab
canvas.addEventListener('contextmenu', e => e.preventDefault()); // Ctrl+click on a Mac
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
  const dx = e.clientX - s.ox, dy = e.clientY - s.oy, m = Math.hypot(dx, dy), S = T.stick, r = S.radius;
  s.x = m > S.dead ? dx / Math.max(m, r) : 0; s.y = m > S.dead ? dy / Math.max(m, r) : 0;
  if (s === stick) s.gait = gaitFor(S, s.gait, m, Math.min(e.clientX, e.clientY, innerWidth - e.clientX, innerHeight - e.clientY) < S.edge);
  if (s === aimStick && m > S.dead) { { const [x, y] = R.ground ? R.ground(dx, dy) : [dx, dy]; touchAim = Math.atan2(y, x); } touchAimAt = view.now; }
});
const endStick = e => { if (stick?.id === e.pointerId) stick = null; if (aimStick?.id === e.pointerId) aimStick = null; };
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') actHeld = false; });
canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
$('btnTorch').addEventListener('pointerdown', e => { e.preventDefault(); torchPressed = true; });
$('btnAct').addEventListener('pointerdown', e => { e.preventDefault(); actPressed = actHeld = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('btnAct').addEventListener(ev, () => { actHeld = false; });
$('btnDrop').addEventListener('pointerdown', e => { e.preventDefault(); dropPressed = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !party && !film.on) window.DDGDMenu?.open(); });
const letGo = () => { actHeld = actPressed = dropPressed = torchPressed = false; stick = aimStick = null; keys.clear(); };
addEventListener('blur', letGo);
function readInput() {
  let ix = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), iy = (down('down') ? 1 : 0) - (down('up') ? 1 : 0);
  if (R.turn) [ix, iy] = R.turn(ix, iy); // isometric: keys follow the tunnels
  if (stick) { const [x, y] = R.ground ? R.ground(stick.x, stick.y) : [stick.x, stick.y], k = Math.hypot(x, y) || 1; ix += x / k; iy += y / k; } // the thumb's distance sets the gait, not the speed within it
  const mouseLive = view.now - mouseAt < T.mouseAimTimeoutSecs && mouse, [mx, my] = !mouse ? [0, 0] : R.aimAt ? R.aimAt(...mouse) : [(mouse[0] - R.W / 2) / R.scale, (mouse[1] - R.H / 2) / R.scale]; // tiles from the player
  const touchLive = aimStick?.x || aimStick?.y || view.now - touchAimAt < T.touchAimHoldSecs;
  const input = { ix, iy, aim: touchLive ? touchAim : mouseLive ? Math.atan2(my, mx) : null, aimDist: mouseLive ? Math.hypot(mx, my) : undefined, sprint: down('sprint') || stick?.gait === 'run', sneak: down('sneak') || stick?.gait === 'sneak', torch: torchPressed, act: actPressed, hold: down('act') || actHeld, drop: dropPressed };
  torchPressed = actPressed = dropPressed = false;
  return input;
}

// ---- screens ----
function setState(s) {
  state = s; document.body.classList.toggle('playing', s === 'play'); document.body.classList.toggle('title', s === 'title');
  $('overlay').hidden = s === 'play';
  if (s === 'play') { document.activeElement?.blur(); return; }
  const deep = s === 'dead' && G.endless, says = k => words(`screens.${deep ? 'deep' : s}.${k}`, { n: G.level + 1 });
  if (s !== 'win') film.stop(); $('overlay').classList.toggle('won', s === 'win'); $('scores').hidden = s !== 'win'; if (s === 'win') renderScores();
  $('ovTitle').textContent = says('head');
  $('ovSub').textContent = s === 'dead' ? (party && G.fallen !== sim.viewer ? words('coop.partnerDied') : tame(G.deathNote)) : says('sub'); $('btnCoop').hidden = s !== 'title' || !relay;
  $('difficulty').hidden = s !== 'title'; $('btnTitle').hidden = s !== 'dead' && s !== 'win';
  const over = s === 'win' || s === 'dead'; $('stats').hidden = !over; $('btnShare').hidden = s !== 'win' && !deep; $('btnShare').textContent = words('share.button'); if (over) renderStats();
  const save = s === 'title' && !Q.has('level') ? store.get('save', null) : null, at = save && savedLevel(data.levels, save), ok = !!save; // furthest level reached
  $('btnContinue').hidden = !ok; if (ok) $('btnContinue').textContent = words('menu.continue', { n: at + 1, name: data.levels[at].title }) + (save.difficulty && save.difficulty !== 'normal' ? words('menu.onDifficulty', { name: data.difficulty.find(d => d.id === save.difficulty)?.name }) : '');
  const open = store.get('finished', false); $('btnEndless').hidden = s !== 'title' && (s !== 'win' || !!party); $('btnEndless').disabled = !open; $('btnEndless').textContent = words(!open ? 'menu.endlessLocked' : bestDepth(difficulty.id) ? 'menu.endlessBest' : 'menu.endless', { n: bestDepth(difficulty.id) });
  $('btnPlay').disabled = false; $('btnPlay').textContent = ok ? words('menu.newGame') : says('button'); $('btnPlay').classList.toggle('sec', !!ok || (s === 'win' && !party)); $('btnEndless').classList.toggle('sec', s !== 'win');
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
const cell = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function renderScores() { // every level's time, like a table of high scores
  const best = store.get(party ? 'timesCoop' : 'times', {})[data.currentDifficulty.id] || {}, list = document.createElement('ol'), sum = document.createElement('p'); sum.className = 'sum'; sum.append(cell('span', words('scores.total')), cell('span', clock(G.run.time)));
  data.levels.forEach((L, i) => { const q = runTimes[L.name]; if (!q) return; const li = document.createElement('li'), name = document.createElement('span'); name.append(L.title); if (q.best || best[L.name] < q.secs - .01) name.append(cell('small', q.best ? words('scores.record') : words('scores.best', { time: clock(best[L.name]) }))); if (q.best) li.className = 'record'; li.append(cell('span', i + 1), name, cell('b', clock(q.secs))); list.append(li); });
  $('scores').replaceChildren(cell('h2', words('scores.head')), list, sum);
}
function renderTimes(list) { // the same in the Library: your best, by difficulty
  list.append(cell('small', words('scores.about'))); const far = Math.max(savedAt(), store.get('coopLevel', 0)); let any = false;
  for (const [key, title] of [['times', 'one'], ['timesCoop', 'two']]) {
    const all = store.get(key, {}), cols = data.difficulty.filter(d => all[d.id]); if (!cols.length) continue; any = true;
    const table = cell('table', '', 'times'), head = document.createElement('tr'); head.append(cell('th', words('scores.level')), ...cols.map(d => cell('th', d.name))); table.append(cell('caption', words('scores.' + title)), head);
    data.levels.forEach((L, i) => { const got = cols.map(d => all[d.id][L.name]); if (i > far && !got.some(Boolean)) return; const tr = document.createElement('tr'); tr.append(cell('td', `${i + 1}. ${L.title}`), ...got.map(v => cell('td', v ? clock(v) : '–'))); table.append(tr); }); list.append(table);
  }
  if (!any) list.append(cell('p', words('scores.none')));
}
// ---- the intro and the outro (cinema.js), and the grid in Settings that plays them again ----
const film = createCinema({ C: data.cinematics, words, tame, sound: A, options: () => ({ calm: view.opts.calm, shake: view.opts.shake, size: view.opts.hud }) });
const lookOf = i => G.players[i]?.look || (i === sim.viewer ? store.get('character', {}) : {}), bodyOf = q => (q?.body === 'f' ? 'f' : 'm'); // the character editor's choice
function playFilm(name, { button = 'skip', done } = {}) { // you are always "you", on both screens
  const me = lookOf(sim.viewer), other = party ? lookOf(1 - sim.viewer) : null, you = bodyOf(me); letGo();
  return film.play(name, { players: party ? 2 : 1, bodies: { you, partner: other ? bodyOf(other) : data.cinematics.partnerBody[you] }, names: party ? { you: me.name, partner: other.name } : { you: me.name }, button, done: () => { letGo(); done?.(); } });
}
function playIntro(then) { // `then` starts the game: the level is loaded and waits behind the comic
  then(); store.set('introSeen', true); playFilm('intro', { button: 'start', done: () => { if (party?.guest) party.link.send({ watched: 1 }); } });
}
function renderReplay() { // hidden until there is something to play again
  const done = store.get('finished', false); $('set-extras').hidden = !(done || store.get('introSeen', false) || store.get('save', null));
  $('replay').replaceChildren(...[['intro', 'intro-1', true, () => playFilm('intro')], ['outro', 'outro-4', done, () => playFilm('outro')], ['view', 'intro-7', true, () => { backTo = 'settings'; showPanel('credits'); }]].map(([id, pic, open, click]) => {
    const b = document.createElement('button'), i = document.createElement(open ? 'img' : 'i'); b.className = 'sec'; b.type = 'button'; b.disabled = !open; if (open) { i.alt = ''; i.src = `assets/cinema/${pic}.webp`; } b.append(i, words('credits.' + (open ? id : 'locked'))); b.addEventListener('click', () => { A.init(); A.ui(); click(); }); return b;
  }));
}
let backTo = null;
function renderCredits() { // data/credits.json
  $('creditList').replaceChildren(...data.credits.map(q => { const s = document.createElement('section'); s.append(cell('h2', q.head), ...q.lines.map(l => { const p = document.createElement('p'), { text, url } = l; if (!url) p.textContent = text; else { const a = cell('a', text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); } return p; })); return s; }));
}
const pagesTotal = data.levels.reduce((n, L) => n + L.map.join('').split('D').length - 1, 0);
function renderStats() {
  const r = G.run, rows = [['time', clock(r.time)], G.endless ? ['bestDepth', bestDepth()] : ['pages', `${r.pages}/${pagesTotal}`], G.endless ? ['depth', G.level + 1] : ['deaths', r.deaths], ['hits', r.hits], ['used', r.used], ['torch', Math.round(G.battery) + '%']];
  $('stats').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), n = document.createElement('dd'); t.textContent = words('stats.' + k, { difficulty: data.currentDifficulty.name }); n.textContent = v; d.append(t, n); return d; }));
}
$('btnShare').addEventListener('click', async () => {
  const r = G.run, url = location.origin + location.pathname;
  const text = words(G.endless ? 'share.deep' : 'share.win', { n: G.level + 1, time: clock(r.time), difficulty: data.currentDifficulty.name, pages: r.pages, of: pagesTotal, deaths: r.deaths, hits: r.hits });
  try {
    if (navigator.share) return await navigator.share({ title: words('share.title'), text, url });
    await navigator.clipboard.writeText(`${text} ${url}`); $('btnShare').textContent = words('share.copied');
  } catch (e) { if (e?.name !== 'AbortError') $('btnShare').textContent = words('share.failed'); }
});
const ACTIONS = Object.entries(data.text.controls);
const keyName = c => c.replace(/^Key/, '').replace(/^Arrow/, '').replace(/^Shift(Left|Right)$/, 'Shift').replace(/^Control(Left|Right)$/, 'Ctrl').replace(/^(Up|Down|Left|Right)$/, m => ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[m]);
function renderKeys() {
  const box = $('keys'); box.innerHTML = '';
  for (const [a, label] of ACTIONS) {
    const row = document.createElement('label'); row.textContent = label + ' ';
    const b = document.createElement('button'); b.className = 'sec keybtn'; b.dataset.a = a;
    b.textContent = capturing === a ? words('settings.pressKey') : [...new Set(BIND[a].map(keyName))].join(' / ') || words('settings.noKey');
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
const panel = $('settings'), PANELS = { settings: () => renderReplay(), credits: renderCredits, library: () => renderLibrary('mon'), help: renderHelp, coop: () => renderCoop() };
function showPanel(name) {
  for (const id in PANELS) $(id).hidden = id !== name;
  $('overlay').classList.toggle('panel', !!name); $('overlay').scrollTop = 0;
  if (name) { A.init(); PANELS[name](); }
}
for (const [btn, name] of [['btnSettings', 'settings'], ['btnLibrary', 'library'], ['btnHelp', 'help'], ['btnCoop', 'coop']]) $(btn).addEventListener('click', () => showPanel(name));
$('btnCreditsBack').addEventListener('click', () => { showPanel(backTo); A.ui(); });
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
  chk.type = 'checkbox'; chk.dataset.k = k + 'On'; range.type = 'range'; range.min = 0; range.max = 1; range.step = .05; range.dataset.k = k; range.setAttribute('aria-label', words('settings.volume', { name })); label.append(chk, ' ' + name); row.append(label, range); return row;
}));
panel.querySelectorAll('[data-k]').forEach(el => {
  const k = el.dataset.k, chk = el.type === 'checkbox', dim = () => { if (chk && k !== 'mute') el.closest('.mix').classList.toggle('off', !el.checked); }; el.addEventListener('input', dim); queueMicrotask(dim);
  chk ? (el.checked = A.settings[k]) : (el.value = A.settings[k]);
  el.addEventListener('input', () => { A.settings[k] = chk ? el.checked : +el.value; A.saveSettings(); });
});
panel.querySelectorAll('[data-o]').forEach(el => { // options: checkboxes and ranges stored in view.opts
  const k = el.dataset.o, chk = el.type === 'checkbox'; chk ? (el.checked = view.opts[k]) : (el.value = view.opts[k]);
  el.addEventListener('input', () => { view.opts[k] = chk ? el.checked : +el.value; store.set('options', view.opts); setTame(); });
});
function renderLibrary(tab) {
  $('tabMon').classList.toggle('on', tab === 'mon'); $('tabEnv').classList.toggle('on', tab === 'env'); $('tabLev').classList.toggle('on', tab === 'lev'); $('tabTimes').classList.toggle('on', tab === 'times');
  const list = $('libList'); list.innerHTML = '';
  if (tab === 'times') return renderTimes(list);
  const row = (draw, title, text, locked, two) => { // two: what is different with a second player
    const d = document.createElement('div'); d.className = 'lib' + (locked ? ' locked' : '');
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d'));
    const t = document.createElement('div'); t.innerHTML = '<b></b><small></small>'; t.querySelector('b').textContent = tame(title); t.querySelector('small').textContent = tame(text);
    if (two && !locked) { const q = document.createElement('small'); q.className = 'two'; q.textContent = tame(words('library.two', { text: two })); t.append(q); }
    d.append(cv, t); list.append(d);
  };
  const plate = (c2, col) => { c2.fillStyle = col; c2.fillRect(0, 0, 128, 128); };
  if (tab === 'mon') {
    const n = creatureDefs.filter(c => lib.seen[c.id] && lib.read[c.id]).length;
    const h = document.createElement('small'); h.textContent = words('library.progress', { n, of: creatureDefs.length }); list.append(h);
    for (const def of creatureDefs) {
      const seen = lib.seen[def.id], full = seen && lib.read[def.id];
      row(c2 => { plate(c2, seen ? '#14161c' : '#2a2d36'); if (seen) R.portrait(c2, def, 128); },
        full ? def.name : seen ? words('library.unstudied', def) : words('library.unknown'),
        full ? `${def.rule} ${def.lore}` : seen ? words('library.needsPage') : words('library.unseen'), !seen, full && def.two);
    }
  } else if (tab === 'lev') {
    const been = Math.max(savedAt(), store.get('coopLevel', 0), store.get('finished', false) ? data.levels.length : 0);
    data.levels.forEach((L, i) => {
      const got = i <= been || lib.places[L.name], w = L.map[0].length, k = 116 / Math.max(w, L.map.length);
      row(c2 => { plate(c2, got ? '#14161c' : '#2a2d36'); if (got) { c2.fillStyle = `rgb(${L.biome.tint.map(q => Math.min(255, Math.round(150 * q)))})`; L.map.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '#' && c !== 'v') c2.fillRect(64 + (x - w / 2) * k, 64 + (y - L.map.length / 2) * k, k + .5, k + .5); })); } },
        got ? L.title : words('library.unknown'), got ? words('library.place', { biome: L.biome.name, n: i + 1 }) : words('library.unfound'), !got, L.two || words('library.samePlace'));
    });
  } else {
    const seenOnce = new Map(); // logs come in two directions but are one entry
    for (const [ch, e] of [...Object.entries(floors), ...Object.entries(hazards), ...Object.entries(gates), ...Object.entries(props), ...Object.values(itemDefs).map(d => [d.id, d]), ...Object.values(objectDefs).map(d => [d.id, d])]) {
      if (seenOnce.has(ch) || e.state) continue; // state: the same thing, open seenOnce.set(ch, 1);
      const got = lib.env[ch];
      row(c2 => { if (got && R.picture) { plate(c2, '#14161c'); R.picture(c2, ch, 128); return; } if (got && e.use) { plate(c2, '#14161c'); R.drawItem(c2, e, 64, 64, 44); return; } plate(c2, got ? e.color : '#2a2d36'); if (got && e.kind) { c2.fillStyle = '#c9c9d2'; for (let i = 0; i < 4; i++) { c2.beginPath(); c2.moveTo(16 + i * 28, 100); c2.lineTo(30 + i * 28, 30); c2.lineTo(44 + i * 28, 100); c2.fill(); } } },
        got ? e.name[0].toUpperCase() + e.name.slice(1) : words('library.unknown'), got ? e.rule : words('library.unfound'), !got, e.two);
    }
  }
}
$('tabMon').addEventListener('click', () => renderLibrary('mon'));
$('tabEnv').addEventListener('click', () => renderLibrary('env'));
$('tabLev').addEventListener('click', () => renderLibrary('lev'));
$('tabTimes').addEventListener('click', () => renderLibrary('times'));
$('btnContinue').addEventListener('click', () => { const s = store.get('save', null); A.init(); A.ui(); if (!s) return setState('title'); setState('play'); view.map.forget(); applyDifficulty(data, s.difficulty); sim.setSource(null); sim.restore(s); runTimes = s.times || {}; });
// Endless: generated levels, deeper each time. One life. Every level is checked to be solvable before you enter it.
function startEndless() {
  const seed = Math.floor(Math.random() * 1e6); setState('play'); view.map.forget(); applyDifficulty(data, difficulty.id);
  sim.setSource(n => generateLevel(data, { depth: n + 1, seed })); sim.load(0);
}
$('btnEndless').addEventListener('click', () => { A.init(); A.ui(); startEndless(); });
$('btnTitle').addEventListener('click', () => { A.ui(); if (party) return location.assign(location.pathname); setState('title'); });
$('btnPlay').addEventListener('click', () => {
  A.init(); A.ui();
  if (state === 'pause') return setState('play');
  if (party) return again();
  if (state === 'dead' && G.endless) return startEndless();
  const retry = state === 'dead'; setState('play'); sim.setSource(null);
  if (retry) sim.load(G.level, true); else { const start = () => { view.map.forget(); applyDifficulty(data, difficulty.id); sim.load(+Q.get('level') || 0); }; Q.has('level') ? start() : playIntro(start); }
});

// ---- playing together (coop.js: what is sent, link.js: how, data/coop.json: on or off, and the relay's address) ----
const dev = ['localhost', '127.0.0.1'].includes(location.hostname) && Q.get('relay'), relay = data.coop.enabled && (dev || data.coop.relay); // ?relay=ws://localhost:8787 to try it at home
const status = id => { $('coopStatus').textContent = id ? words('coop.' + id) : ''; };
function renderCoop() {
  const room = party?.link.role === 'host'; $('coopDoor').hidden = !!party; $('coopRoom').hidden = !room; $('btnCoopStart').disabled = !party?.ready; if (!room) return; $('coopShown').textContent = party.link.code;
  const far = store.get('finished', false) ? data.levels.length - 1 : Math.max(store.get('coopLevel', 0), savedAt()), was = $('coopLevel').value;
  $('coopLevel').replaceChildren(...data.levels.slice(0, far + 1).map((L, i) => new Option(`${i + 1}. ${L.title}`, i))); $('coopLevel').value = was || Math.min(far, store.get('coopLevel', 0));
}
function openRoom(role, code) {
  A.init(); A.ui(); party?.link.close(); const me = party = { ready: false, running: false, wait: 0, quiet: 0, over: 0 }, mine = f => v => { if (party === me) f(v); };
  me.link = connect({ relay, code, role, on: { peer: mine(onPeer), message: mine(onMessage), failed: mine(endParty) } }); status(role === 'host' ? 'waiting' : 'connecting'); renderCoop();
}
function onPeer(here) {
  if (here && party.link.role === 'guest') party.link.send({ hello: fingerprint(data) });
  if (!here) party.ready = party.watching = false; if (!party.running) { if (!here) status('waiting'); renderCoop(); }
}
function onMessage(m) {
  const { link, host, guest } = party;
  if (link.role === 'host') {
    if (m.hello) { if (m.hello !== fingerprint(data)) { link.send({ no: 'version' }); return status('version'); } party.ready = true; status('ready'); renderCoop(); link.send({ in: 1 }); if (host) { host.fresh(); link.send({ start: { level: G.level, difficulty: data.currentDifficulty.id } }); } } // they may be coming back to a game that is running
    else if (m.press && host) host.receive(m.press); else if (m.again && host) again(); else if (m.watched) party.watching = false;
  } else if (m.no) status('version'); else if (m.in) status('joined');
  else if (m.start) { const go = () => begin(+m.start.level || 0, String(m.start.difficulty)); m.start.intro ? playIntro(go) : go(); }
  else if (m.world && guest) { party.quiet = 0; party.watching = !!m.film; guest.receive(m.world); if (G.state === 'play') { party.over = 0; if (state === 'dead' || state === 'win') { film.stop(); setState('play'); } } }
}
function begin(level, id) { // both computers, each with its own seat
  const host = party.link.role === 'host'; applyDifficulty(data, id, data.coop.tunables); sim.setSource(null); sim.setPlayers(2, host ? 0 : 1); view.map.forget(); setState('play'); party.host = party.guest = null; sim.load(Math.min(data.levels.length - 1, Math.max(0, level)));
  if (host) party.host = createHost(sim, data); else party.guest = createGuest(sim, data, show); party.running = true; party.quiet = 0;
}
function again() { // either of you can ask; the host's computer does it
  if (party.guest) return party.link.send({ again: 1 }); const won = G.state === 'win'; setState('play'); sim.load(won ? 0 : G.level, !won);
}
function endParty(why) {
  const ran = party?.running; party?.link.close(); party = null; if (ran) { applyDifficulty(data, difficulty.id); sim.setPlayers(1); sim.load(0); setState('title'); showPanel('coop'); } status(why); renderCoop();
}
function stepParty(dt) {
  const { link, host, guest } = party, live = state === 'play' || state === 'pause', held = film.on || party.watching, input = state === 'play' && !held && !window.DDGDMenu?.isOpen ? readInput() : {}, C = data.coop; view.now += dt; // your menu does not stop the other player
  if (host) {
    if (party.ready && !held) sim.step(dt, [input, host.take(dt)]); // nobody plays until both have seen the intro
    if (party.ready && (party.wait -= dt) <= 0 && link.clear) { party.wait = Math.max(0, party.wait + 1 / C.snapshotHz); link.send({ world: host.snapshot(), film: film.on ? 1 : 0 }); }
  } else {
    if ((party.quiet += dt) < C.stalledSecs) { guest.smooth(dt); sim.guess(dt, input); } const press = guest.press(input, dt); if (press) link.send({ press });
    if (G.state !== 'play' && state === 'play' && (party.over += dt) > (R.deathSecs || 0) + 2) setState(G.state); // the news of it was lost on the way
  }
  if (live && (host ? !party.ready : party.quiet > C.stalledSecs)) say(words('coop.away'), .5);
  if (state === 'play' && !film.on && party.watching) say(words('cinema.watching'), .5);
  if (live && !film.on) present(dt);
}
$('btnMake').addEventListener('click', () => openRoom('host', newCode()));
$('coopForm').addEventListener('submit', e => { e.preventDefault(); const code = cleanCode($('coopCode').value); if (code.length < 5) return status('short'); openRoom('guest', code); });
$('btnCoopStart').addEventListener('click', () => { A.ui(); const level = +$('coopLevel').value || 0; const intro = level === 0; party.link.send({ start: { level, difficulty: difficulty.id, intro } }); const go = () => begin(level, difficulty.id); if (intro) { party.watching = true; playIntro(go); } else go(); });
$('btnCoopBack').addEventListener('click', () => { A.ui(); endParty(null); showPanel(null); });
$('btnInvite').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${party.link.code}`, b = $('btnInvite');
  try { if (navigator.share) await navigator.share({ title: words('share.title'), url }); else { await navigator.clipboard.writeText(url); b.textContent = words('share.copied'); } } catch (e) { if (e?.name !== 'AbortError') b.textContent = words('share.failed'); }
});

// ---- presentation that follows the simulation: heartbeat, breath, library sightings ----
let mutterT = .6, ecgT = 0, beatT = 0, panic = 0, breathPeriod = 4, lastSight = -99;
const fillKeys = t => t.replace(/\{(\w+)\}/g, (_, a) => `‹${keyName(BIND[a]?.[0] || '?')}›`); // hud.js draws ‹E› as a key
function showHints(dt) { // levels.json `hints`: a line of advice when you first come near a spot
  if (view.hintT > 0) view.hintT -= dt;
  if (!view.opts.hints || G.layer !== 'surf') { if (!view.opts.hints) view.hintT = 0; return; }
  for (const h of G.L.hints || []) if (!hintsSeen.has(h) && Math.hypot(h.x - G.p.x, h.y - G.p.y) < h.r) {
    hintsSeen.add(h); view.hint = fillKeys(tame(isTouch() && h.touch || h.text)); view.hintT = T.hintSecs; return;
  }
}
function present(dt) {
  showHints(dt);
  view.shake = Math.max(0, view.shake - dt / T.shakeSecs); view.caps = view.caps.filter(c => (c.age += dt) < T.captionSecs);
  A.tickAmbience(dt, { ...T.ambience, ...G.L.biome?.ambience }, G.layer === 'under');
  const low = G.battery < T.batteryWarnAt; if (low && !view.lowT) { A.lowBattery(); chatSay(words(G.battery > 0 ? 'think.torchLow' : 'think.torchDead')); } view.lowT = low;
  const wounded = G.hp < T.healthMax;
  view.beatPulse = Math.max(0, view.beatPulse - dt * 2.2); if (view.bannerT > 0) view.bannerT -= dt;
  view.chat = view.chat.filter(c => (c.age += dt) < T.chatSecs);
  for (const g of view.gibs) { g.t += dt / g.secs; const k = Math.min(1, g.t); g.x = g.x0 + (g.x1 - g.x0) * k; g.y = g.y0 + (g.y1 - g.y0) * k; if (g.t >= 1 && !g.kind) G.blood.push({ x: g.x1, y: g.y1, r: g.r }); }
  view.gibs = view.gibs.filter(g => g.t < 1);
  // ECG: sample a trace at 90Hz; beep on each R-spike
  ecgT += dt; const per = wounded ? T.ecgWoundedSecs : T.ecgNormalSecs;
  while (ecgT > 1 / 90) {
    ecgT -= 1 / 90; beatT += 1 / 90;
    if (beatT > per * (wounded ? .75 + Math.random() * .5 : 1)) { beatT = 0; A.beep(wounded ? 620 : 880, 1 + G.fear * T.scaredHeart); view.beatPulse = 1; }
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
  if (G.fear > T.fearThreshold && G.state === 'play') { if ((mutterT -= dt) < 0) { const [a, b] = T.mutterSecs, bad = (G.fear - T.fearThreshold) / (1 - T.fearThreshold); mutterT = b - (b - a) * bad + Math.random(); const t = words('think.scared'); view.chat = view.chat.filter(c => !c.soft); view.chat.push({ t, age: T.chatSecs - 2.6, soft: true }); A.mutter(t, bad); } } else mutterT = Math.min(mutterT, .6); // frightened, under your breath
  A.tickMusic(dt);
  // library sightings
  const p = G.p; let dirty = false;
  for (const c of G.creatures) if (!lib.seen[c.def.id] && (c.lit || Math.hypot(c.x - p.x, c.y - p.y) < T.eyeRange && sim.hasLOS(p.x, p.y, c.x, c.y))) {
    lib.seen[c.def.id] = 1; dirty = true;
    if (view.now - lastSight > 4) { chatSay(lib.read[c.def.id] ? fill(c.def.text.seen, c.def) : words('think.unknown')); lastSight = view.now; }
  }
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const ch = sim.tile(p.x + ox, p.y + oy); if ((floors[ch] || hazards[ch] || gates[ch]) && !lib.env[ch]) { lib.env[ch] = 1; dirty = true; } }
  for (const [ch, h] of Object.entries(hazards)) if (h.kind === 'rot' && !lib.env[ch]) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (sim.rotAt(p.x + ox, p.y + oy)) { lib.env[ch] = 1; dirty = true; }
  if (!lib.env.torch && G.layer === 'surf' && (G.L.lights || []).some(L => Math.hypot(L.x - p.x, L.y - p.y) < 4)) { lib.env.torch = 1; dirty = true; }
  if (!exitSeen && G.layer === 'surf') for (let y = 0; y < G.map.length && !exitSeen; y++) for (let x = 0; x < G.map[y].length; x++) if (G.map[y][x] === 'E' && Math.hypot(x + .5 - p.x, y + .5 - p.y) < T.exitSeenTiles && sim.hasLOS(p.x, p.y, x + .5, y + .5)) { exitSeen = true; say(props.exit.seen, 4); if (!lib.env.exit) { lib.env.exit = 1; dirty = true; } break; }
  if (dirty) saveLib(); view.map.look(dt);
}

const keyLabel = a => (isTouch() ? words('hand.' + a) : keyName(BIND[a][0] || '?'));
let btnSig = '';
const face = (id, text, draw) => { const b = $(id), cv = b.querySelector('canvas'), c = cv.getContext('2d'); c.clearRect(0, 0, 72, 72); c.save(); c.translate(36, 36); draw(c); c.restore(); b.lastElementChild.textContent = text; };
function handUi() { // what your hand can do: key caps on a computer, the pictures on the buttons on a touch screen
  const held = itemDefs[G.held], at = G.p && G.state === 'play' && sim.handAt(), locks = at?.do === 'lock' && (!held || held.use === 'key'), can = (!held || locks) && at?.do, dev = can && at.gate, label = held && !locks ? held.verb : dev ? (['crank', 'winch', 'valve'].includes(can) ? words('hand.holdTo', { verb: dev.verb }) : dev.verb) : words(can === 'cart' ? 'hand.cart' : can === 'drag' ? 'hand.hold' : can === 'break' ? 'hand.break' : 'hand.shove'), dropLabel = words(G.near ? 'hand.swap' : 'hand.drop'), lit = G.torchOn && G.battery > 0; view.dropKey = keyLabel('drop');
  view.actKeys = [label && [keyLabel('act'), label], held && [keyLabel('drop'), dropLabel]].filter(Boolean);
  const sig = [label, G.held, !!G.near, lit].join(); if (sig === btnSig) return; btnSig = sig; const g = (n, ...a) => c => glyph(c, n, -30, -30, 60, ...a);
  face('btnAct', can === 'drag' ? words('hand.drag') : can === 'cart' ? words('hand.push') : dev ? dev.verb : label, held ? c => R.drawItem(c, held, 0, 0, 29) : g('hand')); face('btnDrop', dropLabel, g(G.near ? 'swap' : 'drop')); face('btnTorch', words('hand.torch'), g('torch', lit));
  $('btnDrop').classList.toggle('off', !held); $('btnTorch').classList.toggle('lit', lit);
}
let last = performance.now();
function frame(t) {
  const dt = Math.min(.05, Math.max(0, (t - last) / 1000)), wall = Math.min(.5, Math.max(0, (t - last) / 1000)); last = t;
  const showing = film.on; film.step(wall);
  if (party?.running) stepParty(dt);
  else if (showing) { /* the level waits */ }
  else if (state === 'play') { const slow = view.stop > 0 ? .06 : 1; view.stop = Math.max(0, (view.stop || 0) - dt); view.now += dt * slow; sim.step(dt * slow, readInput()); present(dt * slow); }
  view.title = state === 'title'; view.touch = isTouch(); view.stick = stick; view.aimStick = aimStick; handUi(); if (!film.covers) R.draw(view);
  requestAnimationFrame(frame);
}
sim.load(0); view.chat = []; setState('title'); requestAnimationFrame(frame);
if (relay && Q.has('room')) { showPanel('coop'); $('coopCode').value = cleanCode(Q.get('room')); } // came by a link: one tap to join
window.__tunnels = { sim, G, data, view, film, playFilm, get state() { return state; }, get panic() { return panic; }, R };

// a wedged boulder or crate must never end a run: start the level again (Endless has one life, so there it ends the run)
const restartLevel = () => { if (party) again(); else if (G.endless) { G.deathNote = words('death.gaveUp'); setState('dead'); } else sim.load(G.level, true); };
window.DDGDMenu?.setup({
  playing: () => state === 'play' && !film.on,
  get pausable() { return !party; }, // the other player carries on
  onPause: letGo,
  // the game's own settings screen sits on its pause card
  settings: [['pauseSettings', 'settings'], ['help', 'help'], ['library', 'library']].map(([label, name]) => ({ label: () => words('menu.' + label), close: true, click: () => { setState('pause'); showPanel(name); } })).concat({ label: () => (words(G.endless ? 'menu.endRun' : 'menu.restart')), close: true, click: restartLevel }),
});
