// The cavern behind the title screen: a torchlit cave you go further down with every menu you open. It knows nothing about
// the game or the menus; menu.js tells it how deep you are. Numbers to tune are in tunables.json `title`.
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function noise(x, y, z) { // smooth, 0 to 1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k), at = (a, b, c) => hash(i + a, j + b, k + c);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
const ridge = (x, y, z) => 1 - Math.abs(noise(x, y, z) * 2 - 1); // sharp crests, for broken rock

// ---- the cave: a tube round a winding, sinking path. d is how far in you are ----
const path = d => [Math.sin(d * .16) * 1.5 * clamp((d - 8) / 9), -d * .16 + Math.sin(d * .3) * .25, -d];
const width = d => mix(4.9, 2.7, ease(clamp((d - 2.5) / 4))) - .95 * ease(clamp((d - 11) / 6)) + .35 * Math.sin(d * .55); // a cavern, then the tunnel out of it
function wall(d, a) { // the point on the rock at angle a, seen from the path (a = 0 is right, a quarter turn is up)
  const [cx, cy, cz] = path(d), w = width(d), x = Math.cos(a), y = Math.sin(a), nx = x * 1.4 + cx * .3, ny = y * 1.4, nz = d * .55;
  let r = w * (1 + (noise(nx * 1.2, ny * 1.2, nz) - .5) * .5) - w * .17 * ridge(nx * 2.3 + 9, ny * 2.3, nz * 2.1) - .09 * ridge(nx * 6, ny * 6, nz * 5);
  let px = x * r * 1.12, py = y * r * .92; const floor = -1.15 + (noise(px * 1.6 + cx, 3, d * 1.6) - .5) * .28 + (noise(px * 5, 8, d * 5) - .5) * .09; if (py < floor) py = floor + (py - floor) * .06;
  return [cx + px, cy + py, cz];
}

const HEAD = `#version 300 es
precision highp float; precision highp int; uniform mat4 uView; uniform float uT;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
`, ROCK_V = HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; out vec3 vP; out vec4 vN; void main() { vP = aP; vN = aN; gl_Position = uView * vec4(aP, 1.); }`,
  ROCK_F = HEAD + `in vec3 vP; in vec4 vN; out vec4 o; uniform sampler2D tCol, tNor; uniform vec3 uEye, uL[8], uC[8]; uniform float uDark;
void main() {
  vec3 N = normalize(vN.xyz), w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z; vec2 a = vP.zy / 2.3, b = vP.xz / 2.3, c = vP.xy / 2.3;
  vec3 col = texture(tCol, a).rgb * w.x + texture(tCol, b).rgb * w.y + texture(tCol, c).rgb * w.z, x = texture(tNor, a).xyz * 2. - 1., y = texture(tNor, b).xyz * 2. - 1., z = texture(tNor, c).xyz * 2. - 1.;
  N = normalize(N + 1.1 * (vec3(0., x.y, x.x) * w.x + vec3(y.x, 0., y.y) * w.y + vec3(z.x, z.y, 0.) * w.z)); col = col * col * vec3(1.05, .97, .88);
  vec3 V = normalize(uEye - vP), sum = vec3(.05, .058, .075) * uDark; float wet = smoothstep(.55, .8, vn(vP.xz * 1.3 + vP.y)) * .8;
  for (int i = 0; i < 8; i++) { vec3 q = uL[i] - vP; float d2 = dot(q, q); vec3 l = q / sqrt(d2); float n = max(0., dot(N, l)); sum += uC[i] * (n * .9 + .1 + wet * 1.4 * pow(max(0., dot(N, normalize(l + V))), 40.)) / (.6 + d2 * .62); }
  float far = length(uEye - vP); vec3 k = col * sum * vN.w * 3.2 * exp(-far * .07); k = k * (2.51 * k + .03) / (k * (2.43 * k + .59) + .14); o = vec4(pow(clamp(k, 0., 1.), vec3(1. / 2.2)), 1.);
}`,
  FIRE_V = HEAD + `layout(location=0) in vec2 aQ; uniform vec3 uAt, uRight; uniform vec2 uSize; out vec2 vQ; void main() { vQ = aQ; gl_Position = uView * vec4(uAt + uRight * aQ.x * uSize.x + vec3(0., aQ.y * uSize.y, 0.), 1.); }`,
  FIRE_F = HEAD + `in vec2 vQ; out vec4 o; uniform float uKind, uSeed, uPower; void main() { // 0: the glow in the air round a flame, 1: the flame
  if (uKind < .5) { float r = length(vQ); o = vec4(vec3(1., .5, .17) * pow(max(0., 1. - r), 2.6) * uPower, 1.); return; }
  float y = vQ.y * .5 + .5, sway = (vn(vec2(y * 2.2 - uT * 2.4, uSeed)) - .5) * y * 1.1, x = vQ.x + sway, body = 1.5 * pow(y + .02, .6) * pow(1. - y, .95), n = vn(vec2(x * 3.2 + uSeed, y * 3. - uT * 3.6)), f = smoothstep(0., .3, body * (.6 + .75 * n) - abs(x) * .95); f *= smoothstep(1., .55, y + (n - .5) * .5);
  o = vec4((mix(vec3(1., .22, .03), vec3(1., .78, .34), smoothstep(.2, .95, f)) + vec3(.5, .45, .3) * smoothstep(.75, 1., f)) * f * uPower, 1.); }`,
  DUST_V = HEAD + `layout(location=0) in vec4 aP; uniform float uPx; out float vK; void main() { vec3 p = aP.xyz; float s = aP.w, hot = step(.9, s); // most is dust; a tenth of it is embers, rising
  p.y += hot > .5 ? mod(uT * (.25 + s * .2) + s * 40., 2.6) - .6 : sin(uT * .23 + s * 60.) * .2; p.x += sin(uT * .31 + s * 90.) * .16; gl_Position = uView * vec4(p, 1.); gl_PointSize = clamp(uPx * (hot > .5 ? .02 : .012) / gl_Position.w, 1., 9.); vK = hot > .5 ? 1. + s : .22 * smoothstep(9., 2., gl_Position.w); }`,
  DUST_F = HEAD + `in float vK; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2.; o = vec4((vK > 1. ? vec3(1., .45, .12) : vec3(.8, .6, .4) * vK) * max(0., 1. - r), 1.); }`;

// Returns { canvas, depth(n, atOnce), draw(seconds, calm), show(on) }, or null without WebGL 2 (ui.css then shows a plain dark cave).
export async function createCavern({ before, T, folder = 'assets/iso/' }) {
  const canvas = document.createElement('canvas'); canvas.id = 'cavern'; canvas.setAttribute('aria-hidden', 'true'); const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' }); if (!gl) return null;
  const program = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q); } gl.linkProgram(p); return new Proxy({ p }, { get: (o, k) => (k in o ? o[k] : (o[k] = gl.getUniformLocation(p, k))) }); };
  const rock = program(ROCK_V, ROCK_F), fire = program(FIRE_V, FIRE_F), dust = program(DUST_V, DUST_F);
  const texture = async (file, unit) => { const img = await createImageBitmap(await fetch(folder + file).then(r => r.blob()), { colorSpaceConversion: 'none' }), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };
  await Promise.all([texture('rock.webp', 0), texture('rock-n.webp', 1)]);
  const list = (data, sizes) => { const a = gl.createVertexArray(), n = sizes.reduce((x, y) => x + y); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); let at = 0; sizes.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, n * 4, at * 4); at += s; }); return { a, n: data.length / n }; };

  // rock, once: rings of points, their normals, and how deep in a crack each one sits
  const FROM = -4, TO = 46, RINGS = 330, ROUND = 88, P = [], out = [], index = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < ROUND; j++) P.push(wall(FROM + (TO - FROM) * i / RINGS, j / ROUND * Math.PI * 2));
  const at = (i, j) => P[clamp(i, 0, RINGS) * ROUND + (j + ROUND) % ROUND], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < ROUND; j++) {
    const p = at(i, j), n = unit(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j)))), c = path(FROM + (TO - FROM) * i / RINGS), inward = sub(c, p), s = n[0] * inward[0] + n[1] * inward[1] + n[2] * inward[2] < 0 ? -1 : 1, m = n.map(q => q * s);
    let sunk = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, -3]]) { const q = sub(at(i + a, j + b), p); sunk += Math.max(0, (q[0] * m[0] + q[1] * m[1] + q[2] * m[2]) / (Math.hypot(...q) + .01)); }
    out.push(...p, ...m, clamp(1.1 - sunk * .3, .25, 1)); if (i < RINGS) { const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND; index.push(a, b, a + ROUND, b, b + ROUND, a + ROUND); }
  }
  const tube = list(out, [3, 4]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
  const quad = list([-1, -1, 1, -1, -1, 1, 1, 1], [2]), specks = []; for (let i = 0; i < 420; i++) { const d = hash(i, 1, 2) * 34, c = path(d), w = width(d) * .7; specks.push(c[0] + (hash(i, 3, 4) - .5) * 2 * w, c[1] + (hash(i, 5, 6) - .45) * 1.6 * w, c[2], hash(i, 7, 8)); } const air = list(specks, [4]);
  const torches = T.torches.map(([d, side, power], i) => { const a = side > 0 ? .16 : Math.PI - .16, p = wall(d, a), c = path(d); return { p: [mix(p[0], c[0], .09), p[1] + .1, p[2]], power, seed: i * 7.3, foot: p }; });

  // stone teeth, from the roof and up from the edges of the floor
  const teeth = []; for (let i = 0; i < T.teeth; i++) {
    const h = k => hash(i, k, 11), up = i % 4 === 0, d = (up ? 1.5 : -1) + h(1) * 32, side = h(2) < .5 ? -1 : 1, a = up ? (side > 0 ? -.5 : Math.PI + .5) + side * h(3) * .25 : Math.PI / 2 + (h(3) - .5) * 2.1, foot = wall(d, a), c = path(d), long = (up ? .2 + .5 * h(4) : .25 + 1.1 * h(4) * h(4)) * clamp(width(d) / 2.6, .5, 1.5), thick = long * (.13 + .1 * h(5)) + .035, dir = up ? 1 : -1, N = 9, R = 6, lean = [(h(6) - .5) * .12, (h(7) - .5) * .12];
    if (Math.abs(foot[0] - c[0]) < .5 && d < 9 && !up || torches.some(t => Math.hypot(...sub(t.p, foot)) < 1.6)) continue; const at = (q, j) => { const t = q / R, b = j / N * Math.PI * 2, r = thick * Math.pow(1 - t, .8) * (1 + .5 * (noise(i + Math.cos(b) * 1.5, t * 6, Math.sin(b) * 1.5) - .5)) * (q ? 1 : 1.7); return [[foot[0] + lean[0] * t * long + Math.cos(b) * r, foot[1] + dir * (t * long - .1), foot[2] + lean[1] * t * long + Math.sin(b) * r], unit([Math.cos(b), dir * .25, Math.sin(b)]), .55 + .45 * t]; };
    for (let q = 0; q < R; q++) for (let j = 0; j < N; j++) for (const [m, n] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const v = at(q + m, j + n); teeth.push(...v[0], ...v[1], v[2]); }
  }
  const spikes = list(teeth, [3, 4]);

  // iron brackets for the torches, drawn as rock is, from boxes
  const irons = []; for (const t of torches) for (const [a, b, r] of [[[t.foot[0], t.foot[1] - .12, t.foot[2]], [t.p[0], t.p[1] - .1, t.p[2]], .022], [[t.p[0], t.p[1] - .34, t.p[2]], [t.p[0], t.p[1] + .02, t.p[2]], .026]]) { const w = unit(sub(b, a)), u = unit(cross(w, Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = cross(w, u), c = (e, s, q) => e.map((k, i) => k + (u[i] * s + v[i] * q) * r); for (const [s1, q1, s2, q2] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) { const n = unit(u.map((k, i) => k * (s1 + s2) + v[i] * (q1 + q2))), A = c(a, s1, q1), B = c(a, s2, q2), C = c(b, s1, q1), D = c(b, s2, q2); for (const p of [A, B, C, B, D, C]) irons.push(...p, ...n, .16); } }
  const iron = list(irons, [3, 4]);

  let from = 0, to = 0, gone = 1, now = 0, mouse = [0, 0], look = [0, 0], shown = false; addEventListener('pointermove', e => { mouse = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; });
  before.before(canvas);
  return {
    canvas, get here() { return mix(from, to, ease(gone)); },
    show(on) { if (shown !== on) { shown = on; canvas.hidden = !on; } },
    depth(n, atOnce) { const d = n * T.step; if (d === to) return; from = this.here; to = d; gone = atOnce ? 1 : 0; },
    draw(dt, calm) {
      if (!shown) return; now += dt * (calm ? .35 : 1); gone = Math.min(1, gone + dt / T.travelSecs); const q = Math.min(devicePixelRatio || 1, T.maxDpr), W = Math.round(innerWidth * q), H = Math.round(innerHeight * q); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      for (const i of [0, 1]) look[i] += ((calm ? 0 : mouse[i]) - look[i]) * Math.min(1, dt * 2); const tall = H > W, d = this.here - (tall ? 2.6 : 0), walk = gone < 1 && !calm ? Math.sin(d * 2.4) * .05 * Math.sin(gone * Math.PI) : 0, e0 = path(d), eye = [e0[0] + look[0] * .12 + Math.sin(now * .21) * .03, e0[1] + .35 + walk + Math.sin(now * .33) * .02, e0[2]], aim = path(d + 5), f = unit([aim[0] + look[0] * .5 - eye[0], aim[1] + .38 - look[1] * .25 - eye[1], aim[2] - eye[2]]), r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
      const tan = Math.tan((tall ? 84 : 58) * Math.PI / 360), sx = 1 / tan / (W / H), sy = 1 / tan, near = .05, zz = -1, zw = -2 * near, dot = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]), view = new Float32Array([r[0] * sx, u[0] * sy, f[0], f[0], r[1] * sx, u[1] * sy, f[1], f[1], r[2] * sx, u[2] * sy, f[2], f[2], dot(r) * sx, dot(u) * sy, dot(f) + zw, dot(f)]);
      const fl = t => t.power * (calm ? 1 : .86 + .16 * Math.sin(now * 9 + t.seed) * Math.sin(now * 5.3 + t.seed * 2) + .12 * (noise(now * 7, t.seed, 0) - .5) * 2), dark = 1 - .82 * clamp(d / (T.step * 3)), lights = torches.map(t => ({ t, far: Math.abs(-t.p[2] - d - 3) })).sort((a, b) => a.far - b.far).slice(0, 8), L = new Float32Array(24), C = new Float32Array(24);
      lights.forEach(({ t }, i) => { L.set([t.p[0], t.p[1] + .16, t.p[2]], i * 3); C.set([1, .5, .2].map(k => k * fl(t) * T.light), i * 3); });
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); const use = q => { gl.useProgram(q.p); gl.uniformMatrix4fv(q.uView, false, view); gl.uniform1f(q.uT, now); };
      use(rock); gl.uniform1i(rock.tCol, 0); gl.uniform1i(rock.tNor, 1); gl.uniform3f(rock.uEye, ...eye); gl.uniform3fv(rock.uL, L); gl.uniform3fv(rock.uC, C); gl.uniform1f(rock.uDark, dark); gl.bindVertexArray(tube.a); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0); for (const q of [spikes, iron]) { gl.bindVertexArray(q.a); gl.drawArrays(gl.TRIANGLES, 0, q.n); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); use(fire); gl.uniform3f(fire.uRight, ...r); gl.bindVertexArray(quad.a);
      for (const t of torches) { if (-t.p[2] < d + .3) continue; const k = fl(t); for (const [kind, w, h, y, p] of [[0, 1.1, 1.1, .16, .3], [1, .15, .3, .27, 1.1]]) { gl.uniform1f(fire.uKind, kind); gl.uniform1f(fire.uSeed, t.seed); gl.uniform1f(fire.uPower, p * k); gl.uniform2f(fire.uSize, w, h); gl.uniform3f(fire.uAt, t.p[0], t.p[1] + y, t.p[2]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      use(dust); gl.uniform1f(dust.uPx, H); gl.bindVertexArray(air.a); gl.drawArrays(gl.POINTS, 0, air.n);
    },
  };
}
