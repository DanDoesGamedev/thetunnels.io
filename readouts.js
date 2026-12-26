// The readouts pinned to the screen (torch, stamina, noise, fear, heartbeat, air) answer the gestures every DDGD game shares:
// hover or tap for a line of hovertext; right-click, double-click, double tap or long press for the popup. hud.js draws them and
// leaves where they are in view.spots, and draws the long-press ring from view.hold. The words are in text.json `readouts`.
import { make } from './menu.js';

const SWIPE = 10, DOUBLE_MS = 350, TIP_SECS = 2.5, MARGIN = 6; // px, ms, s, px

export function createReadouts({ canvas, view, T, words, value, speak, live, waits, swiped }) {
  // value(name): what it reads now, 0 to 1. live(): is the game being played? waits(): does it stop while you read? swiped(e, from): a finger that landed here moved on, so it was steering
  let tip = null, tipFor = '', tipT = 0, popup = null, held = null, tapped = { name: '', at: 0 };
  const line = name => words(`readouts.${name}.tip`, { n: Math.round(value(name) * 100) }), spot = name => (view.spots?.[name] || [0, 0, 0, 0]).map(v => v / devicePixelRatio);
  const at = e => Object.keys(view.spots || {}).find(name => { const [x, y, w, h] = spot(name); return e.clientX > x - MARGIN && e.clientX < x + w + MARGIN && e.clientY > y - MARGIN && e.clientY < y + h + MARGIN; });
  function beside(el, name) { // under the readout, inside the screen
    const [x, y, w, h] = spot(name), b = el.getBoundingClientRect(); el.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, x + w / 2 - b.width / 2)) + 'px'; el.style.top = Math.min(innerHeight - b.height - 8, y + h + 10) + 'px';
  }
  const untip = () => { tip?.remove(); tip = null; tipFor = ''; };
  function showTip(name, secs = Infinity) {
    if (popup) return; if (tipFor !== name) { untip(); tip = make('div', { className: 'tip' }); tip.setAttribute('role', 'tooltip'); document.body.append(tip); tipFor = name; speak(line(name)); } tipT = secs; tip.textContent = line(name); beside(tip, name);
  }
  function open(name) {
    untip(); close(); held = null; const text = words(`readouts.${name}.text`);
    popup = make('div', { className: 'paper readout' }, make('h3', { textContent: words(`readouts.${name}.name`) }), make('p', { textContent: line(name) }), make('p', { textContent: text }), make('small', { textContent: words(waits() ? 'readouts.close' : 'readouts.closeCoop') }));
    popup.setAttribute('role', 'dialog'); popup.setAttribute('aria-label', words(`readouts.${name}.name`)); document.body.append(popup); beside(popup, name); speak(`${line(name)} ${text}`);
  }
  function close() { popup?.remove(); popup = null; }

  addEventListener('pointerdown', e => { if (popup) { close(); e.preventDefault(); e.stopPropagation(); } }, true); // a press anywhere puts the popup away and does nothing else
  canvas.addEventListener('pointermove', e => {
    if (held?.id === e.pointerId) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > SWIPE && !held.gone) { const from = held; held.gone = true; if (e.pointerType !== 'mouse') swiped(e, from); } return; }
    if (e.pointerType !== 'mouse') return; const name = live() && at(e); if (name) showTip(name); else if (tipT === Infinity) untip();
  });
  canvas.addEventListener('pointerleave', () => { if (tipT === Infinity) untip(); });
  const release = e => {
    if (held?.id !== e.pointerId) return; const { name, gone } = held; held.up = true; if (gone || e.type === 'pointercancel') return;
    const now = performance.now(); if (tapped.name === name && now - tapped.at < DOUBLE_MS) { tapped.at = 0; open(name); } else { tapped = { name, at: now }; showTip(name, e.pointerType === 'mouse' ? Infinity : TIP_SECS); }
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);

  return {
    close, get open() { return !!popup; },
    press(e) { // a pointer went down on the game. True if it was on a readout
      const name = live() && at(e); if (!name) return false; if (e.button === 2) open(name); else if (!e.button) held = { name, id: e.pointerId, x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, k: 0 }; return true;
    },
    step(dt) { // the ring fills while you hold, and drains twice as fast if you let go early. Full, it opens the popup and is gone
      if (!live()) { untip(); close(); held = null; } if (tip) { if ((tipT -= dt) <= 0) untip(); else showTip(tipFor, tipT); }
      if (held) { const step = dt * 1000 / T.long_press_ms; held.k += held.up || held.gone ? -2 * step : step; if (held.k >= 1) open(held.name); else if (held.k <= 0 && (held.up || held.gone)) held = null; }
      view.hold = held && { name: held.name, k: Math.max(0, held.k) };
    },
  };
}
