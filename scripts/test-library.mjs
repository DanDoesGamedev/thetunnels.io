// The data format, translations and the Library's ratings. Run: node --test scripts/test-library.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData, readData } from './lib/bot.mjs';
import { createSim } from '../sim.js';
import { fingerprint } from '../coop.js';
import { titled } from '../content.js';
import { marked, translate, wordsIn } from '../lang.js';
import { hintFor, partsOf, rate, splitPages, tagsOf } from '../library.js';

test('a translation changes what you read, never how the game finds things', () => {
  const plain = loadData(), other = loadData(undefined, marked);
  assert.notEqual(other.levels[0].title, plain.levels[0].title); assert.equal(other.levels[0].name, plain.levels[0].name);
  assert.deepEqual(other.diary.map(d => [d.id, d.level]), plain.diary.map(d => [d.id, d.level]));
  assert.equal(fingerprint(other), fingerprint(plain), 'two players in different languages can play together');
  assert.match(other.text.hud.swapKey, /\{key\}.*\{item\}/, 'the holes the game fills in are left alone');
});
test('an English line that has changed is shown in English until it is translated again', () => {
  const raw = titled(readData()), k = 'creatures.W.rule', en = wordsIn(raw, raw.lang.words)[k];
  assert.equal(translate(raw, { [k]: { en, to: 'Se fige.' } }).creatures[0].rule, 'Se fige.');
  assert.equal(translate(raw, { [k]: { en: 'An older line.', to: 'Se fige.' } }).creatures[0].rule, en);
  assert.equal(raw.creatures[0].rule, en, 'the English is not touched');
});
test('ratings follow the real numbers', () => {
  const data = loadData(), of = (row, id) => rate(data, row).find(s => s.id === id).band, by = n => data.creatures.find(c => c.name === n);
  assert.equal(of(by('Patience'), 'speed'), 'low'); assert.equal(of({ ...by('Patience'), speed: 9 }, 'speed'), 'high');
  assert.equal(of(by('Hoarder'), 'harm'), 'none'); assert.equal(of(by('Patience'), 'harm'), 'high'); assert.equal(of(by('Weeper'), 'harm'), 'medium', 'a stat the row does not set comes from the defaults');
  assert.equal(of(by('Clicker Hunter'), 'sight'), 'none', 'blind'); assert.deepEqual(tagsOf(data, by('Warden')).map(t => t.split(':')[0]), ['Heavy', 'Eats meat']);
});
test('a page is found when you pick it up, and an old save keeps what it had', () => {
  const data = loadData(), got = []; const sim = createSim(data, { rng: () => .5, emit: (t, v) => { if (t === 'pickup') got.push(v); } }); sim.load(1); const { G } = sim, it = G.items.find(i => i.id === 'Footfalls/2');
  G.creatures.length = 0; Object.assign(G.p, { x: it.x, y: it.y }); sim.step(1 / 30, {}); assert.equal(got[0]?.id, 'Footfalls/2');
  const old = { pages: { 'Footfalls/1': 1 }, read: { H: 1, W: 1 } }; splitPages(data, old); for (const k of ['H', 'W']) assert.ok(partsOf(data, old, k).full, 'a found page counts as every part'); assert.equal(partsOf(data, old, 'X').got, 0);
  const now = { pages: { 'Footfalls/1': 1 }, split: 1 }; splitPages(data, now); assert.equal(partsOf(data, now, 'H').got, 1);
});
test('an entry you own never appears again, and the first part lies nearest the way in', () => {
  const data = loadData(), have = new Set(), sim = createSim(data, { rng: () => .5, owned: id => have.has(id) }), pages = () => sim.G.items.filter(q => ['diary', 'slip'].includes(q.kind)), n = data.levels.findIndex(L => L.name === 'Winding Ways');
  sim.load(n); const all = pages(), [x, y] = sim.G.startPos, parts = all.map(q => data.diary.find(d => d.id === q.id)); assert.ok(all.length >= 4); assert.ok(all.some(q => q.kind === 'slip'));
  const first = all.toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; assert.equal(data.diary.find(d => d.id === first.id).part, 1);
  have.add(first.id); sim.load(n, true); assert.equal(pages().length, all.length - 1); for (const d of parts) have.add(d.id); sim.load(n); assert.equal(pages().length, 0);
});
test('a hint on the row wins over the list', () => { const data = loadData(); assert.equal(hintFor(data, 'creatures', 'W', { hint: 'x' }), 'x'); assert.ok(hintFor(data, 'creatures', 'W', {})); });
