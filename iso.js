// The isometric view of The Tunnels (prototype, ?room=1). Same job as render.js: reads sim.G, never changes it.
// The cave is a surface built from the level map and lit in WebGL; people and monsters are sprite sheets rendered by
// scripts/art/render-sprites.py, with normals so the torch can light them. HUD and labels are drawn by the 2D canvas on top.
// Map x runs down-right on screen, map y runs down-left. z is up. One unit is one tile.
import { createRenderer } from './render.js';

const Q2 = Math.SQRT1_2, TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y = 0, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y, k) { const X = Math.floor(x), Y = Math.floor(y), u = smooth(0, 1, x - X), v = smooth(0, 1, y - Y), a = hash(X, Y, k), b = hash(X + 1, Y, k), c = hash(X, Y + 1, k), d = hash(X + 1, Y + 1, k); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
const fbm = (x, y, k, n = 4) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * vnoise(x, y, k + i); x *= 2.1; y *= 2.1; a *= .5; } return s; };

// ---- shaders ----
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uCam; uniform vec2 uZoom, uElev; uniform float uTime;
const vec2 RT = vec2(${Q2}, -${Q2}), FW = vec2(-${Q2}, -${Q2});
vec4 proj(vec3 P) { vec3 q = P - uCam; float f = dot(q.xy, FW); return vec4(dot(q.xy, RT) * uZoom.x, (f * uElev.x + q.z * uElev.y) * uZoom.y, (f * uElev.y - q.z * uElev.x) / 40., 1.); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
`;
const LIGHT = `
uniform vec3 uL; uniform vec2 uP; uniform float uFace, uHalf, uReach, uBeam, uMoon; uniform sampler2D uRays;
uniform vec4 uPt[8]; uniform vec3 uPc[8]; uniform int uNp;
uniform vec4 uC[4], uCf[4]; uniform vec2 uCs; uniform int uNc, uSelf; uniform sampler2D uCast;
uniform vec4 uB[12]; uniform vec2 uBz[12]; uniform int uNb;
float shade(vec3 P, float self) { // what stands between the torch and P: monsters throw their outline, boxes their shape
  float s = 1.;
  for (int i = 0; i < uNc; i++) {
    if (i == uSelf) continue; // nobody stands in their own shadow
    vec2 c = uC[i].xy - uL.xy, dh = normalize(c); float t = dot(c, dh) / max(1e-3, dot(P.xy - uL.xy, dh)); if (t < .04 || t > 1. - self) continue;
    vec3 q = mix(uL, P, t); vec2 e = vec2(dot(q.xy - uC[i].xy, vec2(-dh.y, dh.x)) / uCs.x + .5, 1. - (q.z * uElev.y / uCs.x + uCs.y)); if (e.x < .02 || e.x > .98 || e.y < .02 || e.y > .98) continue;
    s *= 1. - .94 * smoothstep(.25, .75, textureLod(uCast, uCf[i].xy + e * uCf[i].zw, clamp((1. - t) * 4., 0., 2.)).a);
  }
  vec3 d = P - uL;
  for (int i = 0; i < uNb; i++) {
    vec3 lo = vec3(uB[i].xy - uB[i].zw, uBz[i].x), hi = vec3(uB[i].xy + uB[i].zw, uBz[i].y), a = (lo - uL) / d, b = (hi - uL) / d, mn = min(a, b), mx = max(a, b);
    float n = max(max(mn.x, mn.y), mn.z), f = min(min(mx.x, mx.y), mx.z); if (n < f && f > .02 && n < .97 - self * .5) s *= .1;
  }
  return s;
}
float beamAt(vec3 P, float rock) { // the same cone the rules use, stopped by the same walls
  vec2 d = P.xy - uP; float r = length(d), a = mod(atan(d.y, d.x) - uFace + 3.14159265, 6.2831853) - 3.14159265, x = clamp((a / (uHalf + .12) * .5 + .5) * 191., 0., 190.99);
  float D = mix(texelFetch(uRays, ivec2(int(x), 0), 0).r, texelFetch(uRays, ivec2(int(x) + 1, 0), 0).r, fract(x));
  float cone = 1. - smoothstep(uHalf - .06, uHalf + .035, abs(a)), wall = 1. - smoothstep(D + mix(.1, .8, rock), D + mix(.22, .95, rock), r);
  return uBeam * cone * wall * (1. - smoothstep(uReach * .45, uReach, r)) * (.72 + .55 * exp(-a * a * 22.)) * smoothstep(.12, .7, r);
}
vec3 lit(vec3 P, vec3 N, float rock, float self, float gloss) {
  vec3 V = vec3(-FW * uElev.y, uElev.x), l = uL - P, sum = uMoon * vec3(.5, .72, 1.) * (.6 + .4 * N.z); float b = beamAt(P, rock);
  if (b > .003) { l = normalize(normalize(l) + V * self * 8.); float n = max(0., dot(N, l)); // sprites (self > 0) catch the beam even from behind: a lit monster must look lit
    sum += b * shade(P, self) * vec3(1., .82, .58) * (n / (n + .3) * 2.1 + gloss * 2.6 * pow(max(0., dot(N, normalize(l + V))), 48.)); }
  for (int i = 0; i < uNp; i++) { vec3 q = uPt[i].xyz - P; float r = length(q) / uPt[i].w; if (r > 1.) continue; q = normalize(q); float n = max(0., dot(N, q)); sum += uPc[i] * (1. - r) * (1. - r) * (n * .85 + .15 + gloss * pow(max(0., dot(N, normalize(q + V))), 32.)); }
  return sum;
}
vec3 tone(vec3 c) { c *= 1.25; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
const SURF_V = COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM; layout(location=3) in vec2 aU;
out vec3 vP, vN; out vec4 vM; out vec2 vU; void main() { vP = aP; vN = aN; vM = aM; vU = aU; gl_Position = proj(aP); }`;
const SURF_F = COMMON + LIGHT + `in vec3 vP, vN; in vec4 vM; in vec2 vU; out vec4 o; // vM: open sky (AO), rock, wet, material
uniform sampler2D tFloor, tFloorN, tRock, tRockN, tWood, tWoodN; uniform float uRipple;
void main() {
  vec3 N = normalize(vN), P = vP, c, n; float gloss = .12, rock = vM.y; int m = int(vM.w + .5);
  if (m == 0) {
    vec3 w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z; vec2 fz = P.xy / 4., fx = vec2(P.y, -P.z) / 3., fy = vec2(P.x, -P.z) / 3.;
    float g = smoothstep(.25, .75, rock + (vn(P.xy * .45) - .32) * 1.5 + (vn(P.xy * 2.3) - .5) * .45);
    vec3 z = texture(tFloorN, fz).xyz, zr = texture(tRockN, P.yx / 3.3).xyz, x = texture(tRockN, fx).xyz, y = texture(tRockN, fy).xyz; vec2 nz = mix(z.xy, zr.yx, g) * 2. - 1.;
    c = mix(texture(tFloor, fz).rgb, texture(tRock, P.yx / 3.3).rgb * .9, g) * w.z + texture(tRock, fx).rgb * w.x + texture(tRock, fy).rgb * w.y; c *= .75 + .5 * vn(P.xy * .37 + P.z);
    n = vec3(nz, 0.) * w.z + vec3(0., x.x * 2. - 1., 1. - x.y * 2.) * w.x + vec3(y.x * 2. - 1., 0., 1. - y.y * 2.) * w.y;
    float wet = smoothstep(.35, .62, vM.z + (vn(P.xy * 3.) - .5) * .35 - z.z * .12); // puddles: dark, flat and shining, with rings that shiver when something is close
    float k = length(P.xy - floor(P.xy) - .5) * 22. - uTime * 5.; vec3 water = vec3(vec2(vn(P.xy * 5. + uTime * .5) - .5, vn(P.yx * 5. - uTime * .4) - .5) * .10 + normalize(fract(P.xy) - .5 + 1e-4) * sin(k) * .12 * uRipple, 0.);
    n = mix(n * 1.15, water, wet); N = mix(N, vec3(0, 0, 1), wet); c = mix(c, c * vec3(.16, .2, .22), wet); gloss = mix(.10 + .25 * smoothstep(.55, .9, vn(P.xy * .8 + 7.)), 1.6, wet); N = normalize(N + n);
  } else if (m == 1) {
    vec3 t = texture(tWoodN, vU).xyz, p1 = dFdx(P), p2 = dFdy(P); vec2 d1 = dFdx(vU), d2 = dFdy(vU); vec3 T = normalize(p1 * d2.y - p2 * d1.y), B = normalize(p2 * d1.x - p1 * d2.x);
    float s = sign(d1.x * d2.y - d2.x * d1.y); c = texture(tWood, vU).rgb * 1.2; N = normalize(N + (T * (t.x * 2. - 1.) + B * (t.y * 2. - 1.)) * s * .9); gloss = .15;
  } else if (m == 2) { c = mix(vec3(.05, .35, .12), vec3(.5), step(.8, vU.x)); gloss = .9; }
  else { c = vec3(.62, .52, .34) * (.7 + .3 * step(.35, fract(vU.y * 7.)) + .1 * vn(vU * 9.)); gloss = .05; }
  c = c * c; // the maps are stored near sRGB
  vec3 e = m == 2 ? vec3(0., .004, .001) : vec3(0.);
  o = vec4(tone(c * lit(P, N, rock, 0., gloss) * vM.x * 2.2 + e), 1.);
}`;
const SPR_V = COMMON + `layout(location=0) in vec2 aQ; uniform vec3 uFoot; uniform vec2 uSize; uniform vec4 uFrame; out vec2 vT; out vec3 vP;
void main() { float v = (aQ.y - uSize.y) * uSize.x; vP = vec3(uFoot.xy + RT * (aQ.x - .5) * uSize.x, uFoot.z + v / uElev.y); vT = uFrame.xy + vec2(aQ.x, 1. - aQ.y) * uFrame.zw; gl_Position = proj(vP); gl_Position.z -= .42 / 40.; }`;
const SPR_F = COMMON + LIGHT + `in vec2 vT; in vec3 vP; out vec4 o; uniform sampler2D tCol, tNor; uniform vec4 uTint; uniform vec3 uFoot; uniform vec2 uKind; uniform float uGlow, uPower;
void main() {
  vec4 t = texture(tCol, vT, -.6); if (t.a < .3) discard; vec3 c = pow(t.rgb / t.a, vec3(2.2)), n = texture(tNor, vT, -.4).xyz * 2. - 1.;
  vec3 N = normalize(RT.x * vec3(1., -1., 0.) * n.x + vec3(FW * uElev.x, uElev.y) * n.y + vec3(-FW * uElev.y, uElev.x) * max(n.z, .05)), P = vec3(vP.xy, max(.02, vP.z)) + N * .16;
  vec3 l = uKind.x > .5 ? vec3(0.) : lit(P, N, .5, .12, uKind.y) * uPower; // you are not lit by your own beam, only by its spill
  if (uKind.x > .5) { for (int i = 0; i < uNp; i++) { vec3 q = uPt[i].xyz - P; float r = length(q) / uPt[i].w; if (r > 1.) continue; l += uPc[i] * (1. - r) * (1. - r) * (max(0., dot(N, normalize(q))) * .95 + .09); } l += uMoon * 2.; }
  l += uTint.a * vec3(.03, .035, .045) * (.4 + .6 * max(0., N.z));
  float lamp = uKind.x > .5 ? smoothstep(.86, .97, min(c.r, c.g)) * uGlow : 0.;
  c = mix(c, uTint.rgb, step(1.5, uTint.a) * .5); o = vec4(tone(c * l * 2.3 + lamp * vec3(4., 3., 1.8)), smoothstep(.3, .75, t.a));
}`;
const FAN_V = COMMON + `layout(location=0) in vec4 aP; out vec3 vP; out float vK; void main() { vP = aP.xyz; vK = aP.w; gl_Position = proj(aP.xyz); }`;
const FAN_F = COMMON + LIGHT + `in vec3 vP; in float vK; out vec4 o; uniform float uHaze; void main() { // haze drifting through the beam
  float a = beamAt(vP, 0.), h = .35 + .65 * vn(vP.xy * 1.3 + vec2(uTime * .13, -uTime * .09)) * (.5 + vn(vP.xy * 3.7 - uTime * .17)); if (a < .004) discard;
  vec2 q = vP.xy - uP; float w = abs(mod(atan(q.y, q.x) - uFace + 3.14159265, 6.2831853) - 3.14159265) / uHalf; a *= pow(max(0., 1. - w * w), 1.5);
  o = vec4(vec3(1., .78, .5) * a * h * uHaze * (1. - vK * .75) * mix(.35, 1., shade(vP, .02)), 1.); }`;
const DOT_V = COMMON + LIGHT + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec2 aK; uniform float uPx; out vec4 vC; out float vS; // aK: how much light it needs, softness
void main() { gl_Position = proj(aP.xyz); gl_PointSize = max(1.2, aP.w * uPx); float r = 0.; for (int i = 0; i < uNp; i++) r += max(0., 1. - length(uPt[i].xyz - aP.xyz) / uPt[i].w) * dot(uPc[i], vec3(.5)); vC = vec4(aC.rgb * mix(1., beamAt(aP.xyz, 0.) * 1.4 + r + .02, aK.x), aC.a); vS = aK.y; }`;
const DOT_F = COMMON + `in vec4 vC; in float vS; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; o = vec4(vC.rgb, vC.a * mix(smoothstep(1., .6, d), (1. - d) * (1. - d), vS)); }`;
const GORE_V = COMMON + `layout(location=0) in vec4 aP; layout(location=1) in vec2 aS; out vec3 vP; out vec2 vQ; out float vR; void main() { vP = aP.xyz; vQ = aS; vR = aP.w; gl_Position = proj(aP.xyz); gl_Position.z -= .16 / 40.; }`;
const GORE_F = COMMON + LIGHT + `in vec3 vP; in vec2 vQ; in float vR; out vec4 o; void main() { float d = length(vQ) + (vn(vQ * 2.6 + vR * 40.) - .5) * .75; if (d > .8) discard; float k = smoothstep(.8, .45, d);
  vec3 N = normalize(vec3(vQ * smoothstep(.35, .8, d) * .8 + (vn(vP.xy * 14.) - .5) * .25, 1.)); o = vec4(tone(vec3(.10, .004, .005) * lit(vP, N, 0., 0., 9.) * 2.2), k * .93); }`;
const POST_V = `#version 300 es
layout(location=0) in vec2 aQ; out vec2 vT; void main() { vT = aQ; gl_Position = vec4(aQ * 2. - 1., 0., 1.); }`;
const POST_F = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D tScene; uniform float uTime, uFear, uBreath, uHurt, uGrain, uAspect, uDead;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { // fear closes the view in, breathing moves its edge, colour drains away
  vec2 c = vT - .5, q = c * vec2(max(1., uAspect), max(1., 1. / uAspect)); float r = length(q); vec2 e = c * r * r * (.05 * uFear + .015 * uBreath * uFear); vec2 s = c * r * .012 * (uFear * .8 + uHurt);
  vec3 k = vec3(texture(tScene, vT - e + s).r, texture(tScene, vT - e).g, texture(tScene, vT - e - s).b);
  float g = dot(k, vec3(.3, .59, .11)); k = mix(k, vec3(g) * vec3(.93, 1., 1.05), .55 * uFear + .6 * uDead);
  k *= 1. - (.35 + .6 * uFear) * smoothstep(mix(.55, .2, uFear) - .035 * uBreath * (.4 + uFear), mix(1.15, .72, uFear), r);
  k = mix(k, vec3(.5, .0, .02) * (.35 + g), clamp(uHurt, 0., 1.) * .8 * smoothstep(.25, .95, r)); k *= 1. - uDead * .55;
  k += (h(vT * 911. + fract(uTime) * 7.) - .5) * uGrain * (.5 + uFear); o = vec4(k, 1.); }`;

export async function createIsoRenderer(canvas, data, sim) {
  const glc = document.createElement('canvas'), gl = glc.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null; // no WebGL 2: the caller keeps the flat view
  const art = await fetch('data/art.json').then(r => r.json()), T = data.T, F = T.iso, G = sim.G, base = createRenderer(canvas, data, sim), ctx = canvas.getContext('2d');
  glc.style.cssText = 'position:fixed;inset:0;z-index:0'; canvas.style.position = 'relative'; canvas.before(glc);
  const EL = art.camera.elevation * Math.PI / 180, SE = Math.sin(EL), CE = Math.cos(EL);

  // ---- WebGL plumbing ----
  function program(v, f) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u };
  }
  const surf = program(SURF_V, SURF_F), spr = program(SPR_V, SPR_F), fan = program(FAN_V, FAN_F), dots = program(DOT_V, DOT_F), gore = program(GORE_V, GORE_F), post = program(POST_V, POST_F);
  const UNIT = { tFloor: 0, tFloorN: 1, tRock: 2, tRockN: 3, tWood: 4, tWoodN: 5, uCast: 6, uRays: 7, tCol: 8, tNor: 9, tScene: 10 };
  for (const q of [surf, spr, fan, dots, gore, post]) { gl.useProgram(q.p); for (const n in UNIT) if (q.u[n]) gl.uniform1i(q.u[n], UNIT[n]); }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  async function texture(file, { sprite = false, maxLod } = {}) {
    const img = await createImageBitmap(await fetch(art.folder + file).then(r => r.blob()), { premultiplyAlpha: sprite ? 'premultiply' : 'none', colorSpaceConversion: 'none' }), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (maxLod) gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, maxLod); if (aniso && !sprite) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
  }
  const names = ['floor.webp', 'floor-n.webp', 'rock.webp', 'rock-n.webp', 'wood.webp', 'wood-n.webp'], sheets = {};
  const [maps] = await Promise.all([Promise.all(names.map(n => texture(n))), ...Object.entries(art.sprites).map(async ([k, s]) => { const [col, nor] = await Promise.all([texture(s.file, { sprite: true, maxLod: 2 }), texture(s.normals, { maxLod: 1 })]); sheets[k] = { ...s, col, nor }; })]);
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const RAYS = 192, rays = new Float32Array(RAYS), rayTex = gl.createTexture(); bind(7, rayTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, RAYS, 1, 0, gl.RED, gl.FLOAT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  function mesh(sizes) { const a = gl.createVertexArray(), b = gl.createBuffer(), n = sizes.reduce((x, y) => x + y); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); let at = 0; sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, n * 4, at * 4); at += s; }); return { a, b, n, count: 0, set(v) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v instanceof Float32Array ? v : new Float32Array(v), gl.DYNAMIC_DRAW); this.count = v.length / n; } }; }
  const cave = mesh([3, 3, 4, 2]), index = gl.createBuffer(), solids = mesh([3, 3, 4, 2]), quad = mesh([2]), haze = mesh([4]), motes = mesh([4, 4, 2]), stains = mesh([4, 2]); quad.set([0, 0, 1, 0, 0, 1, 1, 1]); let indices = 0;

  // ---- screen ----
  let W = 0, H = 0, quality = 1, slow = 0, drawnAt = 0, zoom = 1, view = null, fbo = null, res = null; const cam = { x: 0, y: 0, ready: false };
  function resize() {
    base.resize(); const q = Math.min(devicePixelRatio || 1, art.camera.maxDpr) * quality; W = glc.width = Math.floor(innerWidth * q); H = glc.height = Math.floor(innerHeight * q); glc.style.width = innerWidth + 'px'; glc.style.height = innerHeight + 'px';
    if (fbo) { gl.deleteFramebuffer(fbo.ms); gl.deleteFramebuffer(fbo.out); gl.deleteTexture(res.t); gl.deleteRenderbuffer(res.c); gl.deleteRenderbuffer(res.d); }
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); res = { t: gl.createTexture(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; fbo = { ms: gl.createFramebuffer(), out: gl.createFramebuffer() };
    bind(10, res.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, res.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, res.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, res.c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, res.d);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.t, 0);
  }
  const tilePx = () => Math.min(base.W, base.H * 1.1) / art.camera.viewTiles * zoom; // canvas pixels per tile
  const toScreen = (x, y, z = 0) => { const s = tilePx(), dx = x - cam.x, dy = y - cam.y; return [base.W / 2 + (dx - dy) * Q2 * s, base.H / 2 + ((dx + dy) * Q2 * SE - z * CE) * s]; };
  // screen direction to map direction. Keys follow the grid (up + right = along a tunnel); mouse and sticks follow the ground as drawn
  const turn = (x, y) => [(x + y) * Q2, (y - x) * Q2], ground = (x, y) => { const m = Math.hypot(x, y), [a, b] = turn(x, y / SE), k = Math.hypot(a, b) || 1; return [a / k * m, b / k * m]; };
  const aimAt = (px, py) => { const s = tilePx(), [x, y] = turn((px - base.W / 2) / s, (py - base.H / 2) / s / SE); return [x + cam.x - G.p.x, y + cam.y - G.p.y]; }; // canvas pixel -> tiles from the player

  // ---- the cave: a surface over the map. Rock between you and the camera is cut low so it never hides the floor ----
  let still = [], lights = [], beams = [];
  function box(out, x, y, z, hx, hy, hz, m, rot = 0, grain = 0) { // grain: axis the planks run along
    const c = Math.cos(rot), s = Math.sin(rot), h = [hx, hy, hz], off = hash(x * 91 | 0, y * 57 | 0) * 3;
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, along = grain === u ? u : grain === v ? v : u, across = along === u ? v : u, vert = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (const [a, b] of vert) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = a * h[u]; p[v] = b * h[v]; n[ax] = sg; const pz = z + p[2], ao = m === 1 ? .55 + .45 * smooth(0, .5, pz) : 1; out.push(x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, pz, n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2], ao, .35, 0, m, m === 1 ? p[along] * .55 + off : (a + 1) / 2, m === 1 ? p[across] * .55 + off * .37 : (b + 1) / 2); }
    }
  }
  function buildTexture() {
    const K = F.meshPerTile, rows = G.map.length, cols = G.map[0].length, nx = cols * K + 1, ny = rows * K + 1, tile = (x, y) => G.map[y]?.[x], rockAt = (x, y) => sim.tileSolid(tile(x, y)) && !data.gates[tile(x, y)] ? 1 : 0;
    const R = Math.round(K * .42), ker = Array.from({ length: 2 * R + 1 }, (_, i) => Math.sin(Math.PI * (i + 1) / (2 * R + 2)) ** 2), sum = ker.reduce((a, b) => a + b); let raw = new Float32Array(nx * ny), wet = new Float32Array(nx * ny);
    const at = (x, k) => (x - k * 1e-4) / K; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let r = 0, w = 0; for (const a of [-1, 1]) for (const b of [-1, 1]) { const tx = Math.floor(at(i, a)), ty = Math.floor(at(j, b)); r += rockAt(tx, ty) / 4; w += (data.floors[tile(tx, ty)]?.sound === 'water') / 4; } raw[j * nx + i] = r; wet[j * nx + i] = w; }
    const blur = src => { let a = src; for (const [sx, sy] of [[1, 0], [0, 1]]) { const b = new Float32Array(a.length); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = -R; k <= R; k++) s += ker[k + R] * a[clamp(j + k * sy, 0, ny - 1) * nx + clamp(i + k * sx, 0, nx - 1)]; b[j * nx + i] = s / sum; } a = b; } return a; };
    raw = blur(raw); wet = blur(wet); const rock = new Float32Array(nx * ny), high = new Float32Array(nx * ny), tan = SE / CE;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const b = raw[j * nx + i]; rock[j * nx + i] = b + (b > .03 && b < .97 ? .1 * fbm(i / K * 1.7, j / K * 1.7, 3) : 0); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = j * nx + i, x = i / K, y = j / K, t = smooth(.48, .84, rock[n]), r = fbm(x * 1.1, y * 1.1, 11, 5); let top = F.wallHeight + .7 * r;
      if (t > 0) for (let d = .08; d < 3; d += .08) { const a = Math.round((x - d * Q2) * K), c = Math.round((y - d * Q2) * K); if (a < 0 || c < 0) break; if (rock[c * nx + a] < .5) { top = Math.min(top, F.lip + .1 * r + d * tan * .95); break; } }
      high[n] = t * top + (1 - t) * (.05 * fbm(x * 2.3, y * 2.3, 21, 3) - .05 * smooth(.3, .7, wet[n]));
    }
    const v = new Float32Array(nx * ny * 12); let k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = j * nx + i, gx = (high[j * nx + Math.min(nx - 1, i + 1)] - high[j * nx + Math.max(0, i - 1)]) * K / 2, gy = (high[Math.min(ny - 1, j + 1) * nx + i] - high[Math.max(0, j - 1) * nx + i]) * K / 2, l = Math.hypot(gx, gy, 1), t = smooth(.48, .84, rock[n]);
      const ao = t > .02 ? .45 + .55 * smooth(0, .9, high[n]) : 1 - .55 * smooth(.08, .5, raw[n]); v.set([i / K, j / K, high[n], -gx / l, -gy / l, 1 / l, ao * smooth(0, 2, Math.min(i, j, nx - 1 - i, ny - 1 - j) / K), t, wet[n], 0, 0, 0], k); k += 12;
    }
    cave.set(v); const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); k = 0; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], k); k += 6; }
    gl.bindVertexArray(cave.a); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); indices = idx.length;
    // things that never move: pit props, stairs to daylight, torch brackets
    still = []; lights = []; beams = []; const B = (x, y, z, hx, hy, hz, m, rot, grain, casts = true) => { box(still, x, y, z, hx, hy, hz, m, rot, grain); if (casts) beams.push([x, y, hx, hy, z - hz, z + hz]); };
    for (const d of G.L.decor || []) if (d.type === 'frame') { const s = d.axis === 'x' ? [1, 0] : [0, 1], w = d.width / 2 - .1; for (const q of [-1, 1]) B(d.x + s[0] * w * q, d.y + s[1] * w * q, .8, .09, .09, .82, 1, .04 * q, 2); B(d.x, d.y, 1.62, s[0] ? w + .25 : .1, s[0] ? .1 : w + .25, .1, 1, .02, s[0] ? 0 : 1, false); }
      else if (d.type === 'plank') B(d.x, d.y, .09, .6, .09, .04, 1, d.rot || 0, 0, false);
    G.map.forEach((row, y) => row.forEach((ch, x) => { if (ch !== 'E') return; let k = 0; while (tile(x, y + k + 1) === 'E') k++; for (let i = 0; i < 3; i++) B(x + .5, y + .84 - i * .33, .09 + (k * 3 + i) * .13, .5, .17, .09 + (k * 3 + i) * .13, 1, 0, 0, false); if (tile(x - 1, y) !== 'E' && tile(x, y - 1) !== 'E') lights.push({ x: x + 1, y: y + .3, z: 1.9, r: F.dayRange, c: [.75, 1.0, 1.25], still: true }); }));
    for (const L of G.L.lights || []) { let ox = 0, oy = 0; for (const [dx, dy] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) if (!ox && !oy && G.map[Math.floor(L.y) + dy]?.[Math.floor(L.x) + dx] === '#') { ox = dx * .42; oy = dy * .42; } box(still, L.x + ox, L.y + oy, .95, .035, .035, .2, 1, 0, 2); lights.push({ x: L.x + ox * .8, y: L.y + oy * .8, z: 1.28, r: L.r * 1.25, c: [1.5, .72, .26], fire: true }); }
    cam.ready = false; parts.length = 0; track.clear();
  }

  // ---- small things in the air: haze motes, breath, falling grit, drips, blood, sparks ----
  const parts = [], drops = []; const spawn = (p) => { if (parts.length < 500) parts.push({ vx: 0, vy: 0, vz: 0, g: 0, t: 0, grow: 0, need: 1, soft: 1, drag: 0, ...p }); };
  const rnd = (a, b) => a + Math.random() * (b - a); let threat = 0, tension = 0, lastPhase = 0, gritAt = 0, dripAt = 1, now = 0, stutter = 1, deadFor = 0, lungeBy = null;
  function event(type, v) {
    if (type === 'step') for (let i = 0; i < (v === 'water' ? 9 : 4); i++) { const a = rnd(0, TAU), q = rnd(.2, v === 'water' ? 1.1 : .5); spawn(v === 'water' ? { x: G.p.x, y: G.p.y, z: .08, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(.8, 1.7), g: 6, size: .035, life: .5, c: [.7, .85, 1], a: .8, soft: 0 } : { x: G.p.x, y: G.p.y, z: .06, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: .15, drag: 3, size: .16, grow: .35, life: .8, c: [.6, .5, .4], a: .16 }); }
    else if (type === 'hurt') { for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), q = rnd(.4, 2.4); spawn({ x: G.p.x, y: G.p.y, z: rnd(.8, 1.3), vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(.4, 2.2), g: 7, size: rnd(.03, .075), life: 1.2, c: [.5, .01, .01], a: 1, soft: 0, need: .6, stain: rnd(.05, .16) }); } lungeBy = nearest(); if (lungeBy) state(lungeBy).lunge = 0; }
    else if (type === 'dead') { lungeBy = nearest(); if (lungeBy) state(lungeBy).lunge = 0; }
  }
  const nearest = () => G.creatures.reduce((b, c) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); return d < (b?.d ?? 1e9) ? { c, d } : b; }, null)?.c;
  function air(dt) {
    const p = G.p, calm = view.opts.calm; for (const q of parts) { q.t += dt; q.vz -= q.g * dt; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.z < .03 && q.g) { if (q.stain) G.blood.length < 200 && drops.push({ x: q.x, y: q.y, r: q.stain }); if (q.drip) for (let i = 0; i < 5; i++) { const a = rnd(0, TAU); spawn({ x: q.x, y: q.y, z: .05, vx: Math.cos(a) * .5, vy: Math.sin(a) * .5, vz: .9, g: 6, size: .025, life: .3, c: [.7, .85, 1], a: .7, soft: 0 }); } q.t = 9; } }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    const ph = view.breathPhase, inf = T.breath.inhaleFrac; if (lastPhase < inf && ph >= inf && G.state === 'play') for (let i = 0; i < 7; i++) { const a = G.face + rnd(-.35, .35), v = rnd(.35, .8) * (1 + view.breathAmp * 8); spawn({ x: p.x + Math.cos(G.face) * .22, y: p.y + Math.sin(G.face) * .22, z: 1.36, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(.05, .22), drag: 1.7, size: .1, grow: .42, life: rnd(.9, 1.6), c: [.8, .88, 1], a: F.breathFog * (1 + 2 * G.fear), need: .8 }); } lastPhase = ph;
    if ((gritAt -= dt) < 0 && tension > .25) { gritAt = rnd(.1, .5) / tension; const x = p.x + rnd(-2.6, 2.6), y = p.y + rnd(-2.6, 2.6); if (!sim.solid(x, y)) for (let i = 0; i < 14; i++) spawn({ x: x + rnd(-.09, .09), y: y + rnd(-.09, .09), z: rnd(2.2, 3), vz: rnd(-.6, 0), g: 4.5, size: rnd(.015, .04), life: 1.4, c: [.7, .6, .48], a: .85, soft: 0 }); }
    if ((dripAt -= dt) < 0) { dripAt = rnd(.25, 1.1); const x = p.x + rnd(-5, 5), y = p.y + rnd(-5, 5); if (!sim.solid(x, y)) spawn({ x, y, z: 2.8, g: 9, size: .03, life: 2, c: [.75, .88, 1], a: .9, soft: 0, drip: true }); }
    for (const L of lights) if (L.fire && Math.random() < dt * 34) spawn({ x: L.x + rnd(-.04, .04), y: L.y + rnd(-.04, .04), z: L.z - .12, vz: rnd(.35, .8), size: rnd(.14, .24), grow: -.2, life: rnd(.25, .5), c: [1, .5, .14], a: .55, need: 0, add: true });
    for (const f of G.flares) spawn({ x: f.x, y: f.y, z: .12, vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(.5, 2), g: 4, size: .04, life: .4, c: [1, .45, .3], a: 1, need: 0, add: true });
    // torch: stutters when something hunting is near. Looks only; the rules still count it as on
    const want = calm ? 1 - .18 * tension : tension > .15 && Math.random() < dt * 9 * tension ? rnd(.12, .6) : 1; stutter += (want - stutter) * Math.min(1, dt * (want < stutter ? 60 : 14));
  }

  // ---- who is doing what: turns movement into animation frames ----
  const track = new Map(), wrap = a => mod(a + Math.PI, TAU) - Math.PI;
  function state(o) { let s = track.get(o); if (!s) track.set(o, s = { x: o.x, y: o.y, ang: Math.atan2(G.p.y - o.y, G.p.x - o.x), step: 0, moving: 0, lunge: -1, seed: Math.random() * 99 }); return s; }
  function pose(sheet, anim, frame, ang, from = Math.PI * .75) { // `from`: direction the viewer looks in. Returns the frame's corner on the sheet
    const a = sheet.anims[anim], d = mod(Math.round((-ang + .75 * Math.PI - from) / TAU * a.dirs), a.dirs), n = a.at + d * a.frames + clamp(frame, 0, a.frames - 1), w = 1 / sheet.cols, h = 1 / sheet.rows; return [n % sheet.cols * w, Math.floor(n / sheet.cols) * h, w, h];
  }
  function animate(c, dt) {
    const s = state(c), dx = c.x - s.x, dy = c.y - s.y, d = Math.hypot(dx, dy), sheet = sheets[art.creatures[c.def.shape] || art.creatures.default]; s.x = c.x; s.y = c.y; if (d < 1) s.step += d; s.moving += ((d > .002 ? 1 : 0) - s.moving) * Math.min(1, dt * 12);
    const toYou = Math.atan2(G.p.y - c.y, G.p.x - c.x), want = d > .002 ? Math.atan2(dy, dx) : toYou; s.ang += wrap(want - s.ang) * Math.min(1, dt * (c.lit ? 3 : 9)); let anim = 'walk', f;
    if (s.lunge >= 0) { s.lunge += dt * sheet.anims.lunge.fps; f = Math.floor(s.lunge); s.ang = toYou; anim = 'lunge'; if (f >= sheet.anims.lunge.frames + 4 && G.state !== 'dead') s.lunge = -1; }
    else if (s.moving > .3) f = Math.floor(s.step / sheet.anims.walk.stride * sheet.anims.walk.frames) % sheet.anims.walk.frames;
    else { anim = 'freeze'; const tick = Math.floor(now * 9 + s.seed), h = hash(tick, 5); f = c.lit && h > .8 ? 1 + Math.floor(hash(tick, 9) * 5) : 0; }
    return { c, s, sheet, anim, f };
  }
  const you = { step: 0, x: 0, y: 0, moving: 0 };
  function animateYou(dt) {
    const p = G.p, A = sheets.survivor.anims, dx = p.x - you.x, dy = p.y - you.y, d = Math.hypot(dx, dy); you.x = p.x; you.y = p.y; you.moving += ((d > .003 ? 1 : 0) - you.moving) * Math.min(1, dt * 14);
    if (G.state === 'dead') return { anim: 'fall', f: Math.floor(deadFor * A.fall.fps) };
    if (you.moving < .35) { you.step = 0; return { anim: 'idle', f: Math.floor(view.breathPhase * A.idle.frames) % A.idle.frames }; }
    const back = Math.cos(G.face) * dx + Math.sin(G.face) * dy < -.001 ? -1 : 1, a = G.sprinting ? 'run' : 'walk'; if (d < 1) you.step += d * back / A[a].stride; return { anim: a, f: Math.floor(mod(you.step, 1) * A[a].frames) };
  }

  // ---- one frame ----
  let clock = 0;
  function pace() { // a slow device gets fewer pixels rather than fewer frames
    const t = performance.now(), ms = t - drawnAt; drawnAt = t; if (ms > 2000) return; slow = Math.max(0, slow + (ms > F.slowFrameMs ? 1 : -2)); if (slow > 24 && quality > .5) { quality -= .25; slow = 0; resize(); }
  }
  function draw(v) {
    if (v.now > clock) pace();
    view = v; if (!G.map) return; const calm = v.opts.calm, dt = clamp(v.now - clock, 0, .05); clock = now = v.now; const p = G.p, under = G.layer === 'under';
    deadFor = G.state === 'dead' ? deadFor + dt : 0; const near = G.creatures.reduce((m, c) => Math.max(m, (c.go || c.lit ? 1 : .45) * clamp(1 - Math.hypot(c.x - p.x, c.y - p.y) / F.threatRange, 0, 1)), 0); threat = near; tension += (threat - tension) * Math.min(1, dt * 3);
    const lead = G.torchOn && G.state === 'play' ? F.lookAhead : 0, tx = p.x + Math.cos(G.face) * lead, ty = p.y + Math.sin(G.face) * lead; if (!cam.ready) { cam.x = p.x; cam.y = p.y; cam.ready = true; } const e = 1 - Math.exp(-dt * F.cameraEase); cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e;
    zoom += (1 + F.fearZoom * G.fear + (G.state === 'dead' ? .22 * smooth(0, 1.4, deadFor) : 0) - zoom) * Math.min(1, dt * 2.5); if (dt > 0) air(dt);
    const cast = G.creatures.map(c => animate(c, dt)), me = animateYou(dt), dead = G.state === 'dead', fallen = smooth(0, .6, deadFor);

    // torch
    const face = G.face + fallen * 1.1, low = G.battery < T.batteryWarnAt ? (calm ? .7 : .62 + .38 * Math.sin(now * 40) * Math.random()) : 1, on = G.torchOn && G.battery > 0, half = sim.coneHalf(), reach = T.coneRange * (1 - G.torchDim) * (.55 + .45 * Math.min(1, G.battery / 30));
    const power = on ? low * stutter * (dead ? .75 * (calm ? 1 : Math.random() < .12 ? .3 : 1) : 1) : 0, lamp = sheets.survivor.lamp, cf = Math.cos(face), sf = Math.sin(face), lx = p.x + cf * lamp[0] + sf * lamp[1], ly = p.y + sf * lamp[0] - cf * lamp[1], lz = lamp[2] * (1 - fallen * .84);
    if (on) { for (let i = 0; i < RAYS; i++) { const a = face + ((i / (RAYS - 1)) * 2 - 1) * (half + .12), ux = Math.cos(a), uy = Math.sin(a); let d = .2; while (d < reach && !sim.opaque(p.x + ux * d, p.y + uy * d)) d += .08; rays[i] = d; } bind(7, rayTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RAYS, 1, gl.RED, gl.FLOAT, rays); }
    // other lights, nearest first. The first is the spill round your own torch
    const fl = (k, s) => (calm ? 1 : 1 + Math.sin(now * 13 + k) * s + Math.sin(now * 29 + k * 2) * s * .6), glow = T.ambientRadius * (1 - G.torchDim * .5);
    const pts = [{ x: p.x + cf * .55, y: p.y + sf * .55, z: 1.15 * (1 - fallen * .7), r: glow * 1.45, c: on ? [.95 * power + .06, .72 * power + .08, .46 * power + .1] : [.1, .14, .19] }, { x: p.x + .5, y: p.y + .5, z: 2.1, r: 2.6, c: on ? [.20, .17, .13] : [.09, .12, .16] },
      ...(G.hitFlash > 0 ? [{ x: p.x + .3, y: p.y + .3, z: 1.7, r: 3.4, c: [2.6, .9, .7].map(q => q * (calm ? .3 : G.hitFlash * G.hitFlash)) }] : []), // a hit lights up what hit you
      ...G.flares.map(f => ({ x: f.x, y: f.y, z: .5, r: f.r * 1.2, c: [2.2 * fl(3, .1), .5, .28].map(q => q * Math.min(1, f.t / 2 + .3)) })), ...lights.filter(L => Math.hypot(L.x - cam.x, L.y - cam.y) < 14).map(L => (L.fire ? { ...L, c: L.c.map(q => q * fl(L.x, .09)) } : L))].slice(0, 8);
    // boxes that can move
    const mv = [], shadows = []; for (const o of G.objects) { box(mv, o.x, o.y, .42, o.def.w / 2, o.def.h / 2, .42, 1, 0, o.def.h > o.def.w ? 1 : 0); for (const q of [-1, 1]) { box(mv, o.x + q * (o.def.w / 2 - .07), o.y, .44, .075, o.def.h / 2 + .025, .435, 1, 0, 1); } shadows.push([o.x, o.y, o.def.w / 2, o.def.h / 2, 0, .85]); }
    for (const it of G.items) { const a = hash(it.x * 7 | 0, it.y * 5 | 0) * 3; if (it.kind === 'battery') box(mv, it.x, it.y, .13, .16, .075, .075, 2, a); else if (it.kind === 'diary') box(mv, it.x, it.y, .1, .15, .2, .012, 3, a); else box(mv, it.x, it.y, .14, .12, .1, .08, 1, a); }
    for (const b of beams) if (Math.hypot(b[0] - p.x, b[1] - p.y) < reach + 1 && shadows.length < 12) shadows.push(b);
    solids.set(still.concat(mv));

    const casters = cast.filter(q => Math.hypot(q.c.x - lx, q.c.y - ly) < reach + 1).slice(0, 4), C = new Float32Array(16), Cf = new Float32Array(16), Bx = new Float32Array(48), Bz = new Float32Array(24), Pt = new Float32Array(32), Pc = new Float32Array(24);
    casters.forEach((q, i) => { C.set([q.c.x, q.c.y, 0, 0], i * 4); Cf.set(pose(q.sheet, q.anim, q.f, q.s.ang, -Math.atan2(q.c.y - ly, q.c.x - lx)), i * 4); }); shadows.slice(0, 12).forEach((b, i) => { Bx.set(b.slice(0, 4), i * 4); Bz.set(b.slice(4), i * 2); }); pts.forEach((q, i) => { Pt.set([q.x, q.y, q.z, q.r], i * 4); Pc.set(q.c, i * 3); });
    const s = tilePx() * W / base.W, jolt = v.opts.shake ? v.shake * v.shake * F.shakeTiles : 0, bx = cam.x + Math.sin(now * 71) * jolt, by = cam.y + Math.cos(now * 57) * jolt, sheet = casters[0]?.sheet || Object.values(sheets)[0];
    const use = q => { const u = q.u; gl.useProgram(q.p); gl.uniform3f(u.uCam, bx, by, 0); gl.uniform2f(u.uZoom, 2 * s / W, 2 * s / H); gl.uniform2f(u.uElev, SE, CE); u.uTime && gl.uniform1f(u.uTime, now % 1000); if (!u.uFace) return u;
      gl.uniform3f(u.uL, lx, ly, lz); gl.uniform2f(u.uP, p.x, p.y); gl.uniform1f(u.uFace, face); gl.uniform1f(u.uHalf, half); gl.uniform1f(u.uReach, reach); gl.uniform1f(u.uBeam, power * F.beamPower); gl.uniform1f(u.uMoon, F.darkness + v.opts.brightness * T.brightnessMax * .5);
      gl.uniform4fv(u.uPt, Pt); gl.uniform3fv(u.uPc, Pc); gl.uniform1i(u.uNp, pts.length); if (u.uC) { gl.uniform4fv(u.uC, C); gl.uniform4fv(u.uCf, Cf); gl.uniform2f(u.uCs, sheet.units, sheet.foot); gl.uniform1i(u.uNc, casters.length); gl.uniform1i(u.uSelf, -1); gl.uniform4fv(u.uB, Bx); gl.uniform2fv(u.uBz, Bz); gl.uniform1i(u.uNb, Math.min(12, shadows.length)); } return u; };
    maps.forEach((t, i) => bind(i, t)); bind(6, sheet.col);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.ms); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let u = use(surf); gl.uniform1f(u.uRipple, .15 + tension); gl.bindVertexArray(cave.a); gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_INT, 0); gl.bindVertexArray(solids.a); gl.drawArrays(gl.TRIANGLES, 0, solids.count);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const st = []; for (const b of [...G.blood, ...drops, ...G.remains.map(q => ({ ...q, r: .22 * Math.max(.3, q.left / T.devourSecs) }))]) { const r = b.r * 1.9, z = .05; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) st.push(b.x + a * r, b.y + c * r, z, hash(b.x * 97 | 0, b.y * 89 | 0), a, c); }
    if (st.length) { use(gore); stains.set(st); gl.bindVertexArray(stains.a); gl.drawArrays(gl.TRIANGLES, 0, stains.count); }
    // people and monsters, far to near
    const who = [...cast.map(q => ({ x: q.c.x, y: q.c.y, sheet: q.sheet, f: pose(q.sheet, q.anim, q.f, q.s.ang), gloss: .5, self: casters.indexOf(q) })), { x: p.x, y: p.y, sheet: sheets.survivor, f: pose(sheets.survivor, me.anim, me.f, G.face), you: true, blink: G.graceT > 0 && !calm && !dead && Math.floor(now * 14) % 2 }].sort((a, b) => a.x + a.y - b.x - b.y);
    u = use(spr); gl.depthMask(true); gl.bindVertexArray(quad.a); for (const q of who) { bind(8, q.sheet.col); bind(9, q.sheet.nor); gl.uniform3f(u.uFoot, q.x, q.y, 0); gl.uniform2f(u.uSize, q.sheet.units, q.sheet.foot); gl.uniform4fv(u.uFrame, q.f); gl.uniform2f(u.uKind, q.you ? 1 : 0, q.gloss || 0); gl.uniform4f(u.uTint, .5, 0, 0, q.blink ? 2 : q.you ? 1 : 0); gl.uniform1f(u.uGlow, power); gl.uniform1f(u.uPower, F.monsterLight); gl.uniform1i(u.uSelf, q.self ?? -1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.depthMask(false);
    // haze in the beam, then everything drifting in the air
    if (on) { const h = [], pt = (i, k) => { const a = face + ((i / 48) * 2 - 1) * (half + .02), d = Math.min(rays[Math.round(i / 48 * (RAYS - 1))] + .1, reach) * k; return [p.x + Math.cos(a) * d + (lx - p.x) * (1 - k) * .6, p.y + Math.sin(a) * d + (ly - p.y) * (1 - k) * .6, lz * (1 - .45 * k), d / reach]; };
      for (let i = 0; i < 48; i++) for (let j = 0; j < 5; j++) { const a = pt(i, j / 5), b = pt(i + 1, j / 5), c = pt(i + 1, (j + 1) / 5), d = pt(i, (j + 1) / 5); h.push(...a, ...b, ...c, ...a, ...c, ...d); } u = use(fan); gl.uniform1f(u.uHaze, F.haze); gl.blendFunc(gl.ONE, gl.ONE); haze.set(h); gl.bindVertexArray(haze.a); gl.drawArrays(gl.TRIANGLES, 0, haze.count); }
    const soft = [], glowing = []; for (const q of parts) { const k = q.t / q.life; (q.add ? glowing : soft).push(q.x, q.y, Math.max(.02, q.z), Math.max(.01, q.size + q.grow * q.t), ...q.c, q.a * (1 - k) * smooth(0, .12, k + .02), q.need, q.soft); }
    for (let i = 0; i < F.motes; i++) { const x = p.x + mod(hash(i, 1) * 12 + now * (.05 + .1 * hash(i, 2)) - p.x, 12) - 6, y = p.y + mod(hash(i, 3) * 12 + Math.sin(now * .3 + i) * .2 - p.y, 12) - 6, z = .25 + 1.1 * mod(hash(i, 4) + now * .02, 1); glowing.push(x, y, z, .018 + .03 * hash(i, 5), 1, .85, .6, .5, 1, .6); }
    u = use(dots); gl.uniform1f(u.uPx, s); gl.bindVertexArray(motes.a); for (const [list, a, b] of [[soft, gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA], [glowing, gl.SRC_ALPHA, gl.ONE]]) if (list.length) { gl.blendFunc(a, b); motes.set(list); gl.drawArrays(gl.POINTS, 0, motes.count); }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo.out); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(post.p); bind(10, res.t); const br = Math.sin(v.breathPhase * TAU), hurt = (G.hp < T.healthMax ? T.damageBorderBase + T.damageBorderPulse * (calm ? .4 : v.beatPulse) : 0) + (calm ? 0 : G.hitFlash * T.damageFlashAlpha);
    for (const [n, x] of Object.entries({ uTime: calm ? 0 : now % 100, uFear: G.fear, uBreath: calm ? 0 : br, uHurt: hurt, uGrain: calm ? .02 : F.grain, uAspect: W / H, uDead: smooth(.3, 1.3, deadFor) })) gl.uniform1f(post.u[n], x); gl.bindVertexArray(quad.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    overlay(cast);
  }
  function overlay(cast) { // labels, noise rings and eyes, on the 2D canvas
    const p = G.p, s = tilePx(), unit = base.hudUnit(view), dpr = devicePixelRatio || 1; ctx.clearRect(0, 0, base.W, base.H); ctx.textAlign = 'center';
    const tag = (x, y, text) => { if (Math.hypot(x - p.x, y - p.y) > 3) return; const [X, Y] = toScreen(x, y, .55); ctx.font = `${11 * unit}px system-ui`; ctx.fillStyle = '#f5e9c0'; ctx.fillText(text, X, Y); }, ring = (x, y, r, col, w) => { const [X, Y] = toScreen(x, y); ctx.strokeStyle = col; ctx.lineWidth = w * dpr; ctx.beginPath(); ctx.ellipse(X, Y, r * s, r * s * SE, 0, 0, TAU); ctx.stroke(); };
    for (const it of G.items) tag(it.x, it.y, it.kind === 'battery' ? 'Battery (walk over it)' : it.kind === 'diary' ? 'Diary page (walk over it)' : it.def.name);
    for (const q of G.trail) ring(q.x, q.y, .16 * (1.6 - q.t / T.trailSecs * .6), `rgba(170,205,255,${.4 * Math.min(1, q.t / T.trailSecs)})`, 1.5);
    for (const q of G.rings) { const k = q.t / T.ringSecs; ring(q.x, q.y, q.r * Math.sqrt(k), q.call ? `rgba(255,70,60,${.75 * (1 - k)})` : `rgba(190,215,255,${.3 * (1 - k)})`, q.call ? 3 : 1.5); }
    for (const { c, s: w, sheet } of cast) {
      const d = Math.hypot(c.x - p.x, c.y - p.y); if (c.woke > 0 && d < T.eyeRange * 1.6) { const [X, Y] = toScreen(c.x, c.y, 1.9); ctx.font = `bold ${s * .4}px system-ui`; ctx.fillStyle = `rgba(255,80,60,${Math.min(1, c.woke)})`; ctx.fillText('!', X, Y); }
      if (c.lit || d > T.eyeRange || (now * .37 + c.def.speed * 7 + w.seed) % 1 > .96) continue; // eyes in the dark, and they blink
      const [fx, side, z] = sheet.eyes, co = Math.cos(w.ang), si = Math.sin(w.ang); for (const q of [-1, 1]) { const [X, Y] = toScreen(c.x + co * fx - si * side * q * 1.3, c.y + si * fx + co * side * q * 1.3, z), r = s * .075, g = ctx.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, '#fff'); g.addColorStop(.25, c.def.color); g.addColorStop(1, c.def.color + '00'); ctx.globalAlpha = .95 * (1 - d / T.eyeRange); ctx.fillStyle = g; ctx.fillRect(X - r, Y - r, r * 2, r * 2); } ctx.globalAlpha = 1;
    }
    base.hud(view, toScreen(p.x, p.y)[1], s * 2.3);
  }
  return { ...base, resize, buildTexture, draw, event, turn, ground, aimAt, get deathSecs() { return F.deathSecs; }, get W() { return base.W; }, get H() { return base.H; }, get scale() { return tilePx(); } };
}
