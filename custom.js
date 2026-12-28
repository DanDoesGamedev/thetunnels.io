// Levels players make: kept on this device, shared as a code, played by the same rules as the story. No DOM.
// A made level is a row like those in data/levels.json, so either can become the other. What comes in as a code is checked
// here before anything else sees it: known letters, known fields, short words, small maps.
import { levelRules } from './rules.js';
import { narrowTiles } from './mapkit.js';
import { createSim } from './sim.js';
import { route, turnFor } from './route.js';
import { ALONE } from './gems.js';

const KEY = 'tunnels.custom', PRE = 'TUN1.';
export const enabled = search => new URLSearchParams(search).get('editor_enabled') === 'true';

// ---- the list: [{ id, level, own, beaten, plays, best }]. beaten: the fingerprint of the level as it was when its maker got out of it ----
export function shelf(storage = globalThis.localStorage) {
  const all = () => { try { const q = JSON.parse(storage.getItem(KEY)); return Array.isArray(q) ? q : []; } catch { return []; } }, keep = list => { try { storage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
  return {
    all, get: id => all().find(q => q.id === id) || null,
    put(row) { const list = all(), i = list.findIndex(q => q.id === row.id); if (i < 0) list.push(row); else list[i] = { ...list[i], ...row }; return keep(list); },
    drop: id => keep(all().filter(q => q.id !== id)),
    played(id, { won, secs }) { const q = this.get(id); if (!q) return; const best = won ? Math.min(secs, q.best || Infinity) : q.best || null; this.put({ id, plays: (q.plays || 0) + 1, wins: (q.wins || 0) + (won ? 1 : 0), best, beaten: won ? printOf(q.level) : q.beaten }); },
  };
}
export const newId = () => Math.random().toString(36).slice(2, 9);
export function printOf(L) { let h = 2166136261; for (const c of JSON.stringify(L)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); }
export const isBeaten = q => !!q.beaten && q.beaten === printOf(q.level); // any change after that, and it has to be beaten again

// ---- a code: the level as JSON, packed, in letters that survive a chat window ----
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function toCode(L) { const b = await through(new TextEncoder().encode(JSON.stringify(L)), new CompressionStream('deflate-raw')); let s = ''; for (const c of b) s += String.fromCharCode(c); return PRE + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export async function fromCode(data, code) { // throws an error whose message is a key of text.json `editor`
  const text = String(code).replace(/\s+/g, ''); let raw; if (text.length > 60000) throw new Error('badCode');
  try {
    if (text.startsWith('{')) raw = JSON.parse(String(code)); // a row copied out of levels.json
    else { if (!text.startsWith(PRE)) throw 0; const bin = atob(text.slice(PRE.length).replace(/-/g, '+').replace(/_/g, '/')), reader = new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > 200000) throw 0; parts.push(value); } raw = JSON.parse(await new Blob(parts).text()); } // stops early, so a small code cannot unpack into something huge
  } catch { throw new Error('badCode'); }
  return cleanLevel(data, raw);
}

// ---- what may be in a level ----
export function letters(data, under = false) { // every letter that can stand on a map
  const own = data.creatures.filter(c => !c.parts && !c.born).map(c => c.id); return new Set(under ? ['#', '.', 'x', 'o', 'v', 'B', ...own, ...Object.keys(data.items)] : ['#', '.', 'S', 'E', 'B', 'n', ...own, ...['floors', 'hazards', 'gates', 'objects', 'items'].flatMap(f => Object.keys(data[f])).filter(k => k.length === 1 && !data.gates[k]?.state)]);
}
export function cleanLevel(data, raw) { // a copy with nothing in it that the game does not know. Throws if there is no level in there
  const E = data.tunables.editor, bad = () => { throw new Error('badLevel'); }; if (!raw || typeof raw !== 'object') bad();
  const line = (v, n) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n), num = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or), list = v => (Array.isArray(v) ? v.slice(0, 60) : []);
  const rows = (map, under) => { const ok = letters(data, under); if (!Array.isArray(map) || map.length < 4 || map.length > E.most || map.some(r => typeof r !== 'string')) bad(); const w = map[0].length; if (w < 4 || w > E.most || map.some(r => r.length !== w)) bad(); return map.map(r => [...r].map(c => (ok.has(c) ? c : '.')).join('')); };
  const L = { name: line(raw.name ?? raw.title, E.nameLength) || data.t('editor.unnamed'), biome: data.biomes.rows.some(b => b.id === (raw.biome?.id ?? raw.biome)) ? raw.biome.id ?? raw.biome : data.biomes.rows[0].id, map: rows(raw.map, false) }, W = L.map[0].length, H = L.map.length;
  if (raw.under) { L.under = rows(raw.under, true); if (L.under.length !== H || L.under[0].length !== W) bad(); }
  const spot = q => Array.isArray(q) && Number.isInteger(q[0]) && Number.isInteger(q[1]) && q[0] > 0 && q[1] > 0 && q[0] < W - 1 && q[1] < H - 1, at = ([x, y]) => L.map[y][x], spots = (v, test = () => true) => list(v).filter(q => spot(q) && test(q)).map(q => [q[0], q[1]]), many = q => (q.players === 1 || q.players === 2 ? { players: q.players } : {});
  if (data.exits.rows.some(e => e.id === (raw.exit?.id ?? raw.exit))) L.exit = raw.exit.id ?? raw.exit;
  const hints = list(raw.hints).filter(h => h && Number.isFinite(h.x) && Number.isFinite(h.y) && line(h.text, 1)).map(h => ({ x: num(h.x, 0, W), y: num(h.y, 0, H), r: num(h.r, .5, 6, 2), ...many(h), text: line(h.text, E.hintLength) })); if (hints.length) L.hints = hints;
  const lights = list(raw.lights).filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.y)).map(q => ({ x: num(q.x, 0, W), y: num(q.y, 0, H), r: num(q.r, 1, 6, 3), ...(q.gem === true && { gem: true }) })); if (lights.length) L.lights = lights;
  const rays = list(raw.rays).filter(q => spot(q) && data.gates[at(q)]?.use === 'turn' && [0, 1, 2, 3].includes(q[2])).map(q => [q[0], q[1], q[2]]); if (rays.length) L.rays = rays; // which way each beam crystal points at first
  // rooms that flood, and cold ones. A wheel fills or drains them by their place in this list
  if (L.under) { const b = list(raw.basins).filter(b => b && spot(b.at) && data.floors[at(b.at)]?.sluiced).map(b => ({ at: [b.at[0], b.at[1]], ...(b.full === true && { full: true }), ...(Number.isFinite(b.after) && { after: num(b.after, 0, 600) }) })); if (b.length) L.basins = b; }
  const cold = list(raw.cold).filter(q => Array.isArray(q) && q.length === 4 && q.every(Number.isInteger)).map(([x, y, w, h]) => [num(x, 0, W), num(y, 0, H), num(w, 1, W), num(h, 1, H)]); if (cold.length) L.cold = cold; if (raw.mist === true) L.mist = true;
  const rooms = v => list(v).filter(i => Number.isInteger(i) && L.basins?.[i]);
  const wire = w => { const by = spots(w.by, q => data.gates[at(q)]?.use && !ALONE.includes(data.gates[at(q)].use) || data.gates[at(q)]?.plate), opens = spots(w.opens, q => data.gates[at(q)]?.opens === 'wire'), air = L.under ? spots(w.air, ([x, y]) => L.under[y][x] === '.' || L.under[y][x] === 'o') : [], signs = spots(w.signs, q => at(q) === '.'), fills = rooms(w.fills), drains = rooms(w.drains), out = { by, ...(opens.length && { opens }), ...(air.length && { air }), ...(signs.length && { signs }), ...(fills.length && { fills }), ...(drains.length && { drains }) }; for (const k of ['secs', 'fallSecs', 'within']) if (Number.isFinite(w[k])) out[k] = num(w[k], .5, 60); for (const k of ['any', 'stays']) if (w[k] === true) out[k] = true; for (const n of [1, 2]) if (w[n] && typeof w[n] === 'object') { const o = {}; for (const k of ['secs', 'fallSecs', 'within']) if (Number.isFinite(w[n][k])) o[k] = num(w[n][k], .5, 60); for (const k of ['any', 'stays']) if (typeof w[n][k] === 'boolean') o[k] = w[n][k]; out[n] = o; } return by.length && (opens.length || air.length || fills.length || drains.length) ? out : null; };
  const wires = list(raw.wires).filter(w => w && typeof w === 'object').map(wire).filter(Boolean); if (wires.length) L.wires = wires;
  if (raw.with && typeof raw.with === 'object') { const ok = letters(data), w = {}; for (const n of [1, 2]) { const q = list(raw.with[n]).filter(q => spot(q) && ok.has(q[2])).map(q => (q[3] === 'under' && L.under ? [q[0], q[1], q[2], 'under'] : [q[0], q[1], q[2]])); if (q.length) w[n] = q; } if (Object.keys(w).length) L.with = w; } // what one map holds for one player or for two
  if (raw.grows === 1 || raw.grows === 2) L.grows = raw.grows; if (raw.spare === 1) L.spare = 1;
  if (Array.isArray(raw.theme)) { const t = raw.theme.filter(k => typeof k === 'string').slice(0, 3).map(k => k.slice(0, 20)); if (t.length) L.theme = t; }
  return L;
}
export function blank(data, name) { const E = data.tunables.editor, [w, h] = E.start, open = (x, y) => (x > 2 && x < 9 || x > w - 10 && x < w - 3) && y > 3 && y < h - 4 || y > (h >> 1) - 2 && y < (h >> 1) + 1 && x > 2 && x < w - 3; const map = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (open(x, y) ? '.' : '#')).join('')), put = (x, y, c) => { map[y] = map[y].slice(0, x) + c + map[y].slice(x + 1); }; put(4, h >> 1, 'S'); put(w - 5, (h >> 1) - 1, 'E'); put(w - 5, h >> 1, 'E'); return cleanLevel(data, { name, map }); }

