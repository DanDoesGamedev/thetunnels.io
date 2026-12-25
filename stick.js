// The move stick on a touch screen: how far your thumb is from where it landed decides how you go. Middle: sneak. Out to the ring: walk. Past it: run.
// S is tunables.json `stick`; was: the gait a moment ago; m: thumb distance in px; atEdge: the thumb is at the edge of the screen, so it cannot go further out.
export function gaitFor(S, was, m, atEdge = false) {
  if (m <= S.dead) return was && 'sneak'; // a still thumb has no gait yet; one that came back to the middle stays low
  const r = m / S.radius, keep = (gait, side) => (was === gait ? side * S.grip : 0); // a little sticky, so a thumb on a border does not flicker
  if (atEdge && r > S.sneak || r > S.run + keep('run', -1)) return 'run';
  return r < S.sneak + keep('sneak', 1) ? 'sneak' : 'walk';
}
