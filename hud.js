// Everything pinned to the screen, for both views. The rule: show a thing, not a label. A body for health, battery cells for the
// torch, an eye for fear. Meters stay faint until they matter, and no text sits in a box. Reads sim.G and view, changes nothing.
// Sizes are in u, one HUD pixel, which follows the "Text and meter size" setting.
const BONE = '#e8dfc4', GOLD = '#f5c542', RED = '#ff5a4d', DARK = '#05070c', TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const FONT = 'system-ui, sans-serif';

// ---- glyphs, each drawn in a 24 x 24 square ----
const BOOT = () => new Path2D('M7 2h7v9.5c0 1.6 1.2 2.3 3 2.8l2.6.7c1.6.5 2.4 1.6 2.4 3.2V20H4.5v-4.5C5.7 13 7 10.5 7 7z M4.5 21.200h17.500v1.800H4.500z');
const LUNGS = () => new Path2D('M11 2h2v7.200c3-2.6 5.2-1.7 6.7 1.5 1.7 3.7 2.3 7 1.8 9.5-.5 2-3 1.9-5 .7-2.2-1.3-2.9-3-2.9-5.600v-3.500h-3.200v3.500c0 2.6-.7 4.3-2.9 5.6-2 1.2-4.5 1.3-5-.7-.5-2.5.1-5.8 1.8-9.500C5.8 7.5 8 6.6 11 9.200z');
let boot, lungs;
function filled(c, path, v, col) { c.lineWidth = 1.2; c.strokeStyle = BONE; c.fillStyle = '#05070c99'; c.fill(path); c.stroke(path); c.save(); c.clip(path); c.fillStyle = col; c.fillRect(0, 24 - 22 * clamp(v) - 1, 24, 24); c.restore(); }
export const GLYPHS = {
  noise(c, v) { // rings spreading over the floor from a footfall, like the ones round your feet
    c.fillStyle = BONE; c.beginPath(); c.ellipse(12, 14, 2.6, 1.7, 0, 0, TAU); c.fill(); const a = c.globalAlpha;
    for (let i = 0; i < 3; i++) { const on = clamp(v * 3 - i); c.strokeStyle = on > .05 ? (i === 2 ? RED : '#9cc4ff') : BONE; c.lineWidth = 1.2 + on; c.globalAlpha = a * (.3 + .7 * on); c.beginPath(); c.ellipse(12, 14, 5 + i * 3.1, 3 + i * 1.95, 0, 0, TAU); c.stroke(); } c.globalAlpha = a;
  },
  fear(c, v, high) { // the eye opens, the pupil shrinks
    const o = 1.6 + 7.4 * clamp(v), lid = () => { c.beginPath(); c.moveTo(1, 12); c.quadraticCurveTo(12, 12 - o * 1.7, 23, 12); c.quadraticCurveTo(12, 12 + o * 1.7, 1, 12); c.closePath(); };
    lid(); c.fillStyle = high ? '#ffe9e4' : BONE; c.fill(); c.save(); c.clip(); c.fillStyle = high ? RED : '#6a4a86'; c.beginPath(); c.arc(12, 12, 5, 0, TAU); c.fill(); c.fillStyle = DARK; c.beginPath(); c.arc(12, 12, 3.3 - 2 * clamp(v), 0, TAU); c.fill(); c.restore(); lid(); c.strokeStyle = high ? RED : BONE; c.lineWidth = 1.3; c.stroke();
  },
  stamina(c, v, tired) { filled(c, boot ??= BOOT(), v, tired ? '#c0623a' : '#8fbf7a'); },
  air(c, v, low) { filled(c, lungs ??= LUNGS(), v, low ? RED : '#7fd0ee'); },
  torch(c, on) { // a hand torch, with its beam when lit
    c.fillStyle = BONE; c.beginPath(); c.roundRect(1, 9.5, 10, 5, 1.5); c.fill(); c.beginPath(); c.moveTo(11, 9.5); c.lineTo(15, 7); c.lineTo(15, 17); c.lineTo(11, 14.5); c.fill();
    if (on) { c.strokeStyle = GOLD; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); for (const [a, b, d, e] of [[17.5, 12, 23, 12], [17.2, 8.6, 21.8, 6], [17.2, 15.4, 21.8, 18]]) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); }
  },
  hand(c) { // an open palm, pushing
    c.strokeStyle = BONE; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 2.8; c.beginPath(); for (const [x, y, z] of [[8, 5.5, 12], [11.4, 3.2, 12], [14.8, 3.8, 12], [18, 6.5, 13]]) { c.moveTo(x, y); c.lineTo(x, z); } c.moveTo(4, 12); c.lineTo(8, 16.5); c.stroke(); c.fillStyle = BONE; c.beginPath(); c.roundRect(6.6, 11, 12.8, 10.5, 4); c.fill();
  },
  run(c) { c.fillStyle = BONE; c.fill(boot ??= BOOT()); c.strokeStyle = BONE; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); for (const [y, l] of [[7, 3.5], [11, 2.5], [15, 1.5]]) { c.moveTo(.8, y); c.lineTo(.8 + l, y); } c.stroke(); },
  drop(c) { c.strokeStyle = BONE; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(12, 3); c.lineTo(12, 14); c.moveTo(7, 9.5); c.lineTo(12, 14.5); c.lineTo(17, 9.5); c.moveTo(4, 20); c.lineTo(20, 20); c.stroke(); },
  swap(c) { c.strokeStyle = BONE; c.lineWidth = 2.2; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(4, 8); c.lineTo(19, 8); c.lineTo(15, 4); c.moveTo(20, 16); c.lineTo(5, 16); c.lineTo(9, 20); c.stroke(); }
};
export function glyph(c, name, x, y, size, ...a) { c.save(); c.translate(x, y); c.scale(size / 24, size / 24); GLYPHS[name](c, ...a); c.restore(); }

