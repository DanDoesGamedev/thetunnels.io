// Can a player read the situation? Limits in data/balance.json `pacing`. Run: node scripts/check-pacing.mjs [--table]
// 1) A level brings in at most one new monster (a mix counts, and both its halves must be known), and few other new things.
// 2) The new monster is met alone, before any other kind, and its diary page is nearer the start than it is.
//    The page is on the way to it, or close to it.
//    A red and a blue magnet are one new thing.
//    The exception is a monster the level shows you first (`shown`): through bars, where it cannot reach you.
// 3) Few kinds in a level, and never more than two close together.
// Every way through the story is walked (data/route.json), since what you know depends on the way you came.
// Levels with no `theme` yet were laid out for the order before the forks: what they break is only listed, until their biome is rebuilt.
// A cloud bites nobody: it is weather, and does not count as the new monster of a level.
// A monster that hoards is only a nuisance and lives in the lairs of others, so once it is known it counts for neither. The same goes for a Mothrit, which bites nobody.
// The Hivemind's level is about the others, so it may have as many kinds as the last level of the story.
import { readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { pagesOf, pageSpots } from '../content.js';
import { routes } from '../story.js';
import { bornIn } from '../rules.js';
let things = new Set(); const data = loadData(), { levels, creatures, diary, gates } = data, P = JSON.parse(readFileSync('data/balance.json', 'utf8')).pacing, errors = [], notes = [], met = new Set(); let known = new Set(), cloud = id => creatures.find(c => c.id === id).traits.includes('engulfs'), minor = id => known.has(id) && (c => c.traits.includes('hoards') || c.touch === 'bump')(creatures.find(c => c.id === id)), name = id => creatures.find(c => c.id === id).name;
const mixes = Object.fromEntries(JSON.parse(readFileSync('data/creatures.json', 'utf8')).filter(c => c.mix).map(c => [c.id, c.mix])), ids = new Set(creatures.map(c => c.id));
const find = (rows, ok) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (ok(c) ? [{ c, x, y }] : [])));
function steps(rows, { x, y }) { // walking distance to every tile, with doors open
  const d = rows.map(r => Array(r.length).fill(Infinity)), q = [[x, y]]; d[y][x] = 0;
  for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!'#¦0Дβδζρχφωσ'.includes(rows[j + b][i + a]) && d[j + b][i + a] === Infinity) { d[j + b][i + a] = d[j][i] + 1; q.push([i + a, j + b]); }
  return d;
}
let rotTold = false; const leafOf = (L, i, k) => { const n = pagesOf(diary, i).findIndex(d => d.creature === k && !d.slip), p = pageSpots(L.map)[n]; return p && { x: p[0], y: p[1] }; }; // where its first entry in this level lies
for (const road of routes(data)) { known = new Set(); things = new Set(); rotTold = false; road.forEach((i, n) => { const L = levels[i];
  const say = t => (L.theme ? errors : notes).push(`${L.no} ${L.name}: ${t}`), here = find(L.map, c => ids.has(c)), kinds = [...new Set([...here, ...find(L.under || [], c => ids.has(c)), ...(L.timed || []).map(t => ({ c: t.id })), ...bornIn(data, L).map(c => ({ c }))].map(m => m.c))], fresh = kinds.filter(k => !known.has(k) && !cloud(k));
  const other = [...new Set([...L.map, ...(L.under || [])].join(''))].filter(c => (data.items[c] || data.floors[c] || data.hazards[c] || data.objects[c] && !(data.objects[c].pole < 0)) && !things.has(c) && c !== 'j'), start = find(L.map, c => c === 'S')[0], from = steps(L.map, start), at = m => from[m.y][m.x];
  if (fresh.length > P.newMonsters) say(`${fresh.length} new monsters at once: ${fresh.map(name).join(', ')}`);
  if (fresh.length && n >= P.basicsUntilLevel && other.length > P.newThings) say(`${other.length} new things on top of a new monster: ${other.join(' ')}`);
  const cap = n + 1 === road.length || kinds.some(k => creatures.find(c => c.id === k).traits.includes('linksOthers')) ? P.kindsLast : P.kinds.findLast(([from]) => from <= n + 1)[1]; if (kinds.filter(k => !minor(k)).length > cap) say(`${kinds.length} kinds of monster, at most ${cap}`);
  for (const k of fresh) {
    for (const half of mixes[k] || []) if (!known.has(half)) say(`${name(k)} appears before ${name(half)}`);
    // The page comes first, whether the monster waits on land, lives below the first pool, or arrives on a clock. It lies on the way: picking it up costs few steps
    const first = here.filter(m => m.c === k).sort((a, b) => at(a) - at(b))[0] || (find(L.under || [], c => c === k).length ? find(L.map, c => data.floors[c]?.deep).sort((a, b) => at(a) - at(b))[0] : bornIn(data, L).includes(k) ? find(L.map, c => (data.gates[c] || data.floors[c])?.plant?.startsWith('sondec')).sort((a, b) => at(a) - at(b))[0] : null), leaf = leafOf(L, i, k);
    if (!leaf) say(`no page about ${name(k)}`); else if (!first ? at(leaf) > P.pageTiles : at(leaf) >= at(first)) say(`the page about ${name(k)} is ${at(leaf)} steps in, too late`);
    else if (first) { const off = at(leaf) + steps(L.map, leaf)[first.y][first.x] - at(first); if (off > P.pageDetour) say(`the page about ${name(k)} is ${off} steps out of the way`); }
    if (L.shown?.includes(k)) { if (!first || !leaf || !find(L.map, c => '¦0β'.includes(c)).some(q => Math.hypot(q.x - first.x, q.y - first.y) < P.shownTiles)) say(`${name(k)} should first be seen through bars, and there are none by it`); continue; } // safe behind bars: it may have company there
    const mine = here.filter(m => m.c === k).sort((a, b) => at(a) - at(b))[0]; if (!mine) continue; // timed, or under water
    const near = steps(L.map, mine), spot = leafOf(L, i, k);
    for (const m of here) if (m.c !== k && !minor(m.c)) { if (at(m) < at(mine)) say(`${name(m.c)} is met before the new ${name(k)}`); if (near[m.y][m.x] < P.aloneTiles) say(`${name(m.c)} is ${near[m.y][m.x]} steps from the new ${name(k)}, needs ${P.aloneTiles}`); }
    if (!spot || at(spot) >= at(mine)) say(`the page about ${name(k)} is not before it`);
  }
  if (!rotTold) { const n = pagesOf(diary, i).findIndex(d => d.about === '%'), p = pageSpots(L.map)[n], rot = find(L.map, c => c === '%').map(at); if (rot.length) { rotTold = true; if (!p || from[p[1]][p[0]] >= Math.min(...rot)) say('the barnacle rot comes before its diary entry'); } else if (p) rotTold = true; }
  for (const m of here) { const d = steps(L.map, m), pack = new Set(here.filter(o => !minor(o.c) && d[o.y][o.x] <= P.groupTiles).map(o => o.c)); if (pack.size > P.together) say(`${[...pack].map(name).join(', ')} all wait within ${P.groupTiles} steps of each other`); }
  if (process.argv.includes('--table')) console.log(`${L.no} ${L.name}`.padEnd(24), 'new:', (fresh.map(name).join(', ') || '-').padEnd(12), 'also:', kinds.filter(k => known.has(k)).map(name).join(', ') || '-', other.length ? `  other new: ${other.join(' ')}` : '');
  for (const q of L.strays || []) if (!known.has(q.id) && !kinds.includes(q.id)) say(`${name(q.id)} may crawl out before its page`);
  kinds.forEach(k => { known.add(k); met.add(k); }); other.forEach(c => things.add(c));
}); }
for (const c of creatures) if (!c.endlessOnly && !met.has(c.id)) errors.push(`${c.name} is never met`);
if (process.argv.includes('--table')) console.log([...new Set(notes)].join('\n'));
if (errors.length) { console.error([...new Set(errors)].map(e => 'pacing: ' + e).join('\n')); process.exit(1); }
console.log(`pacing OK: ${levels.length} levels, ${routes(data).length} ways through, never more than ${P.newMonsters} new monster in a rebuilt one, ${new Set(notes).size} notes on the older ones (--table shows them)`);
