// Sound. Recorded files come from data/audio.json; any sound without a file (or whose file fails to load) is synthesised here.
// Every kind of sound has its own bus, so Settings can turn each one down or off. Data: audio.json (`mix` names the rows in Settings), tunables.json, creatures.json[].sound, levels.json[].music.
const KEY = 'tunnels.settings';
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage blocked: use defaults */ }
if ('sfx' in saved) { for (const k of ['breath', 'heart', 'acts', 'air', 'drips']) saved[k] ??= saved.sfx; saved.steps ??= saved.sfx * .5; delete saved.sfx; } // one slider before version 2.0
if (!saved.fx || typeof saved.fx !== 'object') delete saved.fx;
const KINDS = ['steps', 'breath', 'heart', 'acts', 'monsters', 'air', 'drips', 'music', 'speech']; // each has a bus, a level and a switch (settings `steps` and `stepsOn`)
export const defaults = { ...{ master: .8, steps: .4, breath: .7, heart: .5, acts: .8, monsters: .8, air: .5, drips: .5, music: .6, speech: 1, mute: false, fx: {} }, ...Object.fromEntries(KINDS.map(k => [k + 'On', true])) }, settings = { ...defaults, ...saved, fx: { ...saved.fx } };
let ac, busMaster, busMusic, busMon, muffle, noiseBuf, music = null, musicT = 0, amb = null;
export const saveSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not saved */ } applyVolumes(); };
function applyVolumes() {
  if (!ac) return;
  const t = ac.currentTime;
  busMaster.gain.setTargetAtTime(settings.mute ? 0 : settings.master, t, 0.05);
  for (const k of KINDS) bus[k].gain.setTargetAtTime(settings[k + 'On'] ? settings[k] : 0, t, 0.05);
  dry.gain.setTargetAtTime(settings.actsOn ? settings.acts : 0, t, 0.05);
}
export function init() { // call from a user gesture
  if (ac) { ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const mk = () => { const g = ac.createGain(); return g; };
  busMaster = mk(); for (const k of KINDS) bus[k] = mk(); busMusic = bus.music; busMon = bus.monsters;
  busMusic.connect(busMaster); muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; for (const k of KINDS) if (k !== 'music') bus[k].connect(muffle); muffle.connect(busMaster);
  const comp = ac.createDynamicsCompressor(); busMaster.connect(comp); comp.connect(ac.destination);
  echoIn = ac.createGain(); [short, long] = [.45, 1.8].map(secs => { const c = ac.createConvolver(), g = ac.createGain(); c.buffer = tail(secs); g.gain.value = 0; echoIn.connect(c); c.connect(g); g.connect(muffle); return g; }); for (const k of ['steps', 'acts', 'monsters', 'drips']) bus[k].connect(echoIn);
  dry = mk(); dry.connect(muffle); // menus and chimes: the Your actions level, and no echo
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  for (const [name, s] of Object.entries(manifest)) if (s.file) fetch(new URL(s.file, document.baseURI)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => ac.decodeAudioData(b)).then(b => { buffers[name] = b; }).catch(() => { /* synthesised instead */ });
}
const buffers = {}, bus = {}; let manifest = {}, echoIn, short, long, dry, playing = {};
const tail = secs => { const b = ac.createBuffer(2, ac.sampleRate * secs, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; } return b; };
// how open the place around you is, 0 to 1: the bigger, the longer and louder the echo (tunables.json `echoRoom`)
export function room(open, cfg) { if (!ac) return; const k = Math.max(0, Math.min(1, open)); short.gain.setTargetAtTime(cfg.wet * cfg.tight * (1 - k), ac.currentTime, cfg.easeSecs); long.gain.setTargetAtTime(cfg.wet * k, ac.currentTime, cfg.easeSecs); }
export const level = name => settings.fx[name] ?? 1; // your own level for one sound, on top of its group's
export const loaded = () => Object.keys(buffers); // for checks
export const useManifest = m => { manifest = m.sounds; }; // call before init()
// plays a recorded sound; false if there is none (then the caller synthesises it). `far` 0 to 1 adds echo of its own
export function sample(name, { to, vol = 1, pan = 0, rate = 1, when = 0, far = 0, jitter = .06, secs } = {}) {
  if (!ac) return false; if (level(name) === 0) return true;
  const b = buffers[name], row = manifest[name]; if (!b) return false;
  const s = ac.createBufferSource(), g = ac.createGain(), p = panner(pan), t = ac.currentTime + when; s.buffer = b; s.playbackRate.value = rate * rnd(1 - jitter, 1 + jitter); g.gain.value = vol * (row.vol ?? 1) * level(name);
  s.connect(g); g.connect(p); p.connect(bus[to || row.bus || 'acts']); if (far > 0 && echoIn) { const send = ac.createGain(); send.gain.value = far; p.connect(send); send.connect(echoIn); }
  s.loop = !!secs; s.start(t); if (secs) s.stop(t + secs); return true; // a browser refuses a stop that comes before the start
}
// a sound with no file: the same, with your own level for it
function made(name, fn) {
  if (!ac) return; const k = level(name); if (k === 1) return fn(); if (!k) return;
  const to = manifest[name]?.bus || 'acts', was = bus[to], g = ac.createGain(), mon = busMon, quiet = dry; g.gain.value = k; g.connect(name === 'ui' || name === 'level.done' ? dry : was); bus[to] = g; if (to === 'monsters') busMon = g; if (name === 'ui' || name === 'level.done') dry = g; fn(); bus[to] = was; busMon = mon; dry = quiet;
}
// a recorded sound, or the synthesised one
const heard = (name, opts, fn) => { if (!sample(name, opts)) made(name, fn); };
// one at a time: for a sound asked for again and again while it is still going
function once(name, opts) { if (!ac || playing[name] > ac.currentTime) return !!buffers[name]; const ok = sample(name, opts); if (ok && buffers[name]) playing[name] = ac.currentTime + buffers[name].duration * .9; return ok; }
const noise = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; };
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function panner(pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); return p; }
const rnd = (a, b) => a + Math.random() * (b - a);

export function safely(fn) { try { return fn(); } catch (e) { console.error(e); } } // what you see and hear must never stop the rules

