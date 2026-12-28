// Everything pinned to the screen, for both views. The rules are in design-profile.md: what runs out is a bar, a warning is a
// picture, health is the heartbeat, nothing moves or hides, and no text sits in a box. Reads sim.G and view, changes nothing.
// Sizes are in u, one HUD pixel, which follows the "Text and meter size" setting.
// The colours are the diary's: bone and lamp ochre, and paints a survivor could have mixed.
const BONE = '#e8dfc4', GOLD = '#e6a63f', RED = '#ec5a41', MOSS = '#9cab62', SAGE = '#a9c08a', SLATE = '#93bcc0', INK = '#1d1108', DARK = '#05070c', TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const headFont = view => (view.opts.plainFont ? 'system-ui, sans-serif' : 'Fell,serif');
export const hudFont = view => (view.opts.plainFont ? 'system-ui, sans-serif' : 'Alegreya,serif'); // Settings > Accessibility > Plain letters

// ---- glyphs, each drawn in a 24 x 24 square ----
const BOOT = () => new Path2D('M7 2h7v9.5c0 1.6 1.2 2.3 3 2.8l2.6.7c1.6.5 2.4 1.6 2.4 3.2V20H4.5v-4.5C5.7 13 7 10.5 7 7z M4.5 21.200h17.500v1.800H4.500z');
const LUNGS = () => new Path2D('M11 2h2v7.200c3-2.6 5.2-1.7 6.7 1.5 1.7 3.7 2.3 7 1.8 9.5-.5 2-3 1.9-5 .7-2.2-1.3-2.9-3-2.9-5.600v-3.500h-3.200v3.500c0 2.6-.7 4.3-2.9 5.6-2 1.2-4.5 1.3-5-.7-.5-2.5.1-5.8 1.8-9.500C5.8 7.5 8 6.6 11 9.200z');
let boot, lungs, pen = BONE; // pen: what a glyph is drawn with
const shape = (c, path, col) => { c.fillStyle = col; c.fill(path); };
const eye = c => { c.strokeStyle = pen; c.fillStyle = pen; c.lineWidth = 1.9; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(2, 16.5); c.quadraticCurveTo(12, 7.5, 22, 16.5); c.quadraticCurveTo(12, 25, 2, 16.5); c.stroke(); c.beginPath(); c.arc(12, 16.3, 2.6, 0, TAU); c.fill(); };
export const GLYPHS = {
  noise(c, v) { // rings spreading over the floor from a footfall, like the ones round your feet
    c.fillStyle = pen; c.beginPath(); c.ellipse(12, 14, 2.6, 1.7, 0, 0, TAU); c.fill(); const a = c.globalAlpha;
    for (let i = 0; i < 3; i++) { const on = clamp(v * 3 - i); c.strokeStyle = on > .05 ? (i === 2 ? RED : '#9cc4ff') : pen; c.lineWidth = 1.2 + on; c.globalAlpha = a * (.3 + .7 * on); c.beginPath(); c.ellipse(12, 14, 5 + i * 3.1, 3 + i * 1.95, 0, 0, TAU); c.stroke(); } c.globalAlpha = a;
  },
  fear(c, v, high) { // the eye opens, the pupil shrinks
    const o = 1.6 + 7.4 * clamp(v), lid = () => { c.beginPath(); c.moveTo(1, 12); c.quadraticCurveTo(12, 12 - o * 1.7, 23, 12); c.quadraticCurveTo(12, 12 + o * 1.7, 1, 12); c.closePath(); };
    lid(); c.fillStyle = high ? '#ffe9e4' : pen; c.fill(); c.save(); c.clip(); c.fillStyle = high ? RED : '#6a4a86'; c.beginPath(); c.arc(12, 12, 5, 0, TAU); c.fill(); c.fillStyle = DARK; c.beginPath(); c.arc(12, 12, 3.3 - 2 * clamp(v), 0, TAU); c.fill(); c.restore(); lid(); c.strokeStyle = high ? RED : pen; c.lineWidth = 1.3; c.stroke();
  },
  stamina(c, tired) { shape(c, boot ??= BOOT(), tired ? '#e08a5a' : pen); },
  lightSight(c) { eye(c); c.beginPath(); for (const a of [-2.3, -1.57, -.84]) { c.moveTo(12 + Math.cos(a) * 11, 17 + Math.sin(a) * 11); c.lineTo(12 + Math.cos(a) * 15, 17 + Math.sin(a) * 15); } c.stroke(); }, // an eye under rays, and an eye under a moon
  darkSight(c) { eye(c); c.fillStyle = pen; c.beginPath(); c.arc(12, 4.5, 4, -.6, 2.7); c.arc(13.4, 3.1, 3.7, 2.5, -.4, true); c.fill(); },
  hearing(c) { c.strokeStyle = pen; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(6.5, 10); c.bezierCurveTo(6, 0, 19, 0, 18.5, 9.5); c.bezierCurveTo(18, 14, 14, 14, 13.5, 18.5); c.bezierCurveTo(13, 22.5, 8, 22.5, 7.5, 18.5); c.moveTo(10, 10); c.bezierCurveTo(10, 5, 15, 5, 15, 9); c.bezierCurveTo(15, 12, 11.5, 12, 11.5, 15); c.stroke(); },
  harm(c) { c.fillStyle = pen; c.beginPath(); c.moveTo(3, 4); c.quadraticCurveTo(12, 8.5, 21, 4); c.lineTo(18.5, 20); c.lineTo(14.5, 9); c.lineTo(9.5, 9); c.lineTo(5.5, 20); c.closePath(); c.fill(); }, // fangs
  fright(c) { c.fillStyle = pen; c.beginPath(); c.moveTo(9, 2); c.lineTo(16, 2); c.lineTo(13.5, 15.5); c.lineTo(10.5, 15.5); c.closePath(); c.fill(); c.beginPath(); c.arc(12, 20, 2.3, 0, TAU); c.fill(); },
  page(c) { c.strokeStyle = pen; c.lineWidth = 1.9; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(5, 2.5); c.lineTo(15, 2.5); c.lineTo(19.5, 7); c.lineTo(19.5, 21.5); c.lineTo(5, 21.5); c.closePath(); for (const [y, to] of [[10, 16], [13.5, 16], [17, 12.5]]) { c.moveTo(8.5, y); c.lineTo(to, y); } c.stroke(); },
  beast(c) { c.fillStyle = pen; c.beginPath(); c.moveTo(3, 21.5); c.bezierCurveTo(3, 8, 5, 6, 6, 1.5); c.lineTo(10, 6); c.lineTo(14, 6); c.lineTo(18, 1.5); c.bezierCurveTo(19, 6, 21, 8, 21, 21.5); c.lineTo(16.5, 18); c.lineTo(12, 21.5); c.lineTo(7.5, 18); c.closePath(); c.moveTo(7, 11); c.lineTo(10.5, 13.5); c.lineTo(7.5, 14); c.closePath(); c.moveTo(17, 11); c.lineTo(16.5, 14); c.lineTo(13.5, 13.5); c.closePath(); c.fill('evenodd'); },
  cave(c) { c.fillStyle = pen; c.beginPath(); c.moveTo(1, 22); c.lineTo(3.5, 9); c.lineTo(9, 3); c.lineTo(16, 2.5); c.lineTo(21, 9.5); c.lineTo(23, 22); c.lineTo(17, 22); c.bezierCurveTo(17.5, 13, 15, 9.5, 12, 9.5); c.bezierCurveTo(8.5, 9.5, 6.8, 13, 7, 22); c.closePath(); c.fill(); },
  stairs(c) { c.strokeStyle = pen; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(2.5, 21); c.lineTo(7.5, 21); c.lineTo(7.5, 15.5); c.lineTo(12.5, 15.5); c.lineTo(12.5, 10); c.lineTo(17.5, 10); c.lineTo(17.5, 4.5); c.lineTo(22, 4.5); c.stroke(); },
  clock(c) { c.strokeStyle = pen; c.lineWidth = 2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.arc(12, 12, 9.5, 0, TAU); c.moveTo(12, 6); c.lineTo(12, 12.5); c.lineTo(16, 15); c.stroke(); },
  help(c) { // a lantern, for whoever is new down here
    c.strokeStyle = c.fillStyle = pen; c.lineWidth = 1.9; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.arc(12, 5.5, 4, Math.PI, 0); c.moveTo(6.5, 8.500); c.lineTo(17.5, 8.500); c.moveTo(7.5, 8.500); c.lineTo(6, 19); c.moveTo(16.5, 8.500); c.lineTo(18, 19); c.moveTo(5, 21.5); c.lineTo(19, 21.5); c.lineTo(18, 19); c.lineTo(6, 19); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(12, 10.5); c.bezierCurveTo(16, 14.5, 14.5, 17.5, 12, 17.5); c.bezierCurveTo(9.5, 17.5, 8, 14.5, 12, 10.5); c.fill();
  },
  air(c, low) { shape(c, lungs ??= LUNGS(), low ? RED : pen); },
  torch(c, on) { // a hand torch, with its beam when lit
    c.fillStyle = pen; c.beginPath(); c.roundRect(1, 9.5, 10, 5, 1.5); c.fill(); c.beginPath(); c.moveTo(11, 9.5); c.lineTo(15, 7); c.lineTo(15, 17); c.lineTo(11, 14.5); c.fill();
    if (on) { c.strokeStyle = GOLD; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); for (const [a, b, d, e] of [[17.5, 12, 23, 12], [17.2, 8.6, 21.8, 6], [17.2, 15.4, 21.8, 18]]) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); }
  },
  hand(c) { // an open palm, pushing
    c.strokeStyle = pen; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 2.8; c.beginPath(); for (const [x, y, z] of [[8, 5.5, 12], [11.4, 3.2, 12], [14.8, 3.8, 12], [18, 6.5, 13]]) { c.moveTo(x, y); c.lineTo(x, z); } c.moveTo(4, 12); c.lineTo(8, 16.5); c.stroke(); c.fillStyle = pen; c.beginPath(); c.roundRect(6.6, 11, 12.8, 10.5, 4); c.fill();
  },
  drop(c) { c.strokeStyle = pen; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(12, 3); c.lineTo(12, 14); c.moveTo(7, 9.5); c.lineTo(12, 14.5); c.lineTo(17, 9.5); c.moveTo(4, 20); c.lineTo(20, 20); c.stroke(); },
  swap(c) { c.strokeStyle = pen; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(4, 8); c.lineTo(19, 8); c.lineTo(15, 4); c.moveTo(20, 16); c.lineTo(5, 16); c.lineTo(9, 20); c.stroke(); }
};
export function glyph(c, name, x, y, size, ...a) { c.save(); c.translate(x, y); c.scale(size / 24, size / 24); GLYPHS[name](c, ...a); c.restore(); }
export function inked(c, ...a) { pen = INK; try { glyph(c, ...a); } finally { pen = BONE; } } // on paper: in ink

