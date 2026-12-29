// Photographs the game itself, so pictures always match it. Run again after changing models, textures or the HUD. Needs Playwright (`npm i --no-save playwright`), pillow and a web server on the game.
//   python3 -m http.server 8771 &   node scripts/art/make-pictures.mjs library   (assets/iso/library.webp, the Library's Environment tab)
//                                   node scripts/art/make-pictures.mjs clouds    (assets/iso/portrait-<name>.webp, then run make-portraits.py)
//                                   node scripts/art/make-pictures.mjs shots     (assets/shots/N.jpg, the hub carousel)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
const { chromium } = createRequire(import.meta.url)('playwright'), URL = process.env.GAME || 'http://localhost:8771/', job = process.argv[2], tmp = mkdtempSync(tmpdir() + '/pictures-');

// what to photograph: a tiny map centred on (5.5, 5.5); `tiles` is how much of it fits in the picture
const room = (edit = {}) => Array.from({ length: 11 }, (_, y) => (y === 0 || y === 10 ? '#'.repeat(11) : edit[y] || '#.........#')), wall = '#'.repeat(11);
const LIBRARY = {
  '~': { map: room({ 4: '#...~~~...#', 5: '#...~~~...#', 6: '#...~~~...#' }), tiles: 4.2 }, ',': { map: room({ 5: '#...,,....#', 6: '#....,....#' }), tiles: 2.4 }, ':': { map: room({ 4: '#...:::...#', 5: '#...:::...#', 6: '#...:::...#' }), tiles: 2.6 }, w: { map: room({ 4: '#...www...#', 5: '#...www...#', 6: '#...www...#' }), tiles: 5 },
  '^': { map: room({ 5: '#...^^....#', 6: '#...^^....#' }), tiles: 2.8 }, v: { map: room({ 1: wall, 2: wall, 3: wall, 4: '###vvvvv###' }), tiles: 3.4, up: .6 }, '%': { map: room({ 4: '#...%%%...#', 5: '#...%%%...#', 6: '#...%%%...#' }), tiles: 2.6, up: .1 },
  d: { map: room({ 1: wall, 5: '####dd#####' }), tiles: 3.6, up: .7 }, g: { map: room({ 5: '####gg#####', 1: '#p........#' }), tiles: 3.6, up: .6 }, p: { tiles: 1.9, map: room({ 5: '#....p....#' }) },
  torch: { map: room({ 1: wall, 2: wall, 3: wall, 4: wall }), lights: [{ x: 5.5, y: 5.5, r: 3.2 }], tiles: 2.6, up: .9, dark: true }, exit: { map: room({ 1: wall, 2: wall, 3: wall, 4: '####EE#####', 5: '#...EE....#' }), tiles: 5, up: .5 },
  stone: { map: room({ 5: '#....s....#' }), tiles: .7 }, flare: { map: room({ 5: '#....f....#' }), tiles: .7 }, bait: { map: room({ 5: '#....m....#' }), tiles: .7 }, tonic: { map: room({ 5: '#....t....#' }), tiles: .7, up: .08 }, airsack: { map: room({ 5: '#....a....#' }), tiles: .7, up: .08 }, bandage: { map: room({ 5: '#....b....#' }), tiles: .7 }, key: { map: room({ 5: '#....k....#' }), tiles: .7 },
  r: { map: room({ 1: wall, 4: '####rr#####' }), tiles: 3.2, up: .6 }, y: { map: room({ 1: wall, 4: '####yy#####' }), tiles: 3.2, up: .6 }, 0: { map: room({ 1: wall, 4: '####00#####' }), tiles: 3.2, up: .6 }, q: { map: room({ 1: wall, 2: wall, 3: '#####q#####', 4: '#####q#####' }), tiles: 3.2, up: .6 },
  5: { map: room({ 1: wall, 4: '####55#####' }), wires: [{ by: [], opens: [[4, 4], [5, 4]] }], tiles: 3.6, up: .7 }, 1: { map: room({ 5: '#....1....#' }), wires: [{ by: [[5, 5]] }], tiles: 2, up: .5 }, 3: { map: room({ 5: '#....3....#' }), wires: [{ by: [[5, 5]] }], tiles: 2, up: .5 }, 4: { map: room({ 5: '#....4....#' }), wires: [{ by: [[5, 5]] }], tiles: 2, up: .4 }, sigil: { map: room({ 5: '#....6....#' }), tiles: .7 },
  u: { map: room({ 5: '#....u....#' }), tiles: 1.5, up: .15 }, '-': { map: room({ 5: '#....-....#' }), tiles: 2.3, up: .6 }, ';': { map: room({ 5: '#....;....#' }), tiles: 1.5, up: .2 }, "'": { map: room({ 5: "#...''....#", 6: "#....'....#" }), tiles: 3.4, up: .1, glow: true }, 9: { map: room({ 5: '#....9....#' }), tiles: 2, up: .5 },
  '!': { map: room({ 5: '#...!!....#', 6: '#...!!....#' }), tiles: 2.8 }, '/': { map: room({ 1: wall, 2: wall, 3: wall, 4: '###/////###' }), tiles: 3.4, up: .6 }, 8: { map: room({ 1: wall, 2: wall, 3: wall, 4: '####888####' }), tiles: 3.4, up: .5 }, '}': { map: room({ 1: wall, 4: '#####}#####' }), tiles: 2.8, up: .7 },
  '|': { map: room({ 1: wall, 2: wall, 3: '####.######', 4: '#####|#####', 5: '#####|#####', 6: '#####|#####' }), tiles: 4 }, '*': { map: room({ 5: '#....*....#' }), tiles: 2.6, up: .8 },
  h: { map: room({ 1: wall, 2: wall, 3: wall, 4: '##hhhhhhh##', 5: '##hhhhhhh##', 6: '##hhhhhhh##', 7: '##hhhhhhh##' }), tiles: 5, at: [6.5, 5.6], to: [2.6, 5.6], up: .4 }, '@': { map: room({ 1: wall, 2: wall, 3: wall, 4: '#####@#####', 5: '#.........#' }), tiles: 3.2, up: .7 },
  '&': { map: room({ 3: '#wwwwwwwww#', 4: '#wwwwwwwww#', 5: '#..&&&&&..#', 6: '#..&&&&&..#', 7: '#wwwwwwwww#' }), tiles: 5.4 }, z: { map: room({ 4: '#..zzzzz..#', 5: '#..zzzzz..#', 6: '#..zzzzz..#' }), under: room(), tide: .55, tiles: 4.6 }, 'Θ': { map: room({ 1: wall, 2: wall, 3: wall, 4: '##ΘΘΘΘΘΘ###', 5: '##ΘΘΘΘΘΘ###', 6: '##ΘΘΘΘΘΘ###' }), under: room(), basins: [{ at: [4, 5] }], tide: .5, tiles: 4.4, up: .5 }, 'Ω': { map: room({ 5: '#....Ω....#' }), wires: [{ by: [[5, 5]] }], tiles: 2.2, up: .6 },
  '[': { map: room({ 1: wall, 5: '####[[#####' }), tiles: 3.6, up: .7 }, '(': { map: room({ 5: '#....(....#' }), wires: [{ by: [[5, 5]] }], tiles: 2, up: .6 }, ')': { map: room({ 5: '#....)....#' }), wires: [{ by: [[5, 5]] }], tiles: 2.2, up: .7 },
  '{': { map: room({ 5: '#....{....#' }), wires: [{ by: [[5, 5]] }], tiles: 2.4, up: .7 }, '?': { map: room({ 5: '#....?....#' }), wires: [{ by: [[5, 5]] }], tiles: 2.3, up: .75 },
  '+': { map: room({ 4: '#...+++...#', 5: '#...+++...#', 6: '#...+++...#' }), tiles: 3.2 }, '=': { map: room({ 4: '#...===...#', 5: '#...===...#', 6: '#...===...#' }), tiles: 3.2 },
  _: { map: room({ 5: '#.._____..#', 6: '#......_..#', 7: '#......_..#' }), tiles: 4 }, $: { map: room({ 4: '#...$$$...#', 5: '#...$$$...#', 6: '#...$$$...#' }), tiles: 3.4 },
  '÷': { map: room({ 5: '#...÷÷....#', 6: '#...÷÷....#' }), tiles: 2.8 }, '×': { map: room({ 5: '#....×....#' }), tiles: 1.6 }, '¿': { map: room({ 5: '#....¿....#' }), tiles: 1.9, up: .2 }, '¬': { map: room({ 1: wall, 2: wall, 3: wall, 4: '#####¬#####' }), tiles: 2.4, up: .6 }, '¥': { map: room({ 5: '#....¥....#' }), tiles: 1.9, up: .4 }, '£': { map: room({ 5: '#....£....#' }), tiles: 2.3, up: .7 },
  '§': { map: room({ 5: '#..##§....#' }), tiles: 3, up: .7 },
  '¤': { map: room({ 4: '#...¤¤¤...#', 5: '#...¤¤¤...#', 6: '#...¤¤¤...#' }), tiles: 2.8 }, '¶': { map: room({ 5: '#....¶....#' }), tiles: 3, up: .8 }, 'Ø': { map: room({ 4: '#...ØØ....#', 5: '#...ØØ....#' }), tiles: 3.6 },
  '¦': { map: room({ 1: wall, 2: wall, 3: '####...####', 4: '####¦¦¦####' }), tiles: 3.6, up: .6 },
  'α': { map: room({ 4: '#...ααα...#', 5: '#...ααα...#', 6: '#...ααα...#' }), tiles: 2.6 }, 'ν': { map: room({ 5: '#....ν....#' }), tiles: 1.4, up: .2 }, 'σ': { map: room({ 1: wall, 2: wall, 3: wall, 4: '###σσσσσ###' }), tiles: 3.4, up: .6 }, 'ς': { map: room({ 4: '#...ςς....#', 5: '#...ςςς...#', 6: '#....ς....#' }), tiles: 2.4 },
  'β': { map: room({ 1: wall, 4: '####βββ####' }), tiles: 3.4, up: .6 }, 'π': { map: room({ 5: '#....π....#' }), tiles: 3.4, up: .9 }, 'δ': { map: room({ 1: wall, 2: wall, 3: wall, 4: '#####δ#####' }), tiles: 3.2, up: .7 }, 'ζ': { map: room({ 5: '#....ζ....#' }), rays: [[5, 5, 0]], tiles: 2.6, up: .6 }, 'ρ': { map: room({ 5: '#....ρ....#' }), wires: [{ by: [[5, 5]] }], tiles: 2.4, up: .6 },
  'γ': { map: room({ 1: wall, 4: '####γγ#####' }), tiles: 3, up: .5 }, 'χ': { map: room({ 5: '#....χ....#' }), tiles: 2.2, up: .5 }, 'φ': { map: room({ 5: '#....φ....#' }), tiles: 1.9, up: .4 }, 'ω': { map: room({ 4: '#..ωωωωω..#', 3: '#..ωωωωω..#', 2: '#..ωωωωω..#' }), tiles: 3.6, at: [5.5, 5.8], to: [5.5, 3], up: .4 },
  'Б': { map: room({ 4: '#....Б....#', 5: '#...Б.....#', 6: '#....Б....#' }), tiles: 2.6, up: .3 }, 'З': { map: room({ 5: '#...ЗЗ....#', 6: '#...ЗЗ....#' }), tiles: 2.8, up: .2 }, 'Д': { map: room({ 5: '#...ДД....#', 6: '#...ДД....#' }), tiles: 4.4, up: .9 },
  crystalLog: { map: room({ 5: '#....λ....#' }), tiles: 2.8, up: .25 }, magnetRed: { map: room({ 5: '#....μ....#' }), tiles: 1.9, up: .4 }, magnetBlue: { map: room({ 5: '#....η....#' }), tiles: 1.9, up: .4 },
  'Ф': { map: room({ 4: '#...ФФФ...#', 5: '#...ФФФ...#', 6: '#...ФФФ...#' }), tiles: 2.8 }, 'Ц': { map: room({ 5: '#....Ц....#' }), tiles: 3.2, up: .9 }, 'Щ': { map: room({ 5: '#....Щ....#' }), tiles: 3.4, up: .9 }, rollingLog: { map: room({ 5: '#....Ч....#' }), tiles: 2.8, up: .25 },
  cart: { map: room({ 5: '#.___j___.#' }), tiles: 2.4, up: .35 }, boulder: { map: room({ 5: '#....O....#' }), tiles: 3.6, up: .5 }, crate: { map: room({ 5: '#....c....#' }), tiles: 2, up: .35 }, log: { map: room({ 5: '#....l....#' }), tiles: 2.6, up: .25 },
};

