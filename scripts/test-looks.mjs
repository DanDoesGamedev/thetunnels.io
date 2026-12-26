// What players look like: choices are cleaned before they are saved or drawn, and the Likeness never gets a face.
// Run: node --test scripts/test-looks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { cleanLook, choice, layersOf, nameOf, randomLook, skinOf, toneOf } from '../look.js';
import { loadData } from './lib/bot.mjs';
const data = loadData(), { groups, default: base, nameLength } = data.looks, art = JSON.parse(readFileSync('data/art.json', 'utf8'));

test('nothing sent by a partner can be drawn unless it is a choice in looks.json', () => {
  assert.deepEqual(cleanLook(data, null), { name: '', ...base }); assert.deepEqual(cleanLook(data, { body: 'x', hat: 7, extra: 1 }), { name: '', ...base });
  assert.equal(cleanLook(data, { name: '  <b>Ada\u0007\n' }).name, 'bAda'); assert.equal(cleanLook(data, { name: 'x'.repeat(200) }).name.length, nameLength);
  const own = randomLook(data, 'Ada'); assert.deepEqual(cleanLook(data, own), own); assert.ok(nameOf(data, cleanLook(data, {})));
});
test('the Likeness wears your hair and hat, but no face or beard, in its own pale skin', () => {
  const look = { ...cleanLook(data, {}), hair: 'long', beard: 'full', hat: 'cap' }, mine = layersOf(data, look).map(l => l[0]), its = layersOf(data, look, true).map(l => l[0]);
  assert.deepEqual(mine, ['face', 'beard', 'long', 'cap']); assert.deepEqual(its, ['long', 'cap']); assert.equal(skinOf(data, look, true)[0], data.looks.likeness); assert.equal(skinOf(data, look)[0], choice(data, look, 'skin').color);
  assert.deepEqual(toneOf('#808080', '#808080'), [1, 1, 1]);
});
test('every choice has its pictures, in the game and in the editor', () => {
  const sheets = ['face', ...Object.values(groups).flat().map(r => r.sheet).filter(Boolean)], missing = [];
  for (const s of sheets) { if (!existsSync(`assets/iso/look-${s}.webp`)) missing.push(`look-${s}`); for (const [n, H] of Object.entries(art.heads || {})) if (!existsSync(`assets/iso/head-${s}${n.slice(8)}.webp`)) missing.push(`${n}: ${s}`); }
  for (const b of groups.body) for (const k of ['body', 'skin']) if (!existsSync(`assets/iso/look-${k}-${b.id}.webp`)) missing.push(`look-${k}-${b.id}`);
  assert.deepEqual(missing, []); assert.deepEqual(Object.keys(art.heads || {}).sort(), ['survivor', 'survivor-chunk', 'survivor-chunk-sneak', 'survivor-sneak', 'survivor-swim']);
});
