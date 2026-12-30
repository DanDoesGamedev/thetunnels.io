// The Tunnels: browser shell. Input, menus, sound and presentation around the rules in sim.js.
// Content is in data/*.json, feel in data/tunables.json, drawing in iso.js (isometric) with render.js for the HUD and as the flat fallback.
import * as A from './audio.js';
import { createSim, savedLevel } from './sim.js';
import { createRenderer } from './render.js';
import { createIsoRenderer } from './iso.js';
import { createMap } from './map.js';
import { inked } from './hud.js';
import { gaitFor } from './stick.js';
import { generateLevel } from './gen.js';
import { FILES, keyFor, prepareData, applyDifficulty, fill, tameWords } from './content.js';
import { marked } from './lang.js';
import { createLibrary, partsOf, splitPages, takePage } from './library.js';
import { createHost, createGuest, fingerprint, isWorld } from './coop.js';
import { createCinema } from './cinema.js';
import { createClimb } from './climb.js';
import { connect, newCode, cleanCode } from './link.js';
import { createCavern } from './title.js';
import { createTitle, arrows } from './menu.js';
import { createSettings, optionDefaults, loadKeys, keyCode } from './settings.js';
import { cleanLook } from './look.js';
import { openLevels } from './story.js';
import { createReadouts } from './readouts.js';
import { cleanLevel, enabled, fromCode, isBeaten, newId, playable, printOf, shelf } from './custom.js';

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
const T = data.T, art = await read('art');
const { floors, hazards, props, items: itemDefs, gates } = data;

for (const el of document.querySelectorAll('[data-t]')) el.textContent = words(el.dataset.t); // the words in index.html
for (const el of document.querySelectorAll('[data-spoken]')) el.setAttribute('aria-label', words(el.dataset.spoken)); // for screen readers

// ---- what the player sees and hears beyond the rules ----
const view = { hint: '', hintT: 0, now: 0, banner: '', bannerT: 0, chat: [], ecg: [], beatPulse: 0, breathPhase: 0, breathAmp: .02, stick: null, gibs: [], echoes: [], nofog: Q.has('nofog') };
const calmer = matchMedia('(prefers-reduced-motion: reduce)').matches; view.shake = 0; view.caps = [];
view.opts = Object.assign(optionDefaults(calmer), store.get('options', {})); // settings that change how the game shows or controls
const root = document.documentElement, dress = () => { const o = view.opts; root.classList.toggle('plain', o.plainFont); root.classList.toggle('contrast', o.contrast); root.style.setProperty('--btn', o.buttons); document.body.classList.toggle('lefty', o.lefty); document.body.classList.toggle('calm', o.calm); }; // what the options change in ui.css
const tame = t => tameWords(data, t), setTame = () => { data.tame = view.opts.noSpiders; }; setTame(); dress(); // everything the game says goes through tame()
let lastLevel = 0;
const speak = t => { if ($('spoken').textContent !== t) $('spoken').textContent = t; }; // for screen readers: the game itself is a picture
const say = (t, s = T.bannerSecs, head = '') => { speak(tame([head, t].filter(Boolean).join('. '))); view.banner = tame(t); view.bannerT = s; view.bannerHead = tame(head); };
const chatSay = t => { speak(tame(t)); view.chat.push({ t: tame(t), age: 0 }); if (view.chat.length > 5) view.chat.shift(); };
function caption(name, dx, dist, range) { // sounds as text, with an arrow to where they came from
  const text = tame(data.audio.captions[name]); if (!view.opts.captions || !text || dist > range) return;
  speak(text); view.caps = view.caps.filter(c => c.text !== text).slice(-2); view.caps.push({ text: dx < -1 ? `◀ ${text}` : dx > 1 ? `${text} ▶` : text, age: 0 });
}
const lib = Object.assign({ seen: {}, read: {}, env: {}, places: {}, pages: {} }, store.get('library', {})); splitPages(data, lib);
const saveLib = () => store.set('library', lib);

