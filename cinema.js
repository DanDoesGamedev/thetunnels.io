// The intro and the outro: a comic page with a camera moving over it. What is on the page is data/cinematics.json, the words
// are in data/text.json under `cinema`. This file knows nothing about the game: game.js says who is playing and what comes next.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const inStory = players => o => !o.only || o.only === players;

// When everything happens, in seconds. secsOf(line): how long a line takes, its voice or the time written in the data
export function timeline(C, scene, players, secsOf = l => l.secs) {
  let t = 0; const panels = scene.panels.map((p, i) => {
    const start = t, open = start + (i ? C.moveSecs : C.fadeSecs); let at = open;
    const lines = p.lines.filter(inStory(players)).map(l => { const from = at + C.gapSecs, to = from + secsOf(l); at = to; return { ...l, from, to }; });
    t = at + (i < scene.panels.length - 1 ? C.gapSecs * 2 : C.endSecs); return { ...p, start, open, end: t, lines, figures: p.figures.filter(inStory(players)) };
  });
  const card = scene.card && { ...scene.card, from: t, to: t + scene.card.secs }; return { panels, card, end: card ? card.to : t };
}

// Where the camera is for one look at a panel: the middle of the screen on the page, and the scale. A wide panel on a tall
// screen is shown larger than would fit, and the camera travels across it
export function lookAt(box, [fx, fy, zoom], W, H) {
  const [x, y, w, h] = box, fit = Math.min(W / w, H / h) * .95, s = Math.max(fit, Math.min(.56 * H / h, 2 * W / w)) * zoom, hold = (at, size, view) => (size <= view ? .5 : clamp(at, view / size / 2, 1 - view / size / 2));
  return { x: x + w * hold(fx, w * s, W), y: y + h * hold(fy, h * s, H), s };
}