// ---- music: a drone chord + sparse eerie pings, per level ----
export function startMusic(cfg, tun) {
  if (!ac) return; stopMusic();
  const t = ac.currentTime, g = ac.createGain(); g.gain.value = 0; g.connect(busMusic); g.gain.linearRampToValueAtTime(tun.musicLevel, t + 3);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(g);
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  const oscs = [lfo];
  [1, 1.5, 2, 0.5].forEach((m, i) => {
    const o = ac.createOscillator(); o.type = i % 2 ? 'sine' : 'sawtooth'; o.frequency.value = cfg.root * m; o.detune.value = rnd(-8, 8);
    const og = ac.createGain(); og.gain.value = i === 3 ? 0.5 : 0.25; o.connect(og); og.connect(lp); o.start(); oscs.push(o);
  });
  music = { g, oscs, cfg, next: t + 2 };
}
export function stopMusic() {
  if (!music) return; const m = music; music = null;
  m.g.gain.setTargetAtTime(0, ac.currentTime, 0.5); setTimeout(() => m.oscs.forEach(o => { try { o.stop(); } catch {} }), 2500);
}
function ping(cfg) {
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.value = cfg.root * 8 * cfg.notes[Math.floor(Math.random() * cfg.notes.length)];
  const p = panner(rnd(-.8, .8)); o.connect(g); g.connect(p); p.connect(busMusic); env(g, t, 0.02, 0.12, 3); o.start(t); o.stop(t + 3.2);
}

// ---- the cave itself: a low wind and the odd drip (tunables.json `ambience`) ----
export function tickAmbience(dt, cfg, under, muffled) {
  if (!ac) return; const t = ac.currentTime;
  if (!amb) {
    const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain();
    f.type = 'lowpass'; f.frequency.value = 190; g.gain.value = cfg.level; lf.frequency.value = .09; lg.gain.value = 70; lf.connect(lg); lg.connect(f.frequency); n.connect(f); f.connect(g); g.connect(bus.air); n.start(); lf.start(); amb = { g, next: 2 };
  }
  if (!amb.cave && buffers.cave) { // the recorded air loops over a quieter wind
    const s = ac.createBufferSource(); s.buffer = buffers.cave; s.loop = true; amb.cave = ac.createGain(); amb.cave.gain.value = 0; s.connect(amb.cave); amb.cave.connect(bus.air); s.start();
  }
  if (amb.cave) amb.cave.gain.setTargetAtTime(muffled || under ? 0 : (manifest.cave.vol ?? 1) * level('cave'), t, .6);
  muffle.frequency.setTargetAtTime(under ? cfg.underMuffleHz : 20000, t, .12); amb.g.gain.setTargetAtTime(muffled ? 0 : under ? cfg.level * 5 : amb.cave ? cfg.level * .4 : cfg.level, t, .4);
  if ((amb.next -= dt) < 0 && !under) { // a drip, with two echoes
    amb.next = rnd(...cfg.dripSecs); if (sample('drip', { pan: rnd(-.9, .9), far: .6, jitter: .2 })) return; const f0 = rnd(900, 1500), pan = panner(rnd(-.9, .9)); pan.connect(bus.drips);
    for (let i = 0; i < 3; i++) { const at = t + i * .19, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f0 * 1.9, at + .05); o.connect(g); g.connect(pan); env(g, at, .004, .05 / (1 + i * 1.8), .07); o.start(at); o.stop(at + .12); }
  }
}
// ---- the intro and outro (cinema.js): voices, and the storm ----
export async function loadVoice(url) { if (!ac) return null; try { const r = await fetch(url); return r.ok ? await ac.decodeAudioData(await r.arrayBuffer()) : null; } catch { return null; } }
export function playVoice(b) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.connect(g); g.connect(bus.speech); s.start(); return () => { g.gain.setTargetAtTime(0, ac.currentTime, .04); s.stop(ac.currentTime + .2); }; } // returns: be quiet
let storm = null;
export function rain(k) { // 0 to 1
  if (!ac || (!k && !storm)) return; const t = ac.currentTime;
  if (buffers['storm.rain'] && (!storm || storm.real)) {
    if (!storm) { const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = buffers['storm.rain']; n.loop = true; g.gain.value = 0; n.connect(g); g.connect(bus.air); n.start(); storm = { g, all: [n], real: true }; }
    storm.g.gain.setTargetAtTime(k * (manifest['storm.rain'].vol ?? 1) * level('storm.rain'), t, .5); if (!k) { storm.all[0].stop(t + 3); storm = null; } return;
  }
  if (!storm) { const n = noise(), hiss = ac.createBiquadFilter(), low = noise(), wind = ac.createBiquadFilter(), w = ac.createGain(), sway = ac.createOscillator(), sg = ac.createGain(), g = ac.createGain(); hiss.type = 'highpass'; hiss.frequency.value = 2400; wind.type = 'bandpass'; wind.frequency.value = 320; wind.Q.value = 1.4; w.gain.value = 1.6; sway.frequency.value = .16; sg.gain.value = 140; sway.connect(sg); sg.connect(wind.frequency); g.gain.value = 0; n.connect(hiss); hiss.connect(g); low.connect(wind); wind.connect(w); w.connect(g); g.connect(bus.air); n.start(); low.start(); sway.start(); storm = { g, all: [n, low, sway] }; }
  storm.g.gain.setTargetAtTime(k * .16, t, .5); if (!k) { const { all } = storm; storm = null; for (const o of all) o.stop(t + 3); }
}
export function thunder(k = 1) { if (sample('storm.thunder', { vol: k })) return; burst('lowpass', 1400, 60, .6, 1 * k, .01, 2.4); burst('lowpass', 260, 40, .7, .9 * k, .25, 3); }
// ---- player sounds ----
export function click(on) { heard('torch.click', { rate: on ? 1.1 : .9 }, () => burst('bandpass', on ? 2600 : 1700, on ? 2200 : 1300, 3, .35, .002, .03)); }
export function lowBattery() { if (sample('battery.low')) return; for (const w of [0, .16]) tone('triangle', 330, 240, .1, .01, .1, w); }
export function cough() { // two or three barks from the chest, then a wheeze
  if (!ac || sample('cough')) return; const t0 = ac.currentTime, n = 2 + Math.round(Math.random());
  for (let i = 0; i < n; i++) {
    const t = t0 + i * rnd(.24, .32), k = 1 - i * .18, s = noise(), f = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(), lp = ac.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(480, t + .16); f2.type = 'lowpass'; f2.frequency.value = 3200; s.connect(f); f.connect(f2); f2.connect(g); g.connect(bus.breath); env(g, t, .006, 1.1 * k, .17); s.start(t, Math.random()); s.stop(t + .25);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(rnd(190, 230), t); o.frequency.exponentialRampToValueAtTime(95, t + .15); lp.type = 'lowpass'; lp.frequency.value = 900; o.connect(lp); lp.connect(og); og.connect(bus.breath); env(og, t, .008, .3 * k, .14); o.start(t); o.stop(t + .22);
  }
  const t = t0 + n * .3 + .05, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1250, t + .45); s.connect(f); f.connect(g); g.connect(bus.breath); env(g, t, .2, .3, .35); s.start(t); s.stop(t + .7);
}
export function creak(k = 0) { if (sample('rot.creak', { vol: .5 + .5 * k, rate: .9 + .3 * k })) return; tone('sawtooth', 70 + 50 * k, 105 + 90 * k, .05 + .09 * k, .08, .3); burst('bandpass', 420, 640 + 500 * k, 9, .3 + .4 * k, .06, .28); } // wood under strain, tighter as it takes hold
export function lash() { if (sample('rot.lash')) return; whoosh(); burst('highpass', 1800, 900, .8, .8, .003, .12); thud(.9); }
export function drained() { if (sample('drained')) return; tone('sawtooth', 460, 60, .13, .01, .55); tone('triangle', 920, 110, .12, .01, .45, .04); } // wings, then the torch sagging
export function levelDone() { made('level.done', () => { const was = bus.acts; bus.acts = dry; [196, 247, 294, 392].forEach((f, i) => tone('triangle', f, f, .11, .02, .5, i * .11)); bus.acts = was; }); }
export function footstep(floor = 'stone', vol = 1, pan = 0) {
  if (!ac || sample('step.' + floor, { vol, pan, far: .5 * (1 - vol) })) return; if (level('step.' + floor) !== 1) return made('step.' + floor, () => stepSynth(floor, vol)); stepSynth(floor, vol);
}
function stepSynth(floor, vol) { const t = ac.currentTime, n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
  if (floor === 'rot') { f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + .16); } else
  f.type = floor === 'twig' ? 'highpass' : 'lowpass'; if (floor !== 'rot') f.frequency.value = floor === 'water' ? 1400 : floor === 'twig' ? 1800 : floor === 'gravel' ? 2200 : floor === 'moss' ? 260 : 500;
  n.connect(f); f.connect(g); g.connect(bus.steps); env(g, t, 0.005, vol * (floor === 'twig' ? 0.8 : floor === 'gravel' ? 0.45 : floor === 'rot' ? 0.6 : floor === 'moss' ? 0.16 : 0.35), floor === 'twig' ? 0.2 : 0.11);
  n.start(t, Math.random()); n.stop(t + 0.2);
}
// One breath = inhale (air rushing in, rising) then exhale (longer, falling). panic 0..1 sets depth, speed, loudness and rasp.
export function breath({ inhale, exhale, vol, panic, gasp }) {
  if (!ac) return; const t = ac.currentTime, hard = panic > .5 ? 'fast.' : '', inName = gasp ? 'breath.gasp' : `breath.${hard}in`, outName = `breath.${hard}out`;
  if (buffers[inName] && buffers[outName]) { const fit = (n, secs) => Math.max(.8, Math.min(1.5, buffers[n].duration / secs)); sample(inName, { vol: vol * (gasp ? 1.25 : .8), rate: fit(inName, inhale) }); sample(outName, { vol, rate: fit(outName, exhale), when: inhale + .05 }); return; }
  const airy = (t0, dur, f0, f1, peak, atk, q) => {
    const n = noise(), bp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain(), p = panner(rnd(-.05, .05));
    bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    lp.type = 'lowpass'; lp.frequency.value = 2600 + panic * 1800;
    n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(p); p.connect(bus.breath);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + dur * atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    n.start(t0, Math.random() * 1.5); n.stop(t0 + dur + .05);
  };
  const inV = vol * (gasp ? 1.25 : .8);
  airy(t, inhale, gasp ? 600 : 450, gasp ? 1900 : 1350, inV, gasp ? .25 : .7, .8 + panic);        // inhale: rising, peaks late
  airy(t + inhale + .05, exhale, 1050, 380, vol, .18, .7 + panic * .6);                              // exhale: falling, soft attack
  if (panic > .5) { // throaty rasp / tremble on the exhale when panicking
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(rnd(105, 135), t + inhale); o.frequency.linearRampToValueAtTime(70, t + inhale + exhale);
    lf.frequency.value = 7 + panic * 8; lg.gain.value = .5; lf.connect(lg); lg.connect(g.gain);
    lp.type = 'lowpass'; lp.frequency.value = 520; o.connect(lp); lp.connect(g); g.connect(bus.breath);
    g.gain.setValueAtTime(0, t + inhale); g.gain.linearRampToValueAtTime(vol * .22 * (panic - .4), t + inhale + exhale * .2); g.gain.linearRampToValueAtTime(0, t + inhale + exhale);
    o.start(t + inhale); lf.start(t + inhale); o.stop(t + inhale + exhale + .05); lf.stop(t + inhale + exhale + .05);
  }
}