function body(c, x, y, h, lost, hurt) { // you, 24 wide by 48 tall, with what they took from you
  c.save(); c.translate(x, y); c.scale(h / 48, h / 48); c.lineCap = 'round'; c.lineJoin = 'round'; const limb = (a, w, gone, stub) => { c.lineWidth = w; c.strokeStyle = BONE; const p = pts => { c.beginPath(); pts.forEach(([X, Y], i) => (i ? c.lineTo(X, Y) : c.moveTo(X, Y))); c.stroke(); };
    if (!gone) return p(a); p([a[0], stub]); c.strokeStyle = RED; c.lineWidth = w * .9; p([stub, stub]); c.lineWidth = 1.2; c.setLineDash([.1, 2.8]); c.globalAlpha *= .8; p([stub, ...a.slice(1)]); c.globalAlpha /= .8; c.setLineDash([]); };
  c.fillStyle = BONE; c.beginPath(); c.arc(12, 5.5, 4.3, 0, TAU); c.fill(); c.beginPath(); c.moveTo(6.5, 12); c.quadraticCurveTo(12, 9.8, 17.5, 12); c.lineTo(16, 28); c.lineTo(8, 28); c.closePath(); c.fill();
  limb([[6.5, 13.5], [3.5, 21], [3.5, 28]], 3.2, false); limb([[17.5, 13.5], [20.5, 21], [20.5, 28]], 3.2, lost === 'arm', [18.8, 16.5]);
  limb([[9.8, 28], [9, 37], [8.6, 46]], 4, false); limb([[14.2, 28], [15, 37], [15.4, 46]], 4, lost === 'leg', [14.6, 31.5]);
  if (lost === 'chunk') { c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(17.6, 13, 4.2, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; c.strokeStyle = RED; c.lineWidth = 1.8; c.beginPath(); c.arc(17.6, 13, 4.2, Math.PI * .55, Math.PI * 1.15); c.stroke(); }
  else if (hurt && !lost) { c.strokeStyle = RED; c.lineWidth = 1.8; c.beginPath(); c.moveTo(9, 16); c.lineTo(14, 23); c.stroke(); }
  c.restore();
}

export function createHud({ T, itemDefs, G, drawItem }) {
  // text that can be read on anything: a dark edge round the letters in place of a box
  const say = (c, t, x, y, col, u) => { c.lineJoin = 'round'; c.lineWidth = 3.5 * u; c.strokeStyle = DARK + 'd0'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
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
  const ease = { noise: 0, fear: 0, stamina: 0, air: 0 }; let was = 0;

  return function hud(ctx, W, H, u, view, cx, cy, s) { // cx, cy: your feet on screen. s: about how tall you are
    if (view.title) return; // nothing to read behind the title screen
    const dpr = devicePixelRatio || 1, pad = 14 * dpr, still = view.opts.calm, blink = still ? 1 : .55 + .45 * Math.sin(view.now * 9);
    if (G.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, G.fade)})`; ctx.fillRect(0, 0, W, H); }
    for (const [st, col, dot] of [[view.stick, BONE, 16], [view.aimStick, GOLD, 12]]) if (st) { // touch sticks: ring where the thumb landed, knob follows. Left moves, right aims
      const x0 = st.ox * dpr, y0 = st.oy * dpr, r = 50 * dpr; ctx.strokeStyle = col + '55'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(x0, y0, r, 0, TAU); ctx.stroke(); ctx.fillStyle = col + '88'; ctx.beginPath(); ctx.arc(x0 + st.x * r, y0 + st.y * r, dot * dpr, 0, TAU); ctx.fill();
    }
    view.map?.draw(ctx, W, H, u, view); ctx.save(); ctx.textBaseline = 'alphabetic';

    // you: body and heartbeat, beside the menu button
    const hurt = G.hp < T.healthMax, bx = pad + 54 * dpr, by = pad; ctx.globalAlpha = hurt ? 1 : .7; bodyAt(ctx, bx, by, 44 * u, hurt ? G.lost : null, hurt);
    const ex = bx + 30 * u, ew = 74 * u, ey = by + 26 * u, tint = hurt ? RED : '#8fd6a0', fade = ctx.createLinearGradient(ex, 0, ex + ew, 0); fade.addColorStop(0, tint + '00'); fade.addColorStop(.5, tint + '99'); fade.addColorStop(1, tint);
    ctx.strokeStyle = fade; ctx.lineWidth = 1.6 * u; ctx.lineJoin = 'round'; ctx.beginPath(); const from = 140 - view.ecg.length; view.ecg.forEach((v, i) => ctx.lineTo(ex + (from + i) / 140 * ew, ey - v * 13 * u)); ctx.stroke();

    // your torch: the cells left in it
    const low = G.battery < T.batteryWarnAt, cells = 5, cw = 9 * u, ch = 13 * u, gap = 2 * u, tw = cells * (cw + gap) + gap, tx = W - pad - tw - 3 * u, ty = pad + 1 * u, left = G.battery / T.batteryMax * cells; ctx.globalAlpha = G.torchOn ? 1 : .5;
    glyph(ctx, 'torch', tx - 28 * u, ty - 3 * u, 23 * u, G.torchOn && G.battery > 0); ctx.strokeStyle = low ? RED : BONE; ctx.lineWidth = 1.3 * u; ctx.fillStyle = DARK + '99'; ctx.beginPath(); ctx.roundRect(tx, ty, tw, ch + gap * 2, 2.5 * u); ctx.fill(); ctx.stroke(); ctx.fillStyle = low ? RED : BONE; ctx.fillRect(tx + tw, ty + 5 * u, 3 * u, 7 * u);
    ctx.fillStyle = low ? RED : GOLD; for (let i = 0; i < cells; i++) { const k = clamp(left - i); if (k > 0) { const a = ctx.globalAlpha; if (low) ctx.globalAlpha = a * blink; ctx.fillRect(tx + gap + i * (cw + gap), ty + gap, cw * k, ch); ctx.globalAlpha = a; } }

    // noise, fear, legs, and lungs under water: faint until they matter. Their names show at the start of a game, then only as a warning
    const teach = view.opts.hints && !G.endless && G.level === 0 && G.levelTime < T.hudTeachSecs, st = G.stamina / T.staminaMax, scared = G.fear > T.fearThreshold, air = G.o2 / T.o2Max, under = G.layer === 'under';
    const row = [['stamina', st, G.tired, st < .98, G.tired && 'Tired', 'Legs'], ['fear', G.fear, scared, G.fear > .08, scared && 'Afraid', 'Fear'], ['noise', G.noiseLevel, false, G.noiseLevel > .05, G.noiseLevel > .7 && 'Loud', 'Noise'], ...(under ? [['air', air, air < .25, true, air < .25 && 'Air', 'Air']] : [])];
    const near = 1 - Math.exp(-clamp(view.now - was) * 8), size = 24 * u; was = view.now; let gx = W - pad - size; const gy = ty + 27 * u; ctx.textAlign = 'center'; ctx.font = `600 ${10 * u}px ${FONT}`;
    for (const [name, v, bad, active, warn, title] of row) { ease[name] += ((active || teach ? 1 : .3) - ease[name]) * near; ctx.globalAlpha = ease[name] * (bad && !still ? .75 + .25 * blink : 1); glyph(ctx, name, gx, gy, size, v, bad); if (warn || teach) say(ctx, warn || title, gx + size / 2, gy + size + 11 * u, warn ? '#ffb0a6' : BONE, u); gx -= size + 13 * u; }
    ctx.globalAlpha = 1;

    // your free hand. On a touch screen it is on the buttons themselves
    if (!view.touch) {
      const held = itemDefs[G.held], hx = pad + 16 * u, hy = H - pad - 16 * u; if (held) drawItem(ctx, held, hx, hy, 16 * u); else glyph(ctx, 'hand', hx - 12 * u, hy - 12 * u, 24 * u);
      ctx.font = `${12 * u}px ${FONT}`; ctx.textAlign = 'left'; let x = hx + 26 * u; for (const [key, what] of view.actKeys || []) { x += cap(ctx, key, x, hy + 4 * u, 12 * u, u) + 6 * u; ctx.globalAlpha = .85; say(ctx, what, x, hy + 4 * u, BONE, u); ctx.globalAlpha = 1; x += ctx.measureText(what).width + 14 * u; }
    }
    if (G.near) { ctx.font = `${12 * u}px ${FONT}`; const tx = view.touch ? `Swap for ${G.near.def.name}` : `‹${view.dropKey}› swap for ${G.near.def.name}`; paragraph(ctx, tx, cx, cy + 24 * u, 12 * u, BONE, W, u); }

    // what you think, over your head
    ctx.font = `italic ${13 * u}px ${FONT}`; ctx.textAlign = 'center'; view.chat.slice(-2).forEach((c, i, l) => { const w = ctx.measureText(c.t).width / 2 + pad; ctx.globalAlpha = clamp((T.chatSecs - c.age) / 1.5) * (i < l.length - 1 ? .5 : 1); say(ctx, c.t, clamp(cx, w, W - w), cy - s * .78 - (l.length - 1 - i) * 18 * u, '#ffd7a8', u); });

    // everything the game tells you, in one place: low in the middle, clear of the touch buttons on an upright phone
    let foot = H - (view.touch && W < H ? 206 : 26) * dpr; const maxW = Math.min(W - 2 * pad - (view.touch && W > H ? 300 * dpr : 0), 440 * u);
    if (view.bannerT > 0) { ctx.globalAlpha = Math.min(1, view.bannerT * 2); ctx.font = `${15 * u}px ${FONT}`; foot = paragraph(ctx, view.banner, cx0(W), foot, 15 * u, '#f5e9c0', maxW, u) - 2 * u; if (view.bannerHead) { ctx.font = `700 ${22 * u}px ${FONT}`; foot = paragraph(ctx, view.bannerHead, cx0(W), foot, 22 * u, GOLD, maxW, u); } foot -= 6 * u; }
    if (view.hintT > 0) { ctx.globalAlpha = Math.min(1, view.hintT * 2, (T.hintSecs - view.hintT) * 4 + .05); ctx.font = `${14 * u}px ${FONT}`; foot = paragraph(ctx, view.hint, cx0(W), foot, 14 * u, BONE, maxW, u) - 6 * u; }
    ctx.font = `italic ${13 * u}px ${FONT}`; for (const c of [...view.caps].reverse()) { ctx.globalAlpha = Math.min(1, (T.captionSecs - c.age) * 2); foot = paragraph(ctx, c.text, cx0(W), foot, 13 * u, '#ffc9c9', maxW, u); }
    ctx.restore();
  };
}
const cx0 = W => W / 2;
let pad_ = null; // the body is drawn on its own small canvas, because a bite is cut out of it
function bodyAt(ctx, x, y, h, lost, hurt) { const w = Math.ceil(h * .6), hh = Math.ceil(h), key = `${w},${lost},${hurt}`; if (pad_?.key !== key) { pad_ = document.createElement('canvas'); pad_.width = w; pad_.height = hh; pad_.key = key; body(pad_.getContext('2d'), h * .02, 0, h, lost, hurt); } ctx.drawImage(pad_, x, y); }
