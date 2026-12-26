// Generated levels must be solvable, repeatable, follow data/generator.json, and get harder with depth.
// Run: node scripts/test-generator.mjs [seeds per depth]
import { checkMine } from './lib/mine-check.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { loadData, play } from './lib/bot.mjs';
import { generateLevel, solvable } from '../gen.js';
import { traitConflicts } from '../content.js';
const depths = [1, 2, 3, 4, 6, 8, 11, 15], seeds = +process.argv[2] || 12;

if (!isMainThread) {
  const data = loadData(), { depth } = workerData, R = data.generator, errors = [], out = { depth, won: 0, played: 0, proof: 0, hits: 0, time: 0, slow: 0, tries: 0, causes: {} };
  for (let seed = 1; seed <= seeds; seed++) {
    const at = `depth ${depth}, seed ${seed}`, t0 = performance.now(); let L; try { L = generateLevel(data, { depth, seed }); } catch (e) { errors.push(e.message); continue; }
    out.slow = Math.max(out.slow, performance.now() - t0); out.tries += L.tries;
    if (seed < 4 && JSON.stringify(generateLevel(data, { depth, seed })) !== JSON.stringify(L)) errors.push(`${at}: not repeatable`);
    if (!solvable(data, L)) errors.push(`${at}: not solvable`);
    if (new Set(L.map.map(r => r.length)).size > 1 || (L.under && (L.under.length !== L.map.length || L.under[0].length !== L.map[0].length))) errors.push(`${at}: uneven map`);
    for (const m of L.creatures || []) if (traitConflicts(m.traits, data.traits).length) errors.push(`${at}: ${m.name} mixes traits that conflict`);
    const all = [...L.map, ...(L.under || [])].join('');
    checkMine(at, L, errors); if (L.map.some(r => r.includes('j'))) out.carts = (out.carts || 0) + 1; if (L.map.some(r => r.includes('$'))) out.foul = (out.foul || 0) + 1;
    for (const [id, r] of Object.entries(R.monsters)) {
      if (!all.includes(id) && !L.timed.some(t => t.id === id)) continue;
      if (r.company) { out.company = (out.company || 0) + 1; if ([...all].filter(c => r.company.of.includes(c)).length < r.company.least) errors.push(`${at}: ${id} has nobody to bring`); }
      if (r.from > depth) errors.push(`${at}: ${id} is too early`); if (r.lights && !L.lights.length) errors.push(`${at}: ${id} has no wall fires`); if (r.water && !L.under) errors.push(`${at}: ${id} has no water`);
    }
    { const n = L.timed.length + (L.strays?.length || 0) + [...all].filter(c => data.creatures.some(q => q.id === c) || L.creatures?.some(q => q.id === c)).length; if (n > R.count.max) errors.push(`${at}: ${n} monsters, at most ${R.count.max}`); }
    const one = { ...data, levels: [L] }, first = play(one, { level: 0, seed, policy: 'person', maxSecs: 300 }); out.played++; out.won += first.won; out.hits += first.hits; out.time += first.time; if (!first.won) out.causes[first.cause] = (out.causes[first.cause] || 0) + 1;
    const ghost = play(one, { level: 0, seed, ghost: true, maxSecs: 300 }); if (!ghost.won) errors.push(`${at}: cannot be finished even without being hurt (${ghost.cause})`);
  }
  parentPort.postMessage({ ...out, errors });
} else {
  const queue = [...depths].reverse(), res = [], next = async () => { for (let depth; (depth = queue.shift());) res.push(await new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { depth }, argv: process.argv.slice(2) }); w.on('message', ok); w.on('error', no); })); };
  await Promise.all([next(), next(), next(), next()]); res.sort((a, b) => a.depth - b.depth);
  for (const r of res) console.log(`depth ${String(r.depth).padStart(2)}: bot wins ${String(Math.round(r.won / r.played * 100)).padStart(3)}%, ${(r.hits / r.played).toFixed(1)} hits, ${(r.time / r.played).toFixed(0)}s; made in ${(r.tries / r.played).toFixed(1)} tries, slowest ${r.slow.toFixed(0)}ms ${JSON.stringify(r.causes)}`);
  const errors = res.flatMap(r => r.errors), hurt = r => r.hits / r.played, half = res.length / 2, avg = a => a.reduce((s, r) => s + hurt(r), 0) / a.length;
  if (avg(res.slice(0, half)) >= avg(res.slice(half))) /* wounds, because with few monsters the bot nearly always wins */ errors.push('deep levels are not harder than shallow ones');
  if (errors.length) { errors.slice(0, 30).forEach(e => console.error('generator: ' + e)); process.exit(1); }
  const sum = k => res.reduce((n, r) => n + (r[k] || 0), 0); console.log(`generator OK: ${res.length * seeds} levels, ${sum('carts')} with a mine cart, ${sum('foul')} with bad air, ${sum('company')} with a Likeness and its company`);
}
