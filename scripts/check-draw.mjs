// Draws the screen on a pretend canvas, so a mistake that would leave a player with half a HUD fails here. It checks that
// drawing works and that the words arrive, not how it looks. Run: node scripts/check-draw.mjs
import { loadData } from './lib/bot.mjs';
import { createSim } from '../sim.js';
let said = [];
const paper = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? s => ({ width: String(s).length * 6 }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'fillText' ? s => said.push(String(s)) : () => {}), set: (o, k, v) => ((o[k] = v), true) });
const canvas = () => { const c = paper(); return { width: 300, height: 150, style: {}, getContext: () => c, addEventListener() {} }; };
Object.assign(globalThis, { document: { createElement: canvas }, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600, addEventListener() {}, Path2D: function () { return paper(); } });
const { createRenderer } = await import('../render.js'), data = loadData(), sim = createSim(data, { rng: () => .5 }), { G } = sim, errors = [], H = data.text.hud, tags = data.text.tags;
sim.load(0); const R = createRenderer(canvas(), data, sim); R.buildTexture?.();
const base = { hint: '', hintT: 0, now: 1, banner: '', bannerT: 0, chat: [], caps: [], ecg: [0, 1], gibs: [], shake: 0, beatPulse: 0, breathPhase: 0, breathAmp: .02, stick: null, aimStick: null, dropKey: 'Q', actKeys: [['E', 'Shove']], opts: { hints: true, hud: 1, brightness: 0 } };
const look = (name, set, view, want) => { sim.load(set?.level ?? 0); G.levelTime = 0; set?.(G); said = []; try { R.draw({ ...base, now: base.now += 9, ...view, opts: { ...base.opts, ...view?.opts } }); } catch (e) { return errors.push(`${name}: ${e.message}`); } const all = said.join(' '); for (const w of want) if (!all.includes(w)) errors.push(`${name}: "${w}" is not on screen`); };
const at = (n, f = () => {}) => Object.assign(f, { level: n }), item = Object.keys(data.items)[0], pool = data.levels.findIndex(L => L.under);
look('first level', null, {}, [H.torch, H.stamina, H.noise, H.fear, 'Shove']);
look('tired and scared', G => { G.tired = true; G.fear = 1; G.noiseLevel = 1; G.battery = 5; G.hp = 1; }, {}, [H.tired, H.afraid, H.loud]);
look('something took the torch', G => { G.battery = 60; }, { drain: { had: 100, at: 9 } }, [H.torch]);
for (const touch of [false, true]) look('swap', G => { G.near = { def: data.items[item], kind: 'item', x: G.p.x, y: G.p.y }; }, { touch }, [data.items[item].name]);
look('messages', null, { banner: 'BANNER', bannerHead: 'HEAD', bannerT: 3, hint: 'HINT', hintT: 3, chat: [{ t: 'THOUGHT', age: 0 }], caps: [{ text: 'CAPTION', age: 0 }] }, ['BANNER', 'HEAD', 'HINT', 'THOUGHT', 'CAPTION']);
look('pick-ups', G => { G.items = [{ kind: 'battery', x: G.p.x + .5, y: G.p.y }, { kind: 'diary', x: G.p.x + .5, y: G.p.y }]; }, {}, [tags.battery, tags.diary]);
look('under water', at(pool, G => { G.layers.surf = { map: G.map, creatures: G.creatures, items: G.items, objects: G.objects }; Object.assign(G, G.layers.under, { layer: 'under', o2: 10 }); }), {}, []);
data.levels.forEach((L, n) => look(L.name, at(n), {}, []));
if (errors.length) { errors.forEach(e => console.error('draw: ' + e)); process.exit(1); }
console.log(`draw OK: ${data.levels.length} levels and every HUD state`);
