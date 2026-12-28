// The title screen: Story or Endless, who goes in, alone or together, where to start. Pages are <section class="leaf"> in
// index.html and move past each other in ui.css: what you leave falls away down the tunnel, what comes next arrives from behind you.
// What a choice does is up to game.js, through `on`.
import { cleanLook, randomLook, createPreview } from './look.js';
import { createCards } from './cards.js';

const $ = id => document.getElementById(id), DEEP = { pgMain: 0, pgWho: 1, pgCustom: 1, pgSolo: 2, pgCoop: 2 };
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const reachable = root => [...root.querySelectorAll('button, a[href], input, select')].filter(e => !e.disabled && e.tabIndex >= 0 && e.offsetParent);

export function arrows(e, root) { // arrow keys go to the nearest control that way, on any menu. Returns true if they moved
  const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], at = document.activeElement; if (!way || at?.matches('select, input:not([type=checkbox], [type=range])') || at?.type === 'range' && way[0]) return false;
  const list = reachable(root); if (!list.length) return false; if (!list.includes(at)) { list[0].focus(); return true; }
  const mid = q => { const r = q.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(at); let best = null, score = 1e9;
  for (const q of list) { if (q === at) continue; const [a, b] = mid(q), along = (a - x) * way[0] + (b - y) * way[1], off = Math.abs((a - x) * way[1]) + Math.abs((b - y) * way[0]); if (along > 6 && along + off * 2.5 < score) { score = along + off * 2.5; best = q; } }
  best?.focus(); return !!best;
}

// ---- hover text: with a mouse, with the keyboard, and on a tap ----
let tip = null, tipTimer = 0; const untip = () => { tip?.remove(); tip = null; clearTimeout(tipTimer); };
export function tipOn(el, text) { // text(): the words, or nothing for no tip
  const show = secs => { untip(); const t = text(); if (!t) return; tip = make('div', { className: 'tip', textContent: t }); tip.setAttribute('role', 'tooltip'); document.body.append(tip); const r = el.getBoundingClientRect(), b = tip.getBoundingClientRect(), under = r.bottom + b.height + 8 < innerHeight; tip.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, r.x + r.width / 2 - b.width / 2)) + 'px'; tip.style.top = (under ? r.bottom + 2 : r.top - b.height - 2) + 'px'; if (secs) tipTimer = setTimeout(untip, secs * 1000); };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') untip(); }); el.addEventListener('focus', () => show()); el.addEventListener('blur', untip); el.addEventListener('click', () => show(2.5));
}

