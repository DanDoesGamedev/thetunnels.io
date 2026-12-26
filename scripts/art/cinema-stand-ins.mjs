// Draws the stand-in figures for the intro and outro: node scripts/art/cinema-stand-ins.mjs [figure-hike …]
// Real figures replace them file by file in assets/cinema/, under the same names. Do not run this on a figure that is real: it writes over it.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../../', import.meta.url), C = JSON.parse(readFileSync(new URL('data/cinematics.json', root))), only = process.argv.slice(2);
const browser = await chromium.launch(), page = await browser.newPage(); await page.setContent('<body></body>');
page.on('pageerror', e => { console.error(e); process.exitCode = 1; });

await page.evaluate(() => {
  const TAU = Math.PI * 2; let c;
  // ---- the two people: flat black shapes, one per pose and body. Joints are in a 200 x 200 square, feet on y = 190
  const POSES = {
    hike: { head: [116, 40], neck: [108, 58], hip: [92, 112], legs: [[[116, 146], [112, 188]], [[84, 150], [58, 182]]], arms: [[[126, 86], [146, 96]], [[92, 88], [112, 108]]], pack: -1, look: .25, stick: [148, 66, 152, 190] },
    stand: { head: [100, 34], neck: [100, 53], hip: [100, 110], legs: [[[110, 150], [112, 188]], [[90, 150], [87, 188]]], arms: [[[119, 84], [117, 112]], [[81, 84], [83, 112]]], pack: 0, look: 0 },
    slip: { head: [84, 62], neck: [86, 81], hip: [100, 130], legs: [[[136, 140], [170, 160]], [[92, 164], [118, 188]]], arms: [[[122, 72], [150, 50]], [[60, 104], [34, 128]]], pack: -1, look: -.1 },
    brace: { head: [122, 50], neck: [112, 67], hip: [86, 118], legs: [[[112, 146], [118, 188]], [[72, 154], [42, 186]]], arms: [[[140, 72], [128, 38]], [[102, 98], [128, 100]]], pack: -1, look: .5 },
    fall: { head: [96, 92], neck: [98, 110], hip: [112, 156], legs: [[[146, 148], [164, 118]], [[134, 176], [172, 178]]], arms: [[[126, 86], [140, 50]], [[70, 88], [52, 54]]], pack: 0, look: -.3 },
    lie: { head: [36, 176], neck: [54, 176], hip: [112, 177], legs: [[[146, 162], [172, 186]], [[150, 183], [190, 186]]], arms: [[[64, 186], [38, 189]], [[84, 188], [100, 189]]], pack: 1, look: -1.4 },
    climb: { head: [128, 52], neck: [116, 66], hip: [78, 108], legs: [[[112, 126], [100, 162]], [[66, 146], [42, 184]]], arms: [[[146, 54], [168, 24]], [[134, 92], [160, 84]]], pack: -1, look: .3 },
    sob: { head: [118, 104], neck: [106, 115], hip: [82, 160], legs: [[[122, 184], [76, 188]], [[114, 186], [66, 188]]], arms: [[[128, 142], [128, 112]], [[116, 146], [124, 114]]], pack: 0, look: .9, bare: 1 },
    comfort: { head: [118, 90], neck: [104, 102], hip: [78, 152], legs: [[[114, 176], [70, 187]], [[104, 182], [58, 188]]], arms: [[[140, 114], [170, 116]], [[130, 130], [164, 138]]], pack: 0, look: .7, bare: 1 },
  };
  function person(name, body) {
    const p = POSES[name], F = body === 'f', S = 4, sh = F ? 12.5 : 16.5, waist = F ? 11 : 15.5, hem = F ? 19.5 : 18.5, limb = F ? .86 : 1; c.save(); c.scale(S, S); if (F) { c.translate(100, 190); c.scale(.95, .95); c.translate(-100, -190); } c.fillStyle = c.strokeStyle = '#000'; c.lineJoin = c.lineCap = 'round';
    const bone = (a, b, w0, w1) => { const d = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, x = Math.cos(d), y = Math.sin(d); c.beginPath(); c.moveTo(a[0] + x * w0, a[1] + y * w0); c.lineTo(b[0] + x * w1, b[1] + y * w1); c.lineTo(b[0] - x * w1, b[1] - y * w1); c.lineTo(a[0] - x * w0, a[1] - y * w0); c.fill(); for (const [q, w] of [[a, w0], [b, w1]]) { c.beginPath(); c.arc(...q, w, 0, TAU); c.fill(); } };
    const { neck, hip, head } = p, ax = hip[0] - neck[0], ay = hip[1] - neck[1], L = Math.hypot(ax, ay), u = [ax / L, ay / L], v = [-u[1], u[0]], at = (k, s) => [neck[0] + u[0] * L * k + v[0] * s, neck[1] + u[1] * L * k + v[1] * s];
    for (const [knee, foot] of p.legs) { bone(hip, knee, 9.5 * limb, 7 * limb); bone(knee, foot, 7 * limb, 5 * limb); const a = name === 'lie' ? 0 : ['sob', 'comfort'].includes(name) ? Math.PI : name === 'fall' ? -1 : p.pack === 0 && name === 'stand' ? (foot[0] > 100 ? .15 : Math.PI - .15) : .06; bone(foot, [foot[0] + Math.cos(a) * 9, foot[1] + Math.sin(a) * 9 - .5], 5.2, 3.6); }
    for (const [elbow, hand] of p.arms) { bone(at(.12, 0), elbow, 7.5 * limb, 6 * limb); bone(elbow, hand, 6 * limb, 4.2 * limb); }
    const q = [at(-.05, -sh * .7), at(.1, -sh), at(.5, -waist), at(1.32, -hem), at(1.36, 0), at(1.3, hem), at(.5, waist), at(.1, sh), at(-.05, sh * .7)]; c.beginPath(); c.moveTo(...q[0]); for (let i = 1; i < q.length; i++) { const m = i < q.length - 1 ? [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2] : q[i]; c.quadraticCurveTo(...q[i], ...m); } c.closePath(); if (!['sob', 'comfort', 'lie'].includes(name)) c.fill(); else { c.save(); c.beginPath(); c.moveTo(...at(-.05, -sh * .7)); for (const s of [[.1, -sh], [.6, -waist * 1.05], [1.12, -hem * .85], [1.2, 0], [1.12, hem * .85], [.6, waist], [.1, sh], [-.05, sh * .7]]) c.lineTo(...at(...s)); c.closePath(); c.fill(); c.lineWidth = 6; c.stroke(); c.restore(); }
    c.save(); c.translate(...head); c.rotate(p.look); const r = F ? 11.2 : 12.2; c.beginPath(); c.ellipse(0, 0, r * .95, r * 1.12, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-r * .8, -r * .7); c.quadraticCurveTo(-r * .2, -r * 1.75, r * .7, -r * .8); c.lineTo(r * 1.02, r * .5); c.lineTo(r * .9, r * 1.5); c.lineTo(-r * 1.1, r * 1.5); c.quadraticCurveTo(-r * 1.25, 0, -r * .8, -r * .7); c.fill(); c.restore(); bone(head, neck, 8, 9);
    if (p.pack) { const s = p.pack < 0 ? 1 : -1, w = sh + 8, a = at(.02, s * w), b = at(.86, s * (w + 1)); bone(a, b, 11, 12.5); bone(at(-.12, s * (w - 3)), at(-.12, s * (w + 4)), 6, 6); } else if (!p.bare) { const a = at(.08, 0), b = at(.82, 0); bone(a, b, sh + 2.5, sh + 4); }
    if (p.stick) { c.lineWidth = 2.6; c.beginPath(); c.moveTo(p.stick[0], p.stick[1]); c.lineTo(p.stick[2], p.stick[3]); c.stroke(); } c.restore();
  }
  window.draw = (pose, body) => { const cv = document.createElement('canvas'); cv.width = cv.height = 800; c = cv.getContext('2d'); person(pose, body); return cv.toDataURL('image/webp', .9); };
});
for (const pose of C.poses) for (const body of ['m', 'f']) {
  const name = `figure-${pose}-${body}`; if (only.length && !only.some(o => name.startsWith(o))) continue;
  const url = await page.evaluate(a => window.draw(...a), [pose, body]); writeFileSync(new URL(`assets/cinema/${name}.webp`, root), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close(); console.log('done');
