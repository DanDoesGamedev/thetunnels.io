// Checks the isometric view without a browser: every sheet in data/art.json exists and is big enough for its animations,
// every monster shape has one with the animations iso.js asks for, every item and object has a model, and every level
// (both layers, and a few generated ones) turns into a sound mesh with a lit exit. Run: node scripts/check-iso.mjs
import { existsSync, readFileSync, statSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { createSim } from '../sim.js';
import { generateLevel } from '../gen.js';
import { buildCave, buildStill, ITEM_IDS } from '../iso-world.js';
const art = JSON.parse(readFileSync('data/art.json', 'utf8')), data = loadData(), errors = [], file = (who, f) => { if (!existsSync(art.folder + f)) errors.push(`${who}: ${art.folder}${f} is missing`); else return statSync(art.folder + f).size; };
let bytes = 0;
for (const [name, s] of Object.entries(art.sprites)) {
  if (s.as) { if (s.sneak) for (const a of Object.values(s.sneak)) if (!art.sprites[s.as + '-sneak']?.anims[a]) errors.push(`${name}: borrows "${a}" from ${s.as}-sneak, which has none`); for (const a of Object.values(s.anims)) if (!art.sprites[s.as]?.anims[a]) errors.push(`${name}: borrows "${a}" from ${s.as}, which has none`); continue; } // it wears a player's body
  for (const f of [s.file, s.normals]) bytes += file(name, f) || 0;
  for (const [a, r] of Object.entries(s.anims)) if (r.at + r.frames * r.dirs > s.cols * s.rows) errors.push(`${name}: "${a}" runs off the end of the sheet`);
}
const need = (name, list) => { const s = art.sprites[name]; if (!s) errors.push(`no sprite called "${name}"`); else for (const a of list) if (!s.anims[a]) errors.push(`${name}: no "${a}" animation`); };
need('survivor', ['idle', 'walk', 'run', 'shove', 'fall']); need('survivor-swim', ['swim']); need('survivor-chunk', ['idle', 'walk', 'run', 'shove', 'fall']); need('survivor-sneak', ['crouch', 'sneak']); need('survivor-chunk-sneak', ['crouch', 'sneak']);
for (const c of data.creatures) { const n = art.creatures[c.shape]; if (!n) errors.push(`${c.name}: no sprite for shape "${c.shape}" in art.json creatures`); else if (!c.cloud) need(n, art.sprites[n]?.anims.fly ? ['fly'] : c.segs || art.sprites[n]?.spine ? ['walk', 'body', 'end', 'lunge'] : ['walk', 'lunge']); }
for (const n of new Set(Object.values(art.creatures))) if (!art.portraits.order.includes(n)) errors.push(`${n}: no portrait (run scripts/art/make-portraits.py)`); file('portraits', art.portraits.file);
for (const k of [...Object.entries({ ...data.floors, ...data.hazards, ...data.gates, ...data.props }).filter(([, d]) => !d.state).map(([k]) => k), ...Object.values({ ...data.items, ...data.objects }).map(d => d.id)]) if (!art.library.order.includes(k)) errors.push(`"${k}": no library picture (add it to scripts/art/make-pictures.mjs and run it)`); file('library', art.library.file);
for (const i of Object.values(data.items)) if (!ITEM_IDS.includes(i.id)) errors.push(`iso-world.js has no model for the item "${i.id}"`);
const sim = createSim(data), G = sim.G, EL = art.camera.elevation * Math.PI / 180, F = data.T.iso; let meshes = 0;
const check = (name, layer) => {
  if (!G.creatures) return; const cave = buildCave({ map: G.map, tileSolid: sim.tileSolid, data, F, SE: Math.sin(EL), CE: Math.cos(EL) }), still = buildStill({ G, L: G.L, layer, data, tileSolid: sim.tileSolid, F }); meshes++;
  if (cave.verts.some(v => !Number.isFinite(v)) || still.verts.some(v => !Number.isFinite(v))) errors.push(`${name}: the mesh has a hole in it (not a number)`);
  if (!cave.chunks.length || still.verts.length % 36) errors.push(`${name}: broken mesh`);
  if (layer === 'surf' ? !still.lights.some(l => l.day) : !still.lights.some(l => l.up)) errors.push(`${name}: no light on the way ${layer === 'surf' ? 'out' : 'up'}`);
};
data.levels.forEach((L, n) => { sim.load(n); check(L.name, 'surf'); if (L.under) { G.map = G.layers.under.map; check(L.name + ' (underwater)', 'under'); } });
for (const depth of [1, 5, 9]) { sim.setSource(() => generateLevel(data, { depth, seed: depth })); sim.load(0); check(`Endless depth ${depth}`, 'surf'); }
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
console.log(`iso OK: ${Object.keys(art.sprites).length} sprite sheets (${(bytes / 1e6).toFixed(1)} MB), ${meshes} caves`);
