"""Renders what a player can put on a survivor's head (face, hair, beard, hats) as sheets that lie over the body's. Needs: pip install bpy numpy pillow
  python scripts/art/render-heads.py <survivor | survivor-chunk | survivor-swim | survivor-sneak | survivor-chunk-sneak> assets/iso   the game's sheets
  python scripts/art/render-heads.py look assets/iso [m|f]                                       big pictures for the character editor
The game's sheets hold only a window round the head: `heads` in data/art.json says where that window is in each frame.
Run render-sprites.py for the body first."""
import sys, os, math, json, tempfile, fcntl
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from cast import survivor, PEOPLE
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image
WHO, OUT = sys.argv[1], sys.argv[2]; LOOK = WHO == 'look'; BUILD = sys.argv[3] if len(sys.argv) > 3 else 'm'
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/art.json'); ELEV = 18 if LOOK else json.load(open(ART))['camera']['elevation']
rig, spec, _ = survivor(None if LOOK else PEOPLE[WHO][0], BUILD, parts=True); own = [p[0] for p in rig.parts[:rig.own]]; WIN = 64
AZ, EL = math.radians(-45), math.radians(ELEV); d = Vector((cos(AZ) * cos(EL), sin(AZ) * cos(EL), sin(EL))); units = 1.95 if LOOK else spec['units']; PX = 420 if LOOK else spec['px']; FOOT = .08 if LOOK else .2
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = units; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
up = Vector((-cos(AZ) * sin(EL), -sin(AZ) * sin(EL), cos(EL))); co.location = up * units * (.5 - FOOT) + d * 20; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = sc.render.resolution_y = PX; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; tmp = tempfile.mkdtemp()
every = [o for v in rig.heads.values() for o in v]
def only(name):  # draw one part, with the body cutting out what is behind it. None: the body alone
    for o in own: o.is_holdout = name is not None
    for n, v in rig.heads.items():
        for o in v: o.hide_render = n != name
def shot(kind, path):
    show(kind); sc.view_settings.view_transform = 'Raw' if kind else 'Standard'; sc.cycles.samples = 8 if kind else 32 if LOOK else 16; sc.cycles.use_denoising = not kind
    sc.render.resolution_percentage = 50 if kind == 1 and not LOOK else 100; sc.render.filepath = path; bpy.ops.render.render(write_still=True); return Image.open(path).convert('RGBA')
if LOOK:  # lit from the upper left, eight ways round, one strip per part. The body comes as two strips: all of it, and only the skin
    def lit(name):
        c = np.array(shot(0, f'{tmp}/c.png')).astype(float); n = np.array(shot(1, f'{tmp}/n.png'))[..., :3] / 127.5 - 1; L = np.array([-.5, .55, .67]); k = np.clip((n * L).sum(-1), 0, 1) * .95 + .38; c[..., :3] *= k[..., None]; return Image.fromarray(np.clip(c, 0, 255).astype('uint8'))
    strips = {}; idle = spec['anims']['idle'][2]
    for k in range(8):
        rig.pose(idle(0), heading=k / 8 * 2 * pi)
        for name in [None] + (list(rig.heads) if BUILD == 'm' else []):
            only(name); im = lit(name); key = name or 'body-' + BUILD; strips.setdefault(key, Image.new('RGBA', (PX * 8, PX))).paste(im, (k * PX, 0))
            if not name: a = np.array(im); m = np.array(shot(2, f'{tmp}/m.png')); a[..., 3] = (m[..., 0] / 255. * a[..., 3]).astype('uint8'); strips.setdefault('skin-' + BUILD, Image.new('RGBA', (PX * 8, PX))).paste(Image.fromarray(a), (k * PX, 0))
    for n, im in strips.items(): im.save(f'{OUT}/look-{n}.webp', quality=84, method=6)
    sys.exit()
jobs = []
for name, (count, fps, fn, dirs, *_) in spec['anims'].items():
    loop = name in ('walk', 'run', 'idle', 'swim', 'sneak', 'crouch')
    for k in range(dirs):
        for f in range(count): jobs.append((fn, f / count if loop else f / max(1, count - 1), k / dirs * 2 * pi))
cols = 25; lines = math.ceil(len(jobs) / cols); size = (cols * WIN, lines * WIN); half = (size[0] // 2, size[1] // 2); col = {n: Image.new('RGBA', size) for n in rig.heads}; nor = {n: Image.new('RGB', half, (128, 128, 255)) for n in rig.heads}; at = []
sc.render.use_border = True; sc.render.use_crop_to_border = True
for i, (fn, t, h) in enumerate(jobs):
    rig.pose(fn(t), heading=h); bpy.context.view_layer.update(); q = np.concatenate([np.array([world_to_camera_view(sc, co, v.co)[:2] for v in list(o.data.vertices)[::9]]) for o in every]) * PX
    x, y = [int(round(((q[:, a].min() + q[:, a].max()) / 2 - WIN / 2) / 2)) * 2 for a in (0, 1)]; x = max(0, min(PX - WIN, x)); y = max(0, min(PX - WIN, y)); at += [x, PX - WIN - y]; R = sc.render
    R.border_min_x, R.border_max_x, R.border_min_y, R.border_max_y = x / PX, (x + WIN) / PX, y / PX, (y + WIN) / PX
    for n in rig.heads:
        only(n); cx, cy = i % cols, i // cols; a = shot(0, f'{tmp}/a.png'); col[n].paste(a, (cx * WIN, cy * WIN)); b = shot(1, f'{tmp}/b.png'); nor[n].paste(b, (cx * WIN // 2, cy * WIN // 2), b)
        if i == 0: assert a.size == (WIN, WIN) and b.size == (WIN // 2, WIN // 2), (a.size, b.size)
kind = WHO[8:]
for n in rig.heads: col[n].save(f'{OUT}/head-{n}{kind}.webp', quality=82, method=6); nor[n].save(f'{OUT}/head-{n}{kind}-n.webp', quality=82, method=6)
with open(ART, 'r+') as f:  # locked, so several renders can run side by side
    fcntl.flock(f, fcntl.LOCK_EX); art = json.load(f); art.setdefault('heads', {})[WHO] = {'px': WIN, 'cols': cols, 'rows': lines, 'at': at}; inline = lambda v: json.dumps(v, ensure_ascii=False)
    body = ',\n'.join(f'  "{k}": {inline(v)}' for k, v in art['sprites'].items()); rest = ',\n'.join(f' "{k}": {inline(v)}' for k, v in art.items() if k != 'sprites')
    f.seek(0); f.truncate(); f.write('{\n' + rest + ',\n "sprites": {\n' + body + '\n }\n}\n')
print('heads', WHO, len(jobs))
