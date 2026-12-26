"""Makes the parchment that the menus are written on. Needs: pip install numpy pillow
  python scripts/art/make-paper.py
Writes assets/ui/page.webp (a torn, stained page) and assets/ui/slip.webp (a torn strip, for buttons). ui.css stretches both
as nine pieces, so the torn edge keeps its size."""
import os, numpy as np
from PIL import Image
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); os.makedirs('assets/ui', exist_ok=True)
def noise(h, w, scale, seed, octaves=4, tall=1):  # smooth noise, 0 to 1
    rng = np.random.default_rng(seed); out = np.zeros((h, w)); amp = 1
    for o in range(octaves):
        s = max(2, scale / 2 ** o); g = rng.random((int(h / s / tall) + 3, int(w / s) + 3)); im = Image.fromarray((g * 255).astype('uint8')).resize((int(g.shape[1] * s), int(g.shape[0] * s * tall)), Image.BICUBIC); out += np.array(im)[:h, :w] / 255. * amp; amp *= .5
    return (out - out.min()) / (out.max() - out.min())
def sheet(w, h, tear, seed, file, folds=True, stain=1.):
    y, x = np.mgrid[0:h, 0:w]; d = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)).astype(float)
    edge = d - tear * (.18 + .95 * noise(h, w, 46, seed, 5)); alpha = np.clip(edge / 1.6, 0, 1)
    big, mid, fine = noise(h, w, 210, seed + 1), noise(h, w, 40, seed + 2), noise(h, w, 4, seed + 3, 2); fibre = noise(h, w, 5, seed + 4, 2, 9)
    t = .55 * big + .28 * mid + .1 * fine + .07 * fibre; lo, hi = np.array([176, 143, 96.]), np.array([226, 204, 160.]); c = lo + (hi - lo) * np.clip(t * 1.35 - .1, 0, 1)[..., None]
    burnt = np.exp(-np.clip(edge, 0, None) / (tear * .85))[..., None]; c = c * (1 - burnt * .62) + np.array([74, 44, 20.]) * burnt * .62  # brown towards the edge
    lip = np.exp(-np.clip(edge, 0, None) / 1.8)[..., None]; c = c * (1 - lip * .55) + np.array([236, 220, 184.]) * lip * .55  # the torn lip shows pale fibre
    if folds:
        for at, across in ((w * .5, x), (h * .34, y), (h * .67, y)):
            k = across - at - 3 * (mid - .5); c *= (1 - .13 * np.exp(-(k / 1.6) ** 2) + .07 * np.exp(-((k - 3.5) / 2.2) ** 2))[..., None]
    rng = np.random.default_rng(seed + 9)
    for _ in range(int(5 * stain)):  # water and tea
        cx, cy, r = rng.random() * w, rng.random() * h, rng.uniform(30, 105); q = np.hypot(x - cx, y - cy) + 26 * (mid - .5) + 12 * (fine - .5); c *= (1 - .10 * (q < r) * np.clip((r - q) / r + .3, 0, 1) - .16 * np.exp(-((q - r) / 2.6) ** 2))[..., None]
    for _ in range(int(60 * stain)): cx, cy, r = rng.random() * w, rng.random() * h, rng.uniform(.6, 2.4); c *= (1 - .45 * np.exp(-(np.hypot(x - cx, y - cy) / r) ** 2))[..., None]  # specks
    Image.fromarray(np.dstack([np.clip(c, 0, 255), alpha * 255]).astype('uint8'), 'RGBA').save(f'assets/ui/{file}', quality=80, method=6)
sheet(760, 980, 26, 11, 'page.webp'); sheet(560, 132, 13, 40, 'slip.webp', folds=False, stain=.15)