// monsters without a sprite sheet, photographed for their portrait
const CLOUDS = { nightsmog: { map: room({ 5: '#....P....#' }), tiles: 3.6, up: .5 } };

// carousel moments, in the real levels: where you stand, what you point the torch at, and which monsters are moved into view
const SHOTS = [
  { level: 'The East Tunnel', at: [14.2, 12.7], aim: [12.2, 9.8], cast: { W: [12.9, 10.7] } },
  { level: 'The Moth Hall', at: [21.6, 12.6], aim: [19.4, 9.8], cast: { M: [20.2, 10.7] } },
  { level: 'Drowned Passage', dive: [17, 18], at: [24.6, 20.4], aim: [21.6, 17.8], cast: { L: [22.2, 18.4] } },
];

const COLS = 16; // pictures in a row of the library sheet
const browser = await chromium.launch(), page = await browser.newPage({ viewport: job === 'shots' ? { width: 1280, height: 720 } : { width: 256, height: 512 } }), errors = []; page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => { const json = Response.prototype.json; Response.prototype.json = async function () { const v = await json.call(this); if (v?.camera?.viewTiles) window.__art = v; return v; }; }); // to zoom the camera
const start = async (query = '') => { await page.goto(URL + query); await page.waitForFunction(() => window.__tunnels && window.__tunnels.start, null, { timeout: 60000 }); await page.addStyleTag({ content: '#ddgd-version,#ddgd-menu-btn{display:none!important}' }); await page.evaluate(() => window.__tunnels.start(Number(new URLSearchParams(location.search).get('level')) || 0)); };
const frames = n => page.evaluate(n => new Promise(done => { const f = () => (n-- ? requestAnimationFrame(f) : done()); f(); }), n);

