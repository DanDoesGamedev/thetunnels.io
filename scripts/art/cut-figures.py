"""Cuts the two silhouette sheets into the figures of the intro and outro.

python3 scripts/art/cut-figures.py <broad sheet> <slim sheet>     (needs: pip install numpy pillow scipy)

A sheet is black on white, 3 x 3, in the order of `poses` in data/cinematics.json. Each figure becomes
assets/cinema/figure-<pose>-<m|f>.webp: 1200 x 1200, all at one scale, lowest point 5% above the bottom.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
POSES = json.loads((ROOT / 'data/cinematics.json').read_text())['poses']
SIZE, FLOOR, STAND = 1200, 1140, 1020  # the canvas, where the feet are, how tall the broad standing figure is
scale = None

for body, path in zip('mf', sys.argv[1:3], strict=True):
    grey = np.asarray(Image.open(path).convert('L'))
    ink = grey < 128
    labels, n = ndimage.label(ink)
    boxes, areas = ndimage.find_objects(labels), ndimage.sum(ink, labels, range(1, n + 1))
    big = [i for i in range(n) if areas[i] > 2000]
    assert len(big) == 9, f'{path}: {len(big)} figures, not 9'
    cell = lambda i: tuple(int((s.start + s.stop) / 2 * 3 / side) for s, side in zip(boxes[i], ink.shape))
    for pose, i in zip(POSES, sorted(big, key=cell), strict=True):
        ys, xs = boxes[i]
        if scale is None:
            scale = STAND / next(boxes[k][0].stop - boxes[k][0].start for k in big if cell(k) == (0, 1))
        pad = 4
        crop = grey[ys.start - pad:ys.stop + pad, xs.start - pad:xs.stop + pad].copy()
        if pose == 'sob':  # the fingers are drawn as thin white lines: a silhouette has none
            disc = np.hypot(*np.mgrid[-4:5, -4:5]) <= 4.2
            solid = ndimage.binary_closing(np.pad(crop < 128, 9), disc)[9:-9, 9:-9]
            solid = ndimage.binary_erosion(solid, iterations=2)  # leaves the soft outer edge alone
            hand = np.zeros_like(solid); hand[:crop.shape[0] * 2 // 5, crop.shape[1] * 3 // 4:] = True
            crop[solid & hand] = 0
        w, h = (round(v * scale) for v in crop.shape[::-1])
        big_crop = np.asarray(Image.fromarray(crop).resize((w, h), Image.LANCZOS)).astype(float)
        alpha = np.clip((190 - big_crop) / 125, 0, 1)
        rows, cols = np.where(alpha > .5)
        low = cols[rows > rows.max() - (rows.max() - rows.min()) * .25]  # the feet
        x, y = SIZE // 2 - (low.min() + low.max()) // 2, FLOOR - rows.max()
        x = min(max(x, 15 - cols.min()), SIZE - 15 - cols.max())
        out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        mask = Image.new('L', (SIZE, SIZE)); mask.paste(Image.fromarray((alpha * 255).astype('uint8')), (int(x), int(y)))
        out.putalpha(mask); out.save(ROOT / f'assets/cinema/figure-{pose}-{body}.webp', quality=90, method=6)
print('done')
