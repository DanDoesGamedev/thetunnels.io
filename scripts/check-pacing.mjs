// Can a player read the situation? Limits in data/balance.json `pacing`. Run: node scripts/check-pacing.mjs [--table]
// 1) A level brings in at most one new monster (a mix counts, and both its halves must be known), and few other new things.
// 2) The new monster is met alone, before any other kind, and its diary page is nearer the start than it is.
//    The page is on the way to it, or close to it.
// 3) Few kinds in a level, and never more than two close together.
// 4) Few monsters in all (`count`: from which level, at most how many; `countLast`: the last level; two players may meet `extraForTwo` more),
//    never more than two close together, and the first time a monster appears there are at most `firstMet` of it in the whole level.
//    This counts what bites. What only gets in the way (touch is not "kill") has its own limit, `harmless`.
// A monster that hoards is only a nuisance and lives in the lairs of others, so once it is known it counts for neither.
import { readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
const data = loadData(), { levels, creatures, diary, gates } = data, P = JSON.parse(readFileSync('data/balance.json', 'utf8')).pacing, errors = [], known = new Set(), minor = id => known.has(id) && creatures.find(c => c.id === id).traits.includes('hoards'), things = new Set(), name = id => creatures.find(c => c.id === id).name;
const mixes = Object.fromEntries(JSON.parse(readFileSync('data/creatures.json', 'utf8')).filter(c => c.mix).map(c => [c.id, c.mix])), ids = new Set(creatures.map(c => c.id));
const find = (rows, ok) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (ok(c) ? [{ c, x, y }] : [])));
function steps(rows, { x, y }) { // walking distance to every tile, with doors open
  const d = rows.map(r => Array(r.length).fill(Infinity)), q = [[x, y]]; d[y][x] = 0;
  for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rows[j + b][i + a] !== '#' && d[j + b][i + a] === Infinity) { d[j + b][i + a] = d[j][i] + 1; q.push([i + a, j + b]); }
  return d;
}
levels.forEach((L, i) => {
  const say = t => errors.push(`${i + 1} ${L.name}: ${t}`), here = find(L.map, c => ids.has(c)), kinds = [...new Set([...here, ...find(L.under || [], c => ids.has(c)), ...(L.timed || []).map(t => ({ c: t.id }))].map(m => m.c))], fresh = kinds.filter(k => !known.has(k));
  const other = [...new Set([...L.map, ...(L.under || [])].join(''))].filter(c => (data.items[c] || data.floors[c] || data.hazards[c] || data.objects[c]) && !things.has(c)), start = find(L.map, c => c === 'S')[0], from = steps(L.map, start), at = m => from[m.y][m.x];
  if (fresh.length > P.newMonsters) say(`${fresh.length} new monsters at once: ${fresh.map(name).join(', ')}`);
  if (fresh.length && i >= P.basicsUntilLevel && other.length > P.newThings) say(`${other.length} new things on top of a new monster: ${other.join(' ')}`);
  const cap = i + 1 === levels.length ? P.kindsLast : P.kinds.findLast(([n]) => n <= i + 1)[1]; if (kinds.filter(k => !minor(k)).length > cap) say(`${kinds.length} kinds of monster, at most ${cap}`);
  for (const k of fresh) {
    for (const half of mixes[k] || []) if (!known.has(half)) say(`${name(k)} appears before ${name(half)}`);
    // The page comes first, whether the monster waits on land, lives below the first pool, or arrives on a clock. It lies on the way: picking it up costs few steps
    const first = here.filter(m => m.c === k).sort((a, b) => at(a) - at(b))[0] || (find(L.under || [], c => c === k).length ? find(L.map, c => data.floors[c]?.deep).sort((a, b) => at(a) - at(b))[0] : null), leaf = find(L.map, c => c === 'D')[diary.filter(d => d.level === i).findIndex(d => d.creature === k)];
    if (!leaf) say(`no page about ${name(k)}`); else if (!first ? at(leaf) > P.pageTiles : at(leaf) >= at(first)) say(`the page about ${name(k)} is ${at(leaf)} steps in, too late`);
    else if (first) { const off = at(leaf) + steps(L.map, leaf)[first.y][first.x] - at(first); if (off > P.pageDetour) say(`the page about ${name(k)} is ${off} steps out of the way`); }
    const mine = here.filter(m => m.c === k).sort((a, b) => at(a) - at(b))[0]; if (!mine) continue; // timed, or under water
    const near = steps(L.map, mine), page = diary.filter(d => d.level === i).findIndex(d => d.creature === k), spot = find(L.map, c => c === 'D')[page];
    for (const m of here) if (m.c !== k && !minor(m.c)) { if (at(m) < at(mine)) say(`${name(m.c)} is met before the new ${name(k)}`); if (near[m.y][m.x] < P.aloneTiles) say(`${name(m.c)} is ${near[m.y][m.x]} steps from the new ${name(k)}, needs ${P.aloneTiles}`); }
    if (!spot || at(spot) >= at(mine)) say(`the page about ${name(k)} is not before it`);
  }
  for (const m of here) { const d = steps(L.map, m), pack = new Set(here.filter(o => !minor(o.c) && d[o.y][o.x] <= P.groupTiles).map(o => o.c)); if (pack.size > P.together) say(`${[...pack].map(name).join(', ')} all wait within ${P.groupTiles} steps of each other`); }
  if (process.argv.includes('--table')) console.log(`${i + 1} ${L.name}`.padEnd(24), 'new:', (fresh.map(name).join(', ') || '-').padEnd(12), 'also:', kinds.filter(k => known.has(k)).map(name).join(', ') || '-', other.length ? `  other new: ${other.join(' ')}` : '');
  const bites = id => creatures.find(c => c.id === id).touch === 'kill', most = i + 1 === levels.length ? P.countLast : P.count.findLast(([n]) => n <= i + 1)[1], below = find(L.under || [], c => ids.has(c)).map(m => m.c);
  const outside = (L.strays || []).map(q => q.id).filter(id => !below.includes(id)), totals = [1, 2].map(players => { // one that crawls out of the water is one of those below
    const rows = L.map.map(r => [...r]); for (const [x, y, c] of L.with?.[players] || []) rows[y][x] = c; const all = [...rows.flat().filter(c => ids.has(c)), ...below, ...(L.timed || []).map(t => t.id), ...outside], teeth = all.filter(bites), soft = all.length - teeth.length;
    if (soft > P.harmless) say(`${soft} harmless monsters for ${players}, at most ${P.harmless}`);
    if (teeth.length > most + (players - 1) * P.extraForTwo) say(`${teeth.length} biting monsters for ${players}, at most ${most + (players - 1) * P.extraForTwo}`);
    for (const k of fresh.filter(bites)) { const n = all.filter(c => c === k).length; if (n > P.firstMet) say(`${n} of the new ${name(k)} for ${players}, at most ${P.firstMet}`); }
    const biters = find(rows.map(r => r.join('')), c => ids.has(c) && bites(c)); for (const m of biters) { const d = steps(L.map, m), n = biters.filter(o => d[o.y][o.x] <= P.groupTiles).length; if (n > P.together) say(`${n} biting monsters wait within ${P.groupTiles} steps of each other`); }
    return all.length;
  });
  if (process.argv.includes('--table')) console.log(`${' '.repeat(24)} monsters: ${totals[0]} alone, ${totals[1]} for two`);
  for (const q of L.strays || []) if (!known.has(q.id) && !kinds.includes(q.id)) say(`${name(q.id)} may crawl out before its page`);
  kinds.forEach(k => known.add(k)); other.forEach(c => things.add(c));
});
for (const c of creatures) if (!known.has(c.id)) errors.push(`${c.name} is never met`);
if (errors.length) { console.error([...new Set(errors)].map(e => 'pacing: ' + e).join('\n')); process.exit(1); }
console.log(`pacing OK: ${levels.length} levels, never more than ${P.newMonsters} new monster each`);
