// The isometric view of The Tunnels. Same job as render.js (which it falls back to without WebGL 2): reads sim.G, never changes it.
// The cave and everything in it come from iso-world.js and are lit in WebGL; people and monsters are sprite sheets rendered by
// scripts/art/render-sprites.py, with normals so the torch can light them. HUD and labels are drawn by the 2D canvas on top.
// Map x runs down-right on screen, map y runs down-left. z is up. One unit is one tile.
import { ringAlpha, drained, sputter, hudFont } from './hud.js';
import { cleanLook, layersOf, skinOf, toneOf } from './look.js';
import { createGoop } from './render.js';
import * as W3 from './iso-world.js';
import { wayOut } from './story.js';
import * as PL from './iso-plants.js';
import { tameShape } from './content.js';
import { RAYS as THROWN, rayOf } from './mirror.js';
import { railSides } from './mine.js';
import * as WET from './iso-water.js';
import * as GM from './iso-gems.js';
import * as FG from './iso-fungal.js';
import * as FO from './iso-forest.js';
import { gazes } from './forest.js';
import { DIRS4 } from './gems.js';
const { Q2, TAU, clamp, mod, smooth, hash } = W3;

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
uniform vec3 uL, uBeamC; uniform vec2 uP; uniform float uFace, uHalf, uReach, uBeam, uMoon; uniform sampler2D uRays;
uniform vec4 uPt[8]; uniform vec3 uPc[8]; uniform int uNp;
uniform vec4 uC[4], uCf[4]; uniform vec2 uCs; uniform int uNc, uSelf; uniform sampler2D uCast;
uniform vec4 uB[12]; uniform vec2 uBz[12]; uniform int uNb;
uniform vec4 uBulk[8]; uniform int uNbulk, uOwn; // everything alive in front of a light: where it stands, how wide, how much it holds back. Below 0: the torch already draws its outline
float behind(vec3 P, vec2 from, bool torch) {
  float s = 1.; vec2 d = from - P.xy; float L = max(1e-3, dot(d, d));
  for (int i = 0; i < uNbulk; i++) { if (i == uOwn || (torch && uBulk[i].w < 0.)) continue; vec2 c = uBulk[i].xy - P.xy; float t = dot(c, d) / L; if (t < .03 || t > .97) continue; s *= 1. - abs(uBulk[i].w) * (1. - smoothstep(uBulk[i].z * .45, uBulk[i].z * 1.25, length(c - d * t))); }
  return s;
}
float shade(vec3 P, float self) { // what stands between the torch and P: monsters throw their outline, boxes their shape
  float s = behind(P, uL.xy, true);
  for (int i = 0; i < uNc; i++) {
    if (i == uSelf) continue; // nobody stands in their own shadow
    vec2 c = uC[i].xy - uL.xy, dh = normalize(c); float t = dot(c, dh) / max(1e-3, dot(P.xy - uL.xy, dh)); if (t < .04 || t > 1. - self) continue;
    vec3 q = mix(uL, P, t); vec2 e = vec2(dot(q.xy - uC[i].xy, vec2(-dh.y, dh.x)) / uCs.x + .5, 1. - (q.z * uElev.y / uCs.x + uCs.y)); if (e.x < .02 || e.x > .98 || e.y < .02 || e.y > .98) continue;
    s *= 1. - uC[i].w * smoothstep(.25, .75, textureLod(uCast, uCf[i].xy + e * uCf[i].zw, clamp((1. - t) * 4., 0., 2.)).a);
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
uniform int uNm; uniform vec4 uMi[4]; uniform vec3 uMk[4], uThrowC; uniform sampler2D uThrow; // light thrown on by crystal, up to four beams. uMi: where it seems to come from, its direction, half its width. uMk: which way round, how far it goes, how bright
float thrownAt(vec3 P, float rock, int i) {
  vec2 d = P.xy - uMi[i].xy; float r = length(d), a = (mod(atan(d.y, d.x) - uMi[i].z + 3.14159265, 6.2831853) - 3.14159265) * uMk[i].x, h = uMi[i].w; if (abs(a) > h) return 0.;
  vec2 q = texelFetch(uThrow, ivec2(int((a / h * .5 + .5) * float(${THROWN - 1}) + .5), i), 0).rg; if (q.g <= 0.) return 0.;
  return uMk[i].z * smoothstep(q.r - .05, q.r + .05, r) * (1. - smoothstep(q.g + mix(.1, .8, rock), q.g + mix(.22, .95, rock), r)) * (1. - smoothstep(uMk[i].y * .5, uMk[i].y, r - q.r)) * (1. - smoothstep(h - .05, h, abs(a)));
}
vec3 lit(vec3 P, vec3 N, float rock, float self, float gloss) {
  vec3 V = vec3(-FW * uElev.y, uElev.x), l = uL - P, sum = uMoon * vec3(.5, .72, 1.) * (.6 + .4 * N.z); float b = beamAt(P, rock);
  if (b > .003) { l = normalize(normalize(l) + V * self * 8.); float n = max(0., dot(N, l)); // sprites (self > 0) catch the beam even from behind: a lit monster must look lit
    sum += b * shade(P, self) * uBeamC * (n / (n + .3) * 2.1 + gloss * 2.6 * pow(max(0., dot(N, normalize(l + V))), 48.)); if (self > 0.) sum += b * uBeamC * .32; } // and light thrown back up by the floor
  for (int i = 0; i < uNm; i++) { float t = thrownAt(P, rock, i); if (t > .003) { vec3 q = normalize(vec3(uMi[i].xy, 1.6) - P); float n = max(0., dot(N, normalize(q + V * self * 8.))); sum += t * uThrowC * (n / (n + .3) * 1.9 + .25 + gloss * pow(max(0., dot(N, normalize(q + V))), 48.)); } }
  float top = 1. - .85 * smoothstep(.8, 1., rock) * smoothstep(.4, .8, N.z) * smoothstep(.6, 1.1, P.z); // lamps in a room barely reach the top of the rock round it
  for (int i = 0; i < uNp; i++) { vec3 q = uPt[i].xyz - P; float r = length(q) / uPt[i].w; if (r > 1.) continue; q = normalize(q); float n = max(0., dot(N, q)); sum += top * (i > 1 ? behind(P, uPt[i].xy, false) : 1.) * uPc[i] * (1. - r) * (1. - r) * (n * .85 + .15 + gloss * pow(max(0., dot(N, normalize(q + V))), 32.)); }
  return sum;
}
vec3 tone(vec3 c) { c *= 1.25; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
const SURF_V = COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM; layout(location=3) in vec2 aU;
out vec3 vP, vN; out vec4 vM; out vec2 vU; void main() { vP = aP; vN = aN; vM = aM; vU = aU; gl_Position = proj(aP); }`;
const SURF_F = COMMON + LIGHT + `in vec3 vP, vN; in vec4 vM; in vec2 vU; out vec4 o; // vM: open sky (AO), rock, wet, material
uniform sampler2D tFloor, tFloorN, tRock, tRockN, tWood, tWoodN; uniform float uRipple, uUnder, uDamp; uniform sampler2D tTide; uniform vec2 uMap; // tTide: how high the water stands on each tile (r), and frost (g)
uniform vec4 uWake[8]; uniform int uNwake; // swimmers in a pool: where, how wide, how hard they stir it
 uniform vec3 uTint; uniform float uGeode; // uGeode: how much of the stone is dull crystal
void main() {
  vec3 N = normalize(vN), P = vP, c, n; float shine = 0., gloss = .12, rock = vM.y; int m = int(vM.w + .5);
  if (m == 0) { vec2 stands = texture(tTide, P.xy / uMap).rg; float uTide = stands.r, frost = stands.g;
    vec3 w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z; float sea = max(0., -vU.y), tide = sea * uTide * 1.3 + (vn(P.xy * 1.1) - .5) * .5 * sea * smoothstep(0., .3, uTide); vec2 fz = P.xy / 4., fx = vec2(P.y, -P.z) / 3., fy = vec2(P.x, -P.z) / 3.;
    float g = smoothstep(.25, .75, rock + (vn(P.xy * .45) - .32) * 1.5 + (vn(P.xy * 2.3) - .5) * .45);
    vec3 z = texture(tFloorN, fz).xyz, zr = texture(tRockN, P.yx / 3.3).xyz, x = texture(tRockN, fx).xyz, y = texture(tRockN, fy).xyz; vec2 nz = mix(z.xy, zr.yx, g) * 2. - 1.;
    c = mix(texture(tFloor, fz).rgb, texture(tRock, P.yx / 3.3).rgb * .9, g) * w.z + texture(tRock, fx).rgb * w.x + texture(tRock, fy).rgb * w.y; c *= (.75 + .5 * vn(P.xy * .37 + P.z)) * uTint;
    n = vec3(nz, 0.) * w.z + vec3(0., x.x * 2. - 1., 1. - x.y * 2.) * w.x + vec3(y.x * 2. - 1., 0., 1. - y.y * 2.) * w.y;
    if (uGeode > .01) { float gd = uGeode * smoothstep(.5, .66, vn(P.xy * .62 + P.z * .5 + 11.) * .65 + vn(P.xy * 2.3 - P.z) * .4); vec2 q = vec2(P.x * 4.2 + P.y * 1.7 + P.z * 1.3, P.y * 4.6 - P.x * 1.4 + P.z * 2.7), id = floor(q), f = fract(q) - .5; float cut = h21(id), way = h21(id + 17.) * 6.2832;
      c = mix(c, mix(vec3(.31, .26, .43), vec3(.45, .39, .60), cut) * (.85 + .3 * step(0., dot(f, vec2(cos(way), sin(way))))), gd); n = mix(n, vec3(cos(way), sin(way), 0.) * .3, gd * .6); shine = gd * (.35 + 1.1 * step(.8, cut)); } // facets, some of them catching the light
    float wet = smoothstep(.35, .62, vM.z + max(sea * .34, tide * 2.2) + uDamp * (1. - rock) * smoothstep(.45, .8, vn(P.xy * .6 + 3.)) * 3. + (vn(P.xy * 3.) - .5) * .35 - z.z * .12); // puddles: dark, flat and shining, with rings that shiver when something is close
    float k = length(P.xy - floor(P.xy) - .5) * 22. - uTime * 5.; vec3 water = vec3(vec2(vn(P.xy * 5. + uTime * .5) - .5, vn(P.yx * 5. - uTime * .4) - .5) * .10 + normalize(fract(P.xy) - .5 + 1e-4) * sin(k) * .12 * uRipple, 0.);
    if (vU.y > .02) { vec2 q = P.xy * 7.; vec2 id = floor(q), f = fract(q); float best = 9.; vec2 to = vec2(0.), who = vec2(0.); for (int a = -1; a <= 1; a++) for (int b2 = -1; b2 <= 1; b2++) { vec2 g2 = vec2(a, b2), r = g2 + vec2(h21(id + g2), h21(id + g2 + 31.)) - f; float e = dot(r, r); if (e < best) { best = e; to = r; who = id + g2; } } // gravel: rounded stones
      float gv = smoothstep(.25, .6, vU.y); c = mix(c, vec3(.36, .34, .31) * (.55 + .7 * h21(who + 3.)) * smoothstep(.75, .1, sqrt(best)), gv); n = mix(n, vec3(-to * 1.5, 0.), gv); }
    n = mix(n * 1.15, water, wet); N = mix(N, vec3(0, 0, 1), wet); c = mix(c, c * vec3(.16, .2, .22), wet); gloss = mix(.10 + .25 * smoothstep(.55, .9, vn(P.xy * .8 + 7.)), 1.6, wet) + shine * (1. - wet); N = normalize(N + n);
    if (frost > .01) { float rime = frost * smoothstep(.3, .75, vn(P.xy * 1.7) * .6 + vn(P.xy * 9.) * .5 + .12 * N.z); c = mix(c, vec3(.60, .70, .78) * (.75 + .5 * vn(P.xy * 31. + P.z * 17.)), rime * .62); gloss += rime * (.4 + 2. * step(.93, h21(floor(P.xy * 46.)))); } // rime on the rock of a cold room, with sparks in it
    float level = smoothstep(.35, .7, vN.z) * (1. - smoothstep(.04, .22, rock)), dp = level * smoothstep(.34, .56, max(vU.x, tide * .85 - .12) + (vn(P.xy * 3.1) - .5) * .12); if (dp > 0.) { vec2 w1 = vec2(vn(P.xy * 2.1 + uTime * .55), vn(P.yx * 2.3 - uTime * .45)) - .5, w2 = vec2(vn(P.xy * 6. - uTime * .9), vn(P.yx * 6.5 + uTime * .8)) - .5; // deep water: near black, slow swell, bright glints
      N = normalize(mix(N, vec3(w1 * .34 + w2 * .16, 1.), dp)); float lap = smoothstep(.25, .5, dp) * smoothstep(.95, .6, dp) * smoothstep(.45, .7, vn(P.xy * 5. + uTime * .4)); c = mix(c, mix(vec3(.022, .06, .07), vec3(.01, .02, .028), vn(P.xy * .9 + uTime * .1)), dp) + vec3(.16, .2, .2) * lap; gloss = mix(gloss, 3.4, dp);
      float drift = .5 * (vn(vec2(P.x * 1.6 - P.y * .5 + uTime * .32, P.y * 4.2 + sin(P.x * 1.7 + uTime * .7) * .6)) + vn(vec2(P.x * 2.3 + P.y * 1.9 - uTime * .21, P.y * 2.9 - P.x * 1.1 + uTime * .17))); c += vec3(.03, .055, .06) * smoothstep(.5, .82, drift) * dp; // slow streaks, so a still pool is never quite still
      for (int i = 0; i < uNwake; i++) { vec2 d = P.xy - uWake[i].xy; float r = length(d), R = uWake[i].z, far = (1. - smoothstep(R, R * 3., r)) * smoothstep(R * .25, R * .6, r) * uWake[i].w * dp; if (far <= 0.) continue; float ring = sin((r + .05 * vn(P.xy * 5.)) * 17. - uTime * 5.5); N = normalize(N + vec3(d / max(r, .01) * ring * far * .6, 0.)); c += vec3(.09, .14, .15) * smoothstep(.55, 1., ring) * far; } } // lap: the bright line where it meets the stone
    if (uUnder > .5) { c = mix(c, c.ggg * vec3(.75, 1., 1.02), .45); gloss = .05; }
  } else if (m == 1) {
    vec3 t = texture(tWoodN, vU).xyz, p1 = dFdx(P), p2 = dFdy(P); vec2 d1 = dFdx(vU), d2 = dFdy(vU); vec3 T = normalize(p1 * d2.y - p2 * d1.y), B = normalize(p2 * d1.x - p1 * d2.x);
    float s = sign(d1.x * d2.y - d2.x * d1.y); c = texture(tWood, vU).rgb * 1.2; N = normalize(N + (T * (t.x * 2. - 1.) + B * (t.y * 2. - 1.)) * s * .9); gloss = .15;
  } else if (m == 4) { float r = vn(P.xy * 19. + P.z * 23.); c = vec3(vM.y, vM.z, vU.x) * (.72 + .5 * r); gloss = vU.y * (.5 + r); rock = .3; if (vU.y > 3.) { c = vec3(vM.y, vM.z, vU.x) * (.8 + .3 * vn(P.xy * 5. + P.z * 9.)); c += vec3(.16, .13, .2) * smoothstep(.9, .97, vn(P.xy * 7. - P.z * 6.)); } } // above 3: cut crystal, clear instead of grainy
  else if (m == 5) { c = texture(tRock, vU).rgb * 1.05; vec3 t = texture(tRockN, vU).xyz * 2. - 1.; N = normalize(N + vec3(t.x, t.y, 0.) * .45); gloss = .12; rock = .3; }
  else { c = vec3(.62, .52, .34) * (.7 + .3 * step(.35, fract(vU.y * 7.)) + .1 * vn(vU * 9.)); gloss = .05; }
  c = c * c; // the maps are stored near sRGB
  vec3 L = lit(P, N, rock, 0., gloss); if (m == 0 && vU.x > .3) L += vec3(.03, .09, .11) * smoothstep(.34, .56, vU.x) * smoothstep(.35, .7, vN.z) * (1. - smoothstep(.04, .22, vM.y));
  if (uUnder > .5) { float ca = pow(1. - abs(vn(P.xy * 1.9 + uTime * .3) - vn(P.yx * 2.1 - uTime * .26)), 11.); L *= .8 + 1.1 * ca * N.z; }
  o = vec4(tone(c * L * vM.x * 2.2), 1.);
}`;
const SPR_V = COMMON + `layout(location=0) in vec2 aQ; uniform vec3 uFoot; uniform vec2 uSize; uniform vec4 uFrame; uniform vec3 uWin; uniform float uLift; uniform vec2 uLean; out vec2 vT; out vec3 vP; // uWin: the part of the frame this picture covers (a head is only a small square of it). uLift: hair lies over a face. uLean: how far a shoved body rocks back at the top
void main() { vec2 q = uWin.xy + aQ * uWin.z; float v = (q.y - uSize.y) * uSize.x; vP = vec3(uFoot.xy + uLean * max(0., q.y - uSize.y) + RT * (q.x - .5) * uSize.x, uFoot.z + v / uElev.y); vT = uFrame.xy + vec2(aQ.x, 1. - aQ.y) * uFrame.zw; gl_Position = proj(vP); gl_Position.z -= (.42 + uLift * .03) / 40.; }`;
const SPR_F = COMMON + LIGHT + `in vec2 vT; in vec3 vP; out vec4 o; uniform sampler2D tCol, tNor; uniform vec4 uTint; uniform vec3 uFoot; uniform vec2 uKind; uniform float uGlow, uPower, uFade, uDusk, uShim; uniform vec4 uGem; uniform vec4 uClip; uniform vec4 uFrame, uTone; // uGem: turned to crystal of this colour, as far as a says
 // uTone: a colour laid over pale drawings. a: 0 none, 1 the bare skin of a body (marked in the alpha of its normals), 2 all of it
void main() {
  vec2 at = vT; float ghostly = 1.;
  if (uClip.xy != vec2(0.) && dot(uClip.xy, vP.xy + (uClip.w - vP.z) * .7071 * uElev.y / uElev.x) > uClip.z) discard; // past the far side of a low wall it clings to
  if (uShim > .01) { // heat haze: rows slide about, a second faint image trails, and bands of it thin out to nothing
    vec2 q = (vT - uFrame.xy) / uFrame.zw; float k = uFoot.x * 3.1 + uFoot.y * 1.7; at.x += uFrame.z * uShim * ((vn(vec2(q.y * 22., uTime * 2.6 + k)) - .5) * .11 + sin(q.y * 34. + uTime * 4. + k) * .008);
    ghostly = mix(1., .25 + 1.1 * smoothstep(.2, .75, vn(vec2(q.x * 7. + uTime * .5, q.y * 15. - uTime * 1.9 + k))), uShim);
  }
  vec4 t = texture(tCol, at, -.6); if (uShim > .01) { vec4 e = texture(tCol, at + vec2(uFrame.z * .07 * sin(uTime * 1.1 + uFoot.x + uFoot.y), 0.), -.6); if (t.a < .3 && e.a > .3) { t = e; ghostly *= .5 * uShim; } }
  float dry = uFoot.z < 0. ? smoothstep(-.17, .03, vP.z - .05 * vn(vec2(vT.x * 90., uTime * 1.3)) - .015 * sin(vT.x * 160. + uTime * 2.)) : 1.; // a swimmer fades out at the waterline
  if (t.a < .3 || dry < .02) discard; vec3 c = pow(t.rgb / t.a, vec3(2.2)), n = texture(tNor, at, -.4).xyz * 2. - 1.; if (uTone.a > .5) c *= mix(vec3(1.), uTone.rgb, uTone.a > 1.5 ? 1. : clamp((1. - texture(tNor, at, -.4).a) * 2., 0., 1.));
  float cut = 0.; if (uGem.a > .01) { vec2 q = vec2(dot(vP.xy - uFoot.xy, vec2(.7071, -.7071)) * 11., (vP.z - uFoot.z) * 5.); q += vec2(q.y * .35, -q.x * .5); vec2 id = floor(q), f = fract(q) - .5; float way = h21(id + 3.) * 6.2832; cut = h21(id + 9.); vec3 face = vec3(cos(way), sin(way), 1.2); n = normalize(mix(n, normalize(face), .6 * uGem.a)); float grey = dot(c, vec3(.3, .59, .11)); c = mix(c, uGem.rgb * (.35 + 4.5 * grey) * (.82 + .3 * cut) + uGem.rgb * .4 * step(.0, dot(f, vec2(cos(way), sin(way)))), uGem.a); }
  vec3 N = normalize(RT.x * vec3(1., -1., 0.) * n.x + vec3(FW * uElev.x, uElev.y) * n.y + vec3(-FW * uElev.y, uElev.x) * max(n.z, .05)), P = vec3(vP.xy, max(.02, vP.z)) + N * .16;
  vec3 l = uKind.x > .5 ? vec3(0.) : lit(P, N, .5, .12, uKind.y + uGem.a * (.3 + 1.2 * cut)) * uPower + uGem.rgb * uGem.a * (.02 + .03 * cut); // you are not lit by your own beam, only by its spill
  if (uKind.x > .5) { for (int i = 0; i < uNp; i++) { vec3 q = uPt[i].xyz - P; float r = length(q) / uPt[i].w; if (r > 1.) continue; l += uPc[i] * (1. - r) * (1. - r) * (max(0., dot(N, normalize(q))) * .95 + .09); } l += uMoon * 2.; }
  l += uTint.a * vec3(.03, .035, .045) * (.4 + .6 * max(0., N.z));
  float lamp = uKind.x > .5 ? smoothstep(.86, .97, min(c.r, c.g)) * uGlow : 0.;
  c = mix(c, uTint.rgb, step(1.5, uTint.a) * .5); o = vec4(tone(c * l * 2.3 + lamp * vec3(4., 3., 1.8) + uDusk * vec3(.7, .66, 1.) * (.12 + pow(1. - max(0., n.z), 2.))), smoothstep(.3, .75, t.a) * uFade * ghostly * dry);
}`;
const FAN_V = COMMON + `layout(location=0) in vec4 aP; out vec3 vP; out float vK; void main() { vP = aP.xyz; vK = aP.w; gl_Position = proj(aP.xyz); }`;
const FAN_F = COMMON + LIGHT + `in vec3 vP; in float vK; out vec4 o; uniform float uHaze; uniform int uWhich; void main() { // uWhich: one of the thrown beams, or -1 for the torch itself. Haze drifting through the beam
  float a = uWhich < 0 ? beamAt(vP, 0.) : thrownAt(vP, 0., uWhich), h = .35 + .65 * vn(vP.xy * 1.3 + vec2(uTime * .13, -uTime * .09)) * (.5 + vn(vP.xy * 3.7 - uTime * .17)); if (a < .004) discard;
  vec2 q = vP.xy - uP; float w = abs(mod(atan(q.y, q.x) - uFace + 3.14159265, 6.2831853) - 3.14159265) / uHalf; if (uWhich < 0) a *= pow(max(0., 1. - w * w), 1.5);
  o = vec4((uWhich < 0 ? uBeamC : uThrowC) * vec3(1., .95, .86) * a * h * uHaze * (1. - vK * .75) * (uWhich < 0 ? mix(.35, 1., shade(vP, .02)) : 1.), 1.); }`;
const DOT_V = COMMON + LIGHT + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec2 aK; uniform float uPx; out vec4 vC; out float vS; // aK: how much light it needs, softness
void main() { gl_Position = proj(aP.xyz); gl_PointSize = max(1.2, aP.w * uPx); float r = 0.; for (int i = 0; i < uNp; i++) r += max(0., 1. - length(uPt[i].xyz - aP.xyz) / uPt[i].w) * dot(uPc[i], vec3(.5)); for (int i = 0; i < uNm; i++) r += thrownAt(aP.xyz, 0., i) * 1.2; vC = vec4(aC.rgb * mix(1., beamAt(aP.xyz, 0.) * 1.4 + r + .02, aK.x), aC.a); vS = aK.y; }`;
const DOT_F = COMMON + `in vec4 vC; in float vS; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; o = vec4(vC.rgb, vC.a * mix(smoothstep(1., .6, d), (1. - d) * (1. - d), vS)); }`;
const SHAFT_V = COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec3 aC; out vec3 vC; out vec2 vU; void main() { vC = aC; vU = aU; gl_Position = proj(aP); }`;
const SHAFT_F = COMMON + `in vec3 vC; in vec2 vU; out vec4 o; void main() { // light falling through a hole in the roof: vU.x across, vU.y up
  float e = 1. - vU.x * vU.x; if (e < 0.) discard; float r = .55 + .45 * vn(vec2(vU.x * 3. + uTime * .06, uTime * .1)) + .35 * vn(vec2(vU.x * 9. - uTime * .09, 2.)); o = vec4(vC * e * e * r * smoothstep(0., .1, vU.y) * (1. - .55 * vU.y) * smoothstep(1., .75, vU.y), 1.); }`;
const GORE_V = COMMON + `layout(location=0) in vec4 aP; layout(location=1) in vec2 aS; layout(location=2) in vec4 aC; out vec3 vP; out vec2 vQ; out float vR; out vec4 vC; void main() { vP = aP.xyz; vQ = aS; vR = aP.w; vC = aC; gl_Position = proj(aP.xyz); gl_Position.z -= .16 / 40.; }`;
const GORE_F = COMMON + LIGHT + `in vec3 vP; in vec2 vQ; in float vR; in vec4 vC; out vec4 o; void main() { float d = length(vQ) + (vn(vQ * 2.6 + vR * 40.) - .5) * .75; if (d > .8) discard; float k = smoothstep(.8, .45, d);
  vec3 N = normalize(vec3(vQ * smoothstep(.35, .8, d) * .8 + (vn(vP.xy * 14.) - .5) * .25, 1.)); o = vec4(tone(vC.rgb * lit(vP, N, 0., 0., 9.) * 2.2), k * vC.a); }`;
const WEB_F = COMMON + LIGHT + `in vec3 vP; in vec2 vQ; in float vR; out vec4 o; uniform float uGlue; void main() { // a patch of web on the floor; uGlue: a puddle of glue in its place
  float r = length(vQ), a = atan(vQ.y, vQ.x) + vR * 6.2832, edge = 1.12 + .3 * (vn(vec2(cos(a), sin(a)) * 1.7 + vR * 31.) - .5);
  if (uGlue > .5) { float d = r / edge + (vn(vP.xy * 4.) - .5) * .22, k = smoothstep(1., .86, d); if (k < .02) discard;
    vec3 N = normalize(vec3(vQ * smoothstep(.7, 1., d) * 1.3 + (vec2(vn(vP.xy * 3.), vn(vP.yx * 3. + 9.)) - .5) * .6, 1.)); o = vec4(tone(mix(vec3(.34, .15, .02), vec3(.62, .34, .06), vn(vP.xy * 2.3)) * lit(vP, N, 0., 0., 2.6) * 1.3), k * .82); return; }
  float n = 10. + floor(vR * 4.), s = a / 6.2832 * n, w = fract(s + .13 * sin(floor(s) * 7. + vR * 40.)), spoke = abs(w - .5) / n * 6.2832 * r, sag = r / (1. - .56 * (w - .5) * (w - .5)) + .06 * vn(vP.xy * 2.), ring = abs(fract(sag * 4.5 + vR * 3.) - .5) / 4.5; // threads hang in towards the middle between two spokes
  float px = fwidth(vQ.x) + fwidth(vQ.y), th = max(.011, px * .55), line = max(smoothstep(th * 1.7, th * .4, spoke), .85 * smoothstep(th * 1.5, th * .3, ring) * step(r, edge)), film = .16 * vn(vP.xy * 5. + vR * 9.) + .05, k = (line * .6 + film) * smoothstep(edge * 1.13, edge * .92, r); if (k < .02) discard;
  o = vec4(tone(vec3(.6, .6, .56) * lit(vP, vec3(0., 0., 1.), 0., 0., .5) * 1.5), k); }`;
const POST_V = `#version 300 es
layout(location=0) in vec2 aQ; out vec2 vT; void main() { vT = aQ; gl_Position = vec4(aQ * 2. - 1., 0., 1.); }`;
const POST_F = `#version 300 es
precision highp float; in vec2 vT; out vec4 o; uniform sampler2D tScene; uniform float uTime, uFear, uBreath, uHurt, uGrain, uAspect, uDead, uUnder;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { // fear closes the view in, breathing moves its edge, colour drains away
  vec2 c = vT - .5, q = c * vec2(max(1., uAspect), max(1., 1. / uAspect)); float r = length(q); vec2 e = c * r * r * (.05 * uFear + .015 * uBreath * uFear); vec2 s = c * r * .012 * (uFear * .8 + uHurt);
  if (uUnder > .5) e += vec2(sin(vT.y * 21. + uTime * 1.7), cos(vT.x * 17. + uTime * 1.3)) * .0022; // the water bends what you see
  vec3 k = vec3(texture(tScene, vT - e + s).r, texture(tScene, vT - e).g, texture(tScene, vT - e - s).b);
  float g = dot(k, vec3(.3, .59, .11)); k = mix(k, vec3(g) * vec3(.93, 1., 1.05), .55 * uFear + .6 * uDead);
  if (uUnder > .5) k = k * vec3(.62, .95, 1.06) + vec3(0., .008, .014);
  k *= 1. - (.35 + .6 * uFear) * smoothstep(mix(.55, .2, uFear) - .035 * uBreath * (.4 + uFear), mix(1.15, .72, uFear), r);
  k = mix(k, vec3(.5, .0, .02) * (.35 + g), clamp(uHurt, 0., 1.) * .8 * smoothstep(.25, .95, r)); k *= 1. - uDead * .55;
  k += (h(vT * 911. + fract(uTime) * 7.) - .5) * uGrain * (.5 + uFear); o = vec4(k, 1.); }`;

export async function createIsoRenderer(canvas, data, sim, base) {
  const glc = document.createElement('canvas'), gl = glc.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null; // no WebGL 2: the caller keeps the flat view
  const art = await fetch('data/art.json').then(r => r.json()), T = data.T, F = T.iso, G = sim.G, ctx = canvas.getContext('2d');
  glc.style.cssText = 'position:fixed;inset:0;z-index:0'; canvas.style.position = 'relative'; canvas.before(glc);
  const EL = art.camera.elevation * Math.PI / 180, SE = Math.sin(EL), CE = Math.cos(EL);

  // ---- WebGL plumbing ----
  function program(v, f) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u };
  }
  const surf = program(SURF_V, SURF_F), spr = program(SPR_V, SPR_F), fan = program(FAN_V, FAN_F), dots = program(DOT_V, DOT_F), gore = program(GORE_V, GORE_F), web = program(GORE_V, WEB_F), shaft = program(SHAFT_V, SHAFT_F), post = program(POST_V, POST_F);
  const UNIT = { tFloor: 0, tFloorN: 1, tRock: 2, tRockN: 3, tWood: 4, tWoodN: 5, uCast: 6, uRays: 7, tCol: 8, tNor: 9, tScene: 10, uThrow: 11, tTide: 12 };
  for (const q of [surf, spr, fan, dots, gore, web, shaft, post]) { gl.useProgram(q.p); for (const n in UNIT) if (q.u[n]) gl.uniform1i(q.u[n], UNIT[n]); }
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  async function texture(file, { sprite = false, maxLod } = {}) {
    const img = await createImageBitmap(await fetch(art.folder + file).then(r => r.blob()), { premultiplyAlpha: sprite ? 'premultiply' : 'none', colorSpaceConversion: 'none' }), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (maxLod) gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, maxLod); if (aniso && !sprite) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
  }
  const names = ['floor.webp', 'floor-n.webp', 'rock.webp', 'rock-n.webp', 'wood.webp', 'wood-n.webp'], maps = await Promise.all(names.map(n => texture(n)));
  async function waterlines(name, s) { // for a swimmer's sheet: where across each frame the middle of the body meets the water, which is where its rings spread from
    const def = Object.values(sim.defById).find(d => d.traits.includes('amphibious') && spriteOf(d) === name); if (!def) return null;
    const img = await createImageBitmap(await fetch(art.folder + s.file).then(r => r.blob())), w = img.width / s.cols, h = img.height / s.rows, g = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const cut = s.foot + ((s.sunk ?? F.swimDepth) * def.size - F.poolDepth) * CE / (s.units * def.size), from = Math.max(0, Math.round((1 - cut - .08) * h)), rows = Math.max(1, Math.round(.08 * h));
    return Array.from({ length: s.cols * s.rows }, (_, n) => { const px = g.getImageData(Math.round(n % s.cols * w), Math.round(Math.floor(n / s.cols) * h) + from, Math.round(w), rows).data; let lo = 1e9, hi = -1; for (let i = 3; i < px.length; i += 4) if (px[i] > 76) { const x = (i - 3) / 4 % Math.round(w); lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi < 0 ? 0 : (lo + hi + 1) / 2 / w - .5; });
  }
  // sprite sheets are big, so only the ones this level needs are kept
  const sheets = {}, coming = new Map(); let needed = new Set(['survivor']);
  const known = name => (name.startsWith('head-') ? { file: name + '.webp', normals: name + '-n.webp' } : art.sprites[name]); // a head is one thing worn on it, drawn for every frame of a body
  function sheet(name) { // the sheet, or undefined while it is still on its way
    if (!known(name)?.file) return; // a cloud has none
    if (!coming.has(name)) coming.set(name, (async () => { const s = known(name), [col, nor] = await Promise.all([texture(s.file, { sprite: true, maxLod: 2 }), texture(s.normals, { maxLod: 1 })]), mid = await waterlines(name, s); if (needed.has(name)) sheets[name] = { ...s, name, mid, col, nor }; else { gl.deleteTexture(col); gl.deleteTexture(nor); coming.delete(name); } })().catch(e => { console.warn('Picture not loaded:', name, e); setTimeout(() => coming.delete(name), 3000); })); // failed: try again in a moment
    return sheets[name];
  }
  const spriteOf = def => art.creatures[tameShape(data, def)] || Object.values(art.creatures)[0];
  function gather() { // twice a second: load what is near you, drop what is far behind (all thirteen monsters of the last level would be 360 MB)
    const near = (c, d) => Math.hypot(c.x - G.p.x, c.y - G.p.y) < d, want = new Set(), keep = new Set(), under = G.layer === 'under', dive = under || scene.water.some(([x, y]) => near({ x, y }, 9)), person = (n, look, blank) => { want.add(bodyFor(n, look)); for (const [part] of layersOf(data, look, blank)) want.add(headFor(part, n)); };
    for (const P of G.players) if (P.i === G.i || P.layer === G.layer) { const lost = sim.as(P.i, lostSheet); for (const n of ['survivor', 'survivor-sneak', lost, lost && lost + '-sneak', dive && 'survivor-swim']) if (n) person(n, lookOf(P.i)); }
    for (const c of G.creatures) { const n = spriteOf(c.def), as = art.sprites[n]?.as; if (near(c, 13)) { if (as) { person(as, copied(), true); person(as + '-sneak', copied(), true); } else want.add(n); } else if (near(c, 18)) keep.add(as ? bodyFor(as, copied()) : n); }
    if (G.pods.some(o => ['sondebloom', 'sondeclutch'].includes(o.plant) && near(o, 13)) && !G.L.grows) want.add(spriteOf(data.creatures.find(c => c.born))); // what may hatch here
    if (!sheets[bodyFor('survivor', lookOf(G.i))]) keep.add(sheets.survivor ? 'survivor' : 'survivor-f'); // never without a body
    for (const n of Object.keys(sheets)) if (want.has(n) || keep.has(n)) want.add(n); needed = want;
    for (const [n, s] of Object.entries(sheets)) if (!needed.has(n)) { gl.deleteTexture(s.col); gl.deleteTexture(s.nor); delete sheets[n]; coming.delete(n); } needed.forEach(sheet);
  }
  // what each player looks like (look.js). The Likeness has no picture of its own: it is a survivor who wears what one of you wears, with nothing for a face
  let looks = [cleanLook(data, {})]; const lookOf = i => looks[i] || looks[0], copied = () => looks.find((_, i) => looks.length > 1 && i !== G.i) || looks[0];
  const bodyFor = (n, look) => (look.body === 'f' && art.sprites[n + '-f'] ? n + '-f' : n), headFor = (part, n) => 'head-' + part + n.slice(8), own = n => sheets[bodyFor(n, lookOf(G.i))], plain = () => own('survivor') || sheets.survivor || sheets['survivor-f'], borrowed = new WeakMap();
  const copiedSneaks = () => sim.as(looks.length > 1 ? 1 - G.i : G.i, () => G.sneaking && G.layer !== 'under'); // it crouches when the one it looks like does
  function sheetOf(def, stand) { const n = spriteOf(def), a = art.sprites[n]; if (!a?.as) return sheets[n]; const low = !stand && a.sneak && copiedSneaks() && sheets[bodyFor(a.as + '-sneak', copied())], S = low || sheets[bodyFor(a.as, copied())]; if (!S) return; if (!borrowed.has(S)) borrowed.set(S, {}); return borrowed.get(S)[n] ||= { ...S, wears: S.name, name: n, anims: Object.fromEntries(Object.entries(low ? a.sneak : a.anims).map(([k, v]) => [k, S.anims[v]])) }; }
  function wear(q) { looks = q; if (G.p) gather(); }
  const lostSheet = () => G.hp < T.healthMax && G.lost && 'survivor-' + G.lost;
  sheet('survivor'); await coming.get('survivor'); if (!sheets.survivor) throw new Error('no survivor sheet'); const faces = await fetch(art.folder + art.portraits.file).then(r => r.blob()).then(createImageBitmap);
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const RAYS = 192, rays = new Float32Array(RAYS), rayTex = gl.createTexture(); bind(7, rayTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, RAYS, 1, 0, gl.RED, gl.FLOAT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const throwTex = gl.createTexture(), throwData = new Float32Array(THROWN * 4 * 2); bind(11, throwTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, THROWN, 4, 0, gl.RG, gl.FLOAT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const tideTex = gl.createTexture(); let tideSig = ''; bind(12, tideTex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  function tides() { // how high every room's water is, sent only when some of it has moved
    const sig = `${G.L.name},${G.map.length},${G.map[0].length},${G.layer},` + G.waters.map(F => Math.round(sim.tideHeight(F) * 255)); if (sig === tideSig) return; tideSig = sig;
    const { W, H, out } = WET.tideBytes(G, sim); bind(12, tideTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, W, H, 0, gl.RG, gl.UNSIGNED_BYTE, out); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  function mesh(sizes) { const a = gl.createVertexArray(), b = gl.createBuffer(), n = sizes.reduce((x, y) => x + y); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); let at = 0; sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, n * 4, at * 4); at += s; }); return { a, b, n, count: 0, set(v) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v instanceof Float32Array ? v : new Float32Array(v), gl.DYNAMIC_DRAW); this.count = v.length / n; } }; }
  const SOLID = [3, 3, 4, 2], still = mesh(SOLID), gear = mesh(SOLID), loot = mesh(SOLID), loose = mesh(SOLID), rotten = mesh(SOLID), greens = mesh(SOLID), reeds = mesh(SOLID), gems = mesh(SOLID), sky = mesh([3, 2, 3]), quad = mesh([2]), haze = mesh([4]), motes = mesh([4, 4, 2]), stains = mesh([4, 2, 4]), webs = mesh([4, 2]); quad.set([0, 0, 1, 0, 0, 1, 1, 1]);

  // ---- screen ----
  let W = 0, H = 0, quality = 1, detail = 1, slow = 0, drawnAt = 0, zoom = 1, view = null, fbo = null, res = null; const cam = { x: 0, y: 0, ready: false };
  function resize() {
    base.resize(); const q = Math.min(devicePixelRatio || 1, art.camera.maxDpr) * quality * detail; W = glc.width = Math.floor(innerWidth * q); H = glc.height = Math.floor(innerHeight * q); glc.style.width = innerWidth + 'px'; glc.style.height = innerHeight + 'px';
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

  // ---- the level as triangles (iso-world.js). The cave is kept for both layers; what stands in it is cheap to rebuild ----
  const trapKind = Object.values(data.gates).find(g => g.opens === 'mantrap'); const bloomKind = Object.values(data.gates).find(g => g.plant === 'sondebloom'), crackKind = Object.values(data.gates).find(g => g.opens === 'blast'), wallKind = Object.values(data.gates).find(g => g.opens === 'shove'), lampKind = Object.values(data.gates).find(g => g.use === 'crank'), capKind = Object.values(data.floors).find(f => f.glows), spanKind = Object.values(data.floors).find(f => f.spans), foulKind = Object.values(data.floors).find(f => f.foul), capC = W3.hex(F.glowcap), glassKind = Object.values(data.gates).find(g => g.mirror), thornKind = Object.values(data.gates).find(g => g.opens === 'glare'), shedKind = Object.values(data.hazards).find(h => h.kind === 'glass'), crystalC = W3.hex(F.crystal);
  const caves = new Map(); let cave = null, scene = { lights: [], beams: [], shafts: [], water: [], fumes: [], mouths: [], faces: [] }, doors = [], grates = [], plates = [], built = { windows: [], gaps: [] }, gearSig = '', lootSig = '', webSig = '';
  function buildTexture() {
    const open = G.layer === 'under' ? G.waters.map(F => (F.phase === 'full' ? 1 : 0)).join('') : '', old = caves.get(G.map); if (old && old.open !== open) { gl.deleteVertexArray(old.m.a); gl.deleteBuffer(old.m.b); gl.deleteBuffer(old.index); caves.delete(G.map); } // the way into a flooded room is rock again when it drains
    const fresh = !caves.has(G.map); if (fresh) {
      if (G.layer === 'surf') { for (const q of caves.values()) { gl.deleteVertexArray(q.m.a); gl.deleteBuffer(q.m.b); gl.deleteBuffer(q.index); } caves.clear(); }
      const b = W3.buildCave({ map: GM.reflect(WET.dryMap(G), data.gates, sim.tileSolid).map, tileSolid: sim.tileSolid, data, F, SE, CE, rough: G.L.biome?.rough }), m = mesh(SOLID), index = gl.createBuffer(); m.set(b.verts); gl.bindVertexArray(m.a); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.idx, gl.STATIC_DRAW);
      const rows = (G.layer === 'under' ? G.L.under : G.L.map).map(r => [...r]), list = opens => Object.keys(data.gates).filter(k => data.gates[k].opens === opens).flatMap(k => W3.runs(rows, k)).map(r => ({ r, ch: rows[r.y][r.x], axis: W3.across(rows, r, sim.tileSolid), open: 0 }));
      caves.set(G.map, { m, index, open, chunks: b.chunks, doors: list('key'), grates: list('plate').concat(list('wire')), plates: Object.keys(data.gates).filter(k => data.gates[k].plate).flatMap(k => W3.runs(rows, k)).map(r => ({ x: r.x + .5, y: r.y + .5, down: 0 })) });
    }
    const was = cave; cave = caves.get(G.map); ({ doors, grates, plates } = cave); scene = W3.buildStill({ G, L: G.L, layer: G.layer, data, tileSolid: sim.tileSolid, F, tan: SE / CE }); still.set(scene.verts); gearSig = lootSig = null; // null, not '': a level with nothing lying about must clear the last one's
    built = { windows: [], gaps: [] }; G.map.forEach((r, y) => r.forEach((c, x) => { if (data.gates[c]?.window && !data.gates[c].look) built.windows.push({ x, y }); if (data.gates[c]?.tight) built.gaps.push({ x, y }); }));
    if (was !== cave) { cam.ready = false; parts.length = 0; drops.length = 0; track.clear(); }
  }

  // ---- small things in the air: haze motes, breath, falling grit, drips, blood, sparks ----
  const parts = [], drops = []; const spawn = (p) => { if (parts.length < 500) parts.push({ vx: 0, vy: 0, vz: 0, g: 0, t: 0, grow: 0, need: 1, soft: 1, drag: 0, ...p }); };
  const rnd = (a, b) => a + Math.random() * (b - a); let threat = 0, tension = 0, lastPhase = 0, gritAt = 0, dripAt = 1, now = 0, stutter = 1, deadFor = 0, lungeBy = null, gatherAt = 0, flash = null;
  const burst = (n, make) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU); spawn(make(Math.cos(a), Math.sin(a), i)); } }, bubble = (x, y, z, q = {}) => spawn({ x, y, z, vx: rnd(-.12, .12), vy: rnd(-.12, .12), vz: rnd(.5, 1.1), size: rnd(.03, .07), grow: .02, life: rnd(1, 2.2), c: [.65, .9, 1], a: .55, soft: .35, need: .45, ...q });
  const splashAt = (x, y, n = 26) => burst(n, (a, b) => { const q = rnd(.3, 1.7); return { x: x + a * .15, y: y + b * .15, z: .06, vx: a * q, vy: b * q, vz: rnd(1.2, 3), g: 7, size: rnd(.03, .06), life: .9, c: [.7, .88, 1], a: .85, soft: 0, need: .7 }; });
  function event(type, v) {
    if (type === 'level') gatherAt = 0;
    else if (type === 'pillar') for (let n = 0; n <= T.pillar.falls; n++) burst(26, (a, b) => { const q = rnd(.4, 2.6); return { x: v.x + v.dx * n + a * .3, y: v.y + v.dy * n + b * .3, z: rnd(.2, 1.2), vx: a * q, vy: b * q, vz: rnd(.4, 2.6), g: 6, size: rnd(.03, .08), life: rnd(.6, 1.1), c: v.wood ? [.55, .42, .26] : [.78, .68, 1], a: 1, soft: 0, need: .2 }; });
    else if (type === 'crunch' || type === 'sheds' || type === 'thornOpens') burst(type === 'thornOpens' ? 30 : 8, (a, b) => ({ x: v.x + a * .2, y: v.y + b * .2, z: .1, vx: a * rnd(.3, 1.2), vy: b * rnd(.3, 1.2), vz: rnd(.3, 1.4), g: 6, size: rnd(.02, .05), life: .5, c: type === 'thornOpens' ? [1, .6, .9] : [.8, .95, 1], a: 1, soft: 0, need: .1 }));
    else if (type === 'knockLight') burst(18, (a, b) => ({ x: v.x + a * .3, y: v.y + b * .3, z: rnd(.3, .8), vx: a * .5, vy: b * .5, vz: rnd(.1, .6), size: rnd(.03, .06), life: 1, c: [1, .85, .5], a: .8, need: 0, add: true }));
    else if (type === 'shove' || type === 'throw') { body().thrust = 0; if (type === 'shove') { const f = G.face; for (let i = 0; i < (v ? 18 : 9); i++) { const a = f + rnd(-.5, .5), q = rnd(1, v ? 3.4 : 2.2); spawn({ x: G.p.x + Math.cos(f) * .4, y: G.p.y + Math.sin(f) * .4, z: rnd(.6, 1.2), vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(0, .5), drag: 4, size: .12, grow: .5, life: .55, c: [.75, .68, .58], a: v ? .3 : .16 }); } } }
    else if (type === 'splash') { if (v === 'under') burst(34, (a, b) => ({ x: G.p.x + a * rnd(0, .4), y: G.p.y + b * rnd(0, .4), z: rnd(.3, 1.4), vz: rnd(.8, 1.8), size: rnd(.03, .09), life: 1.6, c: [.7, .92, 1], a: .6, soft: .3, need: .2 })); else splashAt(G.p.x, G.p.y, 40); }
    else if (type === 'land' && v.wet || type === 'fellIn') splashAt(v.x, v.y, type === 'land' ? 26 : 44);
    else if (type === 'plank') { splashAt(v.x, v.y, 14); burst(8, (a, b) => ({ x: v.x + a * .4, y: v.y + b * .4, z: .1, vx: a * .6, vy: b * .6, vz: rnd(.4, 1.6), g: 6, size: rnd(.04, .08), life: .8, c: [.42, .32, .2], a: .95, soft: 0 })); }
    else if (type === 'splat' || type === 'webbed') { const q = v || G.p; burst(12, (a, b) => { const k = rnd(.4, 1.8); return { x: q.x, y: q.y, z: v ? .1 : rnd(.3, 1), vx: a * k, vy: b * k, vz: rnd(.3, 1.4), g: 6, size: rnd(.03, .07), life: .7, c: data.tame ? [.9, .6, .2] : [.85, .85, .8], a: .9, soft: 0, need: .7 }; }); }
    else if (type === 'sprayed') { const d = Math.hypot(v.tx - v.x, v.ty - v.y) || 1; for (let i = 0; i < 46; i++) { const k = rnd(.6, 1.5); spawn({ x: v.x, y: v.y, z: rnd(.5, 1.2), vx: (v.tx - v.x) / d * k + rnd(-.5, .5), vy: (v.ty - v.y) / d * k + rnd(-.5, .5), vz: rnd(-.2, 1), g: i % 3 ? 5 : 0, drag: i % 3 ? 0 : 2, size: i % 3 ? rnd(.03, .07) : .2, grow: i % 3 ? 0 : .5, life: rnd(.5, 1), c: [.55, .8, .15], a: i % 3 ? .95 : .4, soft: i % 3 ? 0 : 1, need: .2 }); } }
    else if (type === 'washed') splashAt(v.x, v.y, 30);
    else if (type === 'crush') burst(20, (a, b) => ({ x: G.p.x + Math.cos(G.face) * 1.2 + a * .4, y: G.p.y + Math.sin(G.face) * 1.2 + b * .4, z: .2, vx: a, vy: b, vz: rnd(.4, 1.4), g: 5, size: .05, life: .7, c: [.6, .52, .44], a: .9, soft: 0 }));
    else if (type === 'gate' || type === 'door') for (const d of type === 'door' ? doors : grates) burst(16, (a, b) => ({ x: d.r.x + d.r.w / 2 + a * .7, y: d.r.y + d.r.h / 2 + b * .7, z: rnd(0, 1.6), vz: -.1, drag: 1, size: .14, grow: .5, life: 1.4, c: [.6, .52, .44], a: .22 }));
    else if (type === 'wall') burst(v.fell ? 46 : 14, (a, b) => { const q = rnd(.3, v.fell ? 2.2 : 1.2), dust = Math.random() < .5; return { x: v.x + a * .3, y: v.y + b * .3, z: rnd(.2, 1.3), vx: a * q, vy: b * q, vz: rnd(0, 1.2), ...(dust ? { drag: 3, size: .16, grow: .7, life: 1.3, c: [.6, .53, .45], a: .24 } : { g: 6, size: rnd(.03, .08), life: .9, c: [.5, .45, .4], a: .9, soft: 0 }) }; });
    else if (type === 'cart' && v.end) burst(14, (a, b) => { const q = rnd(.5, 2); return { x: v.x + a * .4, y: v.y + b * .4, z: .15, vx: a * q, vy: b * q, vz: rnd(.5, 1.6), g: 5, size: .035, life: .5, c: [1, .7, .35], a: 1, need: 0, add: true }; });
    else if (type === 'hiss') burst(20, (a, b) => ({ x: v.x + a * rnd(0, .5), y: v.y + b * rnd(0, .5), z: rnd(.05, .4), vx: a * .5, vy: b * .5, vz: rnd(.2, .9), size: rnd(.04, .09), life: .4, c: [1, .85, .35], a: .9, need: 0, add: true }));
    else if (type === 'blast') { flash = { x: v.x, y: v.y, t: 1 }; burst(46, (a, b) => { const q = rnd(1, 5); return { x: v.x + a * .4, y: v.y + b * .4, z: rnd(.2, .8), vx: a * q, vy: b * q, vz: rnd(.5, 3.5), g: 5, size: rnd(.03, .07), life: rnd(.5, 1.1), c: [1, .55, .2], a: 1, need: 0, add: true }; }); }
    else if (type === 'glow') burst(16, (a, b) => ({ x: v.x + a * rnd(0, .4), y: v.y + b * rnd(0, .4), z: rnd(.2, .5), vz: rnd(.2, .7), drag: 1, size: rnd(.03, .06), life: 1.8, c: capC, a: .7, need: 0, add: true }));
    else if (type === 'step' && G.layer === 'under') return;
    else if (type === 'step') for (let i = 0; i < (v === 'water' ? 9 : 4); i++) { const a = rnd(0, TAU), q = rnd(.2, v === 'water' ? 1.1 : .5); spawn(v === 'water' ? { x: G.p.x, y: G.p.y, z: .08, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(.8, 1.7), g: 6, size: .035, life: .5, c: [.7, .85, 1], a: .8, soft: 0 } : { x: G.p.x, y: G.p.y, z: .06, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: .15, drag: 3, size: .16, grow: .35, life: .8, c: [.6, .5, .4], a: .16 }); }
    else if (type === 'hurt' && v?.kind === 'env') burst(20, (a, b) => { const q = rnd(.4, 2); return { x: G.p.x, y: G.p.y, z: rnd(.3, .9), vx: a * q, vy: b * q, vz: rnd(.4, 2), g: 7, size: rnd(.03, .07), life: 1.1, c: [.5, .01, .01], a: 1, soft: 0, need: .6, stain: rnd(.05, .14) }; });
    else if (type === 'hurt') { for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), q = rnd(.4, 2.4); spawn({ x: G.p.x, y: G.p.y, z: rnd(.8, 1.3), vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(.4, 2.2), g: 7, size: rnd(.03, .075), life: 1.2, c: [.5, .01, .01], a: 1, soft: 0, need: .6, stain: rnd(.05, .16) }); } lungeBy = v?.kind === 'needle' ? null : nearest(); if (lungeBy) state(lungeBy).lunge = lungeBy.gape != null ? 4 : 0; }
    else if (type === 'lash') lashes.push({ x: G.p.x, y: G.p.y, t: 0, reach: v }); // reach: only the start of it, and back
    else if (type === 'scatter') burst(40, (a, b) => ({ x: v.c.x + a * v.c.size * .5, y: v.c.y + b * v.c.size * .5, z: rnd(.2, 1.4), vx: a * rnd(1, 3), vy: b * rnd(1, 3), drag: 2.5, size: .4, grow: .5, life: rnd(.6, 1.2), c: [.12, .11, .12], a: .4 }));
    else if (type === 'maul') { const { c, x, y } = v; if (c) state(c).ang = Math.atan2(y - c.y, x - c.x); for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), q = rnd(.4, 2.2); spawn({ x, y, z: rnd(.4, 1.1), vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: rnd(.4, 2.2), g: 7, size: rnd(.03, .07), life: 1.2, c: [.16, .02, .02], a: 1, soft: 0, need: .6, stain: rnd(.05, .14) }); } }
    else if ((type === 'scream' || type === 'snatch') && v.c) state(v.c).lunge = 0;
    else if (type === 'crash') burst(v.soft ? 8 : 22, (a, b) => ({ x: v.c.x + Math.cos(v.c.ang) * .6 + a * .3, y: v.c.y + Math.sin(v.c.ang) * .6 + b * .3, z: rnd(.2, 1.4), vx: a, vy: b, vz: rnd(.2, 1.2), g: 5, size: .06, life: .8, c: [.6, .52, .44], a: .9, soft: 0 }));
    else if (type === 'dead') { lungeBy = nearest(); if (lungeBy && Math.hypot(lungeBy.x - G.p.x, lungeBy.y - G.p.y) < 1.5) state(lungeBy).lunge = 0; }
  }
  const nearestOf = list => list.reduce((a, b) => (Math.hypot(b.x - G.p.x, b.y - G.p.y) < Math.hypot(a.x - G.p.x, a.y - G.p.y) ? b : a)), hallKind = Object.values(data.floors).find(f => f.echoes);
  const nearest = () => G.creatures.filter(c => !c.def.cloud).reduce((b, c) => { const d = Math.hypot(c.x - G.p.x, c.y - G.p.y); return d < (b?.d ?? 1e9) ? { c, d } : b; }, null)?.c;
  function air(dt) {
    const p = G.p, calm = view.opts.calm, under = G.layer === 'under'; for (const q of parts) { q.t += dt; q.vz -= q.g * dt; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.z < .03 && q.g) { if (q.stain) G.blood.length < 200 && drops.push({ x: q.x, y: q.y, r: q.stain }); if (q.drip) for (let i = 0; i < 5; i++) { const a = rnd(0, TAU); spawn({ x: q.x, y: q.y, z: .05, vx: Math.cos(a) * .5, vy: Math.sin(a) * .5, vz: .9, g: 6, size: .025, life: .3, c: [.7, .85, 1], a: .7, soft: 0 }); } q.t = 9; } }
    for (const P of G.players) if (P.stone > .05 && P.layer === G.layer && Math.random() < dt * 50 * P.stone) { const a = rnd(0, TAU); spawn({ x: P.p.x + Math.cos(a) * .24, y: P.p.y + Math.sin(a) * .24, z: rnd(.4, 1.4), vx: Math.cos(a) * .2, vy: Math.sin(a) * .2, g: 3.5, size: rnd(.018, .04), life: rnd(.5, .9), c: [.62, .64, .57], a: .9, soft: 0, need: .1 }); } // flakes of stone come off you
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    const ph = view.breathPhase, inf = T.breath.inhaleFrac; if (lastPhase < inf && ph >= inf && G.state === 'play' && under) for (let i = 0; i < 6; i++) bubble(p.x + Math.cos(G.face) * .45, p.y + Math.sin(G.face) * .45, .75 + i * .05);
    else if (lastPhase < inf && ph >= inf && G.state === 'play') for (let i = 0; i < 7; i++) { const a = G.face + rnd(-.35, .35), v = rnd(.35, .8) * (1 + view.breathAmp * 8); spawn({ x: p.x + Math.cos(G.face) * .22, y: p.y + Math.sin(G.face) * .22, z: 1.36, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(.05, .22), drag: 1.7, size: .1, grow: .42, life: rnd(.9, 1.6), c: [.8, .88, 1], a: F.breathFog * (1 + 2 * G.fear + (G.coldT > 0 ? 4 : 0)), need: .8 }); } lastPhase = ph;
    if ((gritAt -= dt) < 0 && tension > .25 && !under) { gritAt = rnd(.1, .5) / tension; const x = p.x + rnd(-2.6, 2.6), y = p.y + rnd(-2.6, 2.6); if (!sim.solid(x, y)) for (let i = 0; i < 14; i++) spawn({ x: x + rnd(-.09, .09), y: y + rnd(-.09, .09), z: rnd(2.2, 3), vz: rnd(-.6, 0), g: 4.5, size: rnd(.015, .04), life: 1.4, c: [.7, .6, .48], a: .85, soft: 0 }); }
    if ((dripAt -= dt) < 0 && !under) { dripAt = rnd(.25, 1.1) / (G.L.biome?.wet ? F.wet.drips : 1); const x = p.x + rnd(-5, 5), y = p.y + rnd(-5, 5); if (!sim.solid(x, y)) spawn({ x, y, z: 2.8, g: 9, size: .03, life: 2, c: [.75, .88, 1], a: .9, soft: 0, drip: true }); }
    for (const q of G.gems.glass) if (Math.random() < dt * .8 && Math.hypot(q.x - cam.x, q.y - cam.y) < 9) spawn({ x: q.x + rnd(-.35, .35), y: q.y + rnd(-.35, .35), z: rnd(.06, .2), size: rnd(.03, .06), life: .5, c: [.75, .95, 1], a: .8, need: 0, add: true }); // a glint, so that you can see it before you stand on it
    for (const L of scene.lights) { // way up and air pockets bubble, daylight drifts with dust
      if (Math.hypot(L.x - cam.x, L.y - cam.y) > 12) continue;
      if ((L.up || L.air) && Math.random() < dt * (L.up ? 16 : 9)) bubble(L.x + rnd(-.5, .5), L.y + rnd(-.5, .5), .1, { need: 0, life: 2.2, a: L.up ? .5 : .65 });
      if (L.day && Math.random() < dt * 12) spawn({ x: L.x + rnd(-.8, .8), y: L.y + rnd(-.8, .8), z: rnd(.3, 3), vx: rnd(-.05, .05), vy: rnd(-.05, .05), vz: rnd(-.12, .02), size: rnd(.018, .04), life: 3, c: [1, .97, .85], a: .75, need: 0, add: true });
    }
    for (const q of scene.mouths) if (Math.hypot(q.x - cam.x, q.y - cam.y) < 11) { const pours = q.room?.phase === 'rise'; if (Math.random() < dt * (pours ? 70 : q.room ? .8 : 9)) spawn({ x: q.x + q.dy * rnd(-.3, .3) * (q.room ? 1 : .2), y: q.y + q.dx * rnd(-.3, .3) * (q.room ? 1 : .2), z: q.z, vx: q.dx * rnd(.2, pours ? 1.6 : .5) + rnd(-.1, .1), vy: q.dy * rnd(.2, pours ? 1.6 : .5) + rnd(-.1, .1), vz: pours ? rnd(0, .8) : rnd(.1, .6), g: 6, size: pours ? rnd(.04, .1) : .025, life: .8, c: [.7, .88, 1], a: pours ? .8 : .7, soft: 0, need: .5 }); }
    for (const [x, y] of scene.water) if (Math.random() < dt * .35 && Math.hypot(x - cam.x, y - cam.y) < 9) bubble(x + rnd(-.4, .4), y + rnd(-.4, .4), .02, { vz: .02, life: .7, grow: .1, need: .9 });
    for (const q of G.rot?.cells.values() || []) if (G.rot.patches[q.i]?.burning && q.d > 1 && Math.hypot(q.x - cam.x, q.y - cam.y) < 11 && Math.random() < dt * 22) { spawn({ x: q.x + rnd(.1, .9), y: q.y + rnd(.1, .9), z: .08, vz: rnd(.5, 1.2), size: rnd(.16, .34), grow: -.25, life: rnd(.3, .7), c: [1, .42, .1], a: .6, need: 0, add: true }); if (Math.random() < .3) spawn({ x: q.x + .5, y: q.y + .5, z: .4, vz: rnd(.5, .9), size: .3, grow: .5, life: 1.4, c: [.1, .09, .09], a: .3, need: 0 }); }
    for (const q of [...G.players.filter(P => P.gunk && P.layer === G.layer && !(G.state === 'dead')).map(P => P.p), ...G.objects.filter(o => o.gunk > 0), ...G.items.filter(o => o.gunk > 0)]) if (Math.hypot(q.x - cam.x, q.y - cam.y) < 11) { // the smell of bait: a green haze, and flies
      if (Math.random() < dt * 9) spawn({ x: q.x + rnd(-.3, .3), y: q.y + rnd(-.3, .3), z: rnd(.2, 1), vx: rnd(-.1, .1), vy: rnd(-.1, .1), vz: rnd(.08, .25), size: rnd(.16, .28), grow: .22, life: rnd(1, 1.8), c: [.36, .7, .14], a: .5, need: .05 });
      if (Math.random() < dt * 9) { const a = rnd(0, TAU), v = rnd(.6, 1.2); spawn({ x: q.x + Math.cos(a) * .4, y: q.y + Math.sin(a) * .4, z: rnd(.6, 1.7), vx: -Math.sin(a) * v, vy: Math.cos(a) * v, vz: rnd(-.3, .3), size: .03, life: rnd(.4, .8), c: [.02, .025, .01], a: .95, need: .05 }); }
    }
    for (const q of G.scent) if (Math.random() < dt * .9 * q.t / T.gunk.trailSecs && Math.hypot(q.x - cam.x, q.y - cam.y) < 9) spawn({ x: q.x + rnd(-.25, .25), y: q.y + rnd(-.25, .25), z: rnd(.05, .4), vz: rnd(.03, .12), size: rnd(.14, .24), grow: .12, life: 1.6, c: [.36, .7, .14], a: .28, need: .05 }); // where the smell still hangs
    for (const c of G.creatures) { // what clings to them
      const D = c.def, d = Math.hypot(c.x - p.x, c.y - p.y); if (d > 9 || c.hid) continue; if (c.wind !== undefined && Math.random() < dt * (3 + 40 * c.wind)) spawn({ x: c.x + rnd(-.2, .2), y: c.y + rnd(-.2, .2), z: rnd(1.6, 2.6), g: 4.5, size: rnd(.015, .035), life: 1.3, c: [.7, .6, .48], a: .85, soft: 0, need: .3 }); const S = sheets[spriteOf(D)], aura = D.aura && W3.hex(D.aura);
      if (Math.random() < dt * D.smoke) spawn({ x: c.x + rnd(-.35, .35), y: c.y + rnd(-.35, .35), z: rnd(.05, 1.1), vx: rnd(-.12, .12), vy: rnd(-.12, .12), vz: rnd(.08, .4), size: .3, grow: .45, life: rnd(.8, 1.5), c: [.012, .008, .02], a: .4, need: 0 });
      if (aura && Math.random() < dt * 20) { const dark = aura[0] + aura[1] + aura[2] < 1.4; spawn({ x: c.x + rnd(-.3, .3), y: c.y + rnd(-.3, .3), z: rnd(.2, 1.3), vz: rnd(.1, .4), size: dark ? .3 : .05, grow: dark ? .4 : 0, life: 1.1, c: dark ? [.015, .01, .025] : aura, a: dark ? .4 : .6, need: 0, add: !dark }); }
      if (S?.flame && Math.random() < dt * 40) spawn({ x: c.x + rnd(-.03, .03), y: c.y + rnd(-.03, .03), z: S.flame[2] - .06, vz: rnd(.3, .7), size: rnd(.1, .18), grow: -.18, life: rnd(.25, .5), c: [.35, .72, 1], a: .5, need: 0, add: true });
      if (D.traits.includes('drainsTorch') && G.torchOn && G.battery > 0 && d < D.range && sim.hasLOS(c.x, c.y, p.x, p.y)) { // the charge streams out of your torch towards it: a few motes far off, a steady pull up close
        const pull = 1 - d / D.range, z = S?.flame?.[2] ?? .8, x = p.x + Math.cos(G.face) * .5, y = p.y + Math.sin(G.face) * .5, t = 1.1 - .5 * pull;
        if (Math.random() < dt * (8 + 60 * pull) * (view.opts.calm ? .5 : 1)) { const a = rnd(0, TAU), r = rnd(.05, .3), sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r, sz = 1 + rnd(-.18, .18); spawn({ x: sx, y: sy, z: sz, vx: (c.x - sx) / t, vy: (c.y - sy) / t, vz: (z - sz) / t, size: rnd(.03, .07), grow: -.03, life: t, c: [.62, .85, 1], a: .22 + .4 * pull, need: 0, add: true }); }
      }
      if (c.stun > 0 && Math.random() < dt * 14) spawn({ x: c.x + rnd(-.2, .2), y: c.y + rnd(-.2, .2), z: rnd(1, 1.5), vz: .3, size: .05, life: .5, c: [1, .95, .8], a: .6, need: 0, add: true });
    }
    for (const L of scene.lights) if (L.fire && Math.random() < dt * 34) spawn({ x: L.x + rnd(-.04, .04), y: L.y + rnd(-.04, .04), z: L.z - .12, vz: rnd(.35, .8), size: rnd(.14, .24), grow: -.2, life: rnd(.25, .5), c: [1, .5, .14], a: .55, need: 0, add: true });
    for (const [x, y] of scene.fumes) if (sim.tile(x, y) !== '.' && Math.random() < dt * 4 && Math.hypot(x - cam.x, y - cam.y) < 9) spawn({ x: x + rnd(-.5, .5), y: y + rnd(-.5, .5), z: rnd(.05, .35), vx: rnd(-.12, .12), vy: rnd(-.12, .12), vz: rnd(0, .07), size: rnd(.3, .5), grow: .12, life: rnd(2, 3.4), c: [.8, .74, .22], a: .42, need: .7 }); // a low yellow haze
    for (const f of G.flares) if (f.flame) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) spawn({ x: f.x + rnd(-.45, .45), y: f.y + rnd(-.45, .45), z: rnd(.05, .5), vx: rnd(-.5, .5), vy: rnd(-.5, .5), vz: rnd(1, 2.8), size: rnd(.25, .5), grow: -.4, life: rnd(.25, .55), c: Math.random() < .5 ? [1, .5, .12] : [1, .72, .25], a: .6, need: 0, add: true }); if (Math.random() < dt * 5) spawn({ x: f.x, y: f.y, z: rnd(.6, 1.2), vx: rnd(-.3, .3), vy: rnd(-.3, .3), vz: rnd(.3, .9), size: .4, grow: .5, life: rnd(1, 1.8), c: [.05, .045, .04], a: .4, need: 0 }); }
    else spawn({ x: f.x, y: f.y, z: .12, vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(.5, 2), g: 4, size: .04, life: .4, c: [1, .45, .3], a: 1, need: 0, add: true });
    // torch: stutters when something hunting is near. Looks only; the rules still count it as on
    const want = calm ? 1 - .18 * tension : tension > .15 && Math.random() < dt * 9 * tension ? rnd(.12, .6) : 1; stutter += (want - stutter) * Math.min(1, dt * (want < stutter ? 60 : 14));
  }

  // ---- who is doing what: turns movement into animation frames ----
  const goop = createGoop(T), BLOOD = [.10, .004, .005, .93];
  const track = new Map(), wrap = a => mod(a + Math.PI, TAU) - Math.PI;
  function state(o) { let s = track.get(o); if (!s) track.set(o, s = { x: o.x, y: o.y, ang: Math.atan2(G.p.y - o.y, G.p.x - o.x), step: 0, moving: 0, lunge: -1, lean: 0, solid: 0, turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], seed: Math.random() * 99 }); return s; }
  function pose(sheet, anim, frame, ang, from = Math.PI * .75) { // `from`: direction the viewer looks in. Returns the frame's corner on the sheet
    const a = sheet.anims[anim], d = mod(Math.round((-ang + .75 * Math.PI - from) / TAU * a.dirs), a.dirs), n = a.at + d * a.frames + clamp(frame, 0, a.frames - 1), w = 1 / sheet.cols, h = 1 / sheet.rows; return [n % sheet.cols * w, Math.floor(n / sheet.cols) * h, w, h];
  }
  function animate(c, dt) { // null while its sheet is still loading. A lookalike stands up to swipe, hit or miss: a crouched body has no swipe
    const s = state(c), dx = c.x - s.x, dy = c.y - s.y, d = Math.hypot(dx, dy), S = sheetOf(c.def, s.lunge >= 0 || s.strike >= 0 || s.rear > .8 && !c.rear), deep = G.layer === 'under'; s.x = c.x; s.y = c.y; if (d < 1) s.step += d; s.moving += ((d > .002 && !(c.stun > 0) ? 1 : 0) - s.moving) * Math.min(1, dt * 12);
    const toYou = Math.atan2(G.p.y - c.y, G.p.x - c.x), want = c.def.traits.includes('clingsToWalls') || c.gape != null || c.broken && s.moving < .3 ? c.ang : c.stun > 0 || c.lit && s.moving < .3 ? toYou : c.feed ? Math.atan2(c.feed.y - c.y, c.feed.x - c.x) : d > .002 ? Math.atan2(dy, dx) : c.def.traits.includes('hearsNoise') && !c.go || c.def.traits.includes('weaves') ? c.ang : toYou; s.ang += wrap(want - s.ang) * Math.min(1, dt * (c.lit ? 3 : 9));
    s.lean += ((c.stun > 0 ? .34 + .05 * Math.sin(now * 23) : 0) - s.lean) * Math.min(1, dt * (c.stun > 0 ? 22 : 7)); if (!S) return null; const A = S.anims, still = A.freeze ? 'freeze' : 'walk'; let anim = 'walk', f = 0;
    s.solid += ((c.lit ? 1 : 0) - s.solid) * Math.min(1, dt * 7); if (c.beams) s.ang = c.ang; // it turns slowly, and you should see it turn
    s.open = c.gape != null ? (s.open || 0) + dt * A.lunge.fps : 0;
    if (s.rear > .8 && !c.rear && !c.charge && !(c.stun > 0)) s.strike = 0; s.rear = c.rear || 0; if (c.rear > 0 || c.charge || c.def.traits.includes('clawsBlindly')) s.ang += wrap(c.ang - s.ang) * Math.min(1, dt * 14); // the way it is facing is the way the blow goes
    if (c.mull > .02 && A.wind && s.moving < .5) return { c, s, sheet: S, anim: 'wind', f: Math.min(A.wind.frames - 1, Math.floor(c.mull * A.wind.frames)) }; if (c.folded > 0 && A.fold) return { c, s, sheet: S, anim: 'fold', f: Math.floor((now + s.seed) * A.fold.fps) % 2 };
    if (c.rear > 0 && A.wind) { anim = 'wind'; f = Math.floor(c.rear * (A.wind.frames - .01)); } if (c.charge && A.charge) { anim = 'charge'; f = Math.floor(A.charge.leap ? (c.charge.phase || 0) * A.charge.frames : now * A.charge.fps) % A.charge.frames; } // a leaping charge keeps time with its bounds
    else if (s.strike >= 0) { anim = 'lunge'; f = Math.floor(s.strike += dt * A.lunge.fps); if (f >= A.lunge.frames + 2) s.strike = -1; }
    else if (c.wind > 0 && A.wind) { anim = 'wind'; f = Math.floor(c.wind * A.wind.frames); }
    else if (c.gape != null) { anim = 'lunge'; f = Math.floor(s.open); } // it opens, and stays open
    else if (c.broken && A.cower && s.moving < .3) { anim = 'cower'; f = Math.floor((view.opts.calm ? 0 : now * A.cower.fps) + s.seed) % A.cower.frames; }
    else if (s.lunge >= 0 && A.lunge) { s.lunge += dt * A.lunge.fps; f = Math.floor(s.lunge); if (!c.beams) s.ang = toYou; anim = 'lunge'; if (f >= A.lunge.frames + 4 && G.state !== 'dead') s.lunge = -1; }
    else if (c.aimT > 0 && A.lunge) { anim = 'lunge'; f = 2; s.ang += wrap(c.ang - s.ang) * Math.min(1, dt * 14); } // rearing up to spit
    else if (A.fly) { anim = 'fly'; f = Math.floor((now + s.seed) * A.fly.fps * (c.stun > 0 ? .3 : 1)) % A.fly.frames; }
    else if ((c.feed || c.busy > 0) && A.lunge) { anim = 'lunge'; f = Math.floor((now * 1.7 + s.seed) % 1 * A.lunge.frames); } // tearing at what it found
    else if (s.moving > .3) f = Math.floor(s.step / (A.walk.stride || 1.5) / c.def.size * A.walk.frames) % A.walk.frames;
    else if (A.freeze && (c.def.traits.includes('freezeWhenLit') || c.lit && c.def.traits.includes('gazes'))) { anim = 'freeze'; const tick = Math.floor(now * 9 + s.seed), h = hash(tick, 5); f = c.lit && h > .8 ? 1 + Math.floor(hash(tick, 9) * (A.freeze.frames - 1)) : 0; } // held by the light, twitching
    else if (c.focus > .5) { anim = 'lunge'; f = 1 + Math.floor(now * 9) % 2; } // snarling at you
    else if (c.def.traits.includes('stillWhenSeen')) { anim = still; f = 0; } // a statue
    else if (c.sit === false) f = 0; // on its feet again
    else { anim = still; f = Math.floor((now + s.seed) * A[still].fps) % A[still].frames; }
    if (A.under && deep && anim !== 'lunge') { f = anim === 'walk' ? f : Math.floor((now + s.seed) * A.under.fps) % A.under.frames; anim = 'under'; } // `under`: how it holds itself when all of it shows
    else if (A.under && !deep && anim === 'lunge') { anim = still; f = 0; }
    return { c, s, sheet: S, anim, f };
  }
  function shown(q, dt) { // what hides, or has not gathered itself yet, fades in and out. Fully there: no `fade` at all
    const { c, s } = q; if (c.hid === undefined && c.form?.t !== undefined) return q; s.shown = clamp((s.shown ?? (c.hid ? 0 : 1)) + (c.hid ? -dt : dt) / F.wet.hideSecs * (c.blow === undefined ? 1 : 3), 0, 1);
    const k = s.shown * (typeof c.form === 'number' ? .15 + .7 * c.form : 1); return k >= 1 ? q : { ...q, fade: k < .02 ? 0 : k, rise: typeof c.form === 'number' ? .35 + .65 * smooth(0, 1, c.form) : 1 };
  }
  function withGhosts(q, dt) { // a Phanthom's apparitions: the same sprite a little out of step, with no shadow of their own
    const { c, s } = q; return !c.ghosts || !(c.veil > .02) ? [q] : [q, ...c.ghosts.map((g, i) => { // each walks on its own feet, and faces where it goes, or you
      const w = state(g), dx = g.x - w.x, dy = g.y - w.y, d = Math.hypot(dx, dy), W = q.sheet.anims.walk; w.x = g.x; w.y = g.y; if (d < 1) w.step += d; w.moving += ((d > .004 ? 1 : 0) - w.moving) * Math.min(1, dt * 12); w.ang += wrap((d > .012 ? Math.atan2(dy, dx) : Math.atan2(G.p.y - g.y, G.p.x - g.x)) - w.ang) * Math.min(1, dt * 6);
      return { ...q, ghost: true, c: { def: c.def, x: g.x, y: g.y, lit: g.dim < .6 }, s: { ...s, lean: 0, ang: w.ang, seed: s.seed + 3 + i * 5 }, anim: 'walk', f: Math.floor(w.step / W.stride * W.frames + i * 3) % W.frames, fade: c.veil * g.dim };
    })];
  }
  // What clings to the rock. The rock between you and the camera is cut low, so there it sits down on the lip instead of hanging in the air;
  // between one piece of rock and the next it is in the middle of a jump.
  function perch(c) {
    if (!c.def.traits.includes('clingsToWalls')) return null;
    const P = F.perch, co = Math.cos(c.ang), si = Math.sin(c.ang), low = clamp(-(co + si), 0, 1), air = clamp((sim.rockDist(c.x, c.y) - .4) / .4, 0, 1), k = low * (1 - air);
    const rim = k > .5 && { clip: [-co, -si, -co * c.x - si * c.y + sim.rockDist(c.x, c.y) + P.past, F.lip] }; // nothing of it shows beyond the wall it sits on
    return { x: c.x - co * P.in * k, y: c.y - si * P.in * k, sink: P.drop * k, z: P.leap * air, ...rim };
  }
  const over = c => G.layer !== 'under' && data.floors[sim.tile(c.x, c.y)]?.deep, swims = c => over(c) && c.def.traits.includes('amphibious'), sunk = c => (swims(c) ? (sheets[spriteOf(c.def)]?.sunk ?? F.swimDepth) * c.def.size : 0); // how deep a body lies in a pool (`sunk` in art.json: this one deeper than most). Only swimmers touch the water: what floats, flies or is half there leaves it alone
  const stalks = q => { // where an Angler's lights hang: its sheet says where they are drawn in each frame
    const { bulbs, cols, rows } = q.sheet; if (!bulbs || !q.c.beams) return []; const f = pose(q.sheet, q.anim, q.f, q.s.ang), b = bulbs[Math.round(f[1] * rows) * cols + Math.round(f[0] * cols)], swap = Math.sin(q.s.ang) + Math.cos(q.s.ang) > 0 ? 0 : 2; // which of the two is on the left
    return q.c.beams.map((beam, i) => { const k = (i * 2 + swap) % 4, dx = b[k] / 100 * Q2; return { ...beam, x: q.c.x, y: q.c.y, tx: q.c.x + dx, ty: q.c.y - dx, z: b[k + 1] / 100 / CE - sunk(q.c) }; });
  };
  const span = q => q.sheet.units * q.c.def.size * F.block.wide, broad = q => clamp(span(q), .2, 1.4), holds = q => clamp(F.block.least + F.block.perTile * span(q), 0, F.block.most); // how wide a body is, and how much of a light behind it is lost: more, the bigger it is
  const bodies = [], body = () => (bodies[G.i] ??= { step: 0, x: 0, y: 0, moving: 0, thrust: -1 }), fell = () => G.state === 'dead' && (G.fallen ?? G.i) === G.i; // one for each player. fell: it was this one who died
  const partner = () => G.players.find(P => P.i !== G.i && P.layer === G.layer && Math.hypot(P.p.x - cam.x, P.p.y - cam.y) < 16);
  function animateYou(dt) {
    const you = body(), p = G.p, dx = p.x - you.x, dy = p.y - you.y, d = Math.hypot(dx, dy), under = G.layer === 'under', lost = lostSheet(); you.x = p.x; you.y = p.y; you.moving += ((d > .003 ? 1 : 0) - you.moving) * Math.min(1, dt * 14);
    const up = lost && own(lost) || plain(), crouched = G.sneaking && !under && !fell() && !(you.thrust >= 0) && own((lost || 'survivor') + '-sneak'), S = under && !fell() && own('survivor-swim') || crouched || up; const A = S.anims, back = Math.cos(G.face) * dx + Math.sin(G.face) * dy < -.001 ? -1 : 1;
    if (you.thrust >= 0 && (you.thrust += dt * plain().anims.shove.fps) >= plain().anims.shove.frames) you.thrust = -1; // a shove stands you up
    if (fell()) return { S, anim: 'fall', f: Math.floor(deadFor * A.fall.fps) };
    if (A.swim) { you.step += Math.max(dt * .35, d < 1 ? d / A.swim.stride : 0); return { S, anim: 'swim', f: Math.floor(mod(you.step, 1) * A.swim.frames) }; }
    if (you.thrust >= 0) return { S, anim: 'shove', f: Math.floor(you.thrust) };
    if (crouched) { if (you.moving < .35) { you.step = 0; return { S, anim: 'crouch', f: Math.floor(view.breathPhase * A.crouch.frames) % A.crouch.frames }; } if (d < 1) you.step += d * back / A.sneak.stride; return { S, anim: 'sneak', f: Math.floor(mod(you.step, 1) * A.sneak.frames) }; }
    if (you.moving < .35) { you.step = 0; return { S, anim: 'idle', f: Math.floor(view.breathPhase * A.idle.frames) % A.idle.frames }; }
    const a = G.sprinting ? 'run' : 'walk'; if (d < 1) you.step += d * back / A[a].stride; return { S, anim: a, f: Math.floor(mod(you.step, 1) * A[a].frames) };
  }
  function roll(o) { // a pushed boulder turns with the ground
    const s = state(o), dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy); s.x = o.x; s.y = o.y; if (!d || d > 1) return s.turn; const x = -dy / d, y = dx / d, a = d / (o.def.w * .47), c = Math.cos(a), n = Math.sin(a), k = 1 - c, M = [c + x * x * k, x * y * k, y * n, x * y * k, c + y * y * k, -x * n, -y * n, x * n, c], T0 = s.turn;
    return s.turn = [0, 1, 2].flatMap(i => [0, 1, 2].map(j => M[i * 3] * T0[j] + M[i * 3 + 1] * T0[3 + j] + M[i * 3 + 2] * T0[6 + j]));
  }
  function cartTurn(o) { // along its rails
    const s = state(o), dx = o.x - s.x, dy = o.y - s.y; s.x = o.x; s.y = o.y; if (Math.hypot(dx, dy) > .001 && Math.hypot(dx, dy) < 1) s.way = Math.abs(dy) > Math.abs(dx) ? Math.PI / 2 : 0;
    return s.way ??= railSides(G.map, Math.floor(o.x), Math.floor(o.y), o.def.rides)[0]?.[1] ? Math.PI / 2 : 0;
  }
  function props(dt) { // rebuilds only the group in which something changed
    const step = (q, to) => { const v = q + clamp(to - q, -dt * 1.6, dt * 1.6); return Math.abs(v - to) < .001 ? to : v; }, feet = G.players.filter(P => P.layer === G.layer).map(P => P.p), tile = (x, y) => G.map[y]?.[x];
    for (const d of doors) d.open = step(d.open, data.gates[tile(d.r.x, d.r.y)]?.opens === 'key' ? 0 : 1); for (const g of grates) { const ch = tile(g.r.x, g.r.y), w = G.wires.find(w => w.opens?.some(([x, y]) => x === g.r.x && y === g.r.y)); g.open = step(g.open, w ? (w.devs.some(q => q.use === 'winch') && !w.done ? w.open : ch === ']' ? 1 : 0) : G.gateOpen ? 1 : 0); }
    for (const q of plates) q.down = step(q.down, feet.some(p => Math.hypot(q.x - p.x, q.y - p.y) < .6) || G.objects.some(o => Math.abs(o.x - q.x) < o.def.w / 2 + .2 && Math.abs(o.y - q.y) < o.def.h / 2 + .2) ? 1 : 0);
    let sig = [...doors, ...grates].map(d => d.open).join() + plates.map(q => q.down).join() + G.gateOpen + G.walls.map(w => w.hits + (w.whole ? 9 : 0)) + G.wires.map(w => w.devs.map(q => (q.t > 0 ? q.use === 'plate' ? 1 : q.t.toFixed(1) : 0)) + w.done + w.code) + G.lamps.map(q => q.t > 0 ? q.t.toFixed(1) : 0) + G.traps.map(q => (q.up > 0 ? 2 : q.arm > 0 ? 1 : 0)).join('') + G.bridges.map(b => b.worn + b.tiles.map(q => G.map[q.y][q.x]).join('')) + G.objects.map(o => `${o.x.toFixed(3)},${o.y.toFixed(3)}`).join();
    if (sig !== gearSig) { gearSig = sig; const out = []; for (const q of G.traps) if (data.hazards[q.ch] && (q.up > 0 || q.arm > 0)) W3.trapSpikes(out, q.x, q.y, q.up > 0 ? 1 : .15); for (const d of doors) W3.door(out, d.r, d.axis, smooth(0, 1, d.open)); for (const g of grates) (data.gates[g.ch]?.slab ? W3.slab : W3.grate)(out, g.r, g.axis, smooth(0, 1, g.open)); for (const q of plates) W3.plate(out, q.x, q.y, q.down, G.gateOpen, metal()); for (const w of G.walls) if (w.whole) W3.cracked(out, w.tiles); else if (data.gates[tile(w.tiles[0].x, w.tiles[0].y)]?.topples) (data.gates[tile(w.tiles[0].x, w.tiles[0].y)].wood ? FO.trunk : GM.pillar)(out, w.tiles[0], w.hits / w.of); else if (w.hits > 0) W3.rubble(out, w.tiles, w.hits / w.of); W3.pierced(out, built.windows); for (const q of built.gaps) W3.gap(out, q.x, q.y, sim.tileSolid(tile(q.x - 1, q.y)) && !data.gates[tile(q.x - 1, q.y)]?.tight ? 'y' : 'x'); if (G.layer === 'surf') for (const w of G.wires) if (w.code) (w.signs || []).forEach(([x, y], i) => W3.sign(out, x + .5, y + .5, w.code[i], i)); if (G.layer === 'surf') for (const w of G.wires) for (const q of w.devs) if (q.use !== 'plate' && q.use !== 'receptor') { const s = state(q), on = w.done || q.t > 0 ? 1 : 0; if (on && !w.done) s.handle = (s.handle || 0) + .1; W3.device(out, q.x, q.y, q.use, q.use === 'rune' ? w.done : on, q.use === 'rune' ? q.t : s.handle || 0, metal()); } for (const q of G.lamps) if (q.use === 'strike') GM.knocker(out, q.x, q.y, q.t); else { const s = state(q); if (q.t > (s.was || 0)) s.handle = (s.handle || 0) + .16; s.was = q.t; W3.crankLamp(out, q.x, q.y, q.t > 0, s.handle || 0); } for (const b of G.bridges) W3.planks(out, b, (x, y) => !!data.floors[G.map[y]?.[x]]?.spans); for (const o of G.objects) W3.thing(out, o, o.def.rides ? cartTurn(o) : roll(o)); gear.set(out); }
    const flying = view.gibs.filter(g => g.kind).map(g => g.home), meat = G.remains.filter(q => !flying.includes(q)); const found = G.items.filter(i => !sim.mossHides(i.x, i.y)); sig = found.map(i => `${i.kind}${i.ch}${i.x.toFixed(2)},${i.y.toFixed(2)}`).join() + meat.map(q => `${q.kind}${q.x.toFixed(2)}`).join();
    if (sig !== lootSig) { lootSig = sig; const out = []; for (const i of found) W3.item(out, i.kind === 'item' ? i.def.id : i.kind, i.x, i.y); for (const q of meat) if (!q.sap) W3.item(out, q.kind, q.x, q.y); loot.set(out); }
    rotUp(dt); greensUp(dt); reedsUp(dt); gemsUp(dt); const out = []; for (const P of G.players) if (P.vineN && P.layer === G.layer) PL.grip(out, P.p, { x: P.vineX + .5, y: P.vineY + .5 }, P.vineN, now); for (const q of lashes) { q.t += dt / .6; W3.lashing(out, q.x, q.y, q.reach ? q.reach * Math.sin(Math.min(1, q.t) * Math.PI) : q.t); } while (lashes[0]?.t >= 1) lashes.shift();
    for (const s of G.shots) W3.item(out, s.def.id, s.x, s.y, .35 + .6 * Math.sin(clamp(s.left / 3, 0, 1) * Math.PI / 2), now * 14); for (const b of G.blobs) if (b.dart) W3.needle(out, b.x, b.y, .55, b.ang); else W3.gob(out, b.x, b.y, .55, data.tame, now); for (const P of G.players) if (P.webT > 0 && P.layer === G.layer) W3.wrapped(out, P.p.x, P.p.y, data.tame, now); for (const c of G.creatures) if (c.webT > 0 || c.silk > 0) W3.wrapped(out, c.x, c.y, data.tame, now); for (const f of G.flares) if (!f.flame) W3.item(out, 'flare', f.x, f.y, f.held ? .8 : 0, f.on ? .72 : 0); for (const c of G.creatures) if (c.carry && !c.carry.loose) W3.item(out, c.carry.q.kind === 'item' ? c.carry.q.def.id : c.carry.q.kind, c.x + Math.cos(c.ang) * .5, c.y + Math.sin(c.ang) * .5, .3); for (const g of view.gibs) if (g.kind) W3.item(out, g.kind, g.x, g.y, 1.2 * Math.sin(g.t * Math.PI), g.t * 9); loose.set(out);
  }

  // Rot is built tile by tile and each tile is kept until it, or what it holds on to, changes
  const lashes = []; let crust = new Map(), rotSig = null, rotWait = 0;
  function rotUp(dt) {
    const rot = G.rot; if (!rot?.cells.size) { rotten.count = 0; crust.clear(); rotSig = null; return; } if (rotSig?.rot !== rot) { crust = new Map(); rotSig = { rot, v: -1, busy: true, at: now }; }
    if ((rotWait -= dt) > 0 || rot.v === rotSig.v && !rotSig.busy) return; rotWait = .07; const first = rotSig.v < 0, next = new Map(); let busy = false, n = 0;
    for (const [k, q] of rot.cells) {
      const t = crust.get(k) || { k: first ? 1 : .15 }, grown = Math.min(1, t.k + (t.verts ? (now - rotSig.at) / 1.3 : 0)), reach = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => (sim.rotAt(q.x + a + .5, q.y + b + .5) ? 2 : sim.solid(q.x + a + .5, q.y + b + .5) ? 0 : 1)), sig = reach.join() + grown;
      if (t.sig !== sig) { t.verts = new Float32Array(W3.rotTile(q.x, q.y, reach, W3.smooth(0, 1, grown))); t.sig = sig; } t.k = grown; if (grown < 1) busy = true; next.set(k, t); n += t.verts.length;
    }
    crust = next; Object.assign(rotSig, { v: rot.v, busy, at: now }); const all = new Float32Array(n); let at = 0; for (const t of next.values()) { all.set(t.verts, at); at += t.verts.length; } rotten.set(all);
  }
  // The plants that change: moss, Wallcreepers and Mantrap Doors. Built again when one of them has
  let greenSig = '', greenWait = 0; const lay = new Map(), sidesOf = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !sim.tileSolid(sim.tile(x + a, y + b)));
  function greensUp(dt) {
    if ((greenWait -= dt) > 0) return; greenWait = .05; const traps = G.pods.filter(o => o.plant === 'mantrap'), jets = G.pods.filter(o => o.plant === 'gunksprayer'); let s = G.vines.v + ',' + G.loads + G.layer; for (const o of traps) { const q = state(o); q.k = Math.max(0, Math.min(1, (q.k || 0) + (o.open ? .14 : -.5))); s += q.k.toFixed(2); } for (const o of jets) { const q = state(o); q.k = Math.max(0, Math.min(1, (q.k ?? 1) + (o.open ? (q.was ? .05 / T.sprayer.restSecs : -1) : .1))); q.was = o.open; s += q.k.toFixed(1); }
    if (lay.map !== G.map) { lay.clear(); lay.map = G.map; } for (const [k, c] of G.moss.cells) { const to = sim.mossHides(c.x, c.y) ? 1 : .12, was = lay.get(k) ?? .1, now = was + Math.max(-.2, Math.min(.1, to - was)); lay.set(k, now); s += now.toFixed(2) + (G.moss.glow.has(k) ? 'g' : ''); }
    if (s === greenSig) return; greenSig = s; const out = []; for (const o of traps) PL.mantrap(out, Math.floor(o.x), Math.floor(o.y), !sim.tileSolid(sim.tile(o.x - 1, o.y)) || !sim.tileSolid(sim.tile(o.x + 1, o.y)), state(o).k); for (const o of jets) PL.sprayer(out, Math.floor(o.x), Math.floor(o.y), [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => sim.tileSolid(sim.tile(o.x + a, o.y + b))).slice(0, 1), state(o).k);
    for (const [k, c] of G.moss.cells) PL.mossTile(out, c.x, c.y, lay.get(k), G.moss.glow.has(k)); for (const c of G.vines.cells.values()) PL.creeperTile(out, c.x, c.y, sidesOf(c.x, c.y), Math.max(.5, 1 - c.d * .1)); greens.set(new Float32Array(out));
  }
  const reedC = [.95, .5, 1.05]; function reedsUp(dt) { // the Reedlings, which never stand quite still
    const out = []; for (const o of G.pods) if (o.plant === 'reedling') { const q = state(o); q.k = Math.max(0, Math.min(1, (q.k || 0) + (o.open ? dt * 7 : -dt * 2))); if (Math.hypot(o.x - cam.x, o.y - cam.y) < 13) PL.reedling(out, Math.floor(o.x), Math.floor(o.y), q.k * (view.opts.calm ? .35 : 1), now); }
    if (out.length || reeds.count) reeds.set(new Float32Array(out));
  }
  function gemsUp(dt) { // what turns, shivers, draws in or lies about in the crystal caves
    const out = [], S = G.gems, near = q => Math.hypot(q.x - cam.x, q.y - cam.y) < 13, c = GM.rayHue(T.ray, now); for (const q of S.turners) if (near(q)) GM.turner(out, q, DIRS4[q.dir], c); for (const q of S.chimes) if (near(q)) GM.chimer(out, q, view.opts.calm ? now * .2 : now); for (const q of S.glass) if (near(q)) GM.glass(out, q);
    for (const o of S.thorns) for (const k of o.tiles) if (near(k)) GM.thornTile(out, k.x, k.y, clamp(o.t / T.ray.openSecs, 0, 1), now); if (G.layer === 'surf') for (const w of G.wires) for (const q of w.devs) if (q.use === 'receptor' && near(q)) GM.eye(out, q.x, q.y, w.done || q.t > 0, c);
    FG.growth(out, G, state, cam, now, T, dt); if (out.length || gems.count) gems.set(new Float32Array(out));
  }
  const clearTo = b => { let d = .1; while (d < b.r && !sim.opaque(b.x + Math.cos(b.ang) * d, b.y + Math.sin(b.ang) * d)) d += .15; return d; }; // how far a light gets before rock stops it
  function gleams() { // light without a surface: the lines of the beam crystals, sound running down an echo hall, the face of Mirror Rock
    const h = [], c = GM.rayHue(T.ray, now), M = T.mirrorRock, face = W3.hex(M.tint).map(v => v * M.sheen); for (const r of sim.rays()) if (r.pts.some(([x, y]) => Math.hypot(x - cam.x, y - cam.y) < 16)) { GM.ribbon(h, r.pts, .2, c.map(v => v * .5)); GM.ribbon(h, r.pts, .055, c.map(v => v * 1.6 + .5)); }
    for (const q of view.echoes || []) { const H = G.halls.find(k => k.ends.some(e => e.x === q.x && e.y === q.y)); if (!H) continue; const k = (now - q.at) / T.echo.secs; if (k > 1) continue; const y = H.long, at = (y ? q.sy : q.sx) + ((y ? q.y : q.x) - (y ? q.sy : q.sx)) * k, a = y ? [H.x, at] : [at, H.y], b = y ? [H.x + H.w, at] : [at, H.y + H.h], s = Math.sin(k * Math.PI) + .15; GM.ribbon(h, [a, b], .5, [.5 * s, .4 * s, .9 * s], .05); }
    for (const f of scene.faces) if (Math.hypot(f.x - cam.x, f.y - cam.y) < 13) GM.sheen(h, f, face);
    for (const b of G.creatures.filter(c => c.gaze && Math.hypot(c.x - cam.x, c.y - cam.y) < 15).flatMap(gazes)) FO.gazeCone(h, b, clearTo(b), now); return h;
  }
  const onMoss = c => !c.def.floats && data.floors[sim.tile(c.x, c.y)]?.soft; // it does not give itself away there
  const inMirror = q => scene.faces.length && GM.twin(scene.faces, G.map, data.gates, q, T.mirrorRock.seesTiles);
  function smoke(soft) { // the same smoke whoever made it, in the colour of a Verdantsmoker
    for (const [k, q] of G.smoke.entries()) if (Math.hypot(q.x - cam.x, q.y - cam.y) < 13) for (let i = 0; i < 110; i++) {
      const h = n => hash(i, n, k + q.x * 7), calm = view.opts.calm ? .4 : 1, a = h(1) * TAU + now * calm * (.1 + .25 * h(2)) * (h(3) < .5 ? -1 : 1), d = Math.sqrt(h(4)), r = d * q.r, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; if (sim.solid(x, y)) continue; const g = .35 + .4 * h(5);
      soft.push(x, y, 1.6 * Math.sqrt(1.05 - d * d) * h(6), .6 + .7 * h(7), g * .42, g, g * .3, .72 * Math.min(1, q.t / 1.5), .12, .8);
    }
  }
  function fog(soft) { // mist off cold water, and the mist the Snow-wight brings with her
    const at = view.opts.calm ? now * .4 : now, M = F.wet; WET.mist(G, sim, cam, at, M.mistReach, (x, y, z, size, k) => soft.push(x, y, z, size, ...M.mist, M.mistAlpha * k, .25, 1));
    if (G.fog > .02) for (let i = 0; i < 70; i++) { const a = hash(i, 1) * TAU + at * (.1 + .2 * hash(i, 2)), d = .5 + 3.2 * Math.sqrt(hash(i, 3)), x = G.p.x + Math.cos(a) * d, y = G.p.y + Math.sin(a) * d; if (!sim.solid(x, y)) soft.push(x, y, .2 + hash(i, 4), .8 + .7 * hash(i, 5), ...M.mist, M.mistAlpha * 1.4 * G.fog, .25, 1); }
  }
  function soot(soft, glowing) { // the Nightsmog: black puffs that hide the floor, paler wisps rolling over them, and flecks of soot
    for (const c of G.creatures) if (c.size && Math.hypot(c.x - cam.x, c.y - cam.y) < 11 + c.size) {
      const pale = c.def.chills, n = Math.round(30 + c.size * c.size * 11), s = state(c).seed * 9 | 0, calm = view.opts.calm ? .4 : 1;
      for (let i = 0; i < n; i++) {
        const h = k => hash(i, k, s), wisp = i % 3 === 0, a = h(1) * TAU + now * calm * (.05 + .2 * h(2)) * (h(3) < .5 ? -1 : 1), q = wisp ? .35 + .65 * Math.sqrt(h(4)) : Math.sqrt(h(4)) * .95, r = q * c.size * (1 + .07 * Math.sin(now * .8 * calm + i)), x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r; if (sim.solid(x, y)) continue;
        const top = 1.7 * Math.sqrt(Math.max(.08, 1.05 - q * q)); // a low dome
        if (wisp) { const g = (pale ? .5 : .17) + .13 * h(5); soft.push(x, y, top * (.75 + .3 * h(6)), .7 + .7 * h(7), g * (pale ? .84 : 1), g * .97, g * 1.12, .5, .3, 1); } else soft.push(x, y, top * h(6), .9 + .8 * h(7), ...(pale ? [.16, .2, .24, .5] : [.008, .007, .011, .6]), pale ? .1 : 0, .7);
        if (i % 2) { const z = mod(h(8) + now * .07 * calm, 1), hot = h(9) > .8; glowing.push(x + Math.sin(now + i) * .2, y + Math.cos(now * .8 + i) * .2, .1 + 1.9 * z, hot ? .05 : .04, ...(pale ? [.75, .9, 1] : hot ? [1, .4, .12] : [.5, .48, .54]), (hot ? .95 : .7) * Math.sin(z * Math.PI), 0, .3); }
      }
    }
  }

  // ---- one frame ----
  let clock = 0;
  const metal = () => G.L.biome?.switches || '#b8893d'; // what levers, locks, valves and plates are made of here
  function pace() { // a slow device gets fewer pixels rather than fewer frames
    const t = performance.now(), ms = t - drawnAt; drawnAt = t; if (ms > 2000) return; slow = Math.max(0, slow + (ms > F.slowFrameMs ? 1 : -2)); if (slow > 24 && quality > .5) { quality -= .25; slow = 0; resize(); }
  }
  function draw(v) {
    if (v.now > clock) pace();
    view = v; if (v.opts.detail !== detail) { detail = v.opts.detail; resize(); } if (!G.map) return; const calm = v.opts.calm, dt = clamp(v.now - clock, 0, .05); clock = now = v.now; const p = G.p, under = G.layer === 'under';
    deadFor = G.state === 'dead' ? deadFor + dt : 0; const near = G.creatures.reduce((m, c) => Math.max(m, (c.go || c.lit ? 1 : .45) * clamp(1 - Math.hypot(c.x - p.x, c.y - p.y) / F.threatRange, 0, 1)), 0); threat = near; tension += (threat - tension) * Math.min(1, dt * 3);
    const lead = G.torchOn && G.state === 'play' ? F.lookAhead * sim.dip('reach') : 0, tx = p.x + Math.cos(G.face) * lead, ty = p.y + Math.sin(G.face) * lead; if (!cam.ready || Math.hypot(cam.x - p.x, cam.y - p.y) > 5) { cam.x = tx; cam.y = ty; cam.ready = true; } const e = 1 - Math.exp(-dt * F.cameraEase); cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e;
    zoom += (1 + F.fearZoom * G.fear + (fell() ? .22 * smooth(0, 1.4, deadFor) : 0) - zoom) * Math.min(1, dt * 2.5); if (dt > 0) air(dt); if (flash) flash.t -= dt * 1.6;
    if ((gatherAt -= dt) < 0) { gatherAt = .5; gather(); }
    const cast = G.creatures.map(c => animate(c, dt))
      .filter(Boolean).map(q => shown(q, dt)).filter(q => q.fade !== 0 || q.c.blow !== undefined && inMirror(q.c)).flatMap(q => withGhosts(q, dt)), me = animateYou(dt), dead = fell(), gone = dead && G.fell, drop = gone ? Math.min(.6, deadFor * 2.2) : 0, fallen = dead ? smooth(0, .6, deadFor) : 0; props(dt); // gone: down a mineshaft
    const P2 = partner(), mate = P2 && sim.as(P2.i, () => ({ p: P2.p, face: G.face, down: fell(), blink: G.graceT > 0 && !calm && Math.floor(now * 14) % 2, lit: G.torchOn && G.battery > 0, half: sim.coneHalf(), reach: sim.coneReach(), power: sim.dip('power') * sputter(T, G.battery, now, calm), ...animateYou(dt) })); // your partner, with a torch of their own

    // torch
    const face = G.face + fallen * 1.1, low = sputter(T, G.battery, now, calm), robbed = drained(T, view), sag = robbed ? (calm ? 1 - .5 * robbed : 1 - robbed * (.35 + .6 * Math.random())) : 1, on = G.torchOn && G.battery > 0, half = sim.coneHalf(), reach = sim.coneReach();
    const castRays = (p, face, to, half) => { const far = new Float32Array(RAYS); for (let i = 0; i < RAYS; i++) { const a = face + ((i / (RAYS - 1)) * 2 - 1) * (half + .12), ux = Math.cos(a), uy = Math.sin(a); let d = .2; while (d < to && !sim.opaque(p.x + ux * d, p.y + uy * d)) d += .08; if (d < to && data.gates[sim.tile(p.x + ux * d, p.y + uy * d)]?.reflects) d += T.mirrorRock.seesTiles; else if (d < to) { const c = sim.tile(p.x + ux * d, p.y + uy * d); d += c === '#' ? 0 : sim.tileSolid(c) ? .5 : .8; } far[i] = d; } return far; };
    const power = on ? low * sag * stutter * sim.dip('power') * (dead ? .75 * (calm ? 1 : Math.random() < .12 ? .3 : 1) * (gone ? clamp(1 - deadFor * 1.4, 0, 1) : 1) : 1) : 0, lamp = me.S.lamp || plain().lamp, cf = Math.cos(face), sf = Math.sin(face), lx = p.x + cf * lamp[0] + sf * lamp[1], ly = p.y + sf * lamp[0] - cf * lamp[1], lz = lamp[2] * (1 - fallen * .84);
    const useRays = r => { bind(7, rayTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RAYS, 1, gl.RED, gl.FLOAT, r); };
    if (on) { rays.set(castRays(p, face, reach, half)); useRays(rays); }
    if (mate?.lit && !mate.down) mate.rays = castRays(mate.p, mate.face, mate.reach, mate.half);
    const thrown = sim.allThrown().map(({ beam, P }) => ({ ...beam, power: P === undefined ? .8 : P.i === G.i ? power * F.beamPower : mate ? mate.power * F.beamPower : 0 })).filter(b => b.power > 0).slice(0, 4), Mi = new Float32Array(16), Mk = new Float32Array(12); // light off crystal
    if (thrown.length) { throwData.fill(0); thrown.forEach((b, i) => { Mi.set([b.x, b.y, b.ang, b.half], i * 4); Mk.set([b.side, b.carry, b.power], i * 3); for (let k = 0; k < THROWN; k++) throwData.set([b.near[k], b.far[k]], (i * THROWN + k) * 2); }); bind(11, throwTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, THROWN, 4, gl.RG, gl.FLOAT, throwData); }
    const fl = (k, s) => (calm ? 1 : 1 + Math.sin(now * 13 + k) * s + Math.sin(now * 29 + k * 2) * s * .6);
    const lamps = cast.flatMap(({ c, s, sheet: S }) => (S.flame ? [{ x: c.x, y: c.y, z: S.flame[2], r: 2.3, c: [.16, .42, .7].map(q => q * fl(s.seed, .12)) }] : c.def.aura && S.throat ? [{ x: c.x + Math.cos(s.ang) * S.throat[0], y: c.y + Math.sin(s.ang) * S.throat[0], z: S.throat[2], r: 1.9, c: W3.hex(c.def.aura).map(q => q * .7 * fl(s.seed, .15)) }] : []));
    const eyelights = cast.flatMap(q => (Math.hypot(q.c.x - cam.x, q.c.y - cam.y) < 13 ? stalks(q) : [])).map(b => ({ ...b, rays: castRays(b, b.ang, b.r, b.half) }));
    for (const b of eyelights) for (const [at, r, k] of F.stalkBeam) { const d = Math.min(at, b.rays[RAYS >> 1] - .25); lamps.push({ x: b.x + Math.cos(b.ang) * d, y: b.y + Math.sin(b.ang) * d, z: 1, r, c: [k, k * .76, k * .42] }); }
    for (const c of G.creatures) if (Math.hypot(c.x - cam.x, c.y - cam.y) < 13) { // a Stonesiren's lights on the floor, and the faint glow of whoever the Hivemind has
      for (const b of gazes(c)) lamps.push({ x: b.x + Math.cos(b.ang) * clearTo(b) * .55, y: b.y + Math.sin(b.ang) * clearTo(b) * .55, z: 1, r: 1.8, c: F.gazeLight });
      if ((c.linked || c.def.traits.includes('linksOthers')) && !c.hid) lamps.push({ x: c.x + .3, y: c.y + .3, z: 1, r: 1.5, c: F.hiveLight.map(k => k * (calm ? 1 : 1 + .3 * Math.sin(now * 2.2))) }); } // all in step: one mind
    // other lights, nearest first. The first is the spill round your own torch
    const amb = G.L.biome?.light ?? 1, glow = T.ambientRadius * (1 - G.torchDim * .5);
    const twinOfMe = inMirror(p), pts = [{ x: p.x + cf * .55, y: p.y + sf * .55, z: 1.15 * (1 - fallen * .7), r: glow * 1.45, c: on ? [.95 * power + .06, .72 * power + .08, .46 * power + .1] : [.1, .14, .19] }, ...(twinOfMe ? [{ x: twinOfMe.x - cf * .2, y: twinOfMe.y - sf * .2, z: 1.3, r: glow * 1.5, c: (on ? [1, .8, .62] : [.2, .24, .34]).map(k => k * T.mirrorRock.light * (.5 + twinOfMe.near)) }] : []), { x: p.x + .5, y: p.y + .5, z: 2.1, r: 2.6, c: (on ? [.20, .17, .13] : [.09, .12, .16]).map(q => q * F.overhead * amb) },
      ...(mate ? [{ x: mate.p.x, y: mate.p.y, z: 1.2, r: 2.2, c: mate.lit ? [.5, .4, .28] : [.1, .13, .17] }, ...(mate.rays ? F.partnerBeam.map(([d, r, k]) => { const q = Math.min(d, mate.rays[RAYS >> 1] - .25); return { x: mate.p.x + Math.cos(mate.face) * q, y: mate.p.y + Math.sin(mate.face) * q, z: 1.1, r, c: [k, k * .8, k * .55].map(c => c * mate.power) }; }) : [])] : []), // their beam, as a row of soft lights
      ...(G.hitFlash > 0 ? [{ x: p.x + .3, y: p.y + .3, z: 1.7, r: 3.4, c: [2.6, .9, .7].map(q => q * (calm ? .3 : G.hitFlash * G.hitFlash)) }] : []), // a hit lights up what hit you
      ...thrown.slice(0, 2).map(b => ({ ...b.glint, z: 1, r: 2.4, c: crystalC.map(k => k * 1.5 * b.power) })), // the crystal glows where it is struck
      ...(flash && flash.t > 0 && !calm ? [{ x: flash.x, y: flash.y, z: 1.2, r: 8, c: [3.4, 2.1, .9].map(q => q * flash.t) }] : []), // a pocket of bad air going off
      ...G.flares.map(f => ({ x: f.x, y: f.y, z: f.on ? 1.1 : .5, r: f.r * F.flare.reach, c: F.flare.light.map(q => q * fl(f.x, .08)).map(q => q * Math.min(1, f.t / 2 + .3)) })), ...[...scene.lights.map(L => (L.fire ? { ...L, c: L.c.map(q => q * fl(L.x, .09)) } : L.day ? { ...L, c: L.c.map(q => q * (1 + .06 * Math.sin(now * .9))) } : L)), ...G.caps.filter(q => q.t > 0).map(q => ({ x: q.x, y: q.y, z: .75, r: T.glowcap.range * 1.1, c: capC.map(k => k * 2 * fl(q.x, .04) * Math.min(1, q.t / 2)) })), ...G.moss.light.map(q => ({ x: q.x, y: q.y, z: .6, r: q.r * 1.2, c: [.5, 1.5, 1.05].map(k => k * Math.min(1, q.t)) })), ...G.pods.filter(o => o.plant === 'reedling').map(o => ({ x: o.x, y: o.y, z: .9, r: T.reedling.glow, c: reedC.map(k => k * (o.open ? fl(o.x, .3) : 1)) })), ...G.pods.filter(o => o.plant === 'synaestheacite').map(o => ({ x: o.x, y: o.y, z: .5, r: T.synaestheacite.glow, c: [.7, .45, .95].map(k => k * (o.open ? fl(o.x, .3) : .6)) })), ...FG.lamps(G, T, state), ...sim.rays().flatMap(r => { const c = GM.rayHue(T.ray, now), n = r.pts.length, on = data.gates[r.hit]?.use === 'receptor'; return [{ x: r.from.x, y: r.from.y, z: 1.6, r: 1.8, c: c.map(k => k * 1.1) }, ...r.pts.slice(1).map(([x, y], i) => ({ x, y, z: 1.3, r: i === n - 2 && on ? 3 : 1.9, c: c.map(k => k * (i === n - 2 && on ? 2 : 1)) }))]; }), ...G.lamps.filter(q => q.t > 0 && q.use === 'strike').map(q => ({ x: q.x, y: q.y, z: 1.1, r: T.percussion.range * 1.15, c: [2.3, 1.7, .9].map(k => k * Math.min(1, .2 + q.t / 3)) })), ...G.lamps.filter(q => q.t > 0 && q.use !== 'strike').map(q => ({ x: q.x, y: q.y, z: 1.7, r: T.crank.range * 1.15, c: [2.6, 2, 1.15].map(k => k * fl(q.x, .05) * Math.min(1, .25 + q.t / 3)) })), ...lamps].map(L => [Math.hypot(L.x - cam.x, L.y - cam.y) - L.r, L]).filter(q => q[0] < 9).sort((a, b) => a[0] - b[0]).map(q => q[1])].slice(0, 8);
    const shadows = G.objects.map(o => (o.def.id === 'boulder' ? [o.x, o.y, o.def.w * .3, o.def.h * .3, .1, 1.4] : [o.x, o.y, o.def.w * .47, o.def.h * .47, 0, .85])); // boxes that throw a shadow. A round rock's box fits inside it, or it would shade its own sides
    for (const b of scene.beams) if (Math.hypot(b[0] - p.x, b[1] - p.y) < reach + 1) shadows.push(b); shadows.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y)); shadows.length = Math.min(shadows.length, 12);

    const reachable = cast.filter(q => !q.ghost && q.fade !== 0 && Math.hypot(q.c.x - lx, q.c.y - ly) < reach + 1).sort((a, b) => Math.hypot(a.c.x - lx, a.c.y - ly) - Math.hypot(b.c.x - lx, b.c.y - ly)), casters = reachable.filter(q => q.sheet === reachable[0].sheet).slice(0, 4), C = new Float32Array(16), Cf = new Float32Array(16), Bx = new Float32Array(48), Bz = new Float32Array(24), Pt = new Float32Array(32), Pc = new Float32Array(24);
    casters.forEach((q, i) => { C.set([q.c.x, q.c.y, 0, holds(q)], i * 4); Cf.set(pose(q.sheet, q.anim, q.f, q.s.ang, -Math.atan2(q.c.y - ly, q.c.x - lx)), i * 4); }); shadows.slice(0, 12).forEach((b, i) => { Bx.set(b.slice(0, 4), i * 4); Bz.set(b.slice(4), i * 2); }); pts.forEach((q, i) => { Pt.set([q.x, q.y, q.z, q.r], i * 4); Pc.set(q.c, i * 3); });
    const bulky = cast.filter(q => !q.ghost && q.fade !== 0 && !q.c.def.within).flatMap(q => [{ q, x: q.c.x, y: q.c.y, r: broad(q) }, ...(q.c.segs || []).filter((_, i) => i % 3 === 2).map(g => ({ q, x: g.x, y: g.y, r: broad(q) }))]).sort((a, b) => Math.hypot(a.x - cam.x, a.y - cam.y) - Math.hypot(b.x - cam.x, b.y - cam.y)).slice(0, 8), Bulk = new Float32Array(32); // the eight nearest bodies, and lengths of a long one, stand in the light of lamps and flares
    bulky.forEach((b, i) => Bulk.set([b.x, b.y, b.r, holds(b.q) * (casters.includes(b.q) && b.x === b.q.c.x ? -.8 : .8)], i * 4));
    const s = tilePx() * W / base.W, jolt = v.opts.shake ? v.shake * v.shake * F.shakeTiles : 0, bx = cam.x + Math.sin(now * 71) * jolt, by = cam.y + Math.cos(now * 57) * jolt, sheet0 = casters[0]?.sheet || plain();
    const use = q => { const u = q.u; gl.useProgram(q.p); gl.uniform3f(u.uCam, bx, by, 0); gl.uniform2f(u.uZoom, 2 * s / W, 2 * s / H); gl.uniform2f(u.uElev, SE, CE); u.uTime && gl.uniform1f(u.uTime, now % 1000); if (!u.uFace) return u;
      gl.uniform3f(u.uL, lx, ly, lz); gl.uniform3f(u.uBeamC, ...(under ? [.55, .92, 1] : [1, .82, .58])); gl.uniform2f(u.uP, p.x, p.y); gl.uniform1f(u.uFace, face); gl.uniform1f(u.uHalf, half); gl.uniform1f(u.uReach, reach); gl.uniform1f(u.uBeam, power * F.beamPower); gl.uniform1f(u.uMoon, F.darkness * (under ? 2.6 : amb) + v.opts.brightness * T.brightnessMax * .5);
      gl.uniform1i(u.uNm, thrown.length); gl.uniform4fv(u.uMi, Mi); gl.uniform3fv(u.uMk, Mk); gl.uniform3f(u.uThrowC, .86, .74, 1.12); if (u.uWhich) gl.uniform1i(u.uWhich, -1);
      gl.uniform4fv(u.uPt, Pt); gl.uniform3fv(u.uPc, Pc); gl.uniform1i(u.uNp, pts.length); if (u.uC) { gl.uniform4fv(u.uC, C); gl.uniform4fv(u.uCf, Cf); gl.uniform2f(u.uCs, sheet0.units * (casters[0]?.c.def.size || 1), sheet0.foot); gl.uniform1i(u.uNc, casters.length); gl.uniform1i(u.uSelf, -1); gl.uniform4fv(u.uB, Bx); gl.uniform2fv(u.uBz, Bz); gl.uniform1i(u.uNb, Math.min(12, shadows.length)); } if (u.uBulk) { gl.uniform4fv(u.uBulk, Bulk); gl.uniform1i(u.uNbulk, bulky.length); gl.uniform1i(u.uOwn, -1); } return u; };
    maps.forEach((t, i) => bind(i, t)); bind(6, sheet0.col); tides();

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.ms); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let u = use(surf); gl.uniform1f(u.uRipple, .15 + tension); const wakes = cast.filter(q => !q.ghost && !q.c.def.within && swims(q.c)).slice(0, 8).map(q => { const f = pose(q.sheet, q.anim, q.f, q.s.ang), off = (q.sheet.mid?.[Math.round(f[1] * q.sheet.rows) * q.sheet.cols + Math.round(f[0] * q.sheet.cols)] || 0) * q.sheet.units * q.c.def.size * Q2; return { ...q, at: [q.c.x + off, q.c.y - off] }; }); /* across the screen is (1, -1) on the floor */ gl.uniform1i(u.uNwake, wakes.length); if (wakes.length) gl.uniform4fv(u.uWake, wakes.flatMap(q => [...q.at, Math.max(.45, broad(q)), .55 + .45 * Math.min(1, q.s.moving)])); gl.uniform1f(u.uUnder, under ? 1 : 0); gl.uniform2f(u.uMap, G.map[0].length, G.map.length); gl.uniform1f(u.uDamp, under ? 0 : G.L.biome?.wet || 0); gl.uniform3f(u.uTint, ...(G.L.biome?.tint || [1, 1, 1])); gl.uniform1f(u.uGeode, G.L.biome?.geode || 0); gl.bindVertexArray(cave.m.a);
    for (const q of cave.chunks) { const dx = q.x - bx, dy = q.y - by; if (Math.abs((dx - dy) * Q2 * s) < W / 2 + 4.4 * s && Math.abs((dx + dy) * Q2 * SE * s) < H / 2 + 4.6 * s) gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, q.from * 4); }
    for (const m of [still, rotten, greens, reeds, gems, gear, loot, loose]) if (m.count) { gl.bindVertexArray(m.a); gl.drawArrays(gl.TRIANGLES, 0, m.count); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    goop.step(G.creatures, now); const spun = `${G.webs.length},${G.layer},${G.loads}`; if (spun !== webSig) { webSig = spun; webs.set(G.webs.flatMap(q => [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [q.x + a * 1.33 * T.webSize, q.y + b * 1.33 * T.webSize, .035, hash(q.x * 97 | 0, q.y * 89 | 0), a * 1.4, b * 1.4]))); }
    if (webs.count) { u = use(web); gl.uniform1f(u.uGlue, data.tame ? 1 : 0); gl.bindVertexArray(webs.a); gl.drawArrays(gl.TRIANGLES, 0, webs.count); }
    const st = []; for (const b of [...goop.list.map(q => ({ ...q, ink: [.32, .3, .1, .8 * q.a] })), ...G.blood, ...drops, ...G.remains.map(q => ({ ...q, r: .22 * Math.max(.3, q.left / T.devourSecs) }))]) { const r = b.r * 1.9, z = .05; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) st.push(b.x + a * r, b.y + c * r, z, hash(b.x * 97 | 0, b.y * 89 | 0), a, c, ...(b.ink || BLOOD)); }
    if (st.length) { use(gore); stains.set(st); gl.bindVertexArray(stains.a); gl.drawArrays(gl.TRIANGLES, 0, stains.count); }
    // people and monsters, far to near
    const body = q => { if (q.ghost && over(q.c)) return []; // no false copy stands on water
      const on = perch(q.c);
      // most are one sprite; the serpent is a head, lumps and a tail
      const lean = Math.atan2(q.c.y - p.y, q.c.x - p.x), one = { x: on?.x ?? q.c.x, y: on?.y ?? q.c.y, sink: on?.sink, clip: on?.clip, z: (on?.z || 0) - sunk(q.c) + F.bound * Math.sin((q.c.charge?.phase || q.c.phase || 0) * Math.PI) + (swims(q.c) ? .018 * Math.sin(now * 2.1 + q.s.seed) : 0), k: q.c.def.size * (q.rise ?? 1) * (1 - F.perch.coil * (q.c.coil || 0)), faint: q.c.within, sheet: q.sheet, f: pose(q.sheet, q.anim, q.f, q.s.ang), aim: a => pose(q.sheet, q.anim, q.f, a), ang: q.s.ang, gloss: .5, self: casters.indexOf(q), own: bulky.findIndex(b => b.q === q), lean: [Math.cos(lean) * q.s.lean, Math.sin(lean) * q.s.lean], fade: q.fade, shimmer: q.sheet.name === art.shimmers ? (q.ghost ? 1 : 1 - q.s.solid) : 0, look: q.sheet.wears && copied(), blank: true, gem: art.sprites[q.sheet.name]?.gem }; if (!q.c.segs) return [one];
      let from = q.c; return [one, ...q.c.segs.map((g, i) => { const a = Math.hypot(from.x - g.x, from.y - g.y) < .02 ? q.s.ang : Math.atan2(from.y - g.y, from.x - g.x); from = g; return { ...one, x: g.x, y: g.y, k: one.k * (1.04 - .4 * (i / (q.c.segs.length - 1)) ** 2), f: pose(q.sheet, i === q.c.segs.length - 1 ? 'end' : 'body', 0, a), aim: b => pose(q.sheet, i === q.c.segs.length - 1 ? 'end' : 'body', 0, b), ang: a }; })];
    };
    const who = [...cast.flatMap(body), { x: p.x + drop * cf, y: p.y + drop * sf, z: gone ? -4.5 * deadFor * deadFor : 0, fade: gone ? clamp(1.6 - deadFor * 1.6, 0, 1) : 1, sheet: me.S, f: pose(me.S, me.anim, me.f, G.face + (G.squeeze > 0 ? Math.PI / 2 : 0)), aim: a => pose(me.S, me.anim, me.f, a), ang: G.face, look: lookOf(G.i), you: true, stone: G.stone, blink: G.graceT > 0 && !calm && !dead && Math.floor(now * 14) % 2 }, ...(mate ? [{ x: mate.p.x, y: mate.p.y, sheet: mate.S, f: pose(mate.S, mate.anim, mate.f, mate.face), aim: a => pose(mate.S, mate.anim, mate.f, a), ang: mate.face, look: lookOf(P2.i), mate: true, stone: P2.stone, gloss: .2, blink: mate.blink }] : [])].flatMap(q => { const t = inMirror(q), M = T.mirrorRock; return t ? [q, { ...q, x: t.x, y: t.y, f: q.aim(t.turn(q.ang)), lean: null, clip: null, self: -1, own: -1, twin: true, shimmer: M.wobble * (view.opts.calm ? .4 : 1), fade: (q.fade === 0 ? 1 : q.fade ?? 1) * M.alpha * (.4 + .6 * t.near) }] : [q]; }).sort((a, b) => a.x + a.y - b.x - b.y);
    u = use(spr); gl.depthMask(true); gl.bindVertexArray(quad.a); for (const q of who) { bind(8, q.sheet.col); bind(9, q.sheet.nor); gl.uniform3f(u.uFoot, q.x, q.y, q.z || 0); gl.uniform2f(u.uSize, q.sheet.units * (q.k || 1), q.sheet.foot + (q.sink || 0) / (q.sheet.units * (q.k || 1))); gl.uniform2f(u.uLean, ...(q.lean || [0, 0])); gl.uniform4fv(u.uFrame, q.f); gl.uniform2f(u.uKind, q.you && !q.twin ? 1 : 0, q.gloss || 0); gl.uniform4f(u.uTint, .5, 0, 0, q.blink ? 2 : q.you || q.mate ? 1 : 0); gl.uniform1f(u.uGlow, power); gl.uniform1f(u.uPower, F.monsterLight * (art.gain[q.sheet.name] || 1) * (q.faint ? .35 : q.twin ? 3 : 1)); gl.uniform1f(u.uFade, q.fade ?? 1); gl.uniform1f(u.uDusk, art.dusk[q.sheet.name] || 0); gl.uniform1f(u.uShim, q.shimmer || 0); gl.uniform4f(u.uGem, ...(q.gem ? W3.hex(q.gem).map(v => v ** 2.4) : q.stone > 0 ? F.stoneGrey : [0, 0, 0]), q.gem ? .92 : Math.min(.7, (q.stone || 0) * 1.2)); gl.uniform1i(u.uSelf, q.self ?? -1); gl.uniform1i(u.uOwn, q.own ?? -1); gl.uniform3f(u.uWin, 0, 0, 1); gl.uniform1f(u.uLift, 0); gl.uniform4f(u.uClip, ...(q.clip || [0, 0, 0, 0])); tint(u, q.look && skinOf(data, q.look, q.blank), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (q.look) dressed(u, q); } gl.depthMask(false);
    const bright = gleams(); if (scene.shafts.length || bright.length) { const h = bright; for (const q of scene.shafts) if (Math.hypot(q.x - cam.x, q.y - cam.y) < 14) { const C = q.c.map(k => k * (q.day ? F.shaft : F.shaft * .6)), at = (a, b) => { const r = q.r * (1 - .3 * b) * a; return [q.x + Q2 * r, q.y - Q2 * r, .02 + q.top * b, a, b, ...C]; }; h.push(...at(-1, 0), ...at(1, 0), ...at(1, 1), ...at(-1, 0), ...at(1, 1), ...at(-1, 1)); } if (h.length) { use(shaft); gl.blendFunc(gl.ONE, gl.ONE); sky.set(h); gl.bindVertexArray(sky.a); gl.drawArrays(gl.TRIANGLES, 0, sky.count); } }
    // haze in the beam, then everything drifting in the air
    const beamHaze = (p, face, rays, reach, half, lx, ly, lz, set) => { const h = [], pt = (i, k) => { const a = face + ((i / 48) * 2 - 1) * (half + .02), d = Math.min(rays[Math.round(i / 48 * (RAYS - 1))] + .1, reach) * k; return [p.x + Math.cos(a) * d + (lx - p.x) * (1 - k) * .6, p.y + Math.sin(a) * d + (ly - p.y) * (1 - k) * .6, lz * (1 - .45 * k), d / reach]; };
      for (let i = 0; i < 48; i++) for (let j = 0; j < 5; j++) { const a = pt(i, j / 5), b = pt(i + 1, j / 5), c = pt(i + 1, (j + 1) / 5), d = pt(i, (j + 1) / 5); h.push(...a, ...b, ...c, ...a, ...c, ...d); } u = use(fan); gl.uniform1f(u.uHaze, F.haze); set?.(u); gl.blendFunc(gl.ONE, gl.ONE); haze.set(h); gl.bindVertexArray(haze.a); gl.drawArrays(gl.TRIANGLES, 0, haze.count); };
    if (on) beamHaze(p, face, rays, reach, half, lx, ly, lz);
    thrown.forEach((b, i) => { const h = [], n = 40, pt = (k, t) => { const m = Math.round(k / n * (THROWN - 1)), a = rayOf(b, m), d = b.near[m] + (b.far[m] - b.near[m]) * t; return [b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 1 - .5 * t, t]; };
      for (let k = 0; k < n; k++) { const m = [k, k + 1].map(q => Math.round(q / n * (THROWN - 1))); if (m.some(q => !b.far[q]) || Math.abs(b.near[m[0]] - b.near[m[1]]) > 1) continue; for (let j = 0; j < 5; j++) { const A = pt(k, j / 5), B = pt(k + 1, j / 5), C2 = pt(k + 1, (j + 1) / 5), D = pt(k, (j + 1) / 5); h.push(...A, ...B, ...C2, ...A, ...C2, ...D); } }
      if (!h.length) return; u = use(fan); gl.uniform1f(u.uHaze, F.haze * F.partnerHaze); gl.uniform1i(u.uWhich, i); gl.blendFunc(gl.ONE, gl.ONE); haze.set(h); gl.bindVertexArray(haze.a); gl.drawArrays(gl.TRIANGLES, 0, haze.count); });
    if (mate?.rays) { const q = mate.p, c = Math.cos(mate.face), n = Math.sin(mate.face), L = mate.S.lamp || plain().lamp, x = q.x + c * L[0] + n * L[1], y = q.y + n * L[0] - c * L[1]; useRays(mate.rays); beamHaze(q, mate.face, mate.rays, mate.reach, mate.half, x, y, L[2], u => { gl.uniform3f(u.uL, x, y, L[2]); gl.uniform2f(u.uP, q.x, q.y); gl.uniform1f(u.uFace, mate.face); gl.uniform1f(u.uHalf, mate.half); gl.uniform1f(u.uReach, mate.reach); gl.uniform1f(u.uBeam, F.beamPower * mate.power); gl.uniform1f(u.uHaze, F.haze * F.partnerHaze); gl.uniform1i(u.uNc, 0); }); useRays(rays); }
    for (const b of eyelights) { useRays(b.rays); beamHaze(b, b.ang, b.rays, b.r, b.half, b.tx, b.ty, b.z, u => { gl.uniform3f(u.uL, b.tx, b.ty, b.z); gl.uniform2f(u.uP, b.x, b.y); gl.uniform1f(u.uFace, b.ang); gl.uniform1f(u.uHalf, b.half); gl.uniform1f(u.uReach, b.r); gl.uniform1f(u.uBeam, F.beamPower); gl.uniform1f(u.uHaze, F.haze * F.stalkHaze); gl.uniform1i(u.uNc, 0); }); } if (eyelights.length) useRays(rays);
    const soft = [], glowing = eyelights.flatMap(b => { /* a little nearer to you than the bulb, so that it shines from behind too */ const at = [b.tx + .3, b.ty + .3, b.z + .6 * Q2 * SE / CE]; return [...at, .3, 1, .9, .66, 1, 0, 1, ...at, 1, 1, .74, .38, .6, 0, 1]; }); for (const q of parts) { const k = q.t / q.life; (q.add ? glowing : soft).push(q.x, q.y, Math.max(.02, q.z), Math.max(.01, q.size + q.grow * q.t), ...q.c, q.a * (1 - k) * smooth(0, .12, k + .02), q.need, q.soft); }
    for (let i = 0; i < F.motes; i++) { const x = p.x + mod(hash(i, 1) * 12 + now * (.05 + .1 * hash(i, 2)) - p.x, 12) - 6, y = p.y + mod(hash(i, 3) * 12 + Math.sin(now * .3 + i) * .2 - p.y, 12) - 6, z = .25 + 1.1 * mod(hash(i, 4) + now * .02, 1); glowing.push(x, y, z, .018 + .03 * hash(i, 5), ...(under ? [.6, .9, 1] : [1, .85, .6]), .5, 1, .6); }
    soot(soft, glowing); smoke(soft); fog(soft); FG.haze(soft, glowing, G, view, sim, cam, now, state); u = use(dots); gl.uniform1f(u.uPx, s); gl.bindVertexArray(motes.a); for (const [list, a, b] of [[soft, gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA], [glowing, gl.SRC_ALPHA, gl.ONE]]) if (list.length) { gl.blendFunc(a, b); motes.set(list); gl.drawArrays(gl.POINTS, 0, motes.count); }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo.out); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(post.p); bind(10, res.t); const br = Math.sin(v.breathPhase * TAU), hurt = (G.hp < T.healthMax ? T.damageBorderBase + T.damageBorderPulse * (calm ? .4 : v.beatPulse) : 0) + (calm ? 0 : G.hitFlash * T.damageFlashAlpha);
    for (const [n, x] of Object.entries({ uTime: calm ? 0 : now % 100, uFear: G.fear, uBreath: calm ? 0 : br, uHurt: hurt, uGrain: calm ? .02 : F.grain, uAspect: W / H, uDead: smooth(.3, 1.3, deadFor), uUnder: under ? 1 : 0 })) gl.uniform1f(post.u[n], x); gl.bindVertexArray(quad.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    overlay(cast);
  }
  const tones = new Map(), tint = (u, pair, how) => { if (!pair?.[0]) return gl.uniform4f(u.uTone, 1, 1, 1, 0); const k = pair.join(); if (!tones.has(k)) tones.set(k, toneOf(...pair).map(v => v ** 2.2 * F.lookLight)); gl.uniform4f(u.uTone, ...tones.get(k), how); };
  function dressed(u, q) { // face, beard, hair and hat, each over the last
    const S = q.sheet, n = (S.wears || S.name).replace(/-f$/, ''), H = art.heads?.[n]; if (!H) return; const i = Math.round(q.f[1] * S.rows) * S.cols + Math.round(q.f[0] * S.cols), w = 1 / H.cols, h = 1 / H.rows; gl.uniform4f(u.uFrame, i % H.cols * w, Math.floor(i / H.cols) * h, w, h); gl.uniform3f(u.uWin, H.at[i * 2] / S.px, 1 - (H.at[i * 2 + 1] + H.px) / S.px, H.px / S.px); gl.uniform1f(u.uGlow, 0);
    layersOf(data, q.look, q.blank).forEach(([part, ...pair], k) => { const s = sheets[headFor(part, n)]; if (!s) return; bind(8, s.col); bind(9, s.nor); gl.uniform1f(u.uLift, k + 1); tint(u, pair, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); });
  }
  const runeTag = (i, rune) => data.t('tags.rune', { n: i + 1, rune: data.text.runes[rune] });
  const calm = () => view.opts.calm;
  function overlay(cast) { // labels, noise rings and eyes, on the 2D canvas
    const p = G.p, s = tilePx(), unit = base.hudUnit(view), dpr = devicePixelRatio || 1; ctx.clearRect(0, 0, base.W, base.H); ctx.textAlign = 'center';
    const tag = (x, y, text) => { if (Math.hypot(x - p.x, y - p.y) > 2.4) return; const [X, Y] = toScreen(x, y, .55); ctx.font = `${11 * unit}px ${hudFont(view)}`; ctx.lineJoin = 'round'; ctx.lineWidth = 3 * unit; ctx.strokeStyle = '#05070cd0'; ctx.strokeText(text, X, Y); ctx.fillStyle = '#f5e9c0'; ctx.fillText(text, X, Y); }, ring = (x, y, r, col, w) => { const [X, Y] = toScreen(x, y); ctx.strokeStyle = col; ctx.lineWidth = w * dpr; ctx.beginPath(); ctx.ellipse(X, Y, r * s, r * s * SE, 0, 0, TAU); ctx.stroke(); };
    for (const it of G.items) if (it !== G.near && !sim.mossHides(it.x, it.y)) tag(it.x, it.y, it.kind !== 'item' ? data.t('tags.' + it.kind) : it.def.name[0].toUpperCase() + it.def.name.slice(1));
    for (const w of G.walls) if (w.hits > 0) tag(w.tiles.reduce((n, q) => n + q.x + .5, 0) / w.tiles.length, w.tiles.reduce((n, q) => n + q.y + .5, 0) / w.tiles.length, w.whole ? crackKind.name : data.gates[sim.tile(w.tiles[0].x, w.tiles[0].y)]?.name || wallKind.name); for (const q of G.caps) if (!q.t) tag(q.x, q.y, capKind.name); for (const q of G.pods) if (!q.open) tag(q.x, q.y, q.plant === 'mantrap' ? trapKind.name : data.floors[G.map[Math.floor(q.y)][Math.floor(q.x)]]?.name || (q.plant === 'sondebloom' ? bloomKind.name : '')); for (const q of G.lamps) tag(q.x, q.y, data.gates[sim.tile(q.x, q.y)]?.name || lampKind.name); for (const q of [...G.gems.turners, ...G.gems.chimes]) tag(q.x, q.y, data.gates[sim.tile(q.x, q.y)]?.name || ''); for (const o of G.gems.thorns) tag(o.tiles[0].x + .5, o.tiles[0].y + .5, thornKind.name); { const q = G.gems.glass.length && nearestOf(G.gems.glass); if (q) tag(q.x, q.y, shedKind.name); } for (const b of G.bridges) { const q = b.tiles.reduce((a, c) => (Math.hypot(c.x + .5 - p.x, c.y + .5 - p.y) < Math.hypot(a.x + .5 - p.x, a.y + .5 - p.y) ? c : a)); if (data.floors[G.map[q.y][q.x]]?.spans) tag(q.x + .5, q.y + .5, spanKind.name); } if (G.layer === 'surf') for (const w of G.wires) for (const q of w.devs) if (q.use !== 'plate') tag(q.x, q.y, q.use === 'rune' ? runeTag(w.devs.filter(o => o.use === 'rune').indexOf(q), q.t) : data.gates[sim.tile(q.x, q.y)]?.name || ''); if (G.layer === 'surf') for (const w of G.wires) if (w.code) (w.signs || []).forEach(([x, y], i) => tag(x + .5, y + .5, runeTag(i, w.code[i]))); for (const q of G.crystals) if (q === nearestOf(G.crystals)) tag(q.x, q.y, data.gates[sim.tile(q.x, q.y)]?.name || glassKind.name); for (const h of G.halls) for (const e of h.ends) tag(e.x, e.y, hallKind.name); for (const o of G.objects) if (o.def.rides || o.def.pole || o.def.rolls) tag(o.x, o.y, o.def.name); { const q = scene.fumes.reduce((b, k) => (Math.hypot(k[0] - G.p.x, k[1] - G.p.y) < Math.hypot((b?.[0] ?? 1e6) - G.p.x, (b?.[1] ?? 0) - G.p.y) ? k : b), null); if (q) tag(q[0], q[1], foulKind.name); }
    for (const L of scene.lights) { if (L.up) tag(L.x, L.y, data.t('tags.wayUp')); else if (L.air) tag(L.x, L.y, data.t('tags.air')); else if (L.fire) tag(L.x, L.y, data.t('tags.wallTorch')); else if (L.gem) tag(L.x, L.y, data.t('tags.wallGem'));
      else if (L.day && G.state === 'play' && Math.hypot(L.x - p.x, L.y - p.y) < F.exitTagTiles && sim.hasLOS(p.x, p.y, L.x, L.y)) { const [X, Y] = toScreen(L.x, L.y, 2.1), says = L.to ? data.t('tags.fork', { name: L.to.name, beyond: L.to.beyond }) : wayOut(G.L, L.x, L.y)?.way?.tag || G.L.exit?.tag || data.props.exit.tag, k = calm() ? 0 : Math.sin(now * 3) * 4 * unit, w = 9 * unit; ctx.font = `bold ${14 * unit}px ${hudFont(view)}`; ctx.lineWidth = 4 * unit; ctx.strokeStyle = '#05070ccc'; ctx.strokeText(says, X, Y); ctx.fillStyle = '#eaf6ff'; ctx.fillText(says, X, Y); ctx.beginPath(); ctx.moveTo(X - w, Y + 10 * unit + k); ctx.lineTo(X + w, Y + 10 * unit + k); ctx.lineTo(X, Y + 21 * unit + k); ctx.closePath(); ctx.fill(); } }
    const mateTag = (x, y) => { const [X, Y] = toScreen(x, y, 2); ctx.font = `${11 * unit}px ${hudFont(view)}`; ctx.lineWidth = 3 * unit; ctx.strokeStyle = '#05070cd0'; const name = view.partnerName || data.t('tags.partner'); ctx.strokeText(name, X, Y); ctx.fillStyle = T.minimap.partner; ctx.fillText(name, X, Y); };
    { const q = partner(); if (q && !(G.state === 'dead') && sim.hasLOS(p.x, p.y, q.p.x, q.p.y)) mateTag(q.p.x, q.p.y); }
    if (G.grab) { const o = G.grab, a = o.def.w / 2, b = o.def.h / 2; ctx.strokeStyle = '#f5c542aa'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ctx.lineTo(...toScreen(o.x + a * i, o.y + b * j)); ctx.closePath(); ctx.stroke(); }
    for (const q of G.trail) ring(q.x, q.y, .16 * (1.6 - q.t / T.trailSecs * .6), `rgba(170,205,255,${.4 * Math.min(1, q.t / T.trailSecs)})`, 1.5);
    for (const q of G.rings) { const k = q.t / T.ringSecs; ring(q.x, q.y, q.r * Math.sqrt(k), `rgba(${q.call ? '255,70,60' : q.echo ? '200,160,255' : '190,215,255'},${ringAlpha(T, q)})`, (q.call ? 2 : 1) + clamp(q.loud, 0, 1)); }
    for (const c of G.creatures) if (c.rear > 0) { const k = c.def.traits.includes('clawsBlindly') ? c.def.clawReach * .5 : 0; ring(c.x + Math.cos(c.ang) * k, c.y + Math.sin(c.ang) * k, k * 1.25 || .75 - .4 * c.rear, `rgba(255,90,70,${.35 + .6 * c.rear})`, 2.5); } // where the blow will land
    for (const b of G.blobs) if (b.dart && sim.hasLOS(p.x, p.y, b.x, b.y)) { const [X, Y] = toScreen(b.x, b.y, .55), [U, V] = toScreen(b.x - Math.cos(b.ang) * .7, b.y - Math.sin(b.ang) * .7, .55), g = ctx.createLinearGradient(X, Y, U, V); g.addColorStop(0, '#ffe9b4e0'); g.addColorStop(1, '#ffe9b400'); ctx.strokeStyle = g; ctx.lineWidth = 2.5 * dpr; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(U, V); ctx.stroke(); } // needles in the air
    for (const c of G.creatures) if (c.wind > 0) ring(c.x, c.y, .75 - .5 * c.wind, `rgba(255,90,70,${.35 + .6 * c.wind})`, 2.5); // it is about to drop: move
    for (const { c, s: w, sheet, fade } of cast) {
      const d = Math.hypot(c.x - p.x, c.y - p.y); if (c.woke > 0 && d < T.eyeRange * 1.6) { const [X, Y] = toScreen(c.x, c.y, 1.9); ctx.font = `bold ${s * .4}px ${hudFont(view)}`; ctx.fillStyle = `rgba(255,80,60,${Math.min(1, c.woke)})`; ctx.fillText('!', X, Y); }
      if (c.def.disguiseTiles && G.players.length > 1 && d > c.def.disguiseTiles && !(G.state === 'dead') && sim.hasLOS(p.x, p.y, c.x, c.y)) mateTag(c.x, c.y); // it wears your partner's name, until you are close
      const foggy = sim.mistOver(c); if (fade < .3 || (c.lit && !(foggy > .4 && d > 2)) || d > T.eyeRange * (onMoss(c) ? T.soft.eyes : 1) || (now * .37 + c.def.speed * 7 + w.seed) % 1 > .96) continue; // eyes in the dark, and they blink
      if (!sheet.eyes) continue; const [fx, side, z] = sheet.eyes, co = Math.cos(w.ang), si = Math.sin(w.ang); const on = perch(c), ex = on?.x ?? c.x, ey = on?.y ?? c.y, ez = (on ? on.z - on.sink : 0) - sunk(c); for (const q of [-1, 1]) { const [X, Y] = toScreen(ex + co * fx - si * side * q * 1.3, ey + si * fx + co * side * q * 1.3, z + ez), r = s * .075, g = ctx.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, '#fff'); g.addColorStop(.25, c.def.color); g.addColorStop(1, c.def.color + '00'); ctx.globalAlpha = .95 * (1 - d / T.eyeRange) * (fade ?? 1); ctx.fillStyle = g; ctx.fillRect(X - r, Y - r, r * 2, r * 2); } ctx.globalAlpha = 1;
    }
    for (const c of G.creatures) if (!c.def.cloud && !c.hid && !sheetOf(c.def) && Math.hypot(c.x - p.x, c.y - p.y) < 7 && (c.lit || Math.hypot(c.x - p.x, c.y - p.y) < T.eyeRange)) { // its picture is still loading: its outline with eyes, never eyes alone (#107)
      const [X, Y] = toScreen(c.x, c.y, 0), h = s * 1.9 * (c.def.size || 1), n = art.silhouettes.order.indexOf(spriteOf(c.def)), px = art.silhouettes.px; if (shades && n >= 0) ctx.drawImage(shades, n * px, 0, px, px, X - h / 2, Y - h * .92, h, h);
      ctx.fillStyle = c.def.color; for (const q of [-1, 1]) { ctx.beginPath(); ctx.arc(X + q * s * .1, Y - h * .62, s * .04, 0, TAU); ctx.fill(); }
    }
    base.hud(view, ...toScreen(p.x, p.y), s * 2.3);
  }
  function portrait(c2, def, size) { // library picture: a face from the strip of portraits, over its second half's glow if it is a mix
    const n = art.portraits.order.indexOf(spriteOf(def)), px = faces.height; if (def.aura) { const g = c2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * .6); g.addColorStop(0, def.aura + 'cc'); g.addColorStop(1, def.aura + '00'); c2.fillStyle = g; c2.fillRect(0, 0, size, size); }
    c2.drawImage(faces, n * px, 0, px, px, 0, 0, size, size);
  }
  let shades = null; { const i = new Image(); i.onload = () => { shades = document.createElement('canvas'); shades.width = i.width; shades.height = i.height; const c = shades.getContext('2d'); c.drawImage(i, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#3a332c'; c.fillRect(0, 0, i.width, i.height); }; i.src = art.folder + art.silhouettes.file; } // the outlines, lighter than the dark, for a monster whose picture is late
  let fetched = new Map(); // the files of every monster in this level, so one far off is quick to show later
  function ready() { // is everything near you drawn, and everything else in the level here?
    gather(); for (const c of [...new Set(Object.values(G.layers).flatMap(l => l?.creatures || []))]) { const s = art.sprites[spriteOf(c.def)]; for (const file of [s?.file, s?.normals]) if (file && !fetched.has(file)) { fetched.set(file, false); fetch(art.folder + file).then(r => r.blob()).catch(() => {}).then(() => fetched.set(file, true)); } }
    return [...needed].every(n => !known(n)?.file || sheets[n]) && [...fetched.values()].every(Boolean);
  }
  const album = new Image(); album.src = art.folder + art.library.file;
  function picture(c2, key, size) { // library picture of a floor, item or thing, photographed in the game (scripts/art/make-pictures.mjs)
    const { order, px, cols } = art.library, n = order.indexOf(key), put = () => c2.drawImage(album, n % cols * px, Math.floor(n / cols) * px, px, px, 0, 0, size, size); if (n < 0) return; if (album.naturalWidth) put(); else album.addEventListener('load', put, { once: true });
  }
  return { ...base, iso: true, ready, sheets: () => Object.keys(sheets), portrait, picture, squash: SE, resize, buildTexture, wear, draw, event, turn, ground, aimAt, get deathSecs() { return F.deathSecs; }, get W() { return base.W; }, get H() { return base.H; }, get scale() { return tilePx(); } };
}
