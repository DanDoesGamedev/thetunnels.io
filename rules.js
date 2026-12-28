// The level rules that can be counted (specs/level-rules.md), for the check, the level editor and made-up levels. No drawing or DOM.
import { fullCreature } from './content.js';

const LIGHT = ['freezeWhenLit', 'fleeWhenLit', 'seeksLight', 'drawnToLight', 'drainsTorch', 'chargesWhenSeen', 'stalksUnseen', 'fearsTwoLights', 'engulfs', 'dimsTorch'];
const rowsOf = L => [...L.map, ...(L.under || [])], charsOf = L => new Set([...rowsOf(L).join(''), ...(L.timed || []).map(t => t.id)]);

export function mechanicsOf(data, L) { // what a level is made of: [{ key, name, light, must }]. light: it reacts to light. must: it has to come back in a second level
  const all = charsOf(L), out = new Map(), add = (key, q) => out.has(key) || out.set(key, { key, ...q });
  for (const c of data.creatures) if (all.has(c.id)) add(c.id, { name: c.name, must: true, light: fullCreature(c, data).traits.some(t => LIGHT.includes(t)) });
  for (const file of ['hazards', 'floors', 'gates', 'objects']) for (const [ch, q] of Object.entries(data[file])) if (all.has(ch)) add(q.id || ch, { name: q.name, must: file === 'hazards' || !!(q.foul || q.floods || q.spans), light: !!(q.glows || q.mirror || q.use === 'crank') });
  return [...out.values()];
}
export function whereabouts(data) { // every monster, hazard, floor, gate and object, with the levels it is in
  const all = new Map(), every = { map: [[...data.creatures.map(c => c.id), ...['hazards', 'floors', 'gates', 'objects'].flatMap(f => Object.keys(data[f]))].join('')] };
  for (const m of mechanicsOf(data, every)) all.set(m.key, { ...m, levels: [] });
  data.levels.forEach((L, i) => { for (const m of mechanicsOf(data, L)) all.get(m.key).levels.push(i); }); return [...all.values()];
}
function stepsFrom(map, from, shut = '#v') { const d = new Map([[from.join(), 0]]), q = [from]; for (const [x, y] of q) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const c = map[b]?.[a], k = a + ',' + b; if (!c || shut.includes(c) || d.has(k)) continue; d.set(k, d.get(x + ',' + y) + 1); q.push([a, b]); } return d; }
const find = (map, test) => map.flatMap((r, y) => [...r].flatMap((c, x) => (test(c) ? [[x, y, c]] : [])));

export function levelRules(data, L) { // the rules this level breaks, in words
  const R = data.tunables.levelRules, out = [], ids = new Set(data.creatures.map(c => c.id)), exit = find(L.map, c => c === 'E')[0], start = find(L.map, c => c === 'S')[0], name = id => data.creatures.find(c => c.id === id).name;
  if (!start) out.push('no way in (S)'); if (!exit) out.push('no way out (E)'); if (!start || !exit) return out;
  // Nobody waits at the stairs, unless a locked door comes first: then the last room is part of the puzzle behind it
  const near = stepsFrom(L.map, exit.slice(0, 2), '#vd'), locked = !near.has(start.slice(0, 2).join());
  if (!locked) for (const [x, y, c] of find(L.map, c => ids.has(c))) if (near.get(x + ',' + y) < R.exitClear) out.push(`${name(c)} waits ${near.get(x + ',' + y)} steps from the way out, and no locked door comes before it (at least ${R.exitClear})`);
  if (find(rowsOf(L), c => c === 'K').length > 1) out.push('more than one Snatcher');
  const own = new Map(mechanicsOf(data, L).map(m => [m.key, m]));
  if (L.theme) { if (L.theme.length < R.theme[0] || L.theme.length > R.theme[1]) out.push(`a theme is ${R.theme[0]} to ${R.theme[1]} mechanics, not ${L.theme.length}`); for (const k of L.theme) if (!own.has(k)) out.push(`its theme names "${k}", which is not in it`); }
  return out;
}