// ---- monster voices (data-driven by sound.voice) ----
export function monsterVoice(snd, dx, dist, range, alert = false, loud = null) { // loud: 0..1 for those whose noise swells
  if (!ac) return;
  const vol = Math.max(0, 1 - dist / range) * (loud === null ? alert ? 1 : 0.6 : .15 + 1.05 * loud); if (vol <= 0.02) return;
  const name = snd.sample || 'voice.' + snd.voice;
  if (sample(name, { to: 'monsters', vol, pan: dx / 6, far: 1 - Math.min(1, vol), rate: (snd.rate ?? 1) * (alert ? 1.12 : 1) * (1 + .3 * (loud ?? 0)) })) return;
  if (level(name) !== 1) return made(name, () => voiceSynth(snd, dx, vol, alert)); voiceSynth(snd, dx, vol, alert);
}
function voiceSynth(snd, dx, vol, alert) {
  const t = ac.currentTime, p = panner(dx / 6), g = ac.createGain(); g.connect(p); p.connect(busMon);
  const P = snd.pitch * (alert ? 1.25 : 1), peak = 0.3 * vol;
  if (snd.voice === 'growl') {
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = P; lf.frequency.value = 22; lg.gain.value = P * .25; lf.connect(lg); lg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 400; o.connect(f); f.connect(g); env(g, t, .15, peak, alert ? 1.1 : .8);
    o.start(t); lf.start(t); o.stop(t + 1.4); lf.stop(t + 1.4);
  } else if (snd.voice === 'weep') {
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(P, t); o.frequency.exponentialRampToValueAtTime(P * .6, t + 1.6);
    lf.frequency.value = 6; lg.gain.value = P * .04; lf.connect(lg); lg.connect(o.frequency); o.connect(g); env(g, t, .3, peak * .8, 1.6);
    o.start(t); lf.start(t); o.stop(t + 2); lf.stop(t + 2);
  } else if (snd.voice === 'flutter') {
    const n = noise(), f = ac.createBiquadFilter(), am = ac.createOscillator(), ag = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = P; f.Q.value = 2; am.frequency.value = 28; ag.gain.value = .5; am.connect(ag.gain);
    const m = ac.createGain(); m.gain.value = .5; n.connect(f); f.connect(m); ag.connect(m.gain); m.connect(g); env(g, t, .05, peak * .9, .6);
    n.start(t); am.start(t); n.stop(t + .8); am.stop(t + .8);
  } else if (snd.voice === 'click') {
    for (let i = 0; i < 5; i++) { const tt = t + i * .09, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(); f.type = 'bandpass'; f.frequency.value = P; f.Q.value = 6; n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .002, peak * 1.2, .04); n.start(tt); n.stop(tt + .08); }
  } else if (snd.voice === 'snap') { // a big claw closing under water
    for (const w of [0, .16, .5]) { const tt = t + w, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(); f.type = 'bandpass'; f.frequency.setValueAtTime(P * 2, tt); f.frequency.exponentialRampToValueAtTime(P * .6, tt + .07); f.Q.value = 3; n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .002, peak * 2.4, .08); n.start(tt); n.stop(tt + .12); }
  } else if (snd.voice === 'wheeze') { // air dragged in through soot, then let out
    for (const [w, up] of [[0, 1], [.9, 0]]) { const tt = t + w, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(P * (up ? 1.6 : 3.4), tt); f.frequency.linearRampToValueAtTime(P * (up ? 3.4 : 1.3), tt + .8); n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .35, peak * 1.6, .55); n.start(tt); n.stop(tt + 1); o.type = 'triangle'; o.frequency.value = P * .33; o.connect(og); og.connect(p); env(og, tt, .3, peak * .8, .6); o.start(tt); o.stop(tt + 1); }
  } else if (snd.voice === 'skitter') { // many hard feet, in a rush, then a creak
    for (let i = 0; i < 14; i++) { const tt = t + i * .045 + Math.random() * .02, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(); f.type = 'bandpass'; f.frequency.value = P * (.7 + Math.random() * .7); f.Q.value = 5; n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .002, peak * 1.1 * (.5 + .5 * Math.sin(i / 13 * Math.PI)), .025); n.start(tt); n.stop(tt + .06); }
    const o = ac.createOscillator(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(P * .06, t + .3); o.frequency.linearRampToValueAtTime(P * .035, t + 1.1); f.type = 'bandpass'; f.frequency.value = P * .6; f.Q.value = 4; o.connect(f); f.connect(g); env(g, t + .3, .2, peak * .8, .7); o.start(t + .3); o.stop(t + 1.4);
  } else if (snd.voice === 'snort') { // a heavy breath through a skull, and a rumble under it
    const n = noise(), f = ac.createBiquadFilter(), o = ac.createOscillator(), og = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain(), secs = alert ? 1.3 : .8; f.type = 'bandpass'; f.frequency.setValueAtTime(P * 9, t); f.frequency.exponentialRampToValueAtTime(P * 3, t + secs); f.Q.value = 1.2;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(P * 1.3, t); o.frequency.exponentialRampToValueAtTime(P * .7, t + secs); lf.frequency.value = 17; lg.gain.value = P * .3; lf.connect(lg); lg.connect(o.frequency); og.gain.value = alert ? .9 : .4; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; o.connect(og); og.connect(lp); lp.connect(g); n.connect(f); f.connect(g); env(g, t, .06, peak * 1.5, secs); for (const q of [n, o, lf]) { q.start(t); q.stop(t + secs + .3); }
  } else if (snd.voice === 'mumble') { // counting its things under its breath. Alert: a scream
    if (alert) { const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(P * 3, t); o.frequency.exponentialRampToValueAtTime(P * 5.5, t + .2); o.frequency.exponentialRampToValueAtTime(P * 3.4, t + 1.1); lf.frequency.value = 31; lg.gain.value = P * .5; lf.connect(lg); lg.connect(o.frequency); o.connect(g); env(g, t, .03, peak * 1.1, 1.1); o.start(t); lf.start(t); o.stop(t + 1.3); lf.stop(t + 1.3); }
    else for (let i = 0; i < 5; i++) { const tt = t + i * .17, o = ac.createOscillator(), f = ac.createBiquadFilter(), cg = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(P * (.8 + .4 * ((i * 7) % 5) / 5), tt); o.frequency.exponentialRampToValueAtTime(P * .7, tt + .12); f.type = 'bandpass'; f.frequency.value = 500 + 260 * (i % 3); f.Q.value = 4; o.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .02, peak * 1.3, .1); o.start(tt); o.stop(tt + .16); }
  } else if (snd.voice === 'squelch') { // something wet, turning over
    for (let i = 0; i < 3; i++) { const tt = t + i * .17, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(); f.type = 'bandpass'; f.Q.value = 7; f.frequency.setValueAtTime(P * (1 + i * .2), tt); f.frequency.exponentialRampToValueAtTime(P * 2.6, tt + .05); f.frequency.exponentialRampToValueAtTime(P * .7, tt + .15); n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .02, peak * 2.2, .13); n.start(tt, Math.random()); n.stop(tt + .2); }
  } else if (snd.voice === 'wail') { // pain: two voices sliding down out of tune, shaking
    for (const [k, v] of [[2.6, .7], [2.74, .5]]) { const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), cg = ac.createGain(), P0 = P * k; o.type = 'sawtooth'; o.frequency.setValueAtTime(P0 * .7, t); o.frequency.exponentialRampToValueAtTime(P0 * 1.25, t + .18); o.frequency.exponentialRampToValueAtTime(P0 * .55, t + 1.2); lf.frequency.value = 9; lg.gain.value = P0 * .06; lf.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.frequency.value = P0 * 1.6; f.Q.value = 1.4; o.connect(f); f.connect(cg); cg.connect(p); env(cg, t, .08, peak * v, 1.15); o.start(t); lf.start(t); o.stop(t + 1.4); lf.stop(t + 1.4); }
  } else if (snd.voice === 'song') { // three slow notes without words, each sliding into the next, with a second voice just behind
    for (const [k, late, v] of [[1, 0, 1], [1.5, .12, .35]]) { const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), cg = ac.createGain(), P0 = P * k * [1, 1.122, .89][Math.floor(Math.random() * 3)]; o.type = 'triangle'; o.frequency.setValueAtTime(P0, t + late); o.frequency.exponentialRampToValueAtTime(P0 * 1.335, t + late + .5); o.frequency.exponentialRampToValueAtTime(P0 * 1.122, t + late + 1.3); lf.frequency.value = 5.2; lg.gain.value = P0 * .012; lf.connect(lg); lg.connect(o.frequency); o.connect(cg); cg.connect(p); env(cg, t + late, .3, peak * .7 * v, 1.3); o.start(t + late); lf.start(t + late); o.stop(t + late + 1.8); lf.stop(t + late + 1.8); }
  } else if (snd.voice === 'swirl') { // a great deal of water, turning
    const n = noise(), f = ac.createBiquadFilter(), am = ac.createOscillator(), ag = ac.createGain(), m = ac.createGain(); f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(P * 2, t); f.frequency.linearRampToValueAtTime(P * (alert ? 7 : 4), t + .7); f.frequency.linearRampToValueAtTime(P * 2, t + 1.5); am.frequency.value = alert ? 9 : 5; ag.gain.value = .4; m.gain.value = .6; am.connect(ag); ag.connect(m.gain); n.connect(f); f.connect(m); m.connect(g); env(g, t, .3, peak * 2.2, 1.2); n.start(t); am.start(t); n.stop(t + 1.8); am.stop(t + 1.8);
  } else if (snd.voice === 'drone') {
    const o = ac.createOscillator(), o2 = ac.createOscillator(); o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = P; o2.frequency.value = P * 1.01; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; o.connect(f); o2.connect(f); f.connect(g); env(g, t, .6, peak * 1.2, 1.8); o.start(t); o2.start(t); o.stop(t + 2.6); o2.stop(t + 2.6);
  } else if (snd.voice === 'rattle') {
    const n = noise(), f = ac.createBiquadFilter(), am = ac.createOscillator(), ag = ac.createGain(), m = ac.createGain(); f.type = 'bandpass'; f.frequency.value = P * 6; f.Q.value = 3; am.frequency.value = 35; ag.gain.value = .5; m.gain.value = .5; am.connect(ag); ag.connect(m.gain); n.connect(f); f.connect(m); m.connect(g); env(g, t, .05, peak * .8, .9); n.start(t); am.start(t); n.stop(t + 1.1); am.stop(t + 1.1);
  } else if (snd.voice === 'whisper') {
    const n = noise(), f = ac.createBiquadFilter(), lf = ac.createOscillator(), lg = ac.createGain(); f.type = 'bandpass'; f.frequency.value = P; f.Q.value = 4; lf.frequency.value = 5; lg.gain.value = P * .2; lf.connect(lg); lg.connect(f.frequency); n.connect(f); f.connect(g); env(g, t, .5, peak * 1.1, 1.4); n.start(t); lf.start(t); n.stop(t + 2); lf.stop(t + 2);
  } else if (snd.voice === 'crackle') { // crystal under strain: small cracks, faster and faster
    for (let i = 0; i < (alert ? 9 : 5); i++) { const tt = t + .5 * (1 - (1 - i / 9) ** 1.6), o = ac.createOscillator(), cg = ac.createGain(); o.type = 'triangle'; o.frequency.value = P * (2 + (i * 5) % 7 * .6); o.connect(cg); cg.connect(p); env(cg, tt, .002, peak * (.3 + .08 * i), .05); o.start(tt); o.stop(tt + .1); }
  } else if (snd.voice === 'tick') {
    for (let i = 0; i < 3; i++) { const tt = t + i * .5, o = ac.createOscillator(), cg = ac.createGain(); o.type = 'square'; o.frequency.value = P; o.connect(cg); cg.connect(p); env(cg, tt, .002, peak * .5, .05); o.start(tt); o.stop(tt + .1); }
  } else if (snd.voice === 'whine') {
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(); o.type = 'sine'; o.frequency.value = P; lf.frequency.value = 3; lg.gain.value = P * .05; lf.connect(lg); lg.connect(o.frequency); o.connect(g); env(g, t, .4, peak * .6, 1.6); o.start(t); lf.start(t); o.stop(t + 2.2); lf.stop(t + 2.2);
  } else if (snd.voice === 'purr') { // too low and too slow for a cat
    const o = ac.createOscillator(), n = noise(), am = ac.createOscillator(), ag = ac.createGain(), m = ac.createGain(), f = ac.createBiquadFilter(), ng = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = P; ng.gain.value = .5; am.type = 'sawtooth'; am.frequency.value = alert ? 27 : 19; ag.gain.value = .5; m.gain.value = .5; am.connect(ag); ag.connect(m.gain); f.type = 'lowpass'; f.frequency.value = alert ? 620 : 340; o.connect(f); n.connect(ng); ng.connect(f); f.connect(m); m.connect(g); env(g, t, .25, peak * 1.6, alert ? .9 : 1.5); for (const q of [o, n, am]) { q.start(t); q.stop(t + 2); }
  } else if (snd.voice === 'snarl') { // a throat full of water
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), n = noise(), f = ac.createBiquadFilter(), ng = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(P, t); o.frequency.linearRampToValueAtTime(P * (alert ? 1.7 : .8), t + .7); lf.type = 'square'; lf.frequency.value = 31; lg.gain.value = P * .4; lf.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(alert ? 1300 : 500, t + .6); ng.gain.value = .6; o.connect(f); n.connect(ng); ng.connect(f); f.connect(g); env(g, t, alert ? .06 : .3, peak * 2, alert ? 1 : .9); for (const q of [o, lf, n]) { q.start(t); q.stop(t + 1.5); }
  } else if (snd.voice === 'stretch') { // wet rubber, pulled
    const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(P, t); o.frequency.exponentialRampToValueAtTime(P * (alert ? 2.6 : 1.4), t + 1.1); lf.type = 'sawtooth'; lf.frequency.setValueAtTime(18, t); lf.frequency.linearRampToValueAtTime(alert ? 60 : 26, t + 1.1); lg.gain.value = P * .5; lf.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.frequency.value = P * 5; f.Q.value = 5; o.connect(f); f.connect(g); env(g, t, alert ? .5 : .3, peak * 2.2, .8); o.start(t); lf.start(t); o.stop(t + 1.5); lf.stop(t + 1.5);
  } else if (snd.voice === 'shriek') { // between screams: breath through a torn throat
    for (const [w, up] of [[0, 1], [.75, .7]]) { const tt = t + w, n = noise(), f = ac.createBiquadFilter(), cg = ac.createGain(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(P * up, tt); f.frequency.linearRampToValueAtTime(P * up * 1.5, tt + .5); n.connect(f); f.connect(cg); cg.connect(p); env(cg, tt, .2, peak * 1.2, .4); n.start(tt); n.stop(tt + .7); }
  } else { // hiss
    const n = noise(), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = P; n.connect(f); f.connect(g);
    env(g, t, .2, peak * .7, alert ? 1 : .7); n.start(t); n.stop(t + 1.4);
  }
}
export function beep(pitch = 880, k = 1) { made('heart', () => beepNow(pitch, k)); }
function beepNow(pitch, k) { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = pitch; o.connect(g); g.connect(bus.heart); env(g, t, .005, .07 * k, .09); o.start(t); o.stop(t + .12); }
export function mutter(text, k) { made('mutter', () => mutterNow(text, k)); }
function mutterNow(text, k) { // quick frightened words without the words: one soft voiced blip per syllable
  const n = Math.min(12, (text.match(/[aeiouy]+/gi) || []).length); let t = ac.currentTime; const base = rnd(130, 160) * (1 + .15 * k);
  for (let i = 0; i < n; i++) { const d = rnd(.07, .13), o = ac.createOscillator(), h = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * rnd(.92, 1.15), t); o.frequency.linearRampToValueAtTime(base * rnd(.85, 1), t + d); f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(rnd(420, 900), t); f.frequency.linearRampToValueAtTime(rnd(500, 1500), t + d); const hg = ac.createGain(); hg.gain.value = .35; o.connect(f); h.connect(hg); hg.connect(f); f.connect(g); g.connect(bus.breath); env(g, t, .015, .1 + .1 * k, d); o.start(t); h.start(t); o.stop(t + d + .05); h.stop(t + d + .05); t += d + rnd(.02, .06); }
}
export function hurt() { if (!ac || sample('hurt')) return; const t = ac.currentTime, n = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 1.2; n.connect(f); f.connect(g); g.connect(bus.acts); env(g, t, .01, .7, .35); n.start(t); n.stop(t + .5);
  const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(110, t + .35); o.connect(og); og.connect(bus.acts); env(og, t, .01, .3, .35); o.start(t); o.stop(t + .45); }