const buzz = ms => { if (view.opts.vibrate && isTouch()) navigator.vibrate?.(ms); };
const nearness = v => Math.max(0, 1 - Math.hypot(v.x - G.p.x, v.y - G.p.y) / 11);
const near = (v, name, sound, vol = 1) => { const k = nearness(v); if (k > 0) { caption(name, v.x - G.p.x, 0, 1); sound(k * vol); } return k; }; // something you hear, louder the nearer it is
// some monsters have a sound of their own for a voice that others share (audio.json `cast`)
const cast = (c, kind) => data.audio.cast[c.def.id]?.[kind];
const own = (c, sound, alert) => (sound.voice === c.def.sound.voice ? { ...sound, sample: cast(c, alert ? 'alert' : 'voice') || cast(c, 'voice') } : sound);
const on = {
  say: ({ t, s }) => say(t, s),
  chat: chatSay,
  texture: () => { R.buildTexture(); view.map?.stale(); },
  step: floor => A.footstep(floor, G.sneaking && floor !== 'twig' ? T.sneakStepVol : 1),
  torch: on => A.click(on),
  hurt: () => { A.hurt(); buzz(120); view.shake = 1; if (R.iso) view.stop = T.iso.hitStopSecs; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, d = .4 + Math.random() * .9; view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: G.p.x + Math.cos(a) * d, y1: G.p.y + Math.sin(a) * d, r: .03 + Math.random() * .04, t: 0, secs: .4 + Math.random() * .25 }); } },
  limb: kind => { const q = G.remains.at(-1); view.gibs.push({ x0: G.p.x, y0: G.p.y, x1: q.x, y1: q.y, kind, t: 0, secs: T.limbFlySecs, home: q }); },
  drain: ({ had }) => { view.drain = { had, at: view.now }; A.drained(); },
  roar: ({ c }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y), range = c.def.roarNoise * T.noiseRange; caption('roar', c.x - G.p.x, d, range); if (!A.roar(cast(c, 'roar') || 'roar', c.x - G.p.x, d, range)) A.monsterVoice({ ...c.def.sound, pitch: c.def.sound.pitch * .7 }, c.x - G.p.x, d, range, true); A.thud(1.4 * Math.max(0, 1 - d / range)); if (d < range) view.shake = Math.max(view.shake, 1 - d / range); },
  maul: ({ c, x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); if (d > T.noiseRange * 1.5) return; caption('maul', x - G.p.x, d, T.noiseRange * 1.5); A.monsterVoice(own(c, c.def.sound, true), x - G.p.x, d, T.noiseRange * 1.5, true); A.thud(1 - d / T.noiseRange / 1.5); },
  slide: ({ x, y }) => { const near = 1 - Math.hypot(x - G.p.x, y - G.p.y) / 9; if (near > 0) A.slither(near); },
  voice: ({ c, alert, loud, wail }) => { const sound = wail ? { ...c.def.sound, voice: 'wail' } : c.def.traits.includes('signals') ? { ...c.def.sound, pitch: c.def.sound.pitch * (.7 + Math.random() * .7) } : c.def.sound; caption(alert && c.def.touch === 'none' ? 'cry' : sound.voice, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.voiceRange); A.monsterVoice(own(c, sound, alert), c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.voiceRange, !!alert, loud); },
  call: ({ c, woken }) => { caption('call', c.x - G.p.x, 0, 1); if (woken) caption('answer', 0, 0, 1); A.monsterCall(c.def.sound, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), c.def.call); if (woken) chatSay(words(woken > 1 ? 'think.calledMany' : 'think.calledOne')); },
  signal: ({ c }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); caption('signal', c.x - G.p.x, d, c.def.signal); for (const wait of [0, 260]) setTimeout(() => A.monsterVoice(own(c, c.def.sound, true), c.x - G.p.x, d, c.def.signal, true), wait); if (d < c.def.voiceRange && Math.random() < .4) chatSay(words('think.signalled')); },
  left: ({ name, secs }) => { // a story level is done: its time
    if (G.run.debug) return; (lib.done ||= {})[name] = 1; saveLib(); const at = party ? 'timesCoop' : 'times', id = data.currentDifficulty.id, all = store.get(at, {}), was = all[id]?.[name], best = !(was <= secs); runTimes = { ...runTimes, [name]: { secs, best: best && was > 0 } }; if (best) store.set(at, { ...all, [id]: { ...all[id], [name]: Math.round(secs * 100) / 100 } });
  },
  level: ({ level, L }) => { if (level === 0) runTimes = {}; if (state === 'play' && G.levelTime === 0 && level > lastLevel) A.levelDone(); lastLevel = level; if (state === 'play' && !G.endless && !G.custom) { lib.places[L.name] = 1; saveLib(); } view.caps = []; view.shake = 0; view.lowT = false; hintsSeen.clear(); view.hintT = 0; if (G.custom) { /* it stands apart from the story */ } else if (party) { if (!G.endless && level > 0) store.set('coopLevel', L.name); } else if (state === 'play' && !G.endless) { if (level > 0) store.set('save', { ...sim.saveRun(), times: runTimes, difficulty: data.currentDifficulty.id }); } view.gibs = []; R.buildTexture(); exitSeen = false; stairs(L); say(level || G.endless || G.custom ? '' : props.exit.goal, T.goalSecs, G.endless ? words('endless.depth', { n: level + 1, name: L.title }) : L.title); settings.using(); if (G.endless && !G.run.debug && level + 1 > bestDepth()) store.set(bestKey(), { ...store.get(bestKey(), {}), [data.currentDifficulty.id]: level + 1 }); A.startMusic(L.music, T); },
  wall: ({ x, y, fell }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 12); A.thud((fell ? 1.4 : .9) * near); A.scrape((fell ? 1 : .5) * near); if (fell) view.shake = Math.max(view.shake, .7 * near); }, glow: () => A.glow(), crank: ({ x, y, soft }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14) * (soft ? .3 : 1); A.scrape(near); A.thud(.35 * near); },
  lever: ({ x, y, use }) => { const near = Math.max(.15, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14); A.thud(near); if (use === 'lock') A.scrape(near); }, tick: ({ x, y, last }) => { const near = 1 - Math.hypot(x - G.p.x, y - G.p.y) / 24; if (near > 0) A.tock(last, near); }, valve: () => A.splash(true), gurgle: () => { A.splash(true); caption('gurgle', 0, 0, 1); },
  echo: ({ x, y, r }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), range = r + T.rustleHear; caption('echo', x - G.p.x, d, range); if (d < range) A.echo(1 - d / range, (x - G.p.x) / 6); },
  rustle: ({ x, y, floor, r }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), range = r + T.rustleHear; caption('rustle', x - G.p.x, d, range); if (d < range) A.footstep(floor, 1 - d / range, (x - G.p.x) / 6); },
  scream: ({ c }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); caption('scream', c.x - G.p.x, d, c.def.screamNoise * T.noiseRange); A.scream(c.x - G.p.x, d, c.def.screamNoise * T.noiseRange); if (G.shock > 0) { view.shake = 1; chatSay(words('think.frozen')); } },
  crash: ({ c, soft }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y), k = Math.max(0, 1 - d / 12) * (soft ? .5 : 1); caption('crash', c.x - G.p.x, d, 12); if (cast(c, 'wall') && !soft) A.horn(cast(c, 'wall'), k); else A.thud(1.3 * k); if (!soft) { A.scrape(k); view.shake = Math.max(view.shake, k * .8); } },
  carried: () => { A.whoosh(); view.shake = 1; },
  swipe: ({ c }) => { const k = nearness(c); A.swipe(k); A.thud(.8 * k); caption('swipe', c.x - G.p.x, 0, 1); view.shake = Math.max(view.shake, .4 * k); }, sing: ({ c }) => { A.sing(nearness(c)); caption('sing', c.x - G.p.x, 0, 1); },
  song: ({ c }) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y), range = c.def.songNoise * T.noiseRange * 1.5; caption('song', c.x - G.p.x, d, range); A.monsterVoice(own(c, c.def.sound), c.x - G.p.x, d, range); },
  snatch: ({ c }) => { A.whoosh(); caption(c.def.sound.voice, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), 9); },
  strain: ({ x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); caption('strain', x - G.p.x, d, 12); A.strain(Math.max(.15, 1 - d / 12)); },
  planks: ({ x, y }) => { const d = Math.hypot(x - G.p.x, y - G.p.y), near = Math.max(.15, 1 - d / 14); caption('planks', x - G.p.x, d, 14); A.planks(near); view.shake = Math.max(view.shake, .4 * near); }, plank: ({ x, y }) => A.planks(.4 * Math.max(.1, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14)),
  fellIn: ({ x, y, out }) => { const d = Math.hypot(x - G.p.x, y - G.p.y); caption(out ? 'crawlsOut' : 'fellIn', x - G.p.x, d, 14); if (d < 14) A.splash(!out); }, tide: phase => { caption({ rise: 'tideRise', full: 'tideFull', drain: 'tideDrain' }[phase], 0, 0, 1); A.tide(phase); },
  cart: ({ x, y, end }) => { const near = Math.max(.1, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 14); caption('cart', x - G.p.x, 0, 1); if (end) { A.thud(1.3 * near); view.shake = Math.max(view.shake, .5 * near * near); } else A.rattle(near, (x - G.p.x) / 6); },
  beam: v => { caption('beam', v.x - G.p.x, 0, 1); A.planks(Math.max(.2, nearness(v))); A.thud(1.2 * nearness(v)); view.shake = Math.max(view.shake, .5 * nearness(v)); }, brink: () => { A.scrape(.3); view.shake = Math.max(view.shake, .3); }, smear: () => A.splat(.5), sprayed: v => { const k = nearness(v); if (k > 0) { caption('sprayed', v.x - G.p.x, 0, 1); A.spit(k); A.splat(.4 * k); } }, washed: () => A.wash(),
  hiss: ({ x }) => { caption('air', x - G.p.x, 0, 1); A.fizz(); },
  blast: ({ x, y }) => { const near = Math.max(.25, 1 - Math.hypot(x - G.p.x, y - G.p.y) / 16); caption('blast', x - G.p.x, 0, 1); A.blast(near); view.shake = Math.max(view.shake, near); },
  sondeEcho: v => { const d = Math.hypot(v.x - G.p.x, v.y - G.p.y), range = v.r + T.rustleHear; caption('sondeEcho', v.x - G.p.x, d, range); if (d < range) A.repeats((1 - d / range) * Math.min(1, .3 + v.loud), (v.x - G.p.x) / 6); }, blooms: v => { const k = near(v, 'blooms', A.swells); view.shake = Math.max(view.shake, .4 * k); }, sap: v => near(v, 'sap', A.drips), wilts: v => near(v, 'wilts', A.wilts),
  eggShakes: v => near(v, 'eggShakes', k => A.eggRattles(k, v.secs)), hatches: v => { const k = near(v, 'hatches', A.shell); view.shake = Math.max(view.shake, .6 * k); }, orangeMist: v => { view.mists = [...(view.mists || []).filter(q => view.now - q.at < 4), { ...v, at: view.now }]; }, blinded: ({ c }) => { const k = nearness(c); if (k > 0) { caption('blinded', c.x - G.p.x, 0, 1); A.monsterVoice({ voice: 'wail', pitch: 130 }, c.x - G.p.x, 11 * (1 - k), 11, true); } },
  puff: v => A.puff(nearness(v)), budOpens: v => { A.creak(nearness(v)); caption('budOpens', v.x - G.p.x, 0, 1); }, budShuts: v => { A.thud(1.2 * nearness(v)); A.splat(.6 * nearness(v)); caption('budShuts', v.x - G.p.x, 0, 1); }, mossLit: () => A.glow(), flit: v => { A.flit(nearness(v), (v.x - G.p.x) / 6); caption('flit', v.x - G.p.x, 0, 1); },
  trick: v => { const k = Math.max(.35, nearness(v)); caption('trick', v.x - G.p.x, 0, 1); A.omen(k); }, caughtOut: v => near(v, 'caughtOut', A.clack, .6), stoneFalls: v => near(v, 'stoneFalls', A.thud),
  thornStirs: v => near(v, 'thornStirs', A.shimmer, .5), thornOpens: v => near(v, 'thornOpens', A.shimmer), beamTurns: v => near(v, 'beamTurns', A.turns), sealLit: v => near(v, 'sealLit', A.answers), chime: v => near(v, 'chime', k => A.chime(v.k, k)), knockLight: v => near(v, 'knockLight', A.knock), gemRings: v => near(v, 'gemRings', A.shimmer, .7),
  logRolls: v => near(v, 'logRolls', A.rolls), logStops: v => { const k = near(v, 'logStops', A.clack); view.shake = Math.max(view.shake, .4 * k); }, woodStops: v => { const k = near(v, 'woodStops', A.thud, 1.3); view.shake = Math.max(view.shake, .4 * k); }, pillar: v => { const k = v.wood ? near(v, 'trunk', A.trunk) : near(v, 'pillar', A.shatter); view.shake = Math.max(view.shake, k); }, clack: v => near(v, 'clack', A.clack), sheds: v => near(v, 'sheds', A.crunch, .4), crunch: v => near(v, 'crunch', A.crunch), echoRuns: v => { view.echoes = [...view.echoes.filter(q => view.now - q.at < T.echo.secs), { ...v, at: view.now }]; },
  gazeFinds: v => near(v, 'gazeFinds', A.snakes), linked: ({ c }) => { caption('linked', c.x - G.p.x, 0, 1); A.hum(Math.max(.45, nearness(c)), 1.06); }, hiveCalls: v => { caption('hiveCalls', v.x - G.p.x, 0, 1); A.hum(1, 1.5); }, hiveWhole: () => { caption('hiveWhole', 0, 0, 1); A.hum(1.6, .5); view.shake = Math.max(view.shake, .5); }, jolted: v => { near(v, 'jolted', k => A.hum(k, .4)); },
  knocked: () => { A.thud(1); view.shake = Math.max(view.shake, .6); chatSay(words('think.knocked')); },
  bump: () => { A.thud(.6); view.shake = Math.max(view.shake, .5); if (Math.random() < .5) chatSay(words('think.bumped')); },
  cough: () => { A.cough(); caption('cough', 0, 0, 1); view.shake = Math.max(view.shake, .25); }, creak: k => { A.creak(k); caption('creak', 0, 0, 1); }, lash: k => (k ? A.thud(.12 + k) : A.lash()),
  scatter: ({ c }) => A.whoosh(c.size), scorch: () => A.fizz(),
  arm: v => near(v, 'arm', k => A.tock(true, k)), spring: v => near(v, 'spring', k => { A.thud(.7 * k); A.scrape(.8 * k); }),
  needles: v => { const k = nearness(v); if (k > 0) { caption('needles', v.x - G.p.x, 0, 1); A.volley(k); } }, stick: v => A.stuck(nearness(v)),
  spit: v => A.spit(nearness(v)), splat: v => A.splat(nearness(v)), webbed: () => { A.splat(1); view.shake = Math.max(view.shake, .4); }, unwebbed: () => A.tear(),
  shove: hit => A.shoved(hit), throw: () => A.whoosh(), land: ({ def, wet }) => (wet ? A.footstep('water') : def.light ? A.flare() : A.landed()), hitCreature: () => A.thud(1),
  grab: def => { A.pickup(); lib.env[def.id] = 1; saveLib(); }, drop: () => A.thud(.25), drink: () => A.pickup(), heal: () => A.bandage(),
  squeeze: () => A.scrape(.12),
  scrape: def => { A.scrape(def.noise); lib.env[def.id] = 1; saveLib(); }, crush: () => A.thud(1), door: () => A.door(), locked: () => A.thud(.4), gate: () => A.door(), splash: to => A.splash(to === 'under'),
  pickup: it => { A.pickup(); if (it.id) { const more = takePage(data, lib, it.id); for (const id of [it.id, ...more]) party?.have?.add(id); if (more.length) chatSay(words('think.tucked')); saveLib(); } },
  dead: () => { if (G.custom && making.id) books.played(making.id, { won: false }); buzz([200, 80, 300]); if (!R.deathSecs) return setState('dead'); if (G.fell) A.fall(); else A.hurt(); setTimeout(() => { if (G.state === 'dead' && state === 'play') setState('dead'); }, R.deathSecs * 1000); },
  win: () => { if (G.custom) { if (making.id) books.played(making.id, { won: !G.run.debug, secs: G.run.time }); return setState('win'); } if (!party) store.del('save'); store.set('finished', true); setState('win'); playFilm('outro', { done: () => $(party ? 'btnPlay' : 'btnDeeper').focus({ preventScroll: true }) }); },
};
A.useManifest(data.audio);
const bestKey = () => (party ? 'bestCoop' : 'best'), bestDepth = (id = data.currentDifficulty.id) => store.get(bestKey(), {})[id] || 0;
const savedAt = () => { const s = store.get('save', null); return s ? savedLevel(data.levels, s) : 0; }; // the level you are in
const coopAt = () => Math.max(0, data.levels.findIndex(L => L.name === store.get('coopLevel', ''))), opened = () => openLevels(data, new Set([...Object.keys(lib.places), store.get('furthest', {}).name, store.get('save', {})?.name, store.get('coopLevel', '')])); // every level you may start from (story.js). `furthest`: saves from before 2.7
const hintsSeen = new Set(); let exitSeen = false; // told about the stairs yet?
let runTimes = {}; // this run's level times, by name
let party = null; // the game you are playing with someone else, if you are: see "playing together"
function show(type, v, who) { // who it happened to: yours, everyone's, or something you see your partner do
  const eye = sim.eyeOf(sim.viewer); if (eye !== sim.viewer && who === eye && ['say', 'chat'].includes(type)) return; // you are out and looking on: what is said to them is not for you
  if (who < 0 || [sim.viewer, eye].includes(who) || isWorld(type)) return sim.as(eye, () => { A.safely(() => on[type]?.(v)); R.event?.(type, v); });
  if (type === 'hurt') chatSay(words('think.partnerHurt'));
  if (['hurt', 'splash', 'step', 'shove', 'throw'].includes(type) && G.players[who].layer === G.layer) sim.as(who, () => R.event?.(type, v));
}
const sim = createSim(data, { emit: (type, v, who) => { party?.host?.event(type, v, who); show(type, v, who); }, owned: id => !!lib.pages[id] && (!party || !!party.have?.has(id)) }), G = sim.G;
const canvas = $('game'), flat = createRenderer(canvas, data, sim), R = !Q.has('flat') && await createIsoRenderer(canvas, data, sim, flat).catch(e => { console.warn('Flat view:', e); return null; }) || flat;
view.map = createMap(data, sim); view.squash = R.squash;
addEventListener('resize', R.resize); R.resize();

