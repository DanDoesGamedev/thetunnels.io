"""Models, poses and renders one character to a sprite sheet. Needs: pip install bpy numpy pillow
  python scripts/art/render-sprites.py weeper|survivor assets/iso [--test]
Writes <name>.webp (evenly lit colour + alpha) and <name>-n.webp (camera-space normals, half size), and prints the
data/art.json row. Angles are radians; x is forward, y left, z up; one unit is one tile."""
import bpy, sys, os, math, json, tempfile, numpy as np
from mathutils import Vector, Matrix, kdtree
from PIL import Image
import addon_utils
WHO, OUT, TEST = sys.argv[1], sys.argv[2], '--test' in sys.argv
ELEV = json.load(open(os.path.join(os.path.dirname(__file__), '../../data/art.json')))['camera']['elevation']
sin, cos, pi = math.sin, math.cos, math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.film_transparent = True
sc.render.use_persistent_data = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0

# ---- materials: noise colour and bump fixed to the rest pose, so the skin does not crawl when limbs move ----
MATS = []
def mat(name, c1, c2, scale, bump=.4, sss=0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'rest'
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 8; t.inputs['Roughness'].default_value = .66
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .36; r.color_ramp.elements[1].position = .66
    r.color_ramp.elements[0].color = (*c1, 1); r.color_ramp.elements[1].color = (*c2, 1)
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .04
    l.new(at.outputs['Vector'], t.inputs['Vector']); l.new(t.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color']); l.new(t.outputs[0], bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .1
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.06, .02, .012)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    vt = n.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'
    sc_ = n.new('ShaderNodeVectorMath'); sc_.operation = 'MULTIPLY_ADD'; sc_.inputs[1].default_value = (.5, .5, -.5); sc_.inputs[2].default_value = (.5, .5, .5)
    em = n.new('ShaderNodeEmission'); l.new(bp.outputs[0], vt.inputs[0]); l.new(vt.outputs[0], sc_.inputs[0]); l.new(sc_.outputs[0], em.inputs[0])
    MATS.append((m, em, b)); return m
def show(normals):
    for m, em, b in MATS: m.node_tree.links.new((em if normals else b).outputs[0], m.node_tree.nodes['Material Output'].inputs[0])

# ---- shapes ----
def chain(pts):
    me = bpy.data.meshes.new('c'); me.from_pydata([p for p, _ in pts], [(i, i + 1) for i in range(len(pts) - 1)], [])
    o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); o.modifiers.new('s', 'SKIN')
    for i, (_, r) in enumerate(pts): me.skin_vertices[0].data[i].radius = (r, r) if not isinstance(r, tuple) else r
    me.skin_vertices[0].data[0].use_root = True; s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = 2; return o
def ball(p, r, s=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=20, ring_count=14); o = bpy.context.object; o.scale = s; bpy.context.view_layer.update(); return o
def tube(a, b, r):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b - a).length, location=(a + b) / 2, vertices=16)
    o = bpy.context.object; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); bpy.context.view_layer.update(); return o

