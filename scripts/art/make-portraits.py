"""Cuts the Library's portraits out of the sprite sheets, so they always match the game. Run after render-sprites.py. Needs: pip install numpy pillow
  python scripts/art/make-portraits.py
Writes assets/iso/portraits.webp (one square per monster) and assets/iso/silhouettes.webp (their outlines, all to one scale,
for the level select), and puts `portraits` and `silhouettes` in data/art.json."""
import json, os
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); PX = 256
TOP = {'weeper': .62, 'shade': .6, 'dread': .55, 'patience': .55, 'wick': .7, 'likeness': .45, 'pearlsiren': .44}  # how much of the height to show, for tall ones
art = json.load(open('data/art.json')); order = [n for n in dict.fromkeys(art['creatures'].values()) if n in art['sprites'] or os.path.exists(art['folder'] + f'portrait-{n}.webp')]; like = lambda s: {**art['sprites'][s['as']], 'anims': {k: art['sprites'][s['as']]['anims'][v] for k, v in s['anims'].items()}} if 'as' in s else s  # the Likeness borrows a survivor's sheet
strip = Image.new('RGBA', (PX * len(order), PX))
for i, name in enumerate(order):
    if name not in art['sprites']: strip.paste(Image.open(art['folder'] + f'portrait-{name}.webp').convert('RGBA').resize((PX, PX), Image.LANCZOS), (i * PX, 0)); continue  # no sheet: a photograph (make-pictures.mjs clouds)
    s = art['sprites'][name]; pale = 'as' in s; s = like(s); a = 'under' not in s['anims'] and s['anims'].get('lunge') or s['anims'].get('fly') or s['anims']['walk']; px = s['px']; f = 0 if 'fly' in s['anims'] else min(1, a['frames'] - 1)
    cell = a['at'] + round(a['dirs'] * 7 / 8 - .25) % a['dirs'] * a['frames'] + f; x, y = cell % s['cols'] * px, cell // s['cols'] * px  # turned to the camera
    im = Image.open(art['folder'] + s['file']).convert('RGBA').crop((x, y, x + px, y + px)); l, t, r, b = Image.fromarray((np.array(im)[..., 3] > 40).astype('uint8') * 255).getbbox()
    size = max((b - t) * TOP.get(name, 1), (r - l) * (.8 if name in TOP else 1)) * 1.12; cx, cy = (l + r) / 2, t + (b - t) * TOP.get(name, 1) / 2; im = im.crop([round(v) for v in (cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2)]).resize((PX, PX), Image.LANCZOS)
    n = np.array(im).astype(float); g = np.linspace(-1, 1, PX); n[..., :3] *= (.95 - .5 * np.clip(g[None, :] * .5 + g[:, None] * .6, -.6, 1))[..., None]  # light from the upper left
    strip.paste(ImageEnhance.Contrast(Image.fromarray(np.clip(n, 0, 255).astype('uint8'))).enhance(1.15), (i * PX, 0))
strip.save(art['folder'] + 'portraits.webp', quality=84, method=6); art['portraits'] = {'file': 'portraits.webp', 'order': order}
CELL, UNIT = 200, 52; line = Image.new('RGBA', (CELL * len(order), CELL))
for i, name in enumerate(order):
    if name not in art['sprites']: continue  # smoke: the level select draws it
    s = like(art['sprites'][name]); A = s['anims']; a = A.get('walk') or A.get('fly') or A['freeze']; px = s['px']; cell = a['at'] + round(a['dirs'] * 6 / 8) % a['dirs'] * a['frames'] + a['frames'] // 3; x, y = cell % s['cols'] * px, cell // s['cols'] * px
    im = Image.open(art['folder'] + s['file']).convert('RGBA').crop((x, y, x + px, y + px)); k = UNIT * s['units'] / px; im = im.resize((round(px * k),) * 2, Image.LANCZOS).getchannel('A'); im = im.crop(im.point(lambda v: 255 * (v > 60)).getbbox()); f = min(1, CELL / max(im.size)); im = im.resize([max(1, round(v * f)) for v in im.size], Image.LANCZOS)
    line.paste((0, 0, 0, 255), (i * CELL + (CELL - im.width) // 2, CELL - im.height), im)
line.save(art['folder'] + 'silhouettes.webp', quality=70, method=6); art['silhouettes'] = {'file': 'silhouettes.webp', 'px': CELL, 'order': order}
inline = lambda v: json.dumps(v, ensure_ascii=False)
open('data/art.json', 'w').write('{\n' + ',\n'.join(f' "{k}": {inline(v)}' for k, v in art.items() if k != 'sprites') + ',\n "sprites": {\n' + ',\n'.join(f'  "{k}": {inline(v)}' for k, v in art['sprites'].items()) + '\n }\n}\n')
print('portraits:', ', '.join(order))
