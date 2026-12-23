// Checks the isometric prototype (?room=1): the sheets listed in data/art.json exist and are big enough for their
// animations, and a careful bot can walk out of data/iso-room.json. Run: node scripts/check-iso.mjs
import { existsSync, readFileSync } from 'node:fs';
import { loadData, play } from './lib/bot.mjs';
const art = JSON.parse(readFileSync('data/art.json', 'utf8')), room = JSON.parse(readFileSync('data/iso-room.json', 'utf8')), errors = [];
for (const [name, s] of Object.entries(art.sprites)) {
  for (const f of [s.file, s.normals]) if (!existsSync(art.folder + f)) errors.push(`${name}: ${art.folder}${f} is missing`);
  for (const [a, r] of Object.entries(s.anims)) if (r.at + r.frames * r.dirs > s.cols * s.rows) errors.push(`${name}: "${a}" runs off the end of the sheet`);
}
for (const [shape, name] of Object.entries(art.creatures)) if (!art.sprites[name]) errors.push(`creatures.${shape}: no sprite called "${name}"`);
const W = room.map[0].length, open = (x, y) => (room.map[y]?.[x] ?? '#') !== '#';
room.map.forEach((row, y) => { if (row.length !== W) errors.push(`${room.name}: row ${y} has length ${row.length}, expected ${W}`); [...row].forEach((c, x) => { if (open(x, y) && ![[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => open(x + a, y + b) && open(x + a + 1, y + b) && open(x + a, y + b + 1) && open(x + a + 1, y + b + 1))) errors.push(`${room.name}: tile (${x},${y}) is in a gap narrower than 2 tiles`); }); });
const data = loadData(); data.levels = [room]; let won = 0; const runs = 12; if (!errors.length) for (let seed = 1; seed <= runs; seed++) won += play(data, { level: 0, seed }).won ? 1 : 0;
if (!errors.length && won < runs * .4) errors.push(`${room.name}: the careful bot only got out ${won} times in ${runs}`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`iso OK: ${Object.keys(art.sprites).length} sprite sheets, ${room.name}: bot got out ${won}/${runs}`);
