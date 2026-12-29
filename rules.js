// The level rules that can be counted (specs/level-rules.md), for the check, the level editor and made-up levels. No drawing or DOM.
import { fullCreature } from './content.js';

const LIGHT = ['freezeWhenLit', 'clawsBlindly', 'chargesLight', 'fleeWhenLit', 'seeksLight', 'drawnToLight', 'drainsTorch', 'chargesWhenSeen', 'stalksUnseen', 'fearsTwoLights', 'engulfs', 'dimsTorch', 'sings', 'unseen', 'huntsInPack', 'stillWhenSeen', 'haunts', 'hatched', 'gazes'];
const rowsOf = L => [...L.map, ...(L.under || [])], charsOf = L => new Set([...rowsOf(L).join(''), ...(L.timed || []).map(t => t.id)]);

// Who a level may hatch out of an egg: nobody draws it on a map, but where noise can bring it, it counts as being there
export const bornIn = (data, L) => (!L.grows && rowsOf(L).some(r => [...r].some(c => (data.floors[c] || data.gates[c])?.plant?.startsWith('sonde'))) ? data.creatures.filter(c => c.born).map(c => c.id) : []);
export function mechanicsOf(data, L) { // what a level is made of: [{ key, name, light, must }]. light: it reacts to light. must: it has to come back in a second level
  const all = new Set([...charsOf(L), ...bornIn(data, L)]), out = new Map(), add = (key, q) => out.has(key) || out.set(key, { key, ...q });
  for (const c of data.creatures) if (all.has(c.id)) add(c.id, { name: c.name, must: true, light: fullCreature(c, data).traits.some(t => LIGHT.includes(t)) });
  for (const file of ['hazards', 'floors', 'gates', 'objects']) for (const [ch, q] of Object.entries(data[file])) if (all.has(ch)) add(q.id || ch, { name: q.name, must: file === 'hazards' || !!(q.foul || q.floods || q.spans), light: !!(q.glows || q.mirror || ['crank', 'strike', 'receptor'].includes(q.use) || q.opens === 'glare' || q.plant === 'synaestheacite') });
  return [...out.values()];
}
export function whereabouts(data) { // every monster, hazard, floor, gate and object, with the levels it is in
  const all = new Map(), every = { map: [[...data.creatures.map(c => c.id), ...['hazards', 'floors', 'gates', 'objects'].flatMap(f => Object.keys(data[f]))].join('')] };
  for (const m of mechanicsOf(data, every)) all.set(m.key, { ...m, levels: [] });
  data.levels.forEach((L, i) => { for (const m of mechanicsOf(data, L)) all.get(m.key).levels.push(i); }); return [...all.values()];
}
function stepsFrom(map, from, shut = '#v/80¦ДβδζρχφωσЩ') { const d = new Map([[from.join(), 0]]), q = [from]; for (const [x, y] of q) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const c = map[b]?.[a], k = a + ',' + b; if (!c || shut.includes(c) || d.has(k)) continue; d.set(k, d.get(x + ',' + y) + 1); q.push([a, b]); } return d; }
const find = (map, test) => map.flatMap((r, y) => [...r].flatMap((c, x) => (test(c) ? [[x, y, c]] : [])));

export function levelRules(data, L) { // the rules this level breaks, in words
  const R = data.tunables.levelRules, out = [], ids = new Set(data.creatures.map(c => c.id)), exit = find(L.map, c => c === 'E')[0], start = find(L.map, c => c === 'S')[0], name = id => data.creatures.find(c => c.id === id).name, say = (id, v) => out.push(data.t('rules.' + id, v));
  if (!start) say('noWayIn'); if (!exit) say('noWayOut'); if (!start || !exit) return out;
  // Nobody waits at the stairs, unless a locked door comes first: then the last room is part of the puzzle behind it
  const near = stepsFrom(L.map, exit.slice(0, 2), '#v/80¦ДβδζρχφωσЩd5'), locked = !near.has(start.slice(0, 2).join());
  if (!locked) for (const [x, y, c] of find(L.map, c => ids.has(c))) if (near.get(x + ',' + y) < R.exitClear) say('waits', { name: name(c), n: near.get(x + ',' + y), least: R.exitClear });
  if (find(rowsOf(L), c => c === 'K').length > 1) say('snatchers');
  if (find(L.map, c => data.floors[c]?.plant === 'gunksprayer').length && !find(rowsOf(L), c => data.floors[c]?.sound === 'water').length && !find(rowsOf(L), c => data.creatures.find(d => d.id === c)?.traits.includes('tracksBait')).length) say('noWash');
  const own = new Map(mechanicsOf(data, L).map(m => [m.key, m]));
  if (L.theme) { // room to look round first, and nothing with ears beside what you have to fetch
    const clear = (from, least, id, ok) => { if (!from) return; const d = stepsFrom(L.map, from.slice(0, 2), '#v/80¦ДβδζρχφωσЩd'); for (const [x, y, c] of find(L.map, ok)) if (d.get(x + ',' + y) < least) say(id, { name: name(c), n: d.get(x + ',' + y), least }); };
    clear(start, R.startClear, 'crowdsStart', c => ids.has(c)); clear(find(L.map, c => c === 'k')[0], R.clickerClear, 'clicksAtKey', c => 'CeГЖ'.includes(c));
  }
  if (L.theme) { if (L.theme.length < R.theme[0] || L.theme.length > R.theme[1]) say('theme', { least: R.theme[0], most: R.theme[1], n: L.theme.length }); for (const k of L.theme) if (!own.has(k)) say('themeNames', { key: k }); }
  return out;
}