// ---- input: keys, mouse aim, touch stick ----
const keys = new Set(), toggled = {}; // toggled: sprinting or sneaking until pressed again, if the player chose that
let torchPressed = false, actPressed = false, actHeld = false, dropPressed = false, mouse = null, mouseAt = -99, stick = null, aimStick = null, touchAim = 0, touchAimAt = -99, state = 'title';
const BIND = loadKeys(store);
const down = a => BIND[a].some(k => keys.has(k));
function press(code, repeat) { // a key or a mouse button went down in play
  keys.add(code); if (repeat) return; const is = a => BIND[a].includes(code);
  if (is('torch')) torchPressed = true; if (is('act')) actPressed = true; if (is('drop')) dropPressed = true; if (is('pause') || code === 'Escape') pause();
  for (const [a, other] of [['sprint', 'sneak'], ['sneak', 'sprint']]) if (is(a)) { toggled[a] = !toggled[a]; toggled[other] = false; }
}
const pause = () => { if (window.DDGDMenu) window.DDGDMenu.open(); else setState('pause'); };
addEventListener('keydown', e => {
  if (settings.waiting || busy()) return; const typing = e.target.matches?.('input:not([type=checkbox], [type=range]), select');
  if (readouts.open && !e.repeat) { readouts.close(); if (e.key === 'Escape') return; }
  if (state === 'play') { if (Object.values(BIND).flat().includes(keyCode(e.code)) && !e.altKey && !e.metaKey) e.preventDefault(); if (e.code === 'Backquote' && view.opts.dev) return tools(); return press(keyCode(e.code), e.repeat); } // a key that plays the game does nothing else: no focus moving with Tab, no save dialog if you sneak with Ctrl
  if (e.key === 'Escape') { if (panelUp) closePanel(); else if (state === 'title') title.back(); else if (state === 'pause') setState('play'); return; }
  if (!typing && !e.ctrlKey && !e.altKey && !e.metaKey && arrows(e, state === 'title' && !panelUp ? $(title.page) : $('overlay'))) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(keyCode(e.code)));
addEventListener('beforeunload', e => { if (state === 'play' && keys.has('Control')) { letGo(); e.preventDefault(); } }); // no page may block Ctrl+W, so the browser asks before it closes the tab
canvas.addEventListener('contextmenu', e => e.preventDefault()); // Ctrl+click on a Mac
canvas.addEventListener('mousemove', e => { mouse = [e.offsetX * devicePixelRatio, e.offsetY * devicePixelRatio]; mouseAt = view.now; });
const freshStick = e => ({ id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play' || readouts.press(e)) return;
  if (e.pointerType === 'mouse') { press('Mouse' + e.button); return; }
  startStick(e);
});
function startStick(e) {
  // one half steers, the other aims the torch (Settings: which); further fingers are ignored
  if (view.opts.touchAim && (e.clientX > innerWidth / 2) !== view.opts.lefty) { if (aimStick) return; aimStick = freshStick(e); } else { if (stick) return; stick = freshStick(e); }
  canvas.setPointerCapture(e.pointerId);
}
const reads = { torch: () => G.battery / T.batteryMax, stamina: () => G.stamina / T.staminaMax, noise: () => G.noiseLevel, fear: () => G.fear, life: () => G.hp / T.healthMax, air: () => G.o2 / T.o2Max };
const readouts = createReadouts({ canvas, view, T, words, speak, value: name => reads[name](), waits: () => !party, live: () => state === 'play' && !busy() && !window.DDGDMenu?.isOpen, swiped: (e, from) => startStick(from) });
canvas.addEventListener('pointermove', e => {
  const s = [stick, aimStick].find(q => q?.id === e.pointerId); if (!s) return;
  const dx = e.clientX - s.ox, dy = e.clientY - s.oy, m = Math.hypot(dx, dy), S = T.stick, r = s === stick ? S.radius : S.aimRadius;
  s.x = m > S.dead ? dx / Math.max(m, r) : 0; s.y = m > S.dead ? dy / Math.max(m, r) : 0;
  if (s === stick) s.gait = gaitFor(S, s.gait, m, Math.min(e.clientX, e.clientY, innerWidth - e.clientX, innerHeight - e.clientY) < S.edge);
  if (s === aimStick && m > S.dead) { { const [x, y] = R.ground ? R.ground(dx, dy) : [dx, dy]; touchAim = Math.atan2(y, x); } touchAimAt = view.now; }
});
const endStick = e => { if (stick?.id === e.pointerId) stick = null; if (aimStick?.id === e.pointerId) aimStick = null; };
addEventListener('pointerup', e => { if (e.pointerType === 'mouse') keys.delete('Mouse' + e.button); }); canvas.addEventListener('mousedown', e => { if (e.button) e.preventDefault(); }); // the middle button must not start a scroll
canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
$('btnTorch').addEventListener('pointerdown', e => { e.preventDefault(); torchPressed = true; });
$('btnAct').addEventListener('pointerdown', e => { e.preventDefault(); actPressed = actHeld = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('btnAct').addEventListener(ev, () => { actHeld = false; });
$('btnDrop').addEventListener('pointerdown', e => { e.preventDefault(); dropPressed = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !party && !busy()) pause(); });
const letGo = () => { actHeld = actPressed = dropPressed = torchPressed = false; stick = aimStick = null; toggled.sprint = toggled.sneak = false; keys.clear(); };
addEventListener('blur', letGo);
function readInput() {
  let ix = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), iy = (down('down') ? 1 : 0) - (down('up') ? 1 : 0);
  if (R.turn) [ix, iy] = R.turn(ix, iy); // isometric: keys follow the tunnels
  if (stick) { const [x, y] = R.ground ? R.ground(stick.x, stick.y) : [stick.x, stick.y], k = Math.hypot(x, y) || 1; ix += x / k; iy += y / k; } // the thumb's distance sets the gait, not the speed within it
  const mouseLive = view.now - mouseAt < T.mouseAimTimeoutSecs && mouse, [mx, my] = !mouse ? [0, 0] : R.aimAt ? R.aimAt(...mouse) : [(mouse[0] - R.W / 2) / R.scale, (mouse[1] - R.H / 2) / R.scale]; // tiles from the player
  const touchLive = aimStick?.x || aimStick?.y || view.now - touchAimAt < T.touchAimHoldSecs;
  const input = { ix, iy, aim: touchLive ? touchAim : mouseLive ? Math.atan2(my, mx) : null, aimDist: mouseLive ? Math.hypot(mx, my) : undefined, sprint: (view.opts.toggleSprint ? toggled.sprint : down('sprint')) || stick?.gait === 'run', sneak: (view.opts.toggleSneak ? toggled.sneak : down('sneak')) || stick?.gait === 'sneak', torch: torchPressed, act: actPressed, hold: down('act') || actHeld, drop: dropPressed, thumbs: isTouch() };
  torchPressed = actPressed = dropPressed = false;
  return input;
}

// ---- screens ----
const cavern = await createCavern({ before: canvas, T: T.title, folder: art.folder }).catch(e => { console.warn('No cavern:', e); return null; }); document.body.classList.toggle('nocave', !cavern);
function setState(s) {
  state = s; document.body.classList.toggle('playing', s === 'play'); document.body.classList.toggle('title', s === 'title'); showPanel(null);
  $('title').hidden = s !== 'title'; cavern?.show(s === 'title'); $('overlay').hidden = s === 'play' || s === 'title';
  if (s === 'play') { document.activeElement?.blur(); return; }
  if (s === 'title') { cameTo = null; climb.stop(); const saved = store.get('save', null); if (saved) difficulty = data.difficulty.find(d => d.id === saved.difficulty) || difficulty; renderDifficulty(); A.stopMusic(); title.home(); return; }
  climb.stop(); if (s !== 'win') film.stop(); $('overlay').classList.toggle('won', s === 'win'); $('scores').hidden = s !== 'win' || G.custom; if (s === 'win' && !G.custom) renderScores(); $('btnDeeper').hidden = s !== 'win' || !!party || G.custom;
  const deep = s === 'dead' && G.endless, says = k => words(`screens.${deep ? 'deep' : s === 'win' && G.custom ? 'made' : s}.${k}`, { n: G.level + 1, name: G.L?.title });
  $('ovTitle').textContent = says('head'); $('ovSub').textContent = s === 'dead' ? (party && G.fallen !== sim.viewer ? words('coop.partnerDied', { name: partnerName(), cause: tame(G.deathNote) }) : tame(G.deathNote)) : says('sub');
  const over = s === 'win' || s === 'dead'; $('btnTitle').hidden = !over; $('stats').hidden = !over; $('btnShare').hidden = G.custom || s !== 'win' && !deep; $('btnTitle').textContent = words(making.editor && G.custom ? 'custom.toEditor' : 'menu.toTitle'); $('btnShare').textContent = words('share.button'); if (over) renderStats();
  $('btnPlay').textContent = says('button'); if (!isTouch()) $('btnPlay').focus();
}
// ---- difficulty (data/difficulty.json) ----
let difficulty = data.difficulty.find(d => d.id === store.get('difficulty', null)) || data.difficulty.find(d => d.default);
function pickDifficulty(d) { difficulty = d; store.set('difficulty', d.id); renderDifficulty(); title.levels(); }
function mapPicture(c, d) { // the map you get, in miniature
  const at = ([x, y]) => [44 + (x - y) * 9, 6 + (x + y) * 5], line = (pts, dash) => { c.setLineDash(dash ? [2, 6] : []); c.beginPath(); pts.forEach(p => c.lineTo(...at(p))); c.stroke(); }, room = [[0, 1], [3, 1], [3, 0], [5, 0], [5, 3], [3, 3], [3, 5], [1, 5], [1, 3], [0, 3], [0, 1]];
  c.lineCap = c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = '#2a1a0e'; if (d.map === 'none') { c.globalAlpha = .28; line(room, true); return; }
  if (d.map === 'explored') { line(room.slice(5)); c.globalAlpha = .3; line(room.slice(0, 6), true); return; } line(room);
  if (d.mapEntities) { let [x, y] = at([4, 1.5]); c.strokeStyle = '#a32a14'; c.beginPath(); c.moveTo(x - 5, y - 5); c.lineTo(x + 5, y + 5); c.moveTo(x + 5, y - 5); c.lineTo(x - 5, y + 5); c.stroke(); [x, y] = at([1.6, 3]); c.strokeStyle = '#2a1a0e'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke(); }
}
function renderDifficulty() {
  $('diffButtons').replaceChildren(...data.difficulty.map(d => { const b = document.createElement('button'); b.className = d === difficulty ? 'on' : ''; const pic = document.createElement('canvas'); pic.width = 96; pic.height = 60; mapPicture(pic.getContext('2d'), d); b.append(pic, d.name); b.setAttribute('aria-pressed', d === difficulty); b.addEventListener('click', () => { pickDifficulty(d); A.ui(); $('diffButtons').children[data.difficulty.indexOf(d)].focus(); }); return b; }));
  $('diffBlurb').replaceChildren(...[['mapIs', difficulty.mapAbout], ['playIs', difficulty.playAbout]].flatMap(([k, about]) => [cell('b', words('menu.' + k)), ...about.split(/(?<=\.) /).map(q => cell('span', q))])); // one sentence to a line, so none is broken
}
// ---- results ----
const cell = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function renderScores() { // every level's time, like a table of high scores
  const best = store.get(party ? 'timesCoop' : 'times', {})[data.currentDifficulty.id] || {}, list = document.createElement('ol'), sum = document.createElement('p'); sum.className = 'sum'; sum.append(cell('span', words('scores.total')), cell('span', clock(G.run.time)));
  data.levels.forEach((L, i) => { const q = runTimes[L.name]; if (!q) return; const li = document.createElement('li'), name = document.createElement('span'); name.append(L.title); if (q.best || best[L.name] < q.secs - .01) name.append(cell('small', q.best ? words('scores.record') : words('scores.best', { time: clock(best[L.name]) }))); if (q.best) li.className = 'record'; li.append(cell('span', L.no), name, cell('b', clock(q.secs))); list.append(li); });
  $('scores').replaceChildren(cell('h2', words('scores.head')), list, sum);
}
function renderTimes(list) { // the same in the Library: your best, by difficulty
  list.append(cell('small', words('scores.about'))); const open = opened(); let any = false;
  for (const [key, title] of [['times', 'one'], ['timesCoop', 'two']]) {
    const all = store.get(key, {}), cols = data.difficulty.filter(d => all[d.id]); if (!cols.length) continue; any = true;
    const table = cell('table', '', 'times'), head = document.createElement('tr'); head.append(cell('th', words('scores.level')), ...cols.map(d => cell('th', d.name))); table.append(cell('caption', words('scores.' + title)), head);
    data.levels.forEach((L, i) => { const got = cols.map(d => all[d.id][L.name]); if (!open.has(i) && !got.some(Boolean)) return; const tr = document.createElement('tr'); tr.append(cell('td', `${L.no} ${L.title}`), ...got.map(v => cell('td', v ? clock(v) : '–'))); table.append(tr); }); list.append(table);
  }
  if (!any) list.append(cell('p', words('scores.none')));
}
// ---- the intro and the outro (cinema.js), and the grid in Settings that plays them again ----
const film = createCinema({ C: data.cinematics, words, tame, sound: A, options: () => ({ calm: view.opts.calm, shake: view.opts.shake, size: view.opts.hud }) });
const climb = createClimb({ T, sound: A, options: () => ({ calm: view.opts.calm }) }), busy = () => film.on || climb.on; // the stairs to the next level (climb.js). Busy: the level waits
let cameTo = null; // the level the stairs last led to: trying it again has none
function stairs(L) {
  if (cameTo === L || state !== 'play') return; const first = cameTo === null; cameTo = L; if (party?.back) return; // you dropped out and rejoined: straight to where you were
  if (noStairs || first && !G.level && !G.endless) return; letGo(); // the first level begins with a fall, not with stairs
  const p = party; if (p?.host && p.ready) { p.watching = true; p.waited = 0; }
  climb.play({ bodies: party ? [lookOf(0), lookOf(1)].map(bodyOf) : [bodyOf(title.look)], ready: R.ready || (() => true), done: () => { letGo(); if (p && p === party && p.guest) p.link.send({ watched: 1 }); } });
}
let noStairs = false; // for tests
const lookOf = i => (party ? view.looks?.[i] : title.look) || title.look, bodyOf = q => (q?.body === 'f' ? 'f' : 'm'); // the character editor's choice
function playFilm(name, { button = 'skip', done } = {}) { // you are always "you", on both screens
  const me = lookOf(sim.viewer), other = party ? lookOf(1 - sim.viewer) : null, you = bodyOf(me); letGo();
  return film.play(name, { players: party ? 2 : 1, bodies: { you, partner: other ? bodyOf(other) : you }, names: party ? { you: me.name, partner: other.name } : { you: me.name }, button, done: () => { letGo(); done?.(); } });
}
function playIntro(then) { // `then` starts the game: the level is loaded and waits behind the comic
  then(); store.set('introSeen', true); playFilm('intro', { button: 'start', done: () => { if (party?.guest) party.link.send({ watched: 1 }); } });
}
function renderReplay() { // hidden until there is something to play again
  const done = store.get('finished', false) || store.get('unlocked', false); $('set-extras').hidden = !(done || store.get('introSeen', false) || store.get('save', null));
  $('replay').replaceChildren(...[['intro', 'intro-1', true, () => playFilm('intro')], ['outro', 'outro-4', done, () => playFilm('outro')], ['view', 'intro-7', true, () => { backTo = 'set-extras'; showPanel('credits'); }]].map(([id, pic, open, click]) => {
    const b = document.createElement('button'), i = document.createElement(open ? 'img' : 'i'); b.type = 'button'; b.disabled = !open; if (open) { i.alt = ''; i.src = `assets/cinema/${pic}.webp`; } b.append(i, words('credits.' + (open ? id : 'locked'))); b.addEventListener('click', () => { A.init(); A.ui(); click(); }); return b;
  }));
}
let backTo = null;
function renderCredits() { // data/credits.json
  $('creditList').replaceChildren(...data.credits.map(q => { const s = document.createElement('section'); s.append(cell('h2', q.head), ...q.lines.map(l => { const p = document.createElement('p'), { text, url } = l; if (!url) p.textContent = text; else { const a = cell('a', text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); } return p; })); return s; }));
}
const entries = data.diary.filter(d => !d.slip), pagesGot = () => entries.filter(d => lib.pages[d.id]).length;
function renderStats() {
  const r = G.run, rows = [['time', clock(r.time)], G.endless ? ['bestDepth', bestDepth()] : G.custom ? null : ['pages', `${pagesGot()}/${entries.length}`], G.endless ? ['depth', G.level + 1] : ['deaths', r.deaths], ['hits', r.hits], ['used', r.used], ['torch', Math.round(G.battery) + '%']].filter(Boolean);
  $('stats').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), n = document.createElement('dd'); t.textContent = words('stats.' + k, { difficulty: data.currentDifficulty.name }); n.textContent = v; d.append(t, n); return d; }));
}
$('btnShare').addEventListener('click', async () => {
  const r = G.run, url = location.origin + location.pathname;
  const text = words(G.endless ? 'share.deep' : 'share.win', { n: G.level + 1, time: clock(r.time), difficulty: data.currentDifficulty.name, pages: pagesGot(), of: entries.length, deaths: r.deaths, hits: r.hits });
  try {
    if (navigator.share) return await navigator.share({ title: words('share.title'), text, url });
    await navigator.clipboard.writeText(`${text} ${url}`); $('btnShare').textContent = words('share.copied');
  } catch (e) { if (e?.name !== 'AbortError') $('btnShare').textContent = words('share.failed'); }
});
// ---- settings (settings.js), the library and how to play: panels that open over the title, or over the game ----
const settings = createSettings({ data, words, store, view, A, BIND, G, sim, on: {
  option(k) { dress(); setTame(); if (k === 'detail') R.resize(); }, playing: () => state === 'pause' && !party, unlocked: () => title.main(), prepare: renderReplay,
  language(id) { store.set('lang', id); location.assign(location.pathname); }, wipe() { for (const k of ['save', 'furthest', 'finished', 'unlocked', 'coopLevel', 'best', 'bestCoop', 'times', 'timesCoop', 'introSeen', 'library']) store.del(k); location.assign(location.pathname); },
  finish() { for (let y = 0; y < G.L.map.length; y++) { const x = G.L.map[y].indexOf('E'); if (x >= 0) { G.p.x = x + .5; G.p.y = y + .5; } } setState('play'); }, // on to the way out
} }), keyName = settings.keyName;
const OPTIONS = [['audio', 'settings', 'audio'], ['controls', 'settings', 'controls'], ['settings', 'settings', 'settings'], ['library', 'library']]; // [name in text.json `menu`, panel, part of it]: on the title's Options page and on the pause menu
function renderOptions() { $('optionList').replaceChildren(...OPTIONS.map(([label, name, at]) => { const b = cell('button', words('menu.' + label)); b.addEventListener('click', () => { A.ui(); showPanel(name, at); fromOptions = b.textContent; }); return b; })); }
let fromOptions = null;
const PANELS = { options: renderOptions, settings: at => settings.show(at), credits: renderCredits, library: at => library.open(at) }; let panelUp = null, openedBy = null;
function showPanel(name, at) {
  if (!name && !panelUp) return; panelUp = name; for (const id in PANELS) $(id).hidden = id !== name; $('overlay').classList.toggle('panel', !!name); $('overlay').scrollTop = 0;
  if (state === 'title') { $('overlay').hidden = !name; title.away(!!name); cavern?.depth(title.deep + (name ? 1 : 0)); }
  if (name) { A.init(); PANELS[name](at); if (!isTouch()) ($(name).querySelector('[role=tab][aria-selected=true]') || $(name).querySelector('.tabs button, .ink:last-child'))?.focus({ preventScroll: true }); }
}
function closePanel() { A.ui(); if (panelUp === 'settings' && settings.back()) return; const was = fromOptions; fromOptions = null; if (was) { showPanel('options'); [...$('optionList').children].find(b => b.textContent === was)?.focus(); return; } showPanel(null); if (state === 'title') openedBy?.focus(); else if (state === 'pause') { setState('play'); if (window.DDGDMenu) window.DDGDMenu.open(); } } // back to where it was opened from
const tools = () => { setState('pause'); showPanel('settings', 'set-dev'); };
for (const b of document.querySelectorAll('[data-panel]')) b.addEventListener('click', () => { openedBy = b; showPanel(b.dataset.panel, b.dataset.at); });
$('btnCreditsBack').addEventListener('click', () => { if (!backTo) return closePanel(); A.ui(); showPanel('settings', backTo); backTo = null; });
for (const btn of ['btnBack', 'btnLibBack', 'btnOptionsBack']) $(btn).addEventListener('click', closePanel);
const isTouch = () => matchMedia('(pointer: coarse)').matches;
function renderHelp(list) { // the Library's How to play. data/help.json; {act} becomes the key it is bound to
  for (const h of data.help) {
    const line = document.createElement('small'); (isTouch() && h.touch || h.text).split(/(\{\w+\})/).forEach(part => { const m = part.match(/^\{(\w+)\}$/); if (!m) return line.append(part); const k = document.createElement('kbd'); k.textContent = keyLabel(m[1]); line.append(k); });
    library.entry({ title: h.title, line, text: h.more, picture: c => R.helpIcon(c, h.icon, 128) });
  }
}
const levelNow = () => { if (state !== 'pause') return null; const { L } = G, all = new Set([...L.map, ...(L.under || [])].join('')); for (const q of [...(L.timed || []), ...(L.strays || [])]) all.add(q.id); for (const c of G.creatures) all.add(c.def.id); return all; }; // what is in the level you paused in
const cleared = () => new Set([...Object.keys(lib.done || {}), ...['times', 'timesCoop'].flatMap(k => Object.values(store.get(k, {})).flatMap(Object.keys))]); // levels you have got out of. The times stand in for saves from before this was kept
const library = createLibrary({ tabs: $('libTabs'), list: $('libList'), here: $('libHere'), levelNow, data, lib, cleared, art: R, say: tame, more: [{ id: 'times', name: 'scores.tab', icon: 'clock', draw: renderTimes }, { id: 'help', name: 'menu.help', icon: 'help', draw: renderHelp }], reached: opened });

