// Levels players make (custom.js): the code, what is let in, and the faults. Run: node --test scripts/test-custom.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './lib/bot.mjs';
import { createSim } from '../sim.js';
import { blank, cleanLevel, faults, fromCode, isBeaten, playable, printOf, shelf, toCode } from '../custom.js';
const data = loadData(), store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('every story level survives a code, and nothing stops it from being played', async () => {
  for (const L of data.levels) { const q = cleanLevel(data, L), back = await fromCode(data, await toCode(q)); assert.deepEqual(back, q, L.name); assert.deepEqual(cleanLevel(data, q), q); const stop = faults(data, q).filter(f => f.stop); assert.deepEqual(stop, [], L.name); assert.deepEqual(faults(data, q).filter(f => f.text === data.t('editor.fault.noRoute')), [], L.name); }
});
test('a row out of levels.json works as a code too', async () => { const L = cleanLevel(data, data.levels[2]); assert.deepEqual(await fromCode(data, JSON.stringify(L, null, 1)), L); });
test('a bad code is refused, and a good one brings nothing strange with it', async () => {
  for (const bad of ['', 'hello', 'TUN1.', 'TUN1.!!!', 'TUN1.AAAA', '{', '{}', '{"map":[]}', '{"map":["####","#S"]}', JSON.stringify({ map: Array(90).fill('#'.repeat(90)) })]) await assert.rejects(fromCode(data, bad), /badCode|badLevel/, bad.slice(0, 20));
  const huge = await toCode({ map: ['#'.repeat(3e6)] }); await assert.rejects(fromCode(data, huge), /badCode/, 'it unpacks to far too much');
  const L = cleanLevel(data, { name: 'a\u202eb\n' + 'x'.repeat(99), map: ['######', '#S?€é#', '#.E..#', '######'], evil: 1, creatures: [{ id: 'W' }], __proto__: { x: 1 }, hints: [{ x: 1, y: 1, text: '<img onerror=1>'.repeat(50) }, { text: 5 }, null], wires: [{ by: [[99, 1]], opens: [[1, 1]] }, { by: [[3, 1]], opens: [[2, 2]] }], with: { 1: [[2, 2, 'W'], [2, 2, '€']] } });
  assert.deepEqual(Object.keys(L).sort(), ['biome', 'hints', 'map', 'name', 'with']); assert.equal(L.map[1], '#S?..#'); assert.ok(L.name.length <= 32 && !/[\u202e\n]/.test(L.name)); assert.equal(L.hints.length, 1); assert.ok(L.hints[0].text.length <= 160); assert.deepEqual(L.with, { 1: [[2, 2, 'W']] });
});
test('beaten holds for the level as it was, not after a change', () => {
  const s = shelf(store()), level = blank(data, 'Mine'); s.put({ id: 'a', level, own: true }); assert.ok(!isBeaten(s.get('a'))); s.played('a', { won: false }); s.played('a', { won: true, secs: 40 }); s.played('a', { won: true, secs: 55 });
  const q = s.get('a'); assert.ok(isBeaten(q)); assert.deepEqual([q.plays, q.wins, q.best], [3, 2, 40]); s.put({ id: 'a', level: { ...level, name: 'Other' } }); assert.ok(!isBeaten(s.get('a'))); assert.notEqual(printOf(level), printOf(s.get('a').level)); s.drop('a'); assert.equal(s.all().length, 0);
});
test('a made level ends when you get out: no next one, no Endless, no diary pages', () => {
  const L = blank(data, 'Mine'), heard = [], sim = createSim(data, { emit: type => heard.push(type) }), { G } = sim; assert.deepEqual(faults(data, L), []); sim.setSource(() => playable(data, L), true); sim.load(0); assert.ok(G.custom && !G.endless); G.p.x = L.map[0].length - 4.5; G.p.y = L.map.findIndex(r => r.includes('E')) + .5; sim.step(1 / 60, {}); assert.equal(G.state, 'win'); assert.ok(heard.includes('win') && !heard.includes('left')); sim.setSource(null); sim.load(0); assert.ok(!G.custom);
});
test('what is wrong is said: no start, a lonely lever, too few sigils', () => {
  const L = blank(data, 'x'), draw = f => cleanLevel(data, { ...L, map: L.map.map(f) }), says = q => faults(data, q).map(f => f.text).join(' '); assert.match(says(draw(r => r.replace('S', '.'))), /one way in/); assert.match(says(draw((r, y) => (y === 5 ? r.slice(0, 5) + ')' + r.slice(6) : r))), /not on a wire/); assert.match(says(draw((r, y) => (y === 5 ? r.slice(0, 5) + '1' + r.slice(6) : r))), /1 sockets/);
});