export function ui() { made('ui', uiNow); }
function uiNow() { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 220; o.connect(g); g.connect(dry); env(g, t, .01, .15, .15); o.start(t); o.stop(t + .2); }
export function tickMusic(dt) {
  if (!ac || !music) return; musicT += dt;
  if (ac.currentTime >= music.next) { ping(music.cfg); music.next = ac.currentTime + rnd(...music.cfg.pingSecs); }
}

export function scream(dx, dist, range) { // three torn voices that climb, break and fall
  if (!ac) return; const vol = Math.max(.12, 1 - dist / range); if (sample('scream', { vol, pan: dx / 6, far: 1 - vol })) return; const t = ac.currentTime, p = panner(dx / 6), sh = ac.createWaveShaper(); sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 4)); sh.connect(p); p.connect(busMon);
  for (const [f0, d] of [[520, 0], [790, .03], [1130, .06]]) { const o = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), a = t + d; o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, a); o.frequency.exponentialRampToValueAtTime(f0 * 2.1, a + .18); o.frequency.setValueAtTime(f0 * 1.9, a + .7); o.frequency.exponentialRampToValueAtTime(f0 * .7, a + 1.4); lf.type = 'square'; lf.frequency.value = 38 + f0 / 40; lg.gain.value = f0 * .16; lf.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(sh); env(g, a, .03, .2 * vol, 1.35); o.start(a); lf.start(a); o.stop(a + 1.5); lf.stop(a + 1.5); }
  const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .8; n.connect(f); f.connect(g); g.connect(p); env(g, t, .02, .28 * vol, 1.1); n.start(t); n.stop(t + 1.3);
}
// ---- things you do with your free hand ----
function burst(type, f0, f1, q, peak, a, d) { // filtered noise burst
  if (!ac) return; const t = ac.currentTime, n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  n.connect(f); f.connect(g); g.connect(bus.acts); env(g, t, a, peak, d); n.start(t, Math.random()); n.stop(t + a + d + .05);
}
function tone(type, f0, f1, peak, a, d, when = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(g); g.connect(bus.acts); env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + .05); }
export function tock(last, k = 1) { made('tock', () => tone('square', last ? 1300 : 900, last ? 900 : 600, .06 * k, .002, .04)); }
export function thud(k = 1) { made('thud', () => { burst('lowpass', 420, 120, .8, .6 * k, .005, .16); tone('sine', 120, 45, .5 * k, .005, .18); }); }
export function whoosh() { made('whoosh', () => burst('bandpass', 500, 1600, 1.2, .3, .06, .16)); }
export function swipe(k = 1) { if (k > 0) heard('swipe', { vol: k }, whoosh); }
export function shoved(hit) { heard('shove', { vol: hit ? 1 : .5 }, () => thud(hit ? .8 : .3)); }
export function landed() { heard('land', {}, () => thud(.7)); }
export function flare() { heard('flare', {}, fizz); }
export function bandage() { heard('bandage', {}, () => scrape(.35)); }
export function volley(k = 1) { if (k > 0) heard('volley', { vol: k }, () => { whoosh(); flit(k); }); }
export function stuck(k = 1) { if (k > 0) heard('needle.stick', { vol: k }, () => scrape(.15 * k)); }
export function wash() { heard('wash', {}, () => splash('surf')); }
export function fall() { if (!sample('shaft.fall')) { whoosh(); scream(0, 1, 12); setTimeout(() => thud(.35), 1300); } }
export function horn(name, k = 1) { if (k > 0) heard(name, { vol: k, far: .4 }, () => thud(1.3 * k)); }
export function roar(name, dx, dist, range) { const vol = Math.max(0, 1 - dist / range); return vol > .02 && sample(name, { to: 'monsters', vol: Math.max(.3, vol), pan: dx / 6, far: 1 - vol }); }
export function footfall(names, dx, dist, range) { const vol = Math.max(0, 1 - dist / range) ** 1.5; if (vol > .02) sample(names[Math.floor(Math.random() * names.length)], { vol, pan: dx / 6, far: 1 - vol, jitter: .1 }); }
export function scrape(k = 1) { if (sample('scrape', { vol: k })) return; burst('bandpass', 260, 170, 1.6, .5 * k, .05, .34); }
export function slither(k) { made('slither', () => burst('bandpass', 1500, 800, 1.1, .12 * k, .25, .5)); } // scales over stone
export function spit(k) { if (k > 0 && !sample('rot.spit', { vol: k })) { burst('bandpass', 900, 2600, 1.4, .4 * k, .02, .14); burst('lowpass', 700, 240, 1, .4 * k, .01, .1); } }
export function splat(k) { if (k > 0 && !sample('rot.splat', { vol: k })) { burst('lowpass', 1500, 180, 1.2, .7 * k, .004, .16); burst('bandpass', 420, 240, 5, .35 * k, .03, .2); } }
export function tear() { made('tear', () => { for (const f of [1200, 1700, 2300]) burst('bandpass', f, f * 1.6, 3, .3, .03, .12); }); }
export function fizz() { made('fizz', () => burst('highpass', 2600, 4200, .7, .3, .03, .9)); }
export function sing(k = 1) { if (k > 0 && !sample('sing', { vol: k })) { tone('sine', 3400, 1900, .07 * k, .01, .12); tone('sine', 3400, 1900, .025 * k, .01, .12, .28); } } // a bat's call, and what comes back
export function flit(k = 1, pan = 0) { if (k > 0 && !sample('flit', { vol: k, pan })) { burst('bandpass', 4200, 2600, .35, .08 * k, .02, .5); } } // dry reeds, thrashing
export function puff(k = 1) { if (k > 0 && !sample('spray', { vol: k })) { burst('lowpass', 700, 240, .7, .5 * k, .03, .5); burst('bandpass', 1500, 700, 1, .16 * k, .05, .6); } } // a bladder letting go
export function rattle(k = 1, pan = 0) { // iron wheels over the joints of the rails
  if (!ac || once('cart', { vol: k, pan })) return; for (let i = 0; i < 3; i++) { const t = ac.currentTime + i * .1, n = noise(), f = ac.createBiquadFilter(), g = ac.createGain(), p = panner(pan); f.type = 'bandpass'; f.Q.value = 4; f.frequency.value = rnd(700, 1500); n.connect(f); f.connect(g); g.connect(p); p.connect(bus.acts); env(g, t, .003, .5 * k, .07); n.start(t, Math.random()); n.stop(t + .1); }
}
export function blast(k = 1) { if (sample('blast', { vol: k, far: .5 })) return; burst('lowpass', 900, 60, .7, 1.1 * k, .005, 1.3); tone('sine', 95, 28, .9 * k, .005, 1); burst('bandpass', 1800, 300, .8, .4 * k, .02, .5); }
export function glow() { made('glow', () => { tone('sine', 420, 640, .09, .15, .7); tone('triangle', 840, 1270, .04, .25, .8, .08); }); }
export function echo(k = 1, pan = 0) { // a long, hollow note through stone pipes
  if (!ac || sample('echo', { vol: k, pan, far: .7 })) return; const was = bus.acts, side = ac.createStereoPanner(); side.pan.value = Math.max(-1, Math.min(1, pan)); side.connect(was); bus.acts = side;
  for (const [f, v, w] of [[147, .2, 0], [220, .13, .05], [294, .08, .1]]) tone('sine', f, f * .97, v * k, .08, 1.1, w); burst('bandpass', 420, 180, 3, .22 * k, .04, .8); bus.acts = was;
}
export function door() { if (sample('door')) return; burst('bandpass', 700, 220, 5, .55, .08, .7); tone('sawtooth', 90, 55, .16, .1, .6); }
export function splash(under) { if (sample('splash', { rate: under ? 1 : 1.2 })) return; burst('lowpass', under ? 1800 : 900, under ? 300 : 2200, .8, .6, .02, .5); }
export function strain(k = 1) { if (sample('bridge.strain', { vol: k })) return; burst('bandpass', 300, 190, 9, .5 * k, .12, .5); tone('sawtooth', 96, 70, .07 * k, .1, .45); }
export function planks(k = 1) { if (sample('bridge.break', { vol: k })) return; burst('highpass', 1500, 700, .8, .55 * k, .003, .16); burst('lowpass', 700, 160, .9, .5 * k, .005, .3); }
export function tide(phase) { // the room filling: a long swell from far off. Draining: it is pulled away
  if (sample('tide.' + phase)) return;
  if (phase === 'rise') { burst('lowpass', 130, 900, .8, .75, 3.6, 1.4); tone('sine', 46, 72, .3, 2.6, 2); } else if (phase === 'full') { burst('lowpass', 900, 260, .8, .6, .3, 1.4); tone('sine', 70, 40, .3, .1, 1.2); } else if (phase === 'drain') { burst('bandpass', 700, 180, 1.6, .5, .5, 2.6); }
}
export function pickup() { if (sample('pickup')) return; tone('triangle', 520, 700, .16, .01, .1); tone('triangle', 780, 1040, .13, .01, .16, .08); }
// A call to the others: the monster's own voice, twice, with a long echo so it reads as "that one is telling them".
export function monsterCall(snd, dx, dist, range) {
  if (!ac) return; const near = range + 6, k = Math.max(.25, 1 - dist / near);
  if (sample('call', { to: 'monsters', vol: k, pan: dx / 6, far: 1 - k, rate: Math.min(1.35, Math.max(.75, .8 + snd.pitch / 2000)) })) return;
  for (const [when, up] of [[0, 1.5], [.32, 1.9]]) {
    const t = ac.currentTime + when, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), p = panner(dx / 6), d = ac.createDelay(1), fb = ac.createGain(), P = Math.min(900, Math.max(160, snd.pitch));
    o.type = 'sawtooth'; o.frequency.setValueAtTime(P * up, t); o.frequency.exponentialRampToValueAtTime(P * up * .55, t + .5); f.type = 'bandpass'; f.frequency.value = P * 2; f.Q.value = 1.2;
    d.delayTime.value = .24; fb.gain.value = .35; o.connect(f); f.connect(g); g.connect(p); g.connect(d); d.connect(fb); fb.connect(d); fb.connect(p); p.connect(busMon); env(g, t, .04, .32 * k, .5); o.start(t); o.stop(t + .6); setTimeout(() => fb.disconnect(), 3000);
  }
}