// ---- the title screen (menu.js, title.js) and starting a game ----
const reached = coop => { // what the title screen offers. ?level=N opens every level up to N
  const all = store.get('finished', false) || store.get('unlocked', false), save = !coop && store.get('save', null), test = Math.min(data.levels.length - 1, +Q.get('level') || 0), open = all ? new Set(data.levels.keys()) : opened(), at = test || (coop ? coopAt() : savedAt()); for (let i = 0; i <= test; i++) open.add(i);
  return { beaten: all, open, at, save: !!save && !test && (save.difficulty || 'normal') === difficulty.id, best: bestDepth(difficulty.id), coop: !!relay, times: Object.fromEntries(Object.entries(store.get('times', {})[difficulty.id] || {}).filter(([, t]) => typeof t === 'number').map(([k, t]) => [k, clock(t)])) };
};
const making = { on: enabled(location.search), id: null, editor: Q.get('from') === 'editor' }, books = shelf(); // levels players make: only with ?editor_enabled=true for now
const title = createTitle({ data, words, art, folder: art.folder, on: {
  making: making.on, custom() { renderCustom(); }, sound() { A.init(); A.ui(); }, depth(n) { cavern?.depth(n); if (state === 'title') A.whoosh(); }, look(q) { if (q) { store.set('character', q); if (!party) R.wear?.([q]); } return store.get('character', {}); }, progress: reached,
  story(level) { const P = reached(); curtain(() => startStory(level, P.save && level === P.at ? store.get('save', null) : null)); }, endless() { curtain(startEndless); },
  coop() { renderCoop(); }, leaveCoop() { endParty(null); }, coopStart(level, endless) { curtain(() => { if (party?.ready) hostStart(level, endless ? newSeed() : null, making.on && books.get($('coopCustom').value)?.level); }); },
} });
const newSeed = () => Math.floor(Math.random() * 1e6); let curtainUp = true;
function curtain(f) { // to black, on down the tunnel, and into the game
  if (!curtainUp) return; curtainUp = false; cavern?.depth(3.2); $('fade').classList.add('on'); setTimeout(() => { curtainUp = true; f(); $('fade').classList.remove('on'); }, view.opts.calm ? 60 : 480);
}
function alone() { sim.setPlayers(1); view.looks = [title.look]; R.wear?.(view.looks); view.partnerName = ''; view.map.forget(); applyDifficulty(data, difficulty.id); setState('play'); } // a new run for one player
function startStory(level = 0, saved = null, quick = false) { // saved: go on with this run. quick: no intro, for tests
  if (!saved && !level && !quick) return playIntro(() => startStory(0, null, true));
  alone(); sim.setSource(null); if (saved) { sim.restore(saved); runTimes = saved.times || {}; } else if (level > 0) sim.restore({ level, name: data.levels[level].name, run: { from: level } }); else sim.load(0); // `from`: this run did not begin at the beginning
}
// Endless: generated levels, deeper each time. One life. Every level is checked to be solvable before you enter it.
function startEndless() { const seed = newSeed(); alone(); sim.setSource(n => generateLevel(data, { depth: n + 1, seed })); sim.load(0); }
// ---- custom levels (custom.js, editor.html): a list of their own, apart from the story and Endless ----
function startCustom(id) { const row = books.get(id); if (!row) return; making.id = id; const L = playable(data, cleanLevel(data, row.level)); alone(); sim.setSource(() => L, true); sim.load(0); }
function renderCustom(note = '') {
  const list = books.all(), edit = id => location.assign(`editor.html?editor_enabled=true${id ? '&id=' + id : ''}`), act = (label, click) => { const b = cell('button', words(label), 'ink'); b.type = 'button'; b.addEventListener('click', click); return b; };
  $('customNote').textContent = note || (list.length ? '' : words('custom.none')); $('btnEditor').onclick = () => edit();
  $('customList').replaceChildren(...list.map(q => {
    const li = cell('li', ''), pic = document.createElement('canvas'), says = cell('div', ''), row = cell('div', '', 'does'), done = isBeaten(q); pic.width = 344; pic.height = 215; let L; try { L = playable(data, cleanLevel(data, q.level)); } catch { return cell('li', words('editor.badLevel')); } title.card(pic, L);
    says.append(cell('b', L.title), cell('small', words(done ? 'custom.beaten' : 'custom.unbeaten')), cell('small', words('custom.stats', { plays: q.plays || 0, wins: q.wins || 0, best: q.best ? clock(q.best) : '–' })));
    const gone = act('custom.remove', () => { if (gone.dataset.sure) { books.drop(q.id); renderCustom(); } else { gone.dataset.sure = 1; gone.textContent = words('custom.sure'); } }); row.append(act('custom.play', () => { A.init(); A.ui(); curtain(() => startCustom(q.id)); }), act(q.own ? 'custom.edit' : 'custom.copy', () => { if (q.own) return edit(q.id); const id = newId(); books.put({ id, level: q.level, own: true }); edit(id); }), gone); says.append(row); li.append(pic, says); return li;
  }));
}
$('customForm').addEventListener('submit', async e => { e.preventDefault(); try { const level = await fromCode(data, $('customCode').value); if (books.all().some(q => printOf(q.level) === printOf(level))) return renderCustom(words('custom.have')); books.put({ id: newId(), level, own: false }); $('customCode').value = ''; renderCustom(words('custom.added', { name: level.name })); } catch (err) { renderCustom(words('editor.' + (err.message === 'badLevel' ? 'badLevel' : 'badCode'))); } });
$('btnTitle').addEventListener('click', () => { A.ui(); if (G.custom && making.editor) return location.assign(`editor.html?editor_enabled=true&id=${making.id}`); if (party) return location.assign(location.pathname); setState('title'); });
$('btnPlay').addEventListener('click', () => {
  A.init(); A.ui(); if (state === 'pause') return setState('play'); if (party) return again(); if (state === 'dead' && G.endless) return startEndless();
  if (state === 'dead') { setState('play'); sim.load(G.level, true); } else if (G.custom) startCustom(making.id); else startStory(0);
}); $('btnDeeper').addEventListener('click', () => { A.ui(); curtain(startEndless); });

