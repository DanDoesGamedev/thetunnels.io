// Draws the isometric view on a pretend WebGL, so that a frame that throws (which stops the game loop) fails here.
// It checks that drawing works, not how it looks. Run: node --test scripts/test-iso-draw.mjs
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { loadData } from './lib/bot.mjs';
import { createSim } from '../sim.js';

const anything = () => new Proxy({}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : k in o ? o[k] : (o[k] = stub())), set: (o, k, v) => ((o[k] = v), true) });
const stub = () => { const f = () => anything(); return f; };
const paper = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? s => ({ width: String(s).length * 6 }) : /Gradient$|Pattern$/.test(k) ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: (o, k, v) => ((o[k] = v), true) });
const canvas = () => { const gl = anything(), c = paper(); Object.assign(gl, { getShaderParameter: () => true, getProgramParameter: () => 1, getActiveUniform: () => ({ name: 'u' }) }); return { width: 300, height: 150, style: {}, getContext: kind => (kind === 'webgl2' ? gl : c), addEventListener() {}, before() {}, after() {}, classList: { add() {} } }; };
Object.assign(globalThis, {
  document: { createElement: canvas }, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600, addEventListener() {}, Path2D: function () { return paper(); },
  Image: function () { return canvas(); }, OffscreenCanvas: function () { return canvas(); }, createImageBitmap: async () => ({ width: 64, height: 64, close() {} }),
  fetch: async url => ({ ok: true, json: async () => JSON.parse(readFileSync(url, 'utf8')), blob: async () => ({}) }),
});
const { cleanLook } = await import('../look.js'), { createRenderer } = await import('../render.js'), { createIsoRenderer } = await import('../iso.js');

// A lookalike wears a survivor's body and crouches when you do. The crouched body has no swipe, so it has to stand up for one.
for (const shape of ['likeness', 'crystalline', 'sapphire']) for (const players of [1, 2]) for (const sneaking of [true, false]) test(`a ${shape} likeness can swipe and miss: ${players} player, ${sneaking ? 'crouched' : 'standing'}`, async () => {
  const data = loadData(), sim = createSim(data, { rng: () => .5 }), { G } = sim, n = data.levels.findIndex(L => L.name === 'The Vigil');
  sim.setPlayers(players); sim.load(n); const c = G.creatures.find(q => q.def.id === 'ξ'); c.def = data.creatures.find(d => d.shape === shape);
  Object.assign(c, { x: G.p.x + 1, y: G.p.y, hid: false }); const copied = players > 1 ? 1 : 0; sim.as(copied, () => (G.sneaking = sneaking)); // in 2-player it copies your partner
  const c2d = canvas(), R = await createIsoRenderer(c2d, data, sim, createRenderer(c2d, data, sim));
  let now = 0; const view = () => ({ hint: '', hintT: 0, now: (now += .05), banner: '', bannerT: 0, chat: [], caps: [], ecg: [0, 1], gibs: [], shake: 0, beatPulse: 0, breathPhase: 0, breathAmp: .02, stick: null, aimStick: null, dropKey: 'Q', actKeys: [['E', 'Shove']], opts: { hints: true, hud: 1, brightness: 0 } });
  const frames = async many => { for (let i = 0; i < many; i++) { R.draw(view()); await new Promise(setImmediate); } };
  if (players > 1) R.wear([cleanLook(data, {}), cleanLook(data, {})]); R.buildTexture?.(); await frames(20); // the bodies load as it is drawn
  c.rear = .9; await frames(2); c.rear = 0; await frames(20); // the blow comes down, and nothing is hit
});