// ---- crystal ----
function ring(f, k, dur = 1, when = 0) { if (k > 0) for (const [m, v, d] of [[1, .1, 1], [2.76, .05, .6], [5.4, .025, .35]]) tone('sine', f * m, f * m * .995, v * k, .004, dur * d, when); } // struck crystal: a note and two that do not quite fit it
export function chime(k, near) { if (sample('chime', { vol: near, rate: .9 + .35 * k, jitter: 0 })) return; ring(1050 + 260 * Math.floor(k * 4), near * (.35 + .8 * k), .7); ring(1590 + 260 * Math.floor(k * 4), near * (.2 + .5 * k), .5, .07); } // it climbs as it gets louder
export function shimmer(near) { if (sample('shimmer', { vol: Math.min(1, near) })) return; for (let i = 0; i < 6; i++) ring(900 + 420 * ((i * 5) % 7), .35 * near, .4, i * .06); } // many small notes, falling over each other
export function knock(near) { if (sample('knock', { vol: Math.min(1, near) })) return; thud(.4 * near); ring(420, .9 * near, 1.6); }
export function turns(near) { if (sample('turns', { vol: Math.min(1, near) })) return; scrape(.4 * near); ring(1400, .3 * near, .5, .12); }
export function answers(near) { if (sample('answers', { vol: Math.min(1, near) })) return; ring(660, .8 * near, 1.8); ring(990, .6 * near, 1.8, .12); } // the light has found what it was for
export function omen(near) { if (near > 0 && sample('omen', { vol: Math.min(1, near) })) return; ring(587, .9 * near, 1.4); ring(622, .7 * near, 1.4, .02); ring(1175, .3 * near, .9, .5); } // two notes that rub against each other: something is about to be done
export function shatter(near) { if (near > 0 && sample('shatter', { vol: Math.min(1, near) })) return; if (near > 0) { burst('highpass', 5200, 2400, .7, .7 * near, .003, .5); thud(1.5 * near); for (let i = 0; i < 9; i++) ring(1700 + 330 * ((i * 4) % 9), .4 * near, .3, .05 + i * .05); } }
export function crunch(near) { if (near > 0 && sample('crunch', { vol: Math.min(1, near) })) return; if (near > 0) { burst('highpass', 6800, 4200, .9, .4 * near, .003, .09); ring(3100, .25 * near, .16); ring(3900, .2 * near, .12, .04); } }
export function trunk(near) { if (near > 0 && sample('beam', { vol: Math.min(1, near) })) return; if (near > 0) { creak(1); burst('lowpass', 900, 160, .8, .9 * near, .004, .5); thud(1.6 * near); burst('highpass', 1900, 1100, .8, .5 * near, .003, .12); } } // wood gives, and comes down
export function snakes(near) { made('snakes', () => { if (near > 0) for (let i = 0; i < 3; i++) burst('bandpass', 5200 + 900 * i, 3600, 2.5, .22 * near, .05 + .05 * i, .5); }); }
export function hum(near, up = 1) { made('hum', () => { if (near > 0) for (const [f, v] of [[92, .16], [138, .1], [184.6, .06]]) tone('triangle', f, f * up, v * near, .25, 1.3); }); } // the Hivemind: a fifth, a little out of tune
export function clack(near) { if (near > 0 && sample('clack', { vol: Math.min(1, near) })) return; thud(.7 * near); ring(780, .6 * near, .25); }
export function rolls(near) { if (near > 0 && sample('rolls', { vol: Math.min(1, near) })) return; burst('lowpass', 260, 180, 1.2, .5 * near, .08, .3); ring(520, .08 * near, .2); }

