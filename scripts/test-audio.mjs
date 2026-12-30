// The sounds, on a pretend sound card that is as strict as a browser. Checks that nothing breaks, not how it sounds. Run: node --test scripts/test-audio.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync('data/audio.json', 'utf8')), log = [];
const num = v => assert.ok(Number.isFinite(v), `not a number: ${v}`), param = () => ({ value: 0, ...Object.fromEntries(['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'].map(k => [k, (...a) => a.forEach(num)])) });
const node = () => ({ connect: q => q, disconnect() {}, ...Object.fromEntries(['gain', 'frequency', 'detune', 'Q', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release', 'delayTime'].map(k => [k, param()])) });
const source = () => { const n = node(); let on = false; return Object.assign(n, { start(t = 0) { num(t); assert.ok(!on, 'started twice'); on = true; log.push({ n, start: t }); }, stop(t = 0) { num(t); assert.ok(on, 'cannot call stop without calling start first'); log.push({ n, stop: t }); } }); };
class Card { currentTime = 1; sampleRate = 100; destination = node(); resume() {} createBuffer(c, l) { const d = Array.from({ length: c }, () => new Float32Array(Math.floor(l))); return { duration: l / 100, getChannelData: i => d[i] }; } async decodeAudioData() { return { duration: 1.5 }; } }
for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'StereoPanner', 'WaveShaper', 'Delay']) Card.prototype['create' + k] = node; for (const k of ['BufferSource', 'Oscillator']) Card.prototype['create' + k] = source;
Object.assign(globalThis, { window: { AudioContext: Card }, document: { baseURI: 'http://localhost/' }, fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
const A = await import('../audio.js'), names = Object.keys(manifest.sounds), files = names.filter(n => manifest.sounds[n].file);
const eggs = () => { log.length = 0; A.eggRattles(1, 4); };

test('every sound plays before its file has loaded, and after', async () => {
  A.useManifest(manifest); globalThis.fetch = (get => async (...a) => { await new Promise(r => setTimeout(r, 50)); return get(...a); })(fetch); A.init();
  for (const n of names) assert.doesNotThrow(() => A.test(n), n); eggs(); assert.ok(log.length); // made in code
  for (let i = 0; i < 50 && A.loaded().length < files.length; i++) await new Promise(r => setTimeout(r, 20)); assert.equal(A.loaded().length, files.length);
  for (const n of names) assert.doesNotThrow(() => A.test(n), n);
});
test('every recorded sound can be given a length: it loops, and stops then', () => {
  for (const n of files) { log.length = 0; A.sample(n, { secs: 4 }); assert.deepEqual(log.map(q => q.start ?? q.stop), [1, 5], n); assert.ok(log[0].n.loop, n); }
});
test('eggs rattle for as long as they are told to (#280)', () => { eggs(); assert.deepEqual(log.map(q => q.start ?? q.stop), [1, 5]); });
test('a sound that breaks does not stop the game', () => {
  const was = console.error, said = []; console.error = e => said.push(e); try { let after = false; A.safely(() => { throw new Error('broken'); }); after = true; assert.ok(after); assert.equal(said.length, 1); } finally { console.error = was; }
  assert.equal(A.safely(() => 7), 7);
});
