// The move stick on a touch screen: how far your thumb is from where it landed decides how you go. Middle: sneak. Out to the ring: walk. Past it: run.
// S is tunables.json `stick`; was: the gait a moment ago; m: thumb distance in px; atEdge: the thumb is at the edge of the screen, so it cannot go further out.
export function gaitFor(S, was, m, atEdge = false) {
  if (m <= S.dead) return was && 'sneak'; // a still thumb has no gait yet; one that came back to the middle stays low
  const r = m / S.radius, keep = (gait, side) => (was === gait ? side * S.grip : 0); // a little sticky, so a thumb on a border does not flicker
  if (atEdge && r > S.sneak || r > S.run + keep('run', -1)) return 'run';
  return r < S.sneak + keep('sneak', 1) ? 'sneak' : 'walk';
}

// Settings > Controls on a touch screen: a picture of the phone and what each thumb does. Mirrored for `lefty`; without `touchAim` there is one stick and the torch follows you.
export function drawTouchGuide(data, words, { lefty, touchAim }) {
  const S = data.tunables.stick, W = 320, H = 170, at = x => (lefty ? W - x : x), svg = (tag, props = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
  const label = (x, y, id, cls = '') => svg('text', { x, y, class: cls, 'text-anchor': 'middle' }, words('touch.' + id)), cx = at(80), cy = 86, R = 40;
  const ring = [svg('circle', { cx, cy, r: R + 20, class: 'run' }), svg('circle', { cx, cy, r: R, class: 'walk' }), svg('circle', { cx, cy, r: Math.max(17, R * S.sneak), class: 'sneak' }), label(cx, cy - R - 6, 'run'), label(cx, cy - 22, 'walk'), label(cx, cy + 4, 'sneak')];
  const button = (x, y, id) => svg('g', {}, svg('circle', { cx: at(x), cy: y, r: 20, class: 'btn' }), svg('text', { x: at(x), y: y + 4, 'text-anchor': 'middle' }, words('hand.' + id)));
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': words(lefty ? 'touch.spokenLefty' : 'touch.spoken') }, svg('rect', { x: 2, y: 2, width: W - 4, height: H - 4, rx: 16, class: 'phone' }), ...(touchAim ? [svg('line', { x1: W / 2, x2: W / 2, y1: 12, y2: H - 12, class: 'half' }), label(at(222), 38, 'aim', 'side')] : []), label(cx, 18, 'move', 'side'), ...ring, button(286, 138, 'torch'), button(286, 92, 'act'), button(240, 92, 'drop'));
}
