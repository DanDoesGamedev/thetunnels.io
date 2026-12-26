"""Building blocks for the sprite models in cast.py: a Blender scene, noisy materials, simple shapes and a jointed rig.
Angles are radians; x is forward, y left, z up; one unit is one tile."""
import bpy, math, numpy as np
from mathutils import Vector, Matrix, kdtree
import addon_utils
sin, cos, pi = math.sin, math.cos, math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.film_transparent = True
sc.render.use_persistent_data = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 1
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0

# ---- materials: noise colour and bump fixed to the rest pose, so the skin does not crawl when limbs move ----
MATS = []
def mat(name, c1, c2, scale, bump=.4, sss=0, emit=None, tone=False):  # tone: the player chooses this colour, so it goes in the mask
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
    mask = n.new('ShaderNodeEmission'); mask.inputs[0].default_value = (1, 1, 1, 1) if tone else (0, 0, 0, 1)
    MATS.append((m, em, b, mask)); return m
def show(kind):  # 0: colour, 1: normals, 2: the mask of what the player colours
    for m, em, b, mask in MATS: m.node_tree.links.new((b, em, mask)[kind].outputs[0], m.node_tree.nodes['Material Output'].inputs[0])

# ---- shapes ----
def chain(pts):
    me = bpy.data.meshes.new('c'); me.from_pydata([p for p, _ in pts], [(i, i + 1) for i in range(len(pts) - 1)], [])
    o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); o.modifiers.new('s', 'SKIN')
    for i, (_, r) in enumerate(pts): me.skin_vertices[0].data[i].radius = (r, r) if not isinstance(r, tuple) else r
    me.skin_vertices[0].data[0].use_root = True; s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = 2; return o
def ball(p, r, s=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=20, ring_count=14); o = bpy.context.object; o.scale = s; bpy.context.view_layer.update(); return o
def film(outline):  # a flat shape with no thickness, such as a wing
    me = bpy.data.meshes.new('w'); c = np.mean(outline, 0); me.from_pydata([tuple(c)] + list(outline), [], [(0, i + 1, (i + 1) % len(outline) + 1) for i in range(len(outline))])
    o = bpy.data.objects.new('w', me); sc.collection.objects.link(o); return o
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
    def pose(s, rot, root=(0, 0, 0), heading=0):  # rot: joint -> (swing forward, lean left, twist). '_z': float at this height instead of standing on the ground
        M = {}; lift, piece = rot.get('_z'), rot.get('_piece')
        for n, (par, pos, _) in s.j.items():
            a, b, c = rot.get(n, (0, 0, 0)); R = Matrix.Rotation(c, 4, 'Z') @ Matrix.Rotation(b, 4, 'X') @ Matrix.Rotation(-a, 4, 'Y')
            loc = Matrix.Translation(pos) @ R @ Matrix.Translation(-Vector(pos)); M[n] = (M[par] @ loc) if par else loc
        A = np.array([np.array(M[n]) for n in s.j]); out = []
        for o, co, W in s.parts:
            h = np.c_[co, np.ones(len(co))]; out.append(np.einsum('vj,jab,vb->va', W, A, h)[:, :3])
        if piece is not None: out = [v - [0, 0, 30 * piece] for v in out]  # sprites made of several pieces keep them 30 tiles apart
        low = min(v[:, 2].min() for v in out) if lift is None else -lift; H = np.array(Matrix.Rotation(heading, 3, 'Z'))
        for (o, _, _), v in zip(s.parts, out):
            v = (v + np.array([root[0], root[1], root[2] - low])) @ H.T; o.data.vertices.foreach_set('co', v.astype('f').ravel()); o.data.update()

def sided(d):  # mirror 'x+' joints to 'x-'
    out = {}
    for n, (p, a, b) in d.items():
        if n.endswith('+'):
            for q, k in ((1, '+'), (-1, '-')): out[n[:-1] + k] = ((p[:-1] + k if p.endswith('+') else p), (a[0], a[1] * q, a[2]), (b[0], b[1] * q, b[2]))
        else: out[n] = (p, a, b)
    return out