// The level as the game plays it
export function playable(data, L) { const biome = data.biomes.rows.find(b => b.id === L.biome) || data.biomes.rows[0], like = data.levels.find(q => q.biome === biome) || data.levels[0], floor = ([x, y]) => [[x, y + 1], [x, y - 1], [x + 1, y], [x - 1, y]].find(([a, b]) => L.map[b]?.[a] === '.'); // solve: tells the bot where to stand for a lever, a lock, a winch or a valve
  const solve = (L.wires || []).flatMap((w, wire) => w.by.map(q => ({ use: data.gates[L.map[q[1]][q[0]]]?.use, at: floor(q) })).filter(q => ['lever', 'lock', 'winch', 'valve'].includes(q.use) && q.at).map(q => ({ wire, use: q.at, ...(q.use === 'valve' && { early: true }) })));
  return { ...L, solve, title: L.name, biome, music: like.music, hints: L.hints || [] }; }

function finds(data, L) { // is there any way at all: with every gate worked, every loose wall down and every boulder rolled
  const M = L.map.map(r => (L.map.some(q => q.includes('O')) ? r.replace(/\^/g, '.') : r)), sim = createSim({ ...data, levels: [playable(data, { ...L, map: M })] }); sim.load(0); const to = ch => { const how = { goal: (l, x, y) => l === 'surf' && (ch === 'E' ? sim.G.map[y][x] : M[y][x]) === ch, solved: true, walls: true, keys: ch === 'E' }; return route(sim, data, how) || turnFor(sim, data, how); }; // or after a wheel is turned
  return !!to('E') && (!M.some(r => r.includes('d')) || !!to('k') || !!L.under?.some(r => r.includes('k')));
}
// What is wrong with it: [{ stop, text, at }]. stop: it cannot be played like this. The rest are the level rules, as advice
export function faults(data, L) {
  const out = [], say = (id, v, more) => out.push({ text: data.t('editor.fault.' + id, v), ...more }), all = [...L.map.join(''), ...(L.under || []).join('').replace(/[^k6]/g, ''), ...Object.values(L.with || {}).flat().map(q => q[2])], n = c => all.filter(q => q === c).length;
  if (n('S') !== 1) say('start', {}, { stop: true }); if (!n('E')) say('exit', {}, { stop: true }); if (L.map.some((r, y) => !'#v/8'.includes(r[0]) || !'#v/8'.includes(r.at(-1)) || (!y || y === L.map.length - 1) && /[^#v]/.test(r))) say('edge', {}, { stop: true });
  if (all.includes('w') !== !!L.under) say(L.under ? 'noWater' : 'noUnder', {}, { stop: !L.under }); if (L.under && !L.under.join('').includes('x')) say('noWayUp', {}, { stop: true });
  if (out.some(q => q.stop)) return out;
  for (const m of [L.map, L.under]) if (m) for (const [x, y] of narrowTiles(m).slice(0, 3)) say('narrow', { x, y }, { at: [x, y] });
  const lonely = new Map(), inWire = new Set((L.wires || []).flatMap(w => [...w.by, ...(w.opens || [])].map(String))); L.map.forEach((r, y) => [...r].forEach((c, x) => { const g = data.gates[c]; if ((g?.use && !ALONE.includes(g.use) || g?.opens === 'wire') && !inWire.has(`${x},${y}`)) lonely.has(c) || lonely.set(c, [x, y]); })); for (const [c, spot] of lonely) say('loose', { name: data.gates[c].name }, { at: spot });
  for (const w of L.wires || []) { const runes = w.by.filter(([x, y]) => L.map[y][x] === '3').length, seals = w.by.filter(([x, y]) => L.map[y][x] === '4').length; if (runes && (seals !== 1 || (w.signs || []).length !== runes)) say('runes', { n: runes }, { stop: true, at: w.by[0] }); }
  if (n('6') < n('1')) say('sigils', { n: n('1'), of: n('6') }, { stop: true }); if (n('d') && !n('k')) say('key', {}, { stop: true }); if (n('g') && !n('p')) say('plate', {}, { stop: true });
  if (out.some(q => q.stop)) return out;
  try { if (!finds(data, L)) say('noRoute', {}); } catch { say('noRoute', {}); }
  for (const r of levelRules(data, playable(data, L))) out.push({ text: r }); return out;
}
