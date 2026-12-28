// The way from one level to the next: someone walks up the stairs while the next level's pictures arrive (tunables.json `stairs`).
// Two players climb side by side. Once everything is there, any key or a tap ends it. This file only draws; game.js says when.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), STEP = [92, 46]; // a stair: how long and how high, on a screen 720 high

export function createClimb({ T, sound, options }) {
  const root = document.createElement('div'), cv = document.createElement('canvas'), c = cv.getContext('2d'), pics = {}; root.id = 'climb'; root.hidden = true; root.append(cv); document.body.append(root); let on = null;
  const pic = n => { if (!pics[n]) { pics[n] = new Image(); pics[n].src = `assets/cinema/figure-${n}.webp`; } return pics[n]; };
  const stop = () => { const was = on; on = null; root.hidden = true; was?.done(); }, hurry = () => { if (on && on.t > T.stairs.leastSecs && on.ready()) on.out ??= 0; };
  function draw() {
    const { t, bodies } = on, calm = options().calm, r = devicePixelRatio || 1, W = root.clientWidth, H = root.clientHeight; if (cv.width !== W * r || cv.height !== H * r) { cv.width = W * r; cv.height = H * r; } const k = H * r / 720, w = W * r / k, [sx, sy] = STEP;
    const beat = calm ? 4.5 : t / T.stairs.stepSecs, whole = Math.floor(beat), f = beat - whole, slide = f * f * (3 - 2 * f), at = whole + slide; c.setTransform(k, 0, 0, k, 0, 0);
    const sun = Math.min(w * .5 + 330, w - 50), day = c.createRadialGradient(sun, 80, 10, sun, 80, 620); day.addColorStop(0, '#e9d6a6'); day.addColorStop(.18, '#a98a55'); day.addColorStop(.5, '#3b2a19'); day.addColorStop(1, '#0c0805'); c.fillStyle = day; c.fillRect(0, 0, w, 720);
    c.save(); c.translate(w * .5, 470); // the stair under the walker stays in the middle, and the tunnel comes down past them
    const X = i => (i - at) * sx, Y = i => (at - i) * sy, from = whole - Math.ceil(w / sx), to = whole + Math.ceil(w / sx) + 2, rough = i => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
    c.fillStyle = '#0a0705'; c.beginPath(); c.moveTo(X(from), Y(from) - 900); for (let i = from; i <= to; i++) c.lineTo(X(i) + rough(i) * 40, Y(i) - 330 - rough(i + 7) * 60); c.lineTo(X(to), Y(to) - 900); c.fill(); // the roof
    c.beginPath(); c.moveTo(X(from), 1200); for (let i = from; i <= to; i++) { c.lineTo(X(i) - sx / 2 + rough(i + 3) * 5, Y(i) + rough(i + 2) * 3); c.lineTo(X(i) + sx / 2, Y(i) + rough(i + 5) * 3); } c.lineTo(X(to), 1200); c.fill();
    c.strokeStyle = '#c9a86a'; c.lineWidth = 2.5; for (let i = from; i <= to; i++) { c.globalAlpha = clamp(.5 + X(i) / 700, .08, .85); c.beginPath(); c.moveTo(X(i) - sx / 2 + 4, Y(i) + 1); c.lineTo(X(i) + sx / 2, Y(i) + 1); c.stroke(); } c.globalAlpha = 1;
    bodies.forEach((body, n) => { const lag = bodies.length > 1 ? n - .5 : 0, g = (f + (n ? .5 : 0)) % 1, img = pic('hike-' + body), s = 250 - n * 10; if (!img.naturalWidth) return; c.save(); c.translate(-lag * 84, lag * 30 - (calm ? 0 : Math.sin(g * Math.PI) * 9)); c.rotate(calm ? .05 : .05 + Math.sin(g * Math.PI * 2) * .025); c.drawImage(img, -s / 2, -s * .95, s, s); c.restore(); }); // side by side, the second a little behind
    c.restore(); const shut = clamp(1 - t / T.stairs.fadeSecs) + clamp((on.out ?? 0) / T.stairs.fadeSecs); if (shut > 0) { c.fillStyle = `rgba(0,0,0,${clamp(shut)})`; c.fillRect(0, 0, w, 720); }
    if (!calm && whole !== on.step) { on.step = whole; if (on.out === undefined) sound.footstep('stone', .7); }
  }
  root.addEventListener('pointerdown', e => { e.stopPropagation(); hurry(); }); addEventListener('keydown', e => { if (!on || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) hurry(); }, true);
  return {
    get on() { return !!on; }, get covers() { return !!on && on.out === undefined; }, // covers: nothing behind it can be seen
    play({ bodies, ready, done = () => {} }) { stop(); for (const b of bodies) pic('hike-' + b); on = { t: 0, bodies, ready, done, out: undefined }; root.hidden = false; draw(); },
    step(dt) { if (!on) return; on.t += dt; if (on.out !== undefined) { if ((on.out += dt) >= T.stairs.fadeSecs) return stop(); } else if (on.t >= T.stairs.secs && on.ready() || on.t >= T.stairs.mostSecs) on.out = 0; draw(); },
    stop,
  };
}
