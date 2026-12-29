// Difficulty simulation: bots play every level on every difficulty with fixed seeds, and the win rates must make sense.
// Run: node scripts/test-difficulty.mjs [runs per level] [--table to skip the checks] [--phone to compare a laptop with a phone]
// CI splits the work over several machines: `--shard 1/8 --out part.json` plays one eighth, `--from folder` checks all the parts.
// The "person" bot sees and hears about as much as a player, reacts late and wanders. Read the numbers as "how hard is this
// level compared with that one", not as real win rates. Limits live in data/balance.json.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { loadData, play } from './lib/bot.mjs';

if (!isMainThread) {
  const cache = {};
  parentPort.on('message', job => {
    const data = cache[job.difficulty] ??= loadData(job.difficulty), out = { ...job, won: 0, hits: 0, time: 0, battery: 0, killers: {} };
    for (let seed = 1; seed <= job.runs; seed++) {
      const r = play(data, { level: job.level, seed, policy: job.policy, maxSecs: 240, phone: job.phone });
      out.won += r.won; out.hits += r.hits; out.time += r.time; out.battery += r.minBattery; if (!r.won) out.killers[r.cause] = (out.killers[r.cause] || 0) + 1;
    }
    parentPort.postMessage(out);
  });
} else {
  const { readdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const B = JSON.parse(readFileSync('data/balance.json', 'utf8')), args = process.argv.slice(2), option = name => args.includes(name) ? args[args.indexOf(name) + 1] : null, runs = +args.find(a => /^\d+$/.test(a)) || B.runs, base = loadData(), jobs = [];
  for (const d of base.difficulty) for (let level = 0; level < base.levels.length; level++) jobs.push({ difficulty: d.id, policy: 'person', level, runs });
  for (const policy of ['torch', 'rush']) for (let level = 0; level < base.levels.length; level++) jobs.push({ difficulty: 'normal', policy, level, runs });
  const simulate = async (jobs, res = []) => { await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, availableParallelism())) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); ok(); } };
    w.on('message', r => { res.push(r); next(); }); w.on('error', fail); next();
  }))); return res; };
  const phones = args.includes('--phone'); if (phones) { jobs.length = 0; for (let level = 0; level < base.levels.length; level++) [null, { lag: base.tunables.heat.phoneLag, help: false }, { lag: base.tunables.heat.phoneLag, help: true }].forEach((phone, kind) => jobs.push({ difficulty: 'normal', policy: 'person', level, runs, phone, kind })); }
  const shard = option('--shard'), from = option('--from');
  if (shard) { // every n-th job, so that each machine gets every part of the game and they finish together
    const [i, n] = shard.split('/').map(Number), part = jobs.filter((_, k) => k % n === i - 1);
    writeFileSync(option('--out'), JSON.stringify(await simulate(part))); process.exit(0);
  }
  const wanted = jobs.length, res = from ? readdirSync(from).flatMap(f => JSON.parse(readFileSync(`${from}/${f}`, 'utf8'))) : await simulate(jobs);
  if (from && res.length !== wanted) { console.error(`difficulty: ${res.length} of ${wanted} results in ${from}: a part is missing`); process.exit(1); }
  if (phones) { // the same person on a laptop, on a phone, and on a phone with the grace that phones get (tunables.json `thumbBiteSecs`)
    const at = (k, l) => res.find(r => r.kind === k && r.level === l), show = r => `${Math.round(r.won / r.runs * 100)}% ${(r.hits / r.runs).toFixed(1)}`.padStart(14), mean = (k, f) => base.levels.reduce((s, _, l) => s + f(at(k, l)), 0) / base.levels.length;
    console.log(`wins and hits, ${runs} runs`.padEnd(24) + ['laptop', 'phone', 'phone, helped'].map(q => q.padStart(14)).join('')); base.levels.forEach((L, l) => console.log(`${l + 1} ${L.name}`.padEnd(24) + [0, 1, 2].map(k => show(at(k, l))).join('')));
    console.log('average'.padEnd(24) + [0, 1, 2].map(k => `${Math.round(mean(k, r => r.won / r.runs * 100))}% ${mean(k, r => r.hits / r.runs).toFixed(2)}`.padStart(14)).join('')); process.exit(0);
  }
  const get = (d, p, l) => res.find(r => r.difficulty === d && r.policy === p && r.level === l), pct = r => Math.round(r.won / r.runs * 100), avg = (d, p) => base.levels.reduce((s, _, l) => s + pct(get(d, p, l)), 0) / base.levels.length;
  const hurt = d => base.levels.reduce((s, _, l) => s + get(d, 'person', l).hits / runs, 0) / base.levels.length; // hits per level: moves long before win rates do
  const cols = [...base.difficulty.map(d => [d.id, 'person']), ['normal', 'torch'], ['normal', 'rush']];
  console.log(`win % over ${runs} runs`.padEnd(24) + cols.map(([d, p]) => (p === 'person' ? d : p + ' only').padStart(11)).join('') + '   normal: hits, secs, lowest torch, killers');
  base.levels.forEach((L, l) => { const r = get('normal', 'person', l); console.log(`${l + 1} ${L.name}`.padEnd(24) + cols.map(([d, p]) => String(pct(get(d, p, l))).padStart(11)).join('') + `   ${(r.hits / runs).toFixed(1)}, ${(r.time / runs).toFixed(0)}, ${(r.battery / runs).toFixed(0)}, ${JSON.stringify(r.killers)}`); });
  console.log('average'.padEnd(24) + cols.map(([d, p]) => avg(d, p).toFixed(0).padStart(11)).join(''));
  console.log('hits per level'.padEnd(24) + base.difficulty.map(d => hurt(d.id).toFixed(2).padStart(11)).join(''));
  if (!args.includes('--table')) {
    const errors = [], avgs = Object.fromEntries(base.difficulty.map(d => [d.id, avg(d.id, 'person')]));
    const low = base.difficulty.flatMap(d => base.levels.map((_, l) => get(d.id, 'person', l)).filter(r => pct(r) < B.minWin[d.id])); // a few runs can be bad luck: whatever falls short is measured again over four times as many
    for (const r of await simulate(low.map(r => ({ difficulty: r.difficulty, policy: r.policy, level: r.level, runs: runs * 4 })))) { const v = pct(r), min = B.minWin[r.difficulty], what = `${base.levels[r.level].name} on ${r.difficulty}: bot wins ${v}% of ${r.runs}`; if (v < min) errors.push(`${what}, needs ${min}%`); else console.log(what + ', on a second look'); }
    const order = base.difficulty.map(d => d.id); // data/difficulty.json runs from easiest to hardest
    for (let i = 1; i < order.length; i++) {
      const [a, b] = [order[i - 1], order[i]];
      if (avgs[a] < avgs[b]) errors.push(`${a} is won less often than ${b} (${avgs[a].toFixed(0)}% against ${avgs[b].toFixed(0)}%)`);
      if (hurt(b) < hurt(a) * B.hitsStep) errors.push(`${b} does not hurt clearly more than ${a} (${hurt(b).toFixed(2)} hits per level against ${hurt(a).toFixed(2)}, needs ×${B.hitsStep})`);
    }
    for (const p of ['torch', 'rush']) { const lost = base.levels.filter((_, l) => pct(get('normal', p, l)) <= 50).length; if (lost < B.careless.mustLose) errors.push(`"${p} only" loses just ${lost} levels, should lose at least ${B.careless.mustLose}: the monsters' rules do not matter enough`); }
    const third = Math.ceil(base.levels.length / 3), part = (a, b) => { let s = 0; for (let l = a; l < b; l++) s += pct(get('normal', 'person', l)); return s / (b - a); };
    if (part(0, third) < part(base.levels.length - third, base.levels.length)) errors.push('the last levels are easier than the first ones');
    if (errors.length) { errors.forEach(e => console.error('difficulty: ' + e)); process.exit(1); }
    console.log('difficulty OK');
  }
}