class Rig:
    """joints: name -> (parent, position, tip). Parts are skinned only to the joints they name."""
    def __init__(s, joints): s.j = joints; s.parts = []
    def add(s, shapes, m, vox=.014, bump=.01, size=.09, smooth=4):  # shapes: [(object, [joints])]
        dg = bpy.context.evaluated_depsgraph_get(); vs, fs, own = [], [], []
        for o, js in shapes:
            e = o.evaluated_get(dg); me = e.to_mesh(); k = len(vs); vs += [o.matrix_world @ v.co for v in me.vertices]; own += [js] * len(me.vertices); fs += [[k + i for i in p.vertices] for p in me.polygons]
        for o, _ in shapes: bpy.data.objects.remove(o)
        me = bpy.data.meshes.new('f'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('f', me); sc.collection.objects.link(o)
        if vox:
            r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox; r.use_smooth_shade = True
            if smooth: o.modifiers.new('sm', 'SMOOTH').iterations = smooth
            tx = bpy.data.textures.new('t', 'CLOUDS'); tx.noise_scale = size; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = bump * 2
            bpy.context.view_layer.update(); new = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = new
        me = o.data; me.materials.clear(); me.materials.append(m); me.shade_smooth()
        co = np.array([v.co for v in me.vertices]); at = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', co.ravel())
        kd = kdtree.KDTree(len(vs)); [kd.insert(v, i) for i, v in enumerate(vs)]; kd.balance()
        names = list(s.j); W = np.zeros((len(co), len(names)))
        for i, v in enumerate(co):
            js = own[kd.find(v)[1]]
            for n in js:
                a, b = np.array(s.j[n][1]), np.array(s.j[n][2]); ab = b - a; t = np.clip(np.dot(v - a, ab) / max(1e-6, ab @ ab), 0, 1); W[i, names.index(n)] = 1 / (np.linalg.norm(v - a - ab * t) + .012) ** 5
        s.parts.append((o, co, W / W.sum(1, keepdims=True)))
    def pose(s, rot, root=(0, 0, 0), heading=0):  # rot: joint -> (swing forward, lean left, twist)
        M = {}
        for n, (par, pos, _) in s.j.items():
            a, b, c = rot.get(n, (0, 0, 0)); R = Matrix.Rotation(c, 4, 'Z') @ Matrix.Rotation(b, 4, 'X') @ Matrix.Rotation(-a, 4, 'Y')
            loc = Matrix.Translation(pos) @ R @ Matrix.Translation(-Vector(pos)); M[n] = (M[par] @ loc) if par else loc
        A = np.array([np.array(M[n]) for n in s.j]); out = []
        for o, co, W in s.parts:
            h = np.c_[co, np.ones(len(co))]; out.append(np.einsum('vj,jab,vb->va', W, A, h)[:, :3])
        low = min(v[:, 2].min() for v in out); H = np.array(Matrix.Rotation(heading, 3, 'Z'))
        for (o, _, _), v in zip(s.parts, out):
            v = (v + np.array([root[0], root[1], root[2] - low])) @ H.T; o.data.vertices.foreach_set('co', v.astype('f').ravel()); o.data.update()

def sided(d):  # mirror 'x+' joints to 'x-'
    out = {}
    for n, (p, a, b) in d.items():
        if n.endswith('+'):
            for q, k in ((1, '+'), (-1, '-')): out[n[:-1] + k] = ((p[:-1] + k if p.endswith('+') else p), (a[0], a[1] * q, a[2]), (b[0], b[1] * q, b[2]))
        else: out[n] = (p, a, b)
    return out

def weeper():
    skin = mat('skin', (.19, .15, .15), (.62, .53, .49), 7, .35, .2); hair = mat('hair', (.012, .01, .01), (.05, .042, .038), 30, .8); wound = mat('wound', (.07, .008, .008), (.2, .03, .025), 14, .5); rag = mat('rag', (.05, .045, .04), (.17, .15, .12), 16, .8)
    r = Rig(sided({'root': (None, (-.1, 0, .8), (-.1, 0, .85)), 'spine': ('root', (-.1, 0, .86), (0, 0, 1.06)), 'chest': ('spine', (0, 0, 1.06), (.22, 0, 1.32)), 'neck': ('chest', (.24, 0, 1.33), (.4, 0, 1.33)), 'head': ('neck', (.42, 0, 1.32), (.62, 0, 1.25)),
        'armU+': ('chest', (.12, .17, 1.25), (.16, .33, .92)), 'armL+': ('armU+', (.16, .33, .92), (.36, .3, .55)), 'hand+': ('armL+', (.38, .29, .5), (.5, .27, .15)),
        'legU+': ('root', (-.1, .09, .78), (.05, .13, .43)), 'legL+': ('legU+', (.05, .13, .43), (-.12, .13, .1)), 'foot+': ('legL+', (-.12, .13, .09), (.1, .14, .02))}))
    P = [(chain([((-.12, 0, .78), .13), ((-.05, 0, .98), .115), ((.08, 0, 1.2), .165), ((.2, 0, 1.32), .13), ((.33, 0, 1.33), .06), ((.42, 0, 1.3), .05)]), ['root', 'spine', 'chest', 'neck'])]
    for i in range(7): P.append((ball((-.19 + i * .055 + (i > 3) * .012 * (i - 3), 0, .9 + i * .075 - (i > 4) * .02 * (i - 4)), .026), ['spine', 'chest']))
    for q, k in ((1, '+'), (-1, '-')):
        P.append((chain([((-.1, q * .09, .78), .1), ((.0, q * .12, .58), .066), ((.05, q * .13, .43), .056), ((-.03, q * .13, .27), .047), ((-.12, q * .13, .1), .034), ((.03, q * .14, .03), .04), ((.1, q * .14, .02), .02)]), ['legU' + k, 'legL' + k, 'foot' + k]))
        P.append((chain([((.08, q * .1, 1.27), .08), ((.12, q * .19, 1.24), .075), ((.15, q * .27, 1.06), .05), ((.16, q * .33, .92), .046), ((.27, q * .32, .72), .04), ((.36, q * .3, .55), .034), ((.42, q * .28, .42), .036)]), ['armU' + k, 'armL' + k, 'hand' + k]))
        for f in range(4): P.append((chain([((.42, q * (.25 + f * .02), .42), .015), ((.49 + f * .012, q * (.215 + f * .035), .29), .012), ((.49, q * (.21 + f * .036), .14), .006)]), ['hand' + k]))
        for i in range(5): P.append((chain([((.0 + i * .045, q * .03, .96 + i * .075), .02), ((.1 + i * .045, q * .145, .93 + i * .07), .017), ((.2 + i * .035, q * .08, .92 + i * .065), .012)]), ['chest']))
    P += [(ball((.5, 0, 1.33), .125, (1.12, .86, 1.05)), ['head']), (ball((.57, 0, 1.225), .066, (1, .82, 1.15)), ['head'])]
    r.add(P, skin, .013)
    r.add([(ball((.613, q * .046, 1.325), .026, (.6, 1, .9)), ['head']) for q in (1, -1)] + [(ball((.625, 0, 1.215), .034, (.55, .8, 1.3)), ['head'])], wound, .008, .002)
    H = [(ball((.485, 0, 1.375), .13, (1.05, .95, .9)), ['head'])]
    for i in range(26):
        t = i / 25 * 2 - 1; y = t * .115; bx = .45 + .1 * (1 - abs(t)); H.append((chain([((bx, y, 1.44), .02), ((bx + .08 * (1 - abs(t) * .6), y * 1.3, 1.3), .013), ((bx + .09 + .03 * sin(i * 2.1), y * 1.4, 1.08 - .12 * sin(i * 1.7)), .005)]), ['head']))
    r.add(H, hair, .008, .004, .03)
    R = []
    for i in range(14):  # a torn cloth round the hips
        a = i / 14 * 2 * pi; x, y = -.1 + .15 * cos(a), .16 * sin(a); R.append((chain([((x, y, .86), .035), ((x * 1.1 + .01, y * 1.1, .7), .03), ((x * 1.15 + .02, y * 1.15, .52 - .1 * sin(i * 2.3)), .012)]), ['root', 'legU+' if y > 0 else 'legU-']))
    r.add(R, rag, .012, .008, .05)
    def walk(t):  # one leg strides, the other drags; knuckles hang and trail
        p = t * 2 * pi; g = sin(p)
        return {'root': (.05 * cos(p * 2), .07 * g, .1 * g), 'spine': (-.08 - .05 * cos(2 * p), -.05 * g, -.1 * g), 'neck': (.12 * sin(p + 1), .12 * g, 0), 'head': (-.1 * cos(p), .2 * sin(p + .6), .1 * g),
            'legU+': (.5 * g, 0, 0), 'legL+': (-.75 * max(0, cos(p)), 0, 0), 'foot+': (-.2 * g + .3 * max(0, cos(p)), 0, 0), 'legU-': (-.38 * g - .05, 0, 0), 'legL-': (-.4 * max(0, -cos(p)) - .1, 0, 0), 'foot-': (.2 * g, 0, 0),
            'armU+': (-.38 * g, .1, 0), 'armL+': (.2 + .15 * sin(p - 1), 0, 0), 'hand+': (.2 * sin(p - 2), 0, 0), 'armU-': (.42 * g + .1, -.1, 0), 'armL-': (.25 - .15 * sin(p - 1), 0, 0), 'hand-': (-.2 * sin(p - 2), 0, 0)}
    def freeze(t):  # held by the light, arms half raised, twitching
        i = round(t * 6); tw = [0, .28, -.16, .05, -.34, .12][i % 6]; k = [0, .5, 1, .3, -.6, .8][i % 6] * .05
        return {'spine': (.12 + k * .5, 0, 0), 'neck': (.1, tw * .5, tw * .6), 'head': (.1 + k, tw, tw * .5), 'armU+': (.55 + k, .28, 0), 'armL+': (.95 - k, 0, 0), 'hand+': (.4 + k * 3, 0, 0), 'armU-': (.4 - k, -.32, 0), 'armL-': (1.15 + k, 0, 0), 'hand-': (.5 - k * 3, 0, 0), 'legU+': (.15, 0, 0), 'legL-': (-.12, 0, 0)}
    def lunge(t):
        e = min(1, t * 1.6); b = sin(min(1, t * 1.25) * pi)
        return {'root': (-.12 * e, 0, 0), 'spine': (-.35 * e, 0, 0), 'neck': (.35 * e, 0, 0), 'head': (.5 * e, .15 * b, 0), 'legU+': (.75 * e, 0, 0), 'legL+': (-.3 * e, 0, 0), 'legU-': (-.65 * e, 0, 0), 'legL-': (-.2 * e, 0, 0),
            'armU+': (1.5 * e, .35 * (1 - e), 0), 'armL+': (.55 * e + .5 * b, 0, 0), 'hand+': (.7 * b, 0, 0), 'armU-': (1.35 * e, -.35 * (1 - e), 0), 'armL-': (.6 * e + .4 * b, 0, 0), 'hand-': (.7 * b, 0, 0)}
    return r, dict(px=192, units=2.4, dirs=8, anims={'freeze': (6, 5, freeze, 8), 'walk': (10, 9, walk, 8), 'lunge': (6, 14, lunge, 8)}), {'eyes': [.61, .046, 1.33]}

def survivor():
    coat = mat('coat', (.10, .105, .08), (.27, .25, .17), 13, .5); trousers = mat('trousers', (.05, .055, .065), (.13, .14, .16), 16, .5); boots = mat('boots', (.035, .025, .02), (.11, .075, .05), 14, .5); face = mat('face', (.5, .33, .25), (.68, .47, .37), 9, .15)
    pack = mat('pack', (.13, .07, .035), (.3, .17, .09), 15, .6); strap = mat('strap', (.03, .022, .016), (.08, .055, .035), 20, .4); metal = mat('metal', (.05, .05, .055), (.14, .14, .15), 20, .2); lamp = mat('lamp', (1, .9, .7), (1, .95, .8), 1, 0, 0, (1, .85, .55)); hair = mat('hair', (.03, .02, .015), (.09, .06, .04), 40, .8)
    r = Rig(sided({'root': (None, (0, 0, .78), (0, 0, .84)), 'spine': ('root', (0, 0, .85), (.01, 0, 1.08)), 'chest': ('spine', (.01, 0, 1.08), (.02, 0, 1.28)), 'head': ('chest', (.02, 0, 1.34), (.04, 0, 1.55)),
        'legU+': ('root', (0, .085, .76), (.02, .095, .43)), 'legL+': ('legU+', (.02, .095, .43), (-.02, .1, .1)), 'foot+': ('legL+', (-.02, .1, .09), (.13, .11, .04)),
        'armU+': ('chest', (.01, .19, 1.25), (-.01, .25, .98)), 'armL+': ('armU+', (-.01, .25, .98), (.1, .24, .76)),
        'armU-': ('chest', (.01, -.19, 1.25), (.02, -.25, 1.0)), 'armL-': ('armU-', (.02, -.25, 1.0), (.3, -.17, .98))}))
    r.j['armU-'] = ('chest', (.01, -.19, 1.25), (.02, -.25, 1.0)); r.j['armL-'] = ('armU-', (.02, -.25, 1.0), (.3, -.17, .98)); r.j['armU+'] = ('chest', (.01, .19, 1.25), (-.01, .25, .98)); r.j['armL+'] = ('armU+', (-.01, .25, .98), (.1, .24, .76))
    C = [(chain([((0, 0, .8), (.17, .21)), ((0, 0, .95), (.15, .19)), ((.01, 0, 1.12), (.17, .22)), ((.01, 0, 1.25), (.13, .19)), ((.02, 0, 1.33), .09)]), ['root', 'spine', 'chest'])]
    for i in range(16):  # skirt of the coat, in folds
        a = i / 16 * 2 * pi; x, y = .15 * cos(a), .19 * sin(a); f = 1.12 + .1 * (i % 2); C.append((chain([((x * .9, y * .9, .9), .06), ((x * f, y * f, .7), .058), ((x * f * 1.12, y * f * 1.08, .53), .045)]), ['root', 'legU+' if y > 0 else 'legU-']))
    C += [(chain([((.0, .15, 1.26), .095), ((.0, .22, 1.18), .082), ((-.01, .26, .98), .07), ((.05, .255, .86), .062), ((.09, .245, .79), .06)]), ['armU+', 'armL+']), (chain([((.0, -.15, 1.26), .095), ((.01, -.22, 1.18), .082), ((.03, -.255, 1.0), .072), ((.16, -.215, .985), .064), ((.25, -.185, .98), .06)]), ['armU-', 'armL-'])]
    C += [(chain([((.11 * cos(a), .125 * sin(a), 1.31 + .02 * cos(a)), .05) for a in [i / 10 * 2 * pi for i in range(11)]]), ['chest'])]  # hood, down, round the neck
    C += [(ball((-.12, 0, 1.3), .1, (.8, 1.25, .75)), ['chest'])]
    r.add(C, coat, .013, .008, .06, 3)
    r.add([(chain([((0, q * .085, .78), .1), ((.02, q * .095, .5), .075), ((.02, q * .095, .4), .07), ((0, q * .1, .22), .062)]), ['legU' + k, 'legL' + k]) for q, k in ((1, '+'), (-1, '-'))], trousers, .013, .006)
    r.add([(chain([((0, q * .1, .26), .068), ((-.02, q * .1, .12), .062), ((.0, q * .1, .06), .062), ((.1, q * .11, .045), .055), ((.15, q * .112, .035), .035)]), ['legL' + k, 'foot' + k]) for q, k in ((1, '+'), (-1, '-'))], boots, .011, .004)
    r.add([(ball((.045, 0, 1.47), .098, (1, .86, 1.2)), ['head']), (ball((.075, 0, 1.395), .055, (1, .95, .9)), ['head']), (ball((.142, 0, 1.455), .02, (1, .8, 1.4)), ['head']), (chain([((.02, 0, 1.3), .055), ((.03, 0, 1.42), .055)]), ['head']), (ball((.12, .235, .74), .045, (1.2, .8, 1)), ['armL+']), (ball((.31, -.165, .98), .048, (1.2, .9, 1)), ['armL-'])], face, .009, .002)
    r.add([(ball((.015, 0, 1.525), .112, (1.05, .95, .78)), ['head']), (ball((-.035, 0, 1.46), .098, (.85, .95, 1.1)), ['head'])] + [(ball((.03 * i, .05 * sin(i * 2.4), 1.6), .035), ['head']) for i in range(-3, 4)], hair, .009, .008, .03, 2)
    r.add([(ball((-.235, 0, 1.08), .16, (.68, 1.05, 1.25)), ['chest']), (ball((-.3, 0, .99), .1, (.7, 1.2, .8)), ['chest']), (chain([((-.23, -.17, 1.3), .05), ((-.23, .17, 1.3), .05)]), ['chest'])], pack, .013, .006, .05)
    r.add([(chain([((-.14, q * .11, 1.31), .022), ((.03, q * .13, 1.36), .022), ((.16, q * .125, 1.22), .022), ((.15, q * .15, 1.05), .022), ((-.05, q * .2, .95), .022)]), ['chest']) for q in (1, -1)] + [(chain([((.18 * cos(a), .215 * sin(a), .84), .024) for a in [i / 12 * 2 * pi for i in range(13)]]), ['root'])], strap, .009, .002)
    r.add([(tube((.27, -.165, .985), (.44, -.165, .985), .027), ['armL-']), (tube((.43, -.165, .985), (.48, -.165, .985), .04), ['armL-'])], metal, 0)
    r.add([(tube((.479, -.165, .985), (.486, -.165, .985), .034), ['armL-'])], lamp, 0)
    def gait(t, k, lean):
        p = t * 2 * pi; g = sin(p); c = cos(p)
        return {'root': (-lean * .3, .03 * g, .1 * k * g), 'spine': (-lean * .5, 0, -.12 * k * g), 'chest': (-lean * .3, 0, -.08 * k * g), 'head': (lean * .7, 0, .05 * g), 'legU+': (.95 * k * g + .08, 0, 0), 'legL+': (-1.5 * k * max(0, c) - .12, 0, 0), 'foot+': (.25 * k * -g, 0, 0),
            'legU-': (-.95 * k * g + .08, 0, 0), 'legL-': (-1.5 * k * max(0, -c) - .12, 0, 0), 'foot-': (.25 * k * g, 0, 0), 'armU+': (-1. * k * g, .05, 0), 'armL+': (.5 * k + .3 * k * max(0, -g), 0, 0), 'armU-': (.12 * k * g, 0, 0), 'armL-': (lean * .8, 0, -.05 * g)}
    def idle(t): b = sin(t * 2 * pi); return {'spine': (.012 * b - .04, 0, 0), 'chest': (.03 * b - .05, 0, 0), 'head': (-.02 * b + .05, 0, 0), 'armU+': (-.04 * b, .03 + .02 * b, 0), 'armL+': (.12, 0, 0), 'legU+': (.09, .03, 0), 'legL+': (-.14, 0, 0), 'legU-': (-.06, -.03, 0), 'legL-': (-.1, 0, 0)}
    def fall(t):
        e = t * t * (3 - 2 * t); k = min(1, t * 2.2)
        return {'root': (-1.35 * e, .25 * e, .3 * e), 'spine': (-.3 * k * (1 - e), 0, 0), 'chest': (-.2 * k * (1 - e), .1, 0), 'head': (-.4 * k + .7 * e, .3 * e, 0), 'legU+': (.9 * k * (1 - e) + .15 * e, 0, 0), 'legL+': (-1.5 * k * (1 - e) - .5 * e, 0, 0), 'legU-': (.6 * k * (1 - e) - .1 * e, 0, 0), 'legL-': (-1.4 * k * (1 - e) - .1 * e, 0, 0), 'armU+': (1.6 * e, .6 * e, 0), 'armL+': (.5 * k, 0, 0), 'armU-': (1.2 * e, -.5 * e, 0), 'armL-': (-.5 * k, 0, 0)}
    return r, dict(px=160, units=2.1, dirs=16, anims={'idle': (4, 1.6, idle, 16), 'walk': (10, 13, lambda t: gait(t, .5, .1), 16), 'run': (8, 15, lambda t: gait(t, .85, .4), 16), 'fall': (6, 9, fall, 8)}), {'lamp': [.48, -.165, .985]}

rig, spec, extra = {'weeper': weeper, 'survivor': survivor}[WHO]()
AZ, EL = math.radians(-45), math.radians(ELEV); d = Vector((cos(AZ) * cos(EL), sin(AZ) * cos(EL), sin(EL)))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = spec['units']; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
FOOT = .2  # the feet stand this far up the frame
up = Vector((-cos(AZ) * sin(EL), -sin(AZ) * sin(EL), cos(EL))); co.location = up * spec['units'] * (.5 - FOOT) + d * 20; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x = sc.render.resolution_y = spec['px']; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
tmp = tempfile.mkdtemp(); jobs, rows, n = [], {}, 0
for name, (count, fps, fn, dirs) in spec['anims'].items():
    rows[name] = {'at': n, 'frames': count, 'fps': fps, 'dirs': dirs}; loop = name in ('walk', 'run', 'idle')
    for k in range(dirs):
        for f in range(count): jobs.append((n, fn, f / count if loop else f / max(1, count - 1) if name != 'freeze' else f / 6, k / dirs * 2 * pi)); n += 1
if TEST: jobs = [j for j in jobs if any(j[0] == r['at'] + k * r['frames'] + f for r in rows.values() for k, f in ((0, 0), (r['dirs'] // 8, r['frames'] // 2), (r['dirs'] // 4, r['frames'] - 1), (r['dirs'] // 2, 1), (r['dirs'] * 3 // 4, r['frames'] // 3)))]
files = {}
for normals in (0, 1):
    show(normals); sc.view_settings.view_transform = 'Raw' if normals else 'Standard'; sc.cycles.samples = 8 if normals else 20; sc.cycles.use_denoising = not normals; sc.render.resolution_percentage = 50 if normals else 100
    for i, fn, t, h in jobs:
        rig.pose(fn(t), heading=h); sc.render.filepath = f'{tmp}/{normals}-{i:04d}.png'; bpy.ops.render.render(write_still=True); files[normals, i] = sc.render.filepath
slots = len(jobs) if TEST else n; cols = min(4096 // spec['px'], slots); lines = math.ceil(slots / cols)
for normals in (0, 1):
    px = spec['px'] // (2 if normals else 1); sheet = Image.new('RGBA' if not normals else 'RGB', (cols * px, lines * px), (0, 0, 0, 0) if not normals else (128, 128, 255))
    for s, j in enumerate(jobs):
        im = Image.open(files[normals, j[0]]).convert('RGBA'); k = s if TEST else j[0]; sheet.paste(im, (k % cols * px, k // cols * px), im if normals else None)
    if TEST: sheet.save(f'{OUT}/{WHO}{"-n" if normals else ""}.png')
    else: sheet.save(f'{OUT}/{WHO}{"-n" if normals else ""}.webp', quality=82, method=6)
print('ROW', json.dumps({'file': f'{WHO}.webp', 'normals': f'{WHO}-n.webp', 'px': spec['px'], 'cols': cols, 'rows': lines, 'units': spec['units'], 'foot': FOOT, **extra, 'anims': rows}))