// ---- the Fungal Creep ----
export function repeats(k, pan = 0) { if (k > 0 && sample('sonde.echo', { vol: Math.min(1, k), pan })) return; if (k > 0) { sample('voice.click', { vol: .25 * k, pan, rate: .6 }); tone('triangle', 330, 290, .16 * k, .02, .16); tone('sine', 495, 420, .09 * k, .03, .2, .03); burst('bandpass', 900, 500, 3, .12 * k, .02, .14); } } // your own sound, said back by something small and hollow
export function swells(near) { if (near > 0 && sample('bloom', { vol: Math.min(1, near) })) return; if (near > 0) { tone('sawtooth', 48, 130, .16 * near, .3, .7); burst('bandpass', 260, 900, 4, .5 * near, .3, .7); for (let i = 0; i < 4; i++) tone('triangle', 180 + 70 * i, 240 + 90 * i, .06 * near, .05, .2, .2 + i * .16); } } // wet skin stretching
export function drips(near) { if (near > 0 && sample('sap', { vol: Math.min(1, near) })) return; for (let i = 0; i < 4; i++) tone('sine', 520 - 60 * i, 190, .14 * near, .005, .16, i * .13 + (i % 2) * .05); splat(.5 * near); }
export function wilts(near) { if (near > 0 && sample('wilt', { vol: Math.min(1, near) })) return; burst('lowpass', 900, 220, .7, .4 * near, .1, .9); tone('triangle', 260, 70, .1 * near, .05, .9); }
export function eggRattles(near, secs = 4) { if (near > 0 && sample('egg.rattle', { vol: Math.min(1, near), secs, jitter: 0 })) return; for (let t = 0, i = 0; t < secs; t += Math.max(.07, .34 - .07 * t), i++) { tone('square', 190 + 40 * (i % 3), 120, .05 * near * (.4 + t / secs), .002, .05, t); tone('sine', 90, 60, .12 * near * (.3 + t / secs), .004, .08, t + .02); } } // knocking from the inside, faster and faster
export function shell(near) { if (near > 0 && sample('egg.hatch', { vol: Math.min(1, near) })) return; if (near > 0) { burst('highpass', 1800, 700, .8, .6 * near, .003, .25); splat(near); thud(1.2 * near); tone('sawtooth', 70, 38, .2 * near, .1, 1.1, .15); } }

// ---- the sound test (Settings > Audio) ----
let trial = null;
export function test(name) {
  init(); if (!ac) return; trial?.stop(); trial = null; const row = manifest[name];
  if (buffers[name]) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffers[name]; g.gain.value = (row.vol ?? 1) * level(name); s.connect(g); g.connect(bus[row.bus]); s.loop = !!row.loop; s.start(); if (s.loop) s.stop(ac.currentTime + 4); trial = s; return; }
  ({ heart: beep, ui, 'level.done': levelDone, mutter: () => mutter('I can hear it, it is here', .5), thud, whoosh, tock: () => tock(true), slither: () => slither(1), tear, fizz, glow, snakes: () => snakes(1), hum: () => hum(1) })[name]?.();
}