export function createCinema({ C, words, tame = t => t, sound, options }) {
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
  const root = el('div'), paper = el('div', 'paper', root), veil = el('div', 'veil', root), card = el('p', 'card', root), subs = el('p', 'subs', root), go = el('button', 'go', root);
  root.id = 'cinema'; root.hidden = true; root.setAttribute('role', 'dialog'); subs.setAttribute('role', 'status'); document.body.append(root);
  let on = null; // what is playing
  const url = n => `assets/cinema/${n}.webp`, cache = new Map();
  const picture = n => { if (!cache.has(n)) { const i = new Image(); i.src = url(n); cache.set(n, i.decode().catch(() => {})); } return cache.get(n); };
  const cast = (name, players, bodies) => C.scenes[name].panels.flatMap(p => [p.image, ...p.figures.filter(inStory(players)).map(f => `figure-${f.pose}-${bodies[f.who]}`)]);
  const soon = (promise, secs) => Promise.race([promise, new Promise(r => setTimeout(r, secs * 1000))]);

  function build(name, players, bodies) {
    const scene = C.scenes[name], [W, H] = scene.page; paper.replaceChildren(); paper.style.width = W + 'px'; paper.style.height = H + 'px';
    on.view = on.time.panels.map(p => {
      const [x, y, w, h] = p.box, d = el('div', 'panel', paper), q = [0, 2, 4, 6].map(k => [p.cut[k] / 100 * w, p.cut[k + 1] / 100 * h]), x0 = Math.min(0, ...q.map(a => a[0])), shape = q.map(([a, b]) => `${a - x0}px ${b}px`).join(',');
      d.style.cssText = `left:${x + x0}px;top:${y}px;width:${Math.max(w, ...q.map(a => a[0])) - x0}px;height:${h}px`;
      const art = el('div', 'art', d); art.style.clipPath = `polygon(${shape})`; art.style.backgroundImage = `url(${url(p.image)})`;
      const figures = p.figures.map(f => { const i = el('img', '', art), s = f.h * h; i.alt = ''; i.src = url(`figure-${f.pose}-${bodies[f.who]}`); i.style.cssText = `width:${s}px;height:${s}px;left:${f.at[0] * w - x0 - s / 2}px;top:${f.at[1] * h - s * .95}px`; return { i, f, w, h }; });
      const rain = p.rain && !on.calm ? el('div', 'rain', art) : null; if (rain) rain.style.opacity = p.rain;
      const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = document.createElementNS(ink.namespaceURI, 'polygon'); line.setAttribute('points', q.map(([a, b]) => `${a - x0},${b}`).join(' ')); ink.append(line); d.append(ink);
      return { art, figures };
    });
  }

  // who: { you: 'm' or 'f', partner: 'm' or 'f' }, names: the same with names. button: what the corner button says. done: the comic has gone
  async function play(name, { players = 1, bodies, names = {}, button = 'skip', done } = {}) {
    stop(); const me = on = { name, t: 0, calm: options().calm, names, done, said: null, opened: -1, voices: new Map(), wait: true, fade: 0 };
    root.hidden = false; root.style.opacity = 1; root.classList.toggle('calm', me.calm); subs.textContent = card.textContent = ''; veil.style.cssText = 'opacity:1;background:#000'; paper.replaceChildren();
    root.style.setProperty('--size', options().size); go.textContent = words('cinema.' + button); root.setAttribute('aria-label', words('cinema.' + name)); go.focus();
    const lines = C.scenes[name].panels.flatMap(p => p.lines).filter(l => l.voice && inStory(players)(l));
    // a partner with the same body as you speaks in that body's second voice, so the two can be told apart
    await Promise.all([soon(Promise.all(cast(name, players, bodies).map(picture)), 6), soon(Promise.all(lines.map(async l => { const b = bodies[l.who], twin = l.who === 'partner' && bodies.you === b && l.voice[b + '2']; const v = await sound.loadVoice(twin || l.voice[b]); if (v) me.voices.set(l.id, v); })), 6)]);
    if (on !== me) return; me.time = timeline(C, C.scenes[name], players, l => me.voices.get(l.id)?.duration ?? l.secs); build(name, players, bodies); me.wait = false;
  }
  function stop() { if (!on) return; const was = on; on = null; was.hush?.(); sound.rain(0); root.hidden = true; paper.replaceChildren(); }
  function finish() { if (on && !on.fade) { on.fade = 1e-6; on.hush?.(); sound.rain(0); subs.textContent = ''; } }
  function next() { // on to the next picture
    if (!on || on.wait || on.fade) return; const p = on.time.panels.find(q => q.end > on.t && q.start > on.t); on.hush?.(); const at = p?.start ?? on.time.card?.from; if (at === undefined || at <= on.t) return finish(); on.t = at;
  }

  function title({ words: id, from, to }, t) { // after the last picture: words on black
    if (!card.textContent) { on.hush?.(); sound.rain(0); subs.textContent = ''; veil.style.cssText = 'opacity:1;background:#000'; card.textContent = words('cinema.' + id); }
    card.style.opacity = ease(clamp(Math.min(t - from - C.gapSecs, to - t) / C.moveSecs));
  }

  function step(dt) {
    if (!on) return; const me = on;
    if (me.fade) { me.fade += dt; root.style.opacity = clamp(1 - me.fade / C.gameFadeSecs); if (me.fade >= C.gameFadeSecs) { stop(); me.done?.(); } return; }
    if (me.wait) return; me.t += dt; const { panels, end } = me.time, t = me.t, W = root.clientWidth, H = root.clientHeight; if (t >= end) return finish();
    if (me.time.card && t >= me.time.card.from) return title(me.time.card, t);
    const n = panels.findIndex(p => t < p.end), p = panels[n];
    if (n !== me.opened && t >= (n ? p.start + C.moveSecs * .5 : 0)) { me.opened = n; me.jolt = p.shake || 0; sound.rain(p.rain || 0); if (p.sound) sound[p.sound](1); }
    // the camera
    const along = (q, at) => { const k = me.calm ? 1 : ease(clamp((at - q.open) / (q.end - q.open))), [a, b] = me.calm ? [q.to, q.to] : [q.from, q.to]; return lookAt(q.box, a.map((v, i) => (i === 2 && me.calm ? 1 : mix(v, b[i], k))), W, H); };
    let c = along(p, t); const moved = clamp((t - p.start) / C.moveSecs);
    if (n && moved < 1 && !me.calm) { const a = along(panels[n - 1], panels[n - 1].end), k = ease(moved); c = { x: mix(a.x, c.x, k), y: mix(a.y, c.y, k), s: Math.exp(mix(Math.log(a.s), Math.log(c.s), k)) * (1 - .16 * Math.sin(Math.PI * k)) }; }
    me.jolt = Math.max(0, (me.jolt || 0) - dt * 1.4); const j = options().shake && !me.calm ? me.jolt * me.jolt * 14 : 0;
    paper.style.transform = `translate(${W / 2 + (Math.random() - .5) * j}px,${H / 2 + (Math.random() - .5) * j}px) scale(${c.s}) translate(${-c.x}px,${-c.y}px)`;
    // the pictures: each fades in as the camera comes, and dims when it moves on
    panels.forEach((q, i) => {
      const { art, figures } = me.view[i], from = i ? q.start + C.moveSecs * .35 : 0, up = clamp((t - from) / C.fadeSecs), gone = i < n ? mix(1, C.dim, clamp((t - q.end) / C.moveSecs)) : 1; art.style.opacity = up; art.style.filter = gone < 1 ? `brightness(${gone})` : ''; art.classList.toggle('live', i === n);
      if (i === n || i === n - 1) for (const { i: img, f, w, h } of figures) { const k = f.move && !me.calm ? clamp((t - q.start) / (q.end - q.start)) : 0, m = f.move || [0, 0, 0]; img.style.transform = `translate(${m[0] * w * k}px,${m[1] * h * k}px) rotate(${m[2] * k}deg) scaleX(${f.flip ? -1 : 1})`; }
    });
    // the colour a picture ends in, and out of it again
    const before = panels[n - 1], into = p.veil ? clamp((t - (p.end - C.fadeSecs)) / C.fadeSecs) : 0, out = n ? before.veil ? clamp(1 - (t - p.start) / C.moveSecs) : 0 : clamp(1 - t / C.fadeSecs), col = into ? p.veil : n ? before.veil : '#000000';
    veil.style.opacity = me.calm && col === '#ffffff' ? 0 : Math.max(into, out); if (col) veil.style.background = col;
    // what is said
    const l = p.lines.find(q => t >= q.from && t < q.to);
    if (l?.id !== me.said) {
      me.said = l?.id; me.hush?.(); me.hush = null; subs.className = 'subs' + (l ? ' ' + l.who : ''); subs.textContent = '';
      if (l) { const line = tame(words(['cinema.lines', l.id].join('.'))); subs.textContent = line[0] === '(' ? line : words('cinema.says', { name: me.names[l.who] || words('cinema.' + l.who), text: line }); const v = me.voices.get(l.id); if (v) me.hush = sound.playVoice(v); }
    }
  }
  go.addEventListener('click', e => { e.stopPropagation(); finish(); });
  root.addEventListener('click', () => { next(); go.focus(); });
  addEventListener('keydown', e => { // before the game hears it
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) finish(); } else if (e.key === 'ArrowRight') next(); else if (e.key === 'Tab') { e.preventDefault(); go.focus(); } else if (document.activeElement !== go) go.focus();
  }, true);
  return { play, step, stop, finish, next, get on() { return !!on; }, get covers() { return !!on && !on.fade; }, get time() { return on?.time; }, seek(t) { if (on) on.t = t; }, preload: (name, players, bodies) => cast(name, players, bodies).forEach(picture) };
}