if (job === 'library' || job === 'clouds') {
  await start(); await page.addStyleTag({ content: 'body > *:not(canvas), #game { visibility: hidden !important }' }); const SET = job === 'clouds' ? CLOUDS : LIBRARY, order = Object.keys(SET);
  for (const [i, key] of order.entries()) {
    const shot = SET[key], { tiles = 3, up = 0 } = shot;
    await page.evaluate(({ map, under, tide, basins, wires, rays, lights = [], tiles, dark, glow, at = [5, 8.4], to = [5.5, 5.5] }) => {
      const { sim, G, view, data, data: { T } } = __tunnels; view.opts.calm = true; view.opts.brightness = 1; T.coneAngleDeg = 84; __art.camera.viewTiles = tiles;
      Object.assign(T.iso, { grain: 0, motes: 0, haze: .02, fearZoom: 0, lookAhead: Math.hypot(to[0] - at[0], to[1] - at[1]) }); // the camera sits on the subject; whoever holds the torch is out of the picture
      sim.setSource(() => ({ name: '', map: map.map((r, y) => (y === 8 ? r.slice(0, 5) + 'S' + r.slice(6) : r)), music: data.levels[0].music, wires, rays, lights, under, basins, decor: [] })); sim.load(0); if (tide) { const F = G.waters[0]; F.want = true; F.phase = 'rise'; F.t = tide * (F.basin ? T.basin : T.flood).riseSecs; }
      G.p.x = at[0]; G.p.y = at[1]; G.face = Math.atan2(to[1] - at[1], to[0] - at[0]); if (dark) G.battery = 0; if (glow) { G.battery = 0; for (const k of G.moss.cells.keys()) if (k % 2) G.moss.glow.set(k, 9); } for (const c of G.creatures) { c.def = { ...c.def, speed: 0, dim: 0 }; c.size = 1.5; }
    }, { ...shot, tiles });
    await frames(5); await page.screenshot({ path: `${tmp}/${i}.png`, clip: { x: 0, y: Math.round(128 - up * .82 * 256 / tiles), width: 256, height: 256 } });
  }
  if (job === 'clouds') for (const [i, key] of order.entries()) { execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], quality=90, method=6)', `${tmp}/${i}.png`, `assets/iso/portrait-${key}.webp`]); console.log('portrait:', key); }
  else { execFileSync('python3', ['-c', `import sys
from PIL import Image
n=int(sys.argv[2]); c=int(sys.argv[3]); out=Image.new('RGB',(256*c,256*-(-n//c)))
for i in range(n): out.paste(Image.open(f'{sys.argv[1]}/{i}.png').convert('RGB'),(256*(i%c),256*(i//c)))
out.save('assets/iso/library.webp',quality=84,method=6)`, tmp, String(order.length), String(COLS)]);
  const art = readFileSync('data/art.json', 'utf8'), line = ` "library": ${JSON.stringify({ file: 'library.webp', px: 256, cols: COLS, order })},\n`; writeFileSync('data/art.json', art.includes(' "library":') ? art.replace(/ "library":.*\n/, line) : art.replace(' "sprites": {', line + ' "sprites": {')); console.log('library:', order.join(' ')); }
}
if (job === 'shots') { // `shots 2` retakes only the second
  const J = f => JSON.parse(readFileSync(`data/${f}.json`, 'utf8')), made = J('levels').map(L => L.name), order = J('level-order').filter(n => made.includes(n)); mkdirSync('assets/shots', { recursive: true });
  for (const [i, shot] of SHOTS.entries()) {
    if (process.argv[3] && +process.argv[3] !== i + 1) continue;
    await start('?level=' + order.indexOf(shot.level));
    if (shot.dive) { await page.evaluate(([x, y]) => { Object.assign(__tunnels.G.p, { x, y }); }, shot.dive); await page.waitForFunction(() => __tunnels.G.layer === 'under', null, { timeout: 20000 }); }
    const set = () => page.evaluate(({ at, aim, cast }) => {
      const { G, view, sim } = __tunnels; for (const [x, y] of [at, ...Object.values(cast)]) if (sim.solid(x, y)) throw new Error(`${x}, ${y} is inside a wall`); __art.camera.viewTiles = 7.5; G.switchCd = 9; view.bannerT = view.hintT = 0; view.chat = []; view.caps = []; G.graceT = 9; view.opts.calm = true; G.fade = 0; G.battery = 82; G.o2 = 70;
      [G.p.x, G.p.y] = at; G.face = Math.atan2(aim[1] - at[1], aim[0] - at[0]); const left = { ...cast };
      for (const c of G.creatures) if (left[c.def.id]) { [c.x, c.y] = left[c.def.id]; c.stun = 9; delete left[c.def.id]; }
    }, shot);
    for (let k = 0; k < 6; k++) { await set(); await frames(2); } await page.waitForTimeout(500); await set(); await frames(1); await page.screenshot({ path: `assets/shots/${i + 1}.jpg`, type: 'jpeg', quality: 86 }); console.log(`assets/shots/${i + 1}.jpg`);
  }
}
await browser.close(); if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
