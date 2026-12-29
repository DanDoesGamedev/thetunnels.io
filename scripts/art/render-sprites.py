"""Models, poses and renders one character from cast.py to a sprite sheet. Needs: pip install bpy numpy pillow
  python scripts/art/render-sprites.py <name in cast.CAST> assets/iso [--test]
Writes <name>.webp (evenly lit colour + alpha) and <name>-n.webp (camera-space normals, half size; for people, alpha 128 marks
what the player colours, such as skin), and puts the row in
data/art.json. --test renders a few frames to PNG and leaves art.json alone."""
import sys, os, math, json, tempfile, fcntl
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from cast import CAST
from PIL import Image
WHO, OUT, TEST = sys.argv[1], sys.argv[2], '--test' in sys.argv
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/art.json'); ELEV = json.load(open(ART))['camera']['elevation']
rig, spec, extra = CAST[WHO]()
AZ, EL = math.radians(-45), math.radians(ELEV); d = Vector((cos(AZ) * cos(EL), sin(AZ) * cos(EL), sin(EL)))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = spec['units']; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
FOOT = spec.get('foot', .2)  # the feet stand this far up the frame
up = Vector((-cos(AZ) * sin(EL), -sin(AZ) * sin(EL), cos(EL))); co.location = up * spec['units'] * (.5 - FOOT) + d * 20; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = sc.render.resolution_y = spec['px']; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
tmp = tempfile.mkdtemp(); jobs, rows, n = [], {}, 0
for name, (count, fps, fn, dirs, *stride) in spec['anims'].items():
    rows[name] = {'at': n, 'frames': count, 'fps': fps, 'dirs': dirs, **({'stride': stride[0]} if stride else {}), **({'leap': True} if name == 'charge' and spec.get('leap') else {})}; loop = name in ('walk', 'run', 'idle', 'swim', 'sneak', 'crouch', 'fly') or bool(name == 'charge' and spec.get('leap'))
    for k in range(dirs):
        for f in range(count): jobs.append((n, fn, f / count if loop else f / max(1, count - 1) if name != 'freeze' else f / 6, k / dirs * 2 * pi)); n += 1
if TEST: jobs = [j for j in jobs if any(j[0] == r['at'] + k * r['frames'] + f for r in rows.values() for k, f in ((0, 0), (r['dirs'] // 8, r['frames'] // 2), (r['dirs'] // 4, r['frames'] - 1), (r['dirs'] // 2, 1), (r['dirs'] * 3 // 4, r['frames'] // 3)))]
files, TONED = {}, WHO.startswith('survivor')
for normals in (0, 1, 2) if TONED else (0, 1):
    show(normals); sc.view_settings.view_transform = 'Raw' if normals else 'Standard'; sc.cycles.samples = 8 if normals else 20; sc.cycles.use_denoising = not normals; sc.render.resolution_percentage = 50 if normals else 100
    for i, fn, t, h in jobs:
        rig.pose(fn(t), heading=h); sc.render.filepath = f'{tmp}/{normals}-{i:04d}.png'; bpy.ops.render.render(write_still=True); files[normals, i] = sc.render.filepath
slots = len(jobs) if TEST else n; cols = min(4096 // spec['px'], slots); lines = math.ceil(slots / cols)
for normals in (0, 1):
    px = spec['px'] // (2 if normals else 1); sheet = Image.new('RGBA' if not normals else 'RGB', (cols * px, lines * px), (0, 0, 0, 0) if not normals else (128, 128, 255))
    for s, j in enumerate(jobs):
        im = Image.open(files[normals, j[0]]).convert('RGBA'); k = s if TEST else j[0]; sheet.paste(im, (k % cols * px, k // cols * px), im if normals else None)
    if normals and TONED:
        marks = Image.new('L', sheet.size, 255)
        for s, j in enumerate(jobs): im = Image.open(files[2, j[0]]).convert('RGBA'); k = s if TEST else j[0]; marks.paste(Image.eval(im.getchannel('R'), lambda v: 255 - v // 2), (k % cols * px, k // cols * px), im.getchannel('A'))
        sheet.putalpha(marks)
    if extra.get('hangs') and not normals:  # it comes out of the dark overhead: the top of each frame fades away
        a = np.array(sheet); a[..., 3] = (a[..., 3] * np.clip((np.arange(lines * px) % px) / px / extra['hangs'], 0, 1)[:, None] ** 1.5).astype('uint8'); sheet = Image.fromarray(a)
    if TEST: sheet.save(f'{OUT}/{WHO}{"-n" if normals else ""}.png')
    else: sheet.save(f'{OUT}/{WHO}{"-n" if normals else ""}.webp', quality=82, method=6)
row = {'file': f'{WHO}.webp', 'normals': f'{WHO}-n.webp', 'px': spec['px'], 'cols': cols, 'rows': lines, 'units': spec['units'], 'foot': FOOT, **extra, 'anims': rows}
if not TEST:
    with open(ART, 'r+') as f:  # locked, so several renders can run side by side
        fcntl.flock(f, fcntl.LOCK_EX); art = json.load(f); art['sprites'][WHO] = row; inline = lambda v: json.dumps(v, ensure_ascii=False)
        body = ',\n'.join(f'  "{k}": {inline(v)}' for k, v in art['sprites'].items()); rest = ',\n'.join(f' "{k}": {inline(v)}' for k, v in art.items() if k != 'sprites')
        f.seek(0); f.truncate(); f.write('{\n' + rest + ',\n "sprites": {\n' + body + '\n }\n}\n')
print('ROW', json.dumps(row))
