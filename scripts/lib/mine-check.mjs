import { ROCK as blocked } from '../../mapkit.js';
// Rails: a single line with a cart on it and no forks. Wherever the cart stops, there is a way round it. Bad air: no fire on the wall beside it
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function checkMine(name, { map, lights = [] }, errors) {
  const at = (x, y) => map[y]?.[x], rail = (x, y) => at(x, y) === '_' || at(x, y) === 'j', floor = map.flatMap((r, y) => [...r].flatMap((c, x) => (blocked.has(c) ? [] : [[x, y]])));
  const reach = (skip, from) => { const seen = new Set([from + '']), q = [from]; for (const [x, y] of q) for (const [a, b] of SIDES) { const k = [x + a, y + b]; if (at(...k) !== undefined && !blocked.has(at(...k)) && k + '' !== skip && !seen.has(k + '')) { seen.add(k + ''); q.push(k); } } return seen.size; };
  const all = reach('', floor[0]); for (const [x, y] of floor) {
    const n = SIDES.filter(([a, b]) => rail(x + a, y + b)).length;
    if (rail(x, y) && n > 2) errors.push(`${name}: the rails fork at (${x},${y})`); if (rail(x, y) && !n) errors.push(`${name}: one lonely rail at (${x},${y})`);
    if (rail(x, y) && reach(x + ',' + y, floor.find(q => q + '' !== x + ',' + y)) < all - 1) errors.push(`${name}: a cart at (${x},${y}) would block the way`);
    if (at(x, y) === '$' && lights.some(l => Math.hypot(l.x - x - .5, l.y - y - .5) < 2)) errors.push(`${name}: a wall fire burns beside the bad air at (${x},${y})`);
  }
}