// ---- playing together (coop.js: what is sent, link.js: how, data/coop.json: on or off, and the relay's address) ----
const dev = ['localhost', '127.0.0.1'].includes(location.hostname) && Q.get('relay'), relay = data.coop.enabled && (dev || data.coop.relay); // ?relay=ws://localhost:8787 to try it at home
const status = id => { $('coopStatus').textContent = id ? words('coop.' + id, { name: partnerName() }) : ''; };
const partnerName = () => (party?.look?.name || words('tags.partner'));
function renderCoop() {
  if (making.on) { const s = $('coopCustom'), was = s.value; s.replaceChildren(new Option(words('custom.storyInstead'), ''), ...books.all().map(q => new Option(q.level.name, q.id))); s.value = was; $('coopCustomRow').hidden = party?.link.role !== 'host' || !books.all().length; }
  $('coopCode').placeholder = words('coop.codeLike');
  const room = party?.link.role === 'host'; $('coopDoor').hidden = !!party; $('coopAbout').hidden = !!party; $('coopRoom').hidden = !room || party.ready; $('coopWhere').hidden = !room; $('btnCoopStart').hidden = !room; $('btnCoopStart').disabled = !party?.ready; if (room) $('coopShown').textContent = party.link.code;
}
function openRoom(role, code) {
  A.init(); A.ui(); party?.link.close(); const me = party = { ready: false, running: false, wait: 0, quiet: 0, over: 0, count: 0, heard: 0 }, mine = f => v => { if (party === me) f(v); };
  me.link = connect({ relay, code, role, retrySecs: data.coop.retrySecs, retries: data.coop.retries, on: { peer: mine(onPeer), message: mine(onMessage), failed: mine(endParty) } }); status(role === 'host' ? 'waiting' : 'connecting'); renderCoop();
}
function onPeer(here) {
  if (here && party.link.role === 'guest') party.link.send({ hello: fingerprint(data), look: title.look, have: Object.keys(lib.pages) });
  if (!here) party.ready = party.watching = false; if (!party.running) { if (!here) status('waiting'); renderCoop(); }
}
function onMessage(m) {
  const { link, host, guest } = party; party.heard = 0;
  if (link.role === 'host') {
    if (m.hello) { if (m.hello !== fingerprint(data)) { link.send({ no: 'version' }); return status('version'); } party.look = cleanLook(data, m.look); party.have = new Set(Array.isArray(m.have) ? m.have.map(String) : []); party.ready = true; status('ready'); renderCoop(); link.send({ in: 1, look: title.look }); if (host) { host.fresh(); wearLooks(); link.send({ start: { back: true, level: G.level, difficulty: data.currentDifficulty.id, seed: party.seed, custom: party.custom } }); } } // they may be coming back to a game that is running
    else if (m.press && host) host.receive(m.press); else if (m.again && host) again(); else if (m.watched) party.watching = false;
  } else if (m.no) status('version'); else if (m.in) { party.look = cleanLook(data, m.look); status('joined'); }
  else if (m.start) { party.back = !!m.start.back; const go = () => begin(+m.start.level || 0, String(m.start.difficulty), Number.isFinite(m.start.seed) ? m.start.seed : null, m.start.custom); m.start.intro ? playIntro(go) : go(); }
  else if (m.world && guest) { party.quiet = 0; party.watching = !!m.film; party.count = +m.hold || 0; guest.receive(m.world); party.back = false; if (G.state === 'play') { party.over = 0; if (state === 'dead' || state === 'win') { film.stop(); setState('play'); } } }
}
const wearLooks = () => { view.looks = party.link.role === 'host' ? [title.look, party.look] : [party.look, title.look]; view.partnerName = partnerName(); R.wear?.(view.looks); };
function hostStart(level, seed, custom) { const intro = seed === null && !level && !custom, go = () => begin(level, difficulty.id, seed, custom); party.link.send({ start: { level, difficulty: difficulty.id, seed, intro, custom } }); if (intro) { party.watching = true; party.waited = -1e9; playIntro(go); } else go(); }
function begin(level, id, seed, custom) { // both computers, each with its own seat. seed: Endless, and both dig the same tunnels from it
  const host = party.link.role === 'host'; party.seed = seed; party.custom = custom || null; making.id = null; const L = custom && playable(data, cleanLevel(data, custom)); wearLooks(); applyDifficulty(data, id, data.coop.tunables); sim.setSource(L ? () => L : seed === null ? null : n => generateLevel(data, { depth: n + 1, seed }), !!L); sim.setPlayers(2, host ? 0 : 1); view.map.forget(); setState('play'); party.host = party.guest = null; sim.load(L ? 0 : seed === null ? Math.min(data.levels.length - 1, Math.max(0, level)) : Math.max(0, level));
  if (host) party.host = createHost(sim, data); else party.guest = createGuest(sim, data, show); party.running = true; party.quiet = party.count = party.heard = 0;
}
function again() { // either of you can ask; the host's computer does it
  if (party.guest) return party.link.send({ again: 1 }); if (G.endless) return hostStart(0, newSeed()); const won = G.state === 'win'; setState('play'); sim.load(won ? 0 : G.level, !won);
}
function endParty(why) {
  const ran = party?.running; party?.link.close(); party = null; showHold(''); view.partnerHp = 0; if (ran) { applyDifficulty(data, difficulty.id); sim.setPlayers(1); sim.setSource(null); sim.load(0); setState('title'); title.openCoop(); } status(why); renderCoop();
}
function stepParty(dt) {
  const { link, host, guest } = party, C = data.coop, live = state === 'play' || state === 'pause', held = busy() || party.watching; view.now += dt;
  if (host && party.watching && !film.on && (party.waited += dt) > T.stairs.mostSecs + 4) party.watching = false; // your menu does not stop the other player
  party.heard = held || G.state !== 'play' ? 0 : party.heard + dt; const gone = host ? !party.ready || party.heard > C.stalledSecs : party.quiet > C.stalledSecs; // no word from them: the game stands still for both
  if (host) party.count = gone && G.state === 'play' ? C.resumeSecs : Math.max(0, party.count - dt); // and once they are back it counts down before anything moves
  const still = gone || party.count > 0, input = state === 'play' && !held && !still && !window.DDGDMenu?.isOpen ? readInput() : {};
  if (host) {
    if (!still && !held) sim.step(dt, [input, host.take(dt)]); // nobody plays until both have seen the intro
    if (party.ready && (party.wait -= dt) <= 0 && link.clear) { party.wait = Math.max(0, party.wait + 1 / C.snapshotHz); link.send({ world: host.snapshot(), film: busy() ? 1 : 0, hold: Math.ceil(party.count) }); }
  } else {
    party.quiet += dt; if (!still) { guest.smooth(dt); sim.guess(dt, input); } const press = guest.press(input, dt); if (press) link.send({ press });
    if (G.state !== 'play' && state === 'play' && (party.over += dt) > (R.deathSecs || 0) + 2) setState(G.state); // the news of it was lost on the way
  }
  const out = sim.eyeOf(sim.viewer) !== sim.viewer; view.partnerHp = out || G.state !== 'play' ? 0 : G.players[1 - sim.viewer].hp; showHold(!live || busy() ? '' : gone ? 'away' : party.count > 0 ? 'back' : out && G.state === 'play' ? 'watching' : '');
  if (state === 'play' && !busy() && party.watching) say(words('cinema.watching'), .5);
  if (live && !busy()) present(still ? 0 : dt);
}
function showHold(id) { // the line at the foot of the screen: they are gone, they are back, or you are out and looking on
  view.lift = !id ? 0 : id === 'away' ? 110 : 62; document.body.classList.toggle('onhold', !!id); const box = $('coopHold'), n = id === 'back' ? Math.ceil(party.count) : '', key = id + n; if (box.dataset.at === key) return; box.dataset.at = key; box.hidden = !id; if (!id) return;
  $('coopHoldText').textContent = words('coop.' + id, { name: partnerName() }); $('coopHoldN').textContent = n; $('coopHoldCode').textContent = id === 'away' ? words('coop.codeIs', { code: party.link.code }) : ''; $('btnCoopLeave').hidden = id !== 'away';
}
$('btnCoopLeave').addEventListener('click', () => { A.ui(); endParty(null); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && party?.host && G.state === 'play') party.count = data.coop.resumeSecs; }); // your own screen was away: that stopped the game too
$('btnMake').addEventListener('click', () => openRoom('host', newCode()));
$('coopForm').addEventListener('submit', e => { e.preventDefault(); const code = cleanCode($('coopCode').value); if (code.length < 5) return status('short'); openRoom('guest', code); });
$('btnInvite').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${party.link.code}`, b = $('btnInvite');
  try { if (navigator.share) await navigator.share({ title: words('share.title'), url }); else { await navigator.clipboard.writeText(url); b.textContent = words('share.copied'); } } catch (e) { if (e?.name !== 'AbortError') b.textContent = words('share.failed'); }
});

// ---- presentation that follows the simulation: heartbeat, breath, library sightings ----
let mutterT = .6, ecgT = 0, beatT = 0, panic = 0, breathPeriod = 4, lastSight = -99;
const fillKeys = t => t.replace(/\{(\w+)\}/g, (_, a) => `‹${keyLabel(a)}›`); // hud.js draws ‹E› as a key
function showHints(dt) { // levels.json `hints`: a line of advice when you first come near a spot, on a difficulty with `tips`
  if (view.hintT > 0) view.hintT -= dt;
  if (!view.opts.hints || !data.currentDifficulty.tips || G.layer !== 'surf') { if (!view.opts.hints) view.hintT = 0; return; }
  for (const h of G.L.hints || []) if (!hintsSeen.has(h) && Math.hypot(h.x - G.p.x, h.y - G.p.y) < h.r) {
    hintsSeen.add(h); view.hint = fillKeys(tame(isTouch() && h.touch || h.text)); view.hintT = T.hintSecs; return;
  }
}
// how open it is here: the mean distance to rock in eight directions
let roomT = 0;
function openness() {
  const E = T.echoRoom; let sum = 0;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; let d = .5; while (d < E.reach && !sim.solid(G.p.x + Math.cos(a) * d, G.p.y + Math.sin(a) * d)) d += .5; sum += d; }
  return (sum / 8 - E.tightTiles) / (E.openTiles - E.tightTiles);
}
// a walker you can hear (audio.json `cast`.step): one footfall every stride, harder and quicker in a charge, none while it stands
const strides = new WeakMap();
function footfalls() {
  for (const c of G.creatures) {
    const w = data.audio.cast[c.def.id]; if (!w?.step) continue;
    const at = strides.get(c) || { x: c.x, y: c.y, gone: 0 }, moved = Math.hypot(c.x - at.x, c.y - at.y); strides.set(c, at); at.x = c.x; at.y = c.y;
    if (moved > 1 || (at.gone += moved) < w.stride) continue; at.gone = 0;
    const charging = c.rush && !(c.rush.wind > 0); A.footfall(charging ? w.charge : w.step, c.x - G.p.x, Math.hypot(c.x - G.p.x, c.y - G.p.y), charging ? w.range * 1.4 : w.range);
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
  footfalls(); if ((roomT -= dt) < 0) { roomT = T.echoRoom.everySecs; A.room(openness(), T.echoRoom); }
  // library sightings
  const p = G.p; let dirty = false;
  for (const c of G.creatures) if (!lib.seen[c.def.id] && (c.lit || Math.hypot(c.x - p.x, c.y - p.y) < T.eyeRange && sim.hasLOS(p.x, p.y, c.x, c.y))) {
    lib.seen[c.def.id] = 1; dirty = true;
    if (view.now - lastSight > 4) { chatSay(partsOf(data, lib, c.def.id).got ? fill(c.def.text.seen, c.def) : words('think.unknown')); lastSight = view.now; }
  }
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const ch = sim.tile(p.x + ox, p.y + oy); if ((floors[ch] || hazards[ch] || gates[ch]) && !lib.env[ch]) { lib.env[ch] = 1; dirty = true; } }
  for (const [ch, h] of Object.entries(hazards)) if (h.kind === 'rot' && !lib.env[ch]) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (sim.rotAt(p.x + ox, p.y + oy)) { lib.env[ch] = 1; dirty = true; }
  for (const [ch, h] of [...Object.entries(hazards), ...Object.entries(floors)]) if (['moss', 'creeper'].includes(h.plant) && !lib.env[ch]) for (const q of (h.plant === 'moss' ? G.moss : G.vines).cells.values()) if (Math.abs(q.x + .5 - p.x) < 1.6 && Math.abs(q.y + .5 - p.y) < 1.6) { lib.env[ch] = 1; dirty = true; break; } // these two lie over the map, so no tile of it says so
  if (!lib.env.torch && G.layer === 'surf' && (G.L.lights || []).some(L => Math.hypot(L.x - p.x, L.y - p.y) < 4)) { lib.env.torch = 1; dirty = true; }
  if (!exitSeen && G.layer === 'surf') for (let y = 0; y < G.map.length && !exitSeen; y++) for (let x = 0; x < G.map[y].length; x++) if (G.map[y][x] === 'E' && Math.hypot(x + .5 - p.x, y + .5 - p.y) < T.exitSeenTiles && sim.hasLOS(p.x, p.y, x + .5, y + .5)) { exitSeen = true; say(props.exit.seen, 4); if (!lib.env.exit) { lib.env.exit = 1; dirty = true; } break; }
  if (dirty) saveLib(); view.map.look(dt);
}

const keyLabel = a => (isTouch() && data.text.hand[a] ? words('hand.' + a) : BIND[a]?.[0] ? keyName(BIND[a][0]) : '?');
let btnSig = '';
const face = (id, text, draw) => { const b = $(id), cv = b.querySelector('canvas'), c = cv.getContext('2d'); c.clearRect(0, 0, 72, 72); c.save(); c.translate(36, 36); draw(c); c.restore(); b.lastElementChild.textContent = text; };
function handUi() { // what your hand can do: key caps on a computer, the pictures on the buttons on a touch screen
  const held = itemDefs[G.held], at = G.p && G.state === 'play' && sim.handAt(), locks = at?.takes && (!held || held.use === at.takes) || at?.oneHand, can = (!held || locks) && at?.do, dev = can && at.gate, label = held && !locks ? held.verb : dev ? (['crank', 'winch', 'valve'].includes(can) ? words('hand.holdTo', { verb: dev.verb }) : dev.verb) : words(can === 'cart' ? 'hand.cart' : can === 'drag' && at.o?.def.rolls ? 'hand.roll' : can === 'drag' ? 'hand.hold' : can === 'break' ? 'hand.break' : can === 'squeeze' ? 'hand.squeeze' : 'hand.shove'), dropLabel = words(G.near ? 'hand.swap' : 'hand.drop'), lit = G.torchOn && G.battery > 0; view.dropKey = keyLabel('drop');
  view.actKeys = [label && [keyLabel('act'), label], held && [keyLabel('drop'), dropLabel]].filter(Boolean);
  const sig = [label, G.held, !!G.near, lit].join(); if (sig === btnSig) return; btnSig = sig; const g = (n, ...a) => c => inked(c, n, -30, -30, 60, ...a);
  face('btnAct', can === 'drag' ? words('hand.drag') : can === 'cart' ? words('hand.push') : dev ? dev.verb : label, held ? c => R.drawItem(c, held, 0, 0, 29) : g('hand')); face('btnDrop', dropLabel, g(G.near ? 'swap' : 'drop')); face('btnTorch', words('hand.torch'), g('torch', lit));
  $('btnDrop').classList.toggle('off', !held); $('btnTorch').classList.toggle('lit', lit);
}
let last = performance.now(), fps = null, beats = 0, beatFor = 0;
function rate(dt) { // developer tools: frames per second
  if (!G.cheat?.fps) { fps?.remove(); fps = null; return; } if (!fps) document.body.append(fps = Object.assign(document.createElement('div'), { id: 'fps' })); beats++; if ((beatFor += dt) > .5) { fps.textContent = words('dev.stats', { fps: Math.round(beats / beatFor), ms: (beatFor / beats * 1000).toFixed(1) }); beats = beatFor = 0; }
}
function frame(t) {
  requestAnimationFrame(frame); // asked for first: a mistake in one frame must not be the last one
  const dt = Math.min(.05, Math.max(0, (t - last) / 1000)), wall = Math.min(.5, Math.max(0, (t - last) / 1000)); last = t;
  const showing = busy(); film.step(wall); climb.step(wall); readouts.step(dt);
  if (party?.running) stepParty(dt);
  else if (showing || readouts.open) { /* the level waits */ }
  else if (state === 'play') { const slow = view.stop > 0 ? .06 : 1; view.stop = Math.max(0, (view.stop || 0) - dt); view.now += dt * slow; const k = slow * view.opts.speed * (G.cheat?.speed || 1), n = Math.ceil(k), input = readInput(); if (G.cheat?.torch) G.battery = T.batteryMax; for (let i = 0; i < n && state === 'play'; i++) { sim.step(dt * k / n, i ? { ...input, torch: false, act: false, drop: false } : input); } present(dt * slow); }
  view.title = state === 'title'; view.touch = isTouch(); view.stick = stick; view.aimStick = aimStick; rate(dt); if (view.title) cavern?.draw(dt, view.opts.calm); else { handUi(); if (!film.covers && !climb.covers) R.draw(view); }
}
for (const f of ['Alegreya', 'Fell']) document.fonts?.load('16px ' + f); view.looks = [title.look]; R.wear?.(view.looks); sim.load(0); view.chat = []; document.body.classList.add('still'); setState('title'); $('loading').remove(); requestAnimationFrame(t => { frame(t); document.body.classList.remove('still'); });
if (making.on && (Q.has('custom') || Q.has('list'))) { if (books.get(Q.get('custom'))) startCustom(Q.get('custom')); else title.openCustom(); }
if (relay && Q.has('room')) { title.openCoop(); $('coopCode').value = cleanCode(Q.get('room')); } // came by a link: one tap to join
window.__tunnels = { start: (level, saved, walk) => { noStairs = !walk; climb.stop(); startStory(level, saved, true); }, climb, film, playFilm, title, sim, G, data, view, get state() { return state; }, get panic() { return panic; }, R };

// a wedged boulder or crate must never end a run: start the level again (Endless has one life, so there it ends the run)
const restartLevel = () => { if (party) again(); else if (G.endless) { G.deathNote = words('death.gaveUp'); setState('dead'); } else sim.load(G.level, true); };
const openOption = (name, at) => { setState('pause'); showPanel(name, at); }, restartLabel = () => words(G.endless ? 'menu.endRun' : 'menu.restart');
function whereYouAre() { // 1-4: The Hall (Old mines)
  if (G.custom) return G.L.title;
  if (G.endless) return words('endless.depth', { n: G.level + 1, name: G.L.title }); const parts = [...new Set(data.levels.map(L => L.biome))], biome = data.levels[G.level].biome; return words('menu.where', { part: parts.indexOf(biome) + 1, n: data.levels.slice(0, G.level + 1).filter(L => L.biome === biome).length, name: G.L.title, biome: biome.name });
}
window.DDGDMenu?.setup({
  playing: () => state === 'play' && !busy() && !readouts.open,
  get pausable() { return !party; }, // the other player carries on
  onPause: letGo, toTitle: () => (party ? location.assign(location.pathname) : setState('title')),
  // the game's own settings screen sits on its pause card
  settings: OPTIONS.map(([label, name, at]) => ({ label: () => words('menu.' + label), close: true, click: () => openOption(name, at) })).concat({ label: restartLabel, close: true, click: restartLevel }),
});
// The hub's pause menu keeps the options one step away, behind "Settings". Here they stand on its first page, with the level under them.
// If the hub ever changes that page, it is left as it is.
function dressPause() {
  const box = $('ddgd-menu')?.querySelector('.box'), rows = box && [...box.querySelectorAll('button')]; if (!box || box.dataset.dressed || rows.length !== 3 || !box.querySelector('a')) return; box.dataset.dressed = 1;
  const warn = box.querySelector('p'); if (warn) { warn.textContent = words('menu.notPaused'); warn.className = 'warn'; }
  const row = (label, click) => { const b = cell('button', label); b.type = 'button'; b.addEventListener('click', () => { window.DDGDMenu.close(); click(); }); return b; };
  rows[1].replaceWith(...OPTIONS.map(([label, name, at]) => row(words('menu.' + label), () => openOption(name, at))), row(restartLabel(), restartLevel)); box.append(cell('p', whereYouAre(), 'where')); if (party) box.append(cell('p', words('coop.codeIs', { code: party.link.code }), 'where'));
}
{ const layer = $('ddgd-menu'); if (layer) new MutationObserver(dressPause).observe(layer, { childList: true }); }