export const drained = (T, view) => (view.drain ? clamp(1 - (view.now - view.drain.at) / T.drainFlashSecs) : 0); // 1 when something has just taken torch charge, then falls to 0
export const sputter = (T, battery, now, calm) => (battery >= T.batteryWarnAt ? 1 : calm ? .7 : .62 + .38 * Math.sin(now * 40) * Math.random()); // how bright a torch shines: on its last pip it flickers
export const ringAlpha = (T, q) => { const [a, b] = T.ringAlpha, k = clamp((q.loud - T.ringMinLoud) / (1 - T.ringMinLoud)); return (a + (b - a) * k) * (1 - q.t / T.ringSecs); }; // a quiet sound is a faint ring

export function createHud({ T, itemDefs, G, drawItem, words }) {
  // text that can be read on anything: a dark edge round the letters in place of a box
  let bold = false; const say = (c, t, x, y, col, u) => { c.lineJoin = 'round'; c.lineWidth = (bold ? 6 : 3.5) * u; c.strokeStyle = bold ? '#000' : DARK + 'd0'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
  const capW = (c, k, fs) => Math.max(fs * 1.35, c.measureText(k).width + fs * .7);
  function cap(c, k, x, y, fs, u) { // a key, drawn as a key. x is its left edge, y the text baseline
    const w = capW(c, k, fs), h = fs * 1.35, top = y - fs * 1.02; c.fillStyle = DARK + 'cc'; c.strokeStyle = BONE + 'aa'; c.lineWidth = 1.2 * u; c.beginPath(); c.roundRect(x, top, w, h, 3 * u); c.fill(); c.stroke(); const al = c.textAlign; c.textAlign = 'center'; c.fillStyle = BONE; c.fillText(k, x + w / 2, y); c.textAlign = al; return w;
  }
  const bits = w => w.split(/(‹[^›]+›)/).filter(Boolean), isCap = b => b[0] === '‹', bitW = (c, b, fs, u) => (isCap(b) ? capW(c, b.slice(1, -1), fs) + 3 * u : c.measureText(b).width); // ‹E› in a line is the E key
  function lines(c, text, maxW, fs, u) { const sp = c.measureText(' ').width, out = [{ w: 0, words: [] }]; for (const t of text.split(' ')) { const b = bits(t), w = b.reduce((s, q) => s + bitW(c, q, fs, u), 0); let l = out.at(-1); if (l.words.length && l.w + sp + w > maxW) out.push(l = { w: 0, words: [] }); l.w += (l.words.length ? sp : 0) + w; l.words.push(b); } return out; }
  function paragraph(c, text, cx, foot, fs, col, maxW, u) { // centred, last line on `foot`; returns the space above it
    const L = lines(c, text, maxW, fs, u), lh = fs * 1.4, sp = c.measureText(' ').width; c.textAlign = 'left';
    L.forEach((l, i) => { let x = cx - l.w / 2; const y = foot - (L.length - 1 - i) * lh; for (const word of l.words) { for (const b of word) { if (isCap(b)) x += cap(c, b.slice(1, -1), x, y, fs, u) + 3 * u; else { say(c, b, x, y, col, u); x += c.measureText(b).width; } } x += sp; } }); return foot - L.length * lh;
  }
  const ring = (c, x, y, r, col, alpha, w) => { c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = 1.5 * w; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.restore(); }, knob = (c, x, y, r, col) => { c.fillStyle = col + '88'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const ease = { noise: 0, fear: 0, stamina: 0, air: 0, torch: 0, ring: 0 }; let was = 0;

  return function hud(ctx, W, H, u, view, cx, cy, s) { // cx, cy: your feet on screen. s: about how tall you are
    const FONT = hudFont(view); bold = view.opts.contrast;
    const dpr = devicePixelRatio || 1, pad = 14 * dpr, still = view.opts.calm, blink = still ? 1 : .55 + .45 * Math.sin(view.now * 9);
    if (G.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, G.fade)})`; ctx.fillRect(0, 0, W, H); }
    const breath = G.stamina / T.staminaMax; ease.ring += ((breath < .995 && G.state === 'play' ? 1 : 0) - ease.ring) * .12; if (ease.ring > .02 && cx != null) { // your breath, as a ring on the ground at your feet
      const rx = s * T.hudRing.width, ry = rx * T.hudRing.flat, bit = (to, col, a, w) => { ctx.globalAlpha = a * ease.ring; ctx.strokeStyle = col; ctx.lineWidth = w * u; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -TAU / 4, -TAU / 4 + TAU * to); ctx.stroke(); };
      bit(1, BONE, .16, 2.4); if (breath > .01) bit(breath, G.tired ? '#d98350' : BONE, T.hudRing.alpha, 2.4); ctx.globalAlpha = 1;
    }
    if (view.aimStick) { const st = view.aimStick, x = st.ox * dpr, y = st.oy * dpr, r = T.stick.aimRadius * dpr; ring(ctx, x, y, r, GOLD, .33, dpr); knob(ctx, x + st.x * r, y + st.y * r, 12 * dpr, GOLD); } // right thumb: aims
    if (view.stick) { // left thumb: inside the small circle you sneak, out to the ring you walk, past it you run. The part you are in is brighter
      const st = view.stick, S = T.stick, x = st.ox * dpr, y = st.oy * dpr, r = S.radius * dpr, runs = st.gait === 'run', col = runs && G.tired ? '#e08a5a' : BONE;
      ctx.fillStyle = BONE + (st.gait === 'sneak' ? '40' : '1c'); ctx.beginPath(); ctx.arc(x, y, r * S.sneak, 0, TAU); ctx.fill(); ring(ctx, x, y, r * S.sneak, BONE, st.gait === 'sneak' ? .8 : .35, dpr);
      ring(ctx, x, y, r, col, runs ? .9 : st.gait === 'walk' ? .6 : .33, dpr * (runs ? 2 : 1)); const out = runs ? S.run : 1; knob(ctx, x + st.x * r * out, y + st.y * r * out, 16 * dpr, col);
    }
    view.map?.draw(ctx, W, H, u, view); ctx.save(); ctx.textBaseline = 'alphabetic';

    // Left, your life: the heartbeat, and your air under water. Right, what runs out, as bars. Under them the two warnings, as pictures.
    // Nothing moves or hides: what is not changing is dimmer, in the same place. Names show at the start of a game, then only as a warning.
    const teach = view.opts.hints && !G.endless && G.level === 0 && G.levelTime < T.hudTeachSecs, near = 1 - Math.exp(-clamp(view.now - was) * 8); was = view.now;
    const lit = (name, on, alarm) => { ease[name] += ((on || alarm || teach || bold ? 1 : T.hudIdle) - ease[name]) * near; ctx.globalAlpha = ease[name] * (alarm ? .7 + .3 * blink : 1); };
    const cells = 5, gap = 2 * u, tw = 57 * u, tx = W - pad - tw - 3 * u, small = `italic 600 ${11 * u}px ${FONT}`;
    const trough = (x, y, h, alarm) => { ctx.fillStyle = DARK + 'b0'; ctx.fillRect(x, y, tw, h); ctx.strokeStyle = alarm ? RED : BONE; ctx.lineCap = 'round'; // ruled by hand, twice over, with the corners overshot
      for (const [w, o] of [[1.3, 0], [.6, .8]]) { const L = x - o * u, R = x + tw + o * u, A = y + o * u * .6, B = y + h - o * u * .4; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(L - 1.6 * u, A + .3 * u); ctx.lineTo(R + u, A - .4 * u); ctx.moveTo(R + .2 * u, A - 1.4 * u); ctx.lineTo(R - .3 * u, B + 1.3 * u); ctx.moveTo(R + 1.5 * u, B - .2 * u); ctx.lineTo(L - u, B + .4 * u); ctx.moveTo(L + .2 * u, B + 1.4 * u); ctx.lineTo(L - .3 * u, A - u); ctx.stroke(); }
    };
    const bar = (icon, x, y, v, col, alarm, text) => { trough(x, y, 10 * u, alarm); ctx.fillStyle = col; ctx.fillRect(x + gap, y + gap, (tw - gap * 2) * clamp(v), 6 * u); glyph(ctx, icon, x - 24 * u, y - 4 * u, 18 * u, alarm); if (text) { ctx.font = small; ctx.textAlign = 'right'; say(ctx, text, x - 29 * u, y + 8.5 * u, alarm ? '#ffb0a6' : BONE, u); } };

    const hurt = G.hp < T.healthMax, ex = pad + 54 * dpr, ew = 92 * u, ey = pad + 24 * u, tint = hurt ? RED : SAGE, fade = ctx.createLinearGradient(ex, 0, ex + ew, 0); fade.addColorStop(0, tint + '00'); fade.addColorStop(.5, tint + '99'); fade.addColorStop(1, tint);
    ctx.strokeStyle = fade; ctx.lineWidth = (hurt ? 2.2 : 1.7) * u; ctx.lineJoin = 'round'; ctx.beginPath(); const from = 140 - view.ecg.length; view.ecg.forEach((v, i) => ctx.lineTo(ex + (from + i) / 140 * ew, ey - v * 16 * u)); ctx.stroke();
    const spots = view.spots = { life: [ex, ey - 16 * u, ew, 30 * u] }; // where each readout is, for readouts.js
    if (G.layer === 'under') { const air = G.o2 / T.o2Max, low = air < .25; spots.air = [ex, ey + 10 * u, ew, 18 * u]; lit('air', true, low); bar('air', ex + 24 * u, ey + 14 * u, air, low ? RED : SLATE, low); }

    if (view.partnerHp) { // theirs, under yours: smaller, with their name on it, and never a sound
      const bad = view.partnerHp < T.healthMax, y = ey + (G.layer === 'under' ? 46 : 32) * u, w = 34 * u, col = bad ? RED : SAGE; ctx.globalAlpha = bad ? 1 : .7; ctx.strokeStyle = col; ctx.lineWidth = 1.3 * u; ctx.beginPath();
      for (let i = 0; i <= 40; i++) { const k = (i / 20 + (still ? 0 : view.now * (bad ? 1.7 : 1))) % 1; ctx.lineTo(ex + i / 40 * w, y - (k < .08 ? k / .08 : k < .16 ? 2 - k / .08 * 1.5 : k < .24 ? k / .16 - 1.5 : 0) * 8 * u); } ctx.stroke();
      ctx.font = `italic 600 ${11 * u}px ${FONT}`; ctx.textAlign = 'left'; say(ctx, view.partnerName, ex + w + 6 * u, y + 3 * u, bad ? '#ffb0a6' : BONE, u); ctx.globalAlpha = 1; spots.partner = [ex, y - 10 * u, w + 60 * u, 18 * u];
    }

    const low = G.battery < T.batteryWarnAt, ty = pad, cw = (tw - gap * (cells + 1)) / cells, left = G.battery / T.batteryMax * cells, robbed = drained(T, view), had = robbed ? view.drain.had / T.batteryMax * cells : 0; lit('torch', G.torchOn || robbed, low);
    trough(tx, ty, 17 * u, low || robbed); ctx.fillStyle = low ? RED : BONE; ctx.fillRect(tx + tw, ty + 5 * u, 3 * u, 7 * u); ctx.fillStyle = low ? RED : GOLD; for (let i = 0; i < cells; i++) ctx.fillRect(tx + gap + i * (cw + gap), ty + gap, cw * clamp(left - i), 13 * u);
    if (robbed) { ctx.save(); ctx.globalAlpha = Math.min(1, robbed * 1.6) * (still ? 1 : .6 + .4 * Math.sin(view.now * 28)); ctx.fillStyle = RED; for (let i = 0; i < cells; i++) { const a = clamp(left - i), b = clamp(had - i); if (b > a) ctx.fillRect(tx + gap + i * (cw + gap) + cw * a, ty + gap, cw * (b - a), 13 * u); } ctx.restore(); } // what was just taken
    glyph(ctx, 'torch', tx - 28 * u, ty - 3 * u, 23 * u, G.torchOn && G.battery > 0); if (teach) { ctx.font = small; ctx.textAlign = 'right'; say(ctx, words('torch'), tx - 32 * u, ty + 12 * u, BONE, u); }
    spots.torch = [tx - 28 * u, ty, tw + 31 * u, 17 * u]; spots.stamina = [tx - 24 * u, ty + 20 * u, tw + 24 * u, 18 * u];
    const st = G.stamina / T.staminaMax; lit('stamina', st < .98, G.tired); bar('stamina', tx, ty + 24 * u, st, G.tired ? '#d98350' : MOSS, G.tired, G.tired ? words('tired') : teach && words('stamina'));

    const size = 24 * u, gy = ty + 39 * u, scared = G.fear > T.fearThreshold; ctx.textAlign = 'center'; ctx.font = small;
    for (const [name, v, bad, x, warn, title] of [['noise', G.noiseLevel, G.noiseLevel > .7, tx + 2 * u, 'loud', 'noise'], ['fear', G.fear, scared, tx + tw - 26 * u, 'afraid', 'fear']]) { spots[name] = [x, gy, size, size]; lit(name, v > .06, name === 'fear' && bad); if (name === 'fear') { ctx.globalAlpha *= teach ? 1 : .4 + .6 * v; ctx.shadowColor = RED; ctx.shadowBlur = 16 * u * v; } glyph(ctx, name, x, gy, size, v, bad); ctx.shadowBlur = 0; if (bad || teach) say(ctx, words(bad ? warn : title), x + size / 2, gy + size + 9 * u, bad ? '#ffb0a6' : BONE, u); }
    ctx.globalAlpha = 1;
    if (view.hold && spots[view.hold.name]) { const { name, k } = view.hold, [x, y, w, h] = spots[name], r = Math.min(w, h) * .42; ctx.save(); ctx.globalAlpha = .35 + .65 * k; ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, -TAU / 4, TAU * (k - .25)); ctx.stroke(); ctx.restore(); } // the long press, filling

    // your free hand. On a touch screen it is on the buttons themselves
    if (!view.touch) {
      const held = itemDefs[G.held], hx = pad + 16 * u, hy = H - pad - 16 * u; if (held) drawItem(ctx, held, hx, hy, 16 * u); else glyph(ctx, 'hand', hx - 12 * u, hy - 12 * u, 24 * u);
      ctx.font = `${12 * u}px ${FONT}`; ctx.textAlign = 'left'; let x = hx + 26 * u; for (const [key, what] of view.actKeys || []) { x += cap(ctx, key, x, hy + 4 * u, 12 * u, u) + 6 * u; ctx.globalAlpha = .85; say(ctx, what, x, hy + 4 * u, BONE, u); ctx.globalAlpha = 1; x += ctx.measureText(what).width + 14 * u; }
    }
    if (G.near) { ctx.font = `${12 * u}px ${FONT}`; const tx = words(view.touch ? 'swapTouch' : 'swapKey', { key: view.dropKey, item: G.near.def.name }); paragraph(ctx, tx, cx, cy + 24 * u, 12 * u, BONE, W, u); }

    // what you think, over your head
    ctx.textAlign = 'center'; view.chat.slice(-2).forEach((c, i, l) => { ctx.font = `italic ${(c.soft ? 11 : 13) * u}px ${FONT}`; const w = ctx.measureText(c.t).width / 2 + pad; ctx.globalAlpha = clamp((T.chatSecs - c.age) / 1.5) * (i < l.length - 1 ? .5 : 1) * (c.soft ? .75 : 1); say(ctx, c.t, clamp(cx, w, W - w), cy - s * .78 - (l.length - 1 - i) * 18 * u, '#ffd7a8', u); });

    // everything the game tells you, in one place: low in the middle, clear of the touch buttons on an upright phone
    const maxW = Math.min(W - 2 * pad - (view.touch && W > H ? 300 * dpr : 0), 440 * u), narrow = !view.touch && W / 2 - maxW / 2 < 200 * u; // narrow window: stay above the keys
    let foot = H - (view.touch && W < H ? 206 : narrow ? 56 : 26) * dpr - (view.touch && W < H ? 0 : (view.lift || 0) * dpr);
    if (view.bannerT > 0) { ctx.globalAlpha = Math.min(1, view.bannerT * 2); ctx.font = `${15 * u}px ${FONT}`; foot = paragraph(ctx, view.banner, cx0(W), foot, 15 * u, '#f5e9c0', maxW, u) - 2 * u; if (view.bannerHead) { ctx.font = `${26 * u}px ${headFont(view)}`; foot = paragraph(ctx, view.bannerHead, cx0(W), foot, 26 * u, '#f0dfb8', maxW, u); } foot -= 6 * u; }
    if (view.hintT > 0) { ctx.globalAlpha = Math.min(1, view.hintT * 2, (T.hintSecs - view.hintT) * 4 + .05); ctx.font = `${14 * u}px ${FONT}`; foot = paragraph(ctx, view.hint, cx0(W), foot, 14 * u, BONE, maxW, u) - 6 * u; }
    ctx.font = `italic ${13 * u}px ${FONT}`; for (const c of [...view.caps].reverse()) { ctx.globalAlpha = Math.min(1, (T.captionSecs - c.age) * 2); foot = paragraph(ctx, c.text, cx0(W), foot, 13 * u, '#ffc9c9', maxW, u); }
    ctx.restore();
  };
}
const cx0 = W => W / 2;
