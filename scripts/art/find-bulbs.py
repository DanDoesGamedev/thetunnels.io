"""Finds an Angler's two lights, or the Mine-a-taur's one, in every frame of its sheet, so the game hangs its beams from them:
  python scripts/art/find-bulbs.py angler|minotaur     (after render-sprites.py; writes data/art.json, needs pillow and numpy)
Each frame becomes [left x, left up, right x, right up] in hundredths of a tile from the feet, as seen on screen."""
import json, sys
import numpy as np
from PIL import Image
art = json.load(open('data/art.json')); who = sys.argv[1]; S = art['sprites'][who]; px, cols = S['px'], S['cols']
sheet = np.asarray(Image.open(f"assets/iso/{S['file']}").convert('RGBA')).astype(int); unit = S['units'] * 100 / px; out = []; one = who == 'minotaur'; place = lambda q: [round((q[0] - px / 2) * unit), round((px * (1 - S['foot']) - q[1]) * unit)]
for k in range(max(A['at'] + A['frames'] * A['dirs'] for A in S['anims'].values())):
    c = sheet[k // cols * px:, k % cols * px:][:px, :px]; ys, xs = np.nonzero((c[..., 0] > 235) & (c[..., 1] > 205) & (c[..., 3] > 200)); p = np.stack([xs, ys], 1).astype(float)
    if one: out.append(place(p.mean(0)) * 2 if len(p) > 4 else None); continue
    assert len(p), f'no light in frame {k}'
    d = p - p.mean(0); side = d @ np.linalg.eigh(d.T @ d)[1][:, 1] > 0; ends = sorted([p[side].mean(0), p[~side].mean(0)], key=lambda q: q[0])  # split across the longest line through them
    out.append([round(v) for q in ends for v in ((q[0] - px / 2) * unit, (px * (1 - S['foot']) - q[1]) * unit)])
for A in S['anims'].values():  # its own head hides the lantern from behind: then it is where it would be seen from the other side
    n, f = A['dirs'], A['frames']
    for i in range(n * f):
        k = A['at'] + i; back = out[A['at'] + (i + n // 2 * f) % (n * f)]
        side = out[A['at'] + (i + n // 4 * f) % (n * f)]
        if out[k] is None: out[k] = [-back[0], 2 * side[1] - back[1]] * 2
text = open('data/art.json').read(); line = f'  "{who}": ' + json.dumps({**S, 'bulbs': out}); old = next(l for l in text.split('\n') if l.startswith(f'  "{who}": {{')); open('data/art.json', 'w').write(text.replace(old, line + (',' if old.endswith(',') else ''))); print(who, len(out), 'frames')