export function createTitle({ data, words, art, folder, on }) {
  // on: { sound(), depth(n), look(q), story(level, fresh), endless(), coop(), coopStart(level), leaveCoop(), progress() }. progress() -> what has been reached: see game.js
  let page = 'pgMain', mode = 'story', chosen = 0, part = null, seat = 'pgSolo'; const from = {}; const pages = Object.keys(DEEP).map($), card = createCards(data, { ...art, folder }), drawn = new WeakMap();
  function place() { for (const p of pages) { const d = DEEP[p.id] - DEEP[page], here = p.id === page && !document.body.classList.contains('away'); p.classList.toggle('behind', d < 0 || p.id === page && !here); p.classList.toggle('ahead', d > 0 || !d && p.id !== page); p.inert = !here; } }
  function go(id, back = false) {
    if (id === page) return; untip(); if (!back) from[page] = document.activeElement?.id; page = id; place(); on.depth(DEEP[id]); $(id).scrollTop = 0; const first = back && $(from[id]) || { pgMain: $('btnStory'), pgWho: $('btnSolo'), pgSolo: $('btnStart'), pgCoop: $('btnMake'), pgCustom: $('btnEditor') }[id]; setTimeout(() => { if (page === id && !document.body.classList.contains('away')) first.focus({ preventScroll: true }); }, 80);
  }
  const back = () => { if (page === 'pgMain') return false; on.sound(); if (page === 'pgCoop') on.leaveCoop(); go(DEEP[page] === 1 ? 'pgMain' : 'pgWho', true); return true; };
  for (const b of document.querySelectorAll('#title .back')) b.addEventListener('click', back);

  // ---- first page ----
  function main() {
    const P = on.progress(); $('btnStory').disabled = false; $('storyAt').textContent = P.save ? words('title.storyAt', { n: data.levels[P.at].no, name: data.levels[P.at].title }) : '';
    $('btnEndless').disabled = false; $('btnEndless').setAttribute('aria-disabled', !P.beaten); $('endlessAt').textContent = !P.beaten ? '' : P.best ? words('title.endlessBest', { n: P.best }) : ''; if (P.beaten) $('btnEndless').removeAttribute('aria-description'); else $('btnEndless').setAttribute('aria-description', words('title.endlessLocked'));
  }
  tipOn($('btnEndless'), () => (on.progress().beaten ? '' : words('title.endlessLocked'))); tipOn($('btnCoop'), () => (on.progress().coop ? '' : words('title.coopOff')));
  const choose = m => { on.sound(); mode = m; $('whoHead').textContent = words('look.head'); $('btnCoop').setAttribute('aria-disabled', !on.progress().coop); go('pgWho'); };
  $('btnStory').addEventListener('click', () => choose('story')); $('btnEndless').addEventListener('click', () => { if (on.progress().beaten) choose('endless'); });
  const openCustom = () => { on.custom(); go('pgCustom'); }; $('btnCustom').hidden = !on.making; $('btnCustom').addEventListener('click', () => { on.sound(); openCustom(); });
  $('btnSolo').addEventListener('click', () => { on.sound(); chosen = on.progress().at; seats('pgSolo'); go('pgSolo'); });
  $('btnCoop').addEventListener('click', () => { if (!on.progress().coop) return; on.sound(); openCoop(); });
  const openCoop = () => { chosen = on.progress(true).at; seats('pgCoop'); on.coop(); go('pgCoop'); };

  // ---- who goes in: data/looks.json, one row for each group ----
  const G = data.looks.groups, preview = createPreview($('lookCanvas'), data, folder); let look = cleanLook(data, on.look());
  const worn = () => { preview.show(look); $('lookCanvas').setAttribute('aria-label', `${words('look.picture')}: ${Object.keys(G).map(g => G[g].find(r => r.id === look[g]).name).join(', ')}`); for (const b of document.querySelectorAll('.pick')) { const is = look[b.dataset.g] === b.dataset.id; b.setAttribute('aria-checked', is); } };
  const wear = q => { look = cleanLook(data, q); on.look(look); worn(); };
  $('lookName').maxLength = data.looks.nameLength; $('lookName').placeholder = words('look.nameless'); $('lookName').value = look.name; $('lookName').addEventListener('input', () => wear({ ...look, name: $('lookName').value })); $('lookName').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnSolo').focus(); });
  for (const [g, rows] of Object.entries(G)) {
    const dabs = rows.every(r => r.color), picks = make('div', { className: 'picks' }, ...rows.map(r => { const b = make('button', { className: 'pick' + (dabs ? ' dab' : ''), textContent: dabs ? '' : r.name }); if (dabs) { b.append(make('i')); b.style.setProperty('--dab', r.color); b.title = r.name; b.setAttribute('aria-label', r.name); } b.dataset.g = g; b.dataset.id = r.id; b.setAttribute('role', 'radio'); b.addEventListener('click', () => { on.sound(); wear({ ...look, [g]: r.id }); }); return b; }));
    picks.setAttribute('role', 'radiogroup'); picks.setAttribute('aria-label', words('look.' + g)); $('lookFields').append(make('div', { className: 'field' }, make('span', { textContent: words('look.' + g) }), picks));
  }
  $('btnTurn').addEventListener('click', () => preview.turn(1)); $('btnRandom').addEventListener('click', () => { on.sound(); wear(randomLook(data, look.name)); }); worn();
  { let x = null; const c = $('lookCanvas'); c.style.touchAction = 'pan-y'; c.addEventListener('pointerdown', e => { x = e.clientX; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (x !== null && Math.abs(e.clientX - x) > 26) { preview.turn(e.clientX > x ? 1 : -1); x = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { x = null; }); } // or drag them round

  // ---- where to start: the difficulty, and once the first level is beaten, every level ----
  function seats(id) { // the same choices serve a player alone and the host of a room
    seat = id; const home = id === 'pgCoop' ? $('coopWhere') : $('pgSolo').querySelector('.paper'); home.append($('difficulty'), $('parts'), $('levels')); part = null; levels();
  }
  function levels() {
    const P = on.progress(seat === 'pgCoop'), few = mode === 'endless' || P.open.size < 2; $('title').classList.toggle('few', few); $('pgSolo').classList.toggle('few', few); $('levels').hidden = $('parts').hidden = few; $('soloHead').textContent = words(few ? 'menu.difficulty' : 'levels.head'); chosen = few || !P.open.has(chosen) ? 0 : chosen;
    if (few) return mark(); const parts = [...new Set(data.levels.map(L => L.biome))]; part ??= data.levels[chosen].biome; // a part is a kind of place, in the order the story reaches them
    $('parts').replaceChildren(...parts.map((q, i) => {
      const mine = data.levels.map((L, n) => (L.biome === q ? n : -1)).filter(n => n >= 0), n = data.levels[mine[0]].no.split('.')[0], open = P.open.has(mine[0]), b = make('button', { type: 'button', disabled: !open }, make('small', { textContent: words('levels.part', { n }) }), make('span', { textContent: open ? q.name : words('levels.locked') }));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', q === part); b.setAttribute('aria-label', open ? `${words('levels.part', { n })}: ${q.name}` : words('levels.partLocked', { n })); if (q === part) $('parts').dataset.name = q.name;
      b.addEventListener('click', () => { if (q === part) return; on.sound(); part = q; chosen = mine.includes(P.at) ? P.at : mine.filter(n => P.open.has(n)).at(-1); levels(); $('parts').children[i].focus({ preventScroll: true }); }); return b;
    }));
    $('levels').replaceChildren(...data.levels.flatMap((L, i) => {
      if (L.biome !== part) return [];
      const open = P.open.has(i), c = make('canvas', { width: 344, height: 215 }), time = P.times[L.name], b = make('button', { className: 'level' + (open ? '' : ' locked')}, c, make('b', { textContent: open ? `${L.no} ${L.title}` : words('levels.locked') }));
      if (!open) { b.disabled = true; b.setAttribute('aria-label', words('levels.lockedSpoken', { n: L.no })); return b; }
      b.append(make('small', { textContent: time ? words('levels.best', { time }) : '' })); if (P.save && i === P.at) b.append(make('span', { className: 'here', textContent: words('levels.here') })); b.setAttribute('role', 'radio'); b.dataset.level = i; b.addEventListener('click', () => { on.sound(); chosen = i; mark(); }); b.addEventListener('dblclick', () => { chosen = i; if (seat === 'pgSolo') begin(); }); picture.observe(b); return b;
    }));
    mark();
  }
  const picture = new IntersectionObserver(list => { for (const { target: b, isIntersecting } of list) if (isIntersecting && !drawn.has(b)) { drawn.set(b, 1); picture.unobserve(b); const L = data.levels[b.dataset.level]; card(b.querySelector('canvas'), L); } }, { rootMargin: '200px' });
  function mark() {
    const P = on.progress(seat === 'pgCoop'); for (const b of $('levels').children) b.setAttribute('aria-checked', +b.dataset.level === chosen);
    const name = { n: data.levels[chosen].no, name: data.levels[chosen].title }, text = mode === 'endless' ? words('levels.start') : seat === 'pgSolo' && P.save && chosen === P.at ? words('levels.continue', name) : $('levels').hidden && chosen === 0 ? words('levels.start') : words('levels.startAt', name); $('btnStart').firstElementChild.textContent = $('btnCoopStart').firstElementChild.textContent = text;
  }
  const begin = () => { on.sound(); if (mode === 'endless') on.endless(); else on.story(chosen); };
  $('btnStart').addEventListener('click', begin); $('btnCoopStart').addEventListener('click', () => { on.sound(); on.coopStart(chosen, mode === 'endless'); });

  place();
  return {
    main, back, levels, mark, go, openCoop, openCustom, card, get page() { return page; }, get deep() { return DEEP[page]; }, get mode() { return mode; }, get look() { return look; },
    away(yes) { document.body.classList.toggle('away', yes); place(); }, // a panel lies over the title
    home() { page = 'pgMain'; main(); place(); on.depth(0); },
  };
}
