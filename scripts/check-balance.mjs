// Player speed rules, read from data. Run: node scripts/check-balance.mjs
// 1) Sprinting must beat every monster (with a margin). 2) Walking must beat most monsters.
// Also: no monster, mixed or not, may have conflicting traits (data/traits.json).
// 3) Swimming (no sprint) must still beat the amphibious monsters.
import { readFileSync } from 'node:fs';
import { prepareData, traitConflicts } from '../content.js';
const raw = Object.fromEntries(['tunables', 'traits', 'creatures', 'difficulty'].map(n => [n, JSON.parse(readFileSync(`data/${n}.json`, 'utf8'))]));
const errors = [], defaults = JSON.parse(readFileSync('data/creature-defaults.json', 'utf8'));
for (const c of prepareData(raw).creatures) for (const k of traitConflicts(c.traits, raw.traits)) errors.push(`${c.name}: traits conflict: ${k}`);
for (const { id } of raw.difficulty) {
  const { T, creatures: C } = prepareData(raw, id), k = T.monsterSpeedMult ?? 1, walk = T.playerSpeed, sprint = walk * T.sprintMult, swim = walk * T.swimMult, margin = 0.9;
  for (const c of C) {
    const v = Math.max(c.speed, c.traits.includes('angeredByLight') ? c.rageSpeed : 0, c.traits.includes('chargesWhenSeen') ? c.chargeSpeed ?? defaults.chargeSpeed : 0) * k;
    if (v >= sprint * margin) errors.push(`${id}: ${c.name} (${v.toFixed(2)}) is not clearly slower than sprint (${sprint.toFixed(2)})`);
    if (c.traits.includes('feelsMotion') && v >= swim * T.kickMult * margin) errors.push(`${id}: ${c.name} (${v.toFixed(2)}) is not clearly slower than fast swimming (${(swim * T.kickMult).toFixed(2)})`);
    if (c.traits.includes('amphibious') && !c.traits.includes('feelsMotion') && !c.traits.includes('chargesWhenSeen') && v >= swim * 1.02) errors.push(`${id}: ${c.name} (${v.toFixed(2)}) is not slower than swimming (${swim.toFixed(2)})`);
  }
  const faster = C.filter(c => c.speed * k > walk);
  if (faster.length >= C.length / 2) errors.push(`${id}: ${faster.length}/${C.length} monsters outrun walking; "most" must be slower`);
  console.log(`balance ${id}: walk ${walk}, sprint ${sprint.toFixed(2)}, swim ${swim.toFixed(2)}; faster than walking: ${faster.map(c => c.name).join(', ') || 'none'}`);
}
if (errors.length) { errors.forEach(e => console.error('balance: ' + e)); process.exit(1); }
