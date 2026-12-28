// The road through the story: which level follows which, and where it forks. data/route.json lists the steps, each one kind of
// place or a choice of two; data/level-order.json the levels. A kind of place with no levels yet is left out, and so is its fork.
export const roads = data => (data.route?.steps || []).map(s => s.filter(b => data.levels.some(L => L.biome?.id === b))).filter(s => s.length);
const inside = (data, b) => data.levels.flatMap((L, i) => (L.biome?.id === b ? [i] : [])), stepOf = (data, i, all = roads(data)) => all.findIndex(s => s.includes(data.levels[i]?.biome?.id));

export const forkAfter = (data, i) => { const all = roads(data), n = stepOf(data, i, all), on = all[n + 1]; return n >= 0 && on?.length > 1 && inside(data, data.levels[i].biome.id).at(-1) === i ? on : null; }; // the places to choose between at the end of this level
export function nextLevel(data, i, way) { // way: the place you chose. -1: the story ends here
  const all = roads(data), n = stepOf(data, i, all), here = data.levels[i]?.biome?.id; if (n < 0 || data.levels[i + 1]?.biome?.id === here) return i + 1 < data.levels.length ? i + 1 : -1;
  const on = all[n + 1]; return on ? inside(data, on.includes(way) ? way : on[0])[0] : -1;
}
export function levelBefore(data, i, took = []) { // took: the places chosen so far
  const all = roads(data), n = stepOf(data, i, all); if (i < 1 || n < 0 || data.levels[i - 1].biome.id === data.levels[i].biome.id) return i - 1;
  const back = all[n - 1]; return back ? inside(data, back.find(b => took.includes(b)) || back[0]).at(-1) : -1;
}
export function routes(data) { // every way through, as lists of levels
  return roads(data).reduce((ways, step) => ways.flatMap(w => step.map(b => [...w, ...inside(data, b)])), [[]]);
}
export function numbered(data) { // "2A.3": the second step, its first choice, the third level there. No forks known: just a number
  const all = roads(data); return data.levels.map((L, i) => { const n = stepOf(data, i, all), b = L.biome?.id; return n < 0 ? String(i + 1) : `${n + 1}${all[n].length > 1 ? 'AB'[all[n].indexOf(b)] : ''}.${inside(data, b).indexOf(i) + 1}`; });
}
// The levels you may start from, given the names of those you have been in: every one up to the furthest in each place. Once past a fork, or at it, the first level of the way you did not take is open too
export function openLevels(data, been) {
  const all = roads(data), at = data.levels.flatMap((L, i) => (been.has(L.name) ? [i] : [])), far = Math.max(0, ...at.map(i => stepOf(data, i, all))), open = new Set([0]);
  all.slice(0, far + 1).forEach((step, n) => step.forEach(b => { const own = inside(data, b), most = Math.max(-1, ...own.filter(i => at.includes(i))); for (const i of own) if (i <= most || step.length === 1 && n < far || i === own[0]) open.add(i); }));
  return open;
}
export const wayOut = (L, x, y) => (L.forks || []).map(f => [Math.hypot(f.at[0] + .5 - x, f.at[1] + .5 - y), f]).sort((a, b) => a[0] - b[0])[0]?.[1] || null; // which fork a way out belongs to: the nearest
