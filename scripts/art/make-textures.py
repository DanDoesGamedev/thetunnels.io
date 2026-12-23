"""Seamless rock and wood textures for the isometric view. Needs numpy and pillow.
  python scripts/art/make-textures.py assets/iso
Each file is colour (RGB); the matching -n file is the normal in RG and height in B."""
import sys, numpy as np
from PIL import Image
OUT, N = sys.argv[1], 1024
rng = np.random.default_rng(11)
def fbm(beta, lo=1, hi=N, sx=1, sy=1):  # noise that tiles, by shaping a random spectrum
    fx, fy = np.meshgrid(np.fft.fftfreq(N) * N * sx, np.fft.fftfreq(N) * N * sy); f = np.hypot(fx, fy); f[0, 0] = 1
    a = f ** (-beta) * (f >= lo) * (f <= hi); a[0, 0] = 0
    v = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * a).real; return (v - v.mean()) / v.std()
def cells(k, warp):  # tiling Worley noise: distance to the nearest edge, and a random value per cell
    g = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1) + rng.uniform(.12, .88, (k, k, 2))).reshape(-1, 2) / k; val = rng.uniform(0, 1, k * k)
    y, x = np.mgrid[0:N, 0:N] / N; x = x + warp[0]; y = y + warp[1]; d1 = np.full((N, N), 9.); d2 = d1.copy(); own = np.zeros((N, N))
    for (cx, cy), v in zip(g, val):
        dx = np.abs((x - cx + .5) % 1 - .5); dy = np.abs((y - cy + .5) % 1 - .5); d = np.hypot(dx, dy); near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d)); own = np.where(near, v, own); d1 = np.where(near, d, d1)
    return (d2 - d1) * k, own
def save(name, rgb, h, depth):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * depth; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * depth; l = np.sqrt(gx ** 2 + gy ** 2 + 1)
    lo, hi = np.percentile(h, [1, 99]); n = np.stack([-gx / l * .5 + .5, -gy / l * .5 + .5, np.clip((h - lo) / (hi - lo), 0, 1)], -1)
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype('u1')).save(f'{OUT}/{name}.webp', quality=74, method=6); Image.fromarray((n * 255).astype('u1')).save(f'{OUT}/{name}-n.webp', quality=55, method=6)
mix = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]
S = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# floor: worn slabs with grit in the joints
w = (fbm(1.6, 1, 60) * .012, fbm(1.6, 1, 60) * .012); e, own = cells(9, w); slab = S(e, .03, .3); grit = fbm(.55, 60); big = fbm(1.5); mid = fbm(1.1, 6)
h = slab * (1 + .35 * own) + .1 * mid * slab + .05 * grit * (1.4 - slab) + .06 * big
c = mix([.17, .14, .115], [.46, .40, .34], np.clip(.42 + .16 * mid + .12 * big + .3 * (own - .5), 0, 1)); c *= (.38 + .62 * slab)[..., None]; c *= (1 + .07 * grit)[..., None]
damp = S(fbm(1.8), .5, 1.5)[..., None]; c = c * (1 - .4 * damp) + np.array([.02, .03, .032]) * damp
save('floor', c, h, 34)
# rock: broken faces with cracks and mineral streaks
w = (fbm(1.9, 1, 60) * .035, fbm(1.9, 1, 60) * .035); e, own = cells(5, w); e2, own2 = cells(13, w); r = -np.abs(fbm(1.35, 2)); strata = fbm(1.4, 1, N, .5, 2.4); grain = fbm(.7, 40)
h = own * .9 + own2 * .35 + .34 * r + .22 * strata + .05 * grain - .35 * (1 - S(e, 0, .08)) - .15 * (1 - S(e2, 0, .1))
c = mix([.12, .105, .10], [.42, .36, .31], np.clip(.45 + .22 * (own - .5) + .2 * (own2 - .5) + .14 * strata + .12 * r, 0, 1)); c *= (.5 + .5 * S(e, 0, .1))[..., None]; c *= (1 + .08 * grain)[..., None]
rust = S(fbm(1.5), 1.1, 2.4)[..., None] * .4; c = c * (1 - rust) + np.array([.30, .17, .09]) * rust
save('rock', c, h, 30)
# wood: planks along x
y = np.arange(N)[:, None] / N * 5; plank = np.floor(y).astype(int) % 5; edge = np.minimum(y % 1, 1 - y % 1); g = fbm(1.0, 2, N, 6, .5); g2 = fbm(.8, 20, N, 10, .4); tone = rng.uniform(.75, 1.2, 5)[plank]
h = S(edge, 0, .05) * 1. + .1 * g + .07 * g2; c = mix([.13, .08, .045], [.40, .27, .16], np.clip(.45 + .17 * g + .1 * g2, 0, 1)) * (tone * (.35 + .65 * S(edge, 0, .06)))[..., None]
save('wood', c, h, 26)
