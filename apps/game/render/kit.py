"""Shapes, photographed surfaces and lights shared by every scene. Sizes are metres."""
import math
import os
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

CACHE = Path(os.environ.get("SCENE_CACHE", "cache"))
_mats: dict = {}
_models: dict = {}


def reset(samples=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for m in ("cycles", "io_scene_gltf2"):
        bpy.ops.preferences.addon_enable(module=m)
    _mats.clear()
    _models.clear()
    random.seed(7)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.samples = samples
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.015
    c.max_bounces = 7
    c.diffuse_bounces = 4
    c.glossy_bounces = 4
    c.transmission_bounces = 6
    c.transparent_max_bounces = 12
    c.sample_clamp_indirect = 4
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 0.6
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "16"
    s.view_settings.view_transform = "AgX"
    s.world = bpy.data.worlds.new("world")
    s.world.use_nodes = True
    return s


# ---------- surfaces ----------
def _new(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    return m, t, t.nodes["Principled BSDF"]


def rgb(h):
    """A screen colour such as 0xb01016, as light."""
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(f(((h >> s) & 255) / 255) for s in (16, 8, 0)) + (1,)


def plain(color, rough=0.5, metal=0.0, coat=0.0, wear=0.25, bump=0.0, scale=60.0, glow=0.0, clear=0.0, thin=0.0):
    """One colour, with patchy shine so that it never looks factory new."""
    key = ("plain", color, rough, metal, coat, wear, bump, scale, glow, clear, thin)
    if key in _mats:
        return _mats[key]
    m, t, b = _new("plain")
    n, l = t.nodes, t.links
    b.inputs["Base Color"].default_value = rgb(color)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.15
    b.inputs["Transmission Weight"].default_value = clear
    b.inputs["Roughness"].default_value = rough
    if thin:
        b.inputs["Subsurface Weight"].default_value = thin
        b.inputs["Subsurface Radius"].default_value = (0.004, 0.003, 0.002)
    if glow:
        b.inputs["Emission Color"].default_value = rgb(color)
        b.inputs["Emission Strength"].default_value = glow
    if wear or bump:
        co = n.new("ShaderNodeTexCoord")
        a = n.new("ShaderNodeTexNoise")
        a.inputs["Scale"].default_value = scale
        a.inputs["Detail"].default_value = 8
        a.inputs["Roughness"].default_value = 0.65
        l.new(co.outputs["Object"], a.inputs["Vector"])
        r = n.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.3, 0.7
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = max(0.02, rough - wear * 0.6), min(1, rough + wear)
        l.new(a.outputs["Fac"], r.inputs["Value"])
        l.new(r.outputs["Result"], b.inputs["Roughness"])
        if bump:
            u = n.new("ShaderNodeBump")
            u.inputs["Strength"].default_value = bump
            u.inputs["Distance"].default_value = 0.0004
            l.new(a.outputs["Fac"], u.inputs["Height"])
            l.new(u.outputs["Normal"], b.inputs["Normal"])
    _mats[key] = m
    return m


def photo(name, size=1.0, tint=None, rough=1.0, bump=1.0, turn=0.0, metal=0.0, coat=0.0, shift=(0, 0, 0), dark=1.0):
    """A photographed surface laid over the object from all sides; `size` is how many metres one picture covers."""
    key = ("photo", name, size, tint, rough, bump, turn, metal, coat, shift, dark)
    if key in _mats:
        return _mats[key]
    m, t, b = _new(name)
    n, l = t.nodes, t.links
    co, mp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / size,) * 3
    mp.inputs["Rotation"].default_value = (0, 0, turn) if not isinstance(turn, tuple) else turn
    mp.inputs["Location"].default_value = shift
    l.new(co.outputs["Object"], mp.inputs["Vector"])
    folder = CACHE / "surfaces" / name

    def image(kind, data=True):
        x = n.new("ShaderNodeTexImage")
        x.image = bpy.data.images.load(str(folder / f"{kind}.jpg"), check_existing=True)
        x.image.colorspace_settings.name = "Non-Color" if data else "sRGB"
        x.projection = "BOX"
        x.projection_blend = 0.15
        l.new(mp.outputs["Vector"], x.inputs["Vector"])
        return x

    c = image("color", False).outputs["Color"]
    if tint or dark != 1:
        x = n.new("ShaderNodeMix")
        x.data_type = "RGBA"
        x.blend_type = "MULTIPLY"
        x.inputs["Factor"].default_value = 1
        l.new(c, x.inputs["A"])
        k = rgb(tint) if tint else (1, 1, 1, 1)
        x.inputs["B"].default_value = tuple(v * dark for v in k[:3]) + (1,)
        c = x.outputs["Result"]
    l.new(c, b.inputs["Base Color"])
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.2
    if (folder / "rough.jpg").exists():
        x = n.new("ShaderNodeMath")
        x.operation = "MULTIPLY"
        x.use_clamp = True
        x.inputs[1].default_value = rough
        l.new(image("rough").outputs["Color"], x.inputs[0])
        l.new(x.outputs["Value"], b.inputs["Roughness"])
    if bump and (folder / "bump.jpg").exists():
        u = n.new("ShaderNodeBump")
        u.inputs["Strength"].default_value = min(1, bump)
        u.inputs["Distance"].default_value = 0.012 * size * max(1, bump)
        l.new(image("bump").outputs["Color"], u.inputs["Height"])
        l.new(u.outputs["Normal"], b.inputs["Normal"])
    _mats[key] = m
    return m


def glow(color, power):
    key = ("glow", color, power)
    if key not in _mats:
        m = bpy.data.materials.new("glow")
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        e, o = t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeOutputMaterial")
        e.inputs["Color"].default_value = rgb(color) if isinstance(color, int) else (*color, 1)
        e.inputs["Strength"].default_value = power
        t.links.new(e.outputs[0], o.inputs[0])
        _mats[key] = m
    return _mats[key]


# ---------- shapes ----------
def _object(name, mesh, mat, at, rot, up):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = rot
    o.parent = up
    if mat:
        mesh.materials.append(mat)
    return o


def _smooth(mesh, angle=40):
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=math.radians(angle))


def empty(at=(0, 0, 0), rot=(0, 0, 0), up=None):
    o = bpy.data.objects.new("group", None)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.parent = at, rot, up
    return o


def box(w, d, h, mat, at=(0, 0, 0), rot=(0, 0, 0), r=0.002, up=None, steps=3):
    """Width x, depth y, height z, middle at `at`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, w * 0.49, d * 0.49, h * 0.49), segments=steps, profile=0.5, affect="EDGES")
    me = bpy.data.meshes.new("box")
    bm.to_mesh(me)
    bm.free()
    _smooth(me)
    return _object("box", me, mat, at, rot, up)


def lathe(profile, mat, at=(0, 0, 0), rot=(0, 0, 0), up=None, n=48, angle=35):
    """Turn (radius, height) points round the z axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        rings.append([bm.verts.new((0, 0, z))] if r <= 0 else [bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) > 2:
                bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("lathe")
    bm.to_mesh(me)
    bm.free()
    _smooth(me, angle)
    return _object("lathe", me, mat, at, rot, up)


def rod(r, h, mat, at=(0, 0, 0), rot=(0, 0, 0), edge=None, up=None, n=48):
    """Cylinder along z with softened ends."""
    e = min(r, h / 2) * 0.12 if edge is None else edge
    return lathe([(0, -h / 2), (r - e, -h / 2), (r, -h / 2 + e), (r, h / 2 - e), (r - e, h / 2), (0, h / 2)], mat, at, rot, up, n)


def tube(points, r, mat, up=None, closed=False, soft=True, n=6):
    """A round wire, pipe or cable through the points."""
    cu = bpy.data.curves.new("tube", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = n
    cu.resolution_u = 10
    cu.use_fill_caps = True
    if soft:
        s = cu.splines.new("BEZIER")
        s.bezier_points.add(len(points) - 1)
        for p, q in zip(s.bezier_points, points):
            p.co = q
            p.handle_left_type = p.handle_right_type = "AUTO"
    else:
        s = cu.splines.new("POLY")
        s.points.add(len(points) - 1)
        for p, q in zip(s.points, points):
            p.co = (*q, 1)
    s.use_cyclic_u = closed
    o = bpy.data.objects.new("tube", cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat)
    o.parent = up
    return o


def sheet(w, h, mat, at=(0, 0, 0), rot=(0, 0, 0), up=None, cuts=0, shape=None):
    """Flat piece in x and y; `shape(x, y)` gives its height."""
    bm = bmesh.new()
    nx = ny = cuts or 1
    v = [[bm.verts.new(((i / nx - 0.5) * w, (j / ny - 0.5) * h, 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    uv = bm.loops.layers.uv.new("uv")
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
            for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                lp[uv].uv = (a / nx, b / ny)
    if shape:
        for q in bm.verts:
            q.co.z = shape(q.co.x, q.co.y)
    bm.normal_update()
    me = bpy.data.meshes.new("sheet")
    bm.to_mesh(me)
    bm.free()
    _smooth(me, 60)
    return _object("sheet", me, mat, at, rot, up)


def words(text, size, mat, at=(0, 0, 0), rot=(0, 0, 0), up=None, deep=0.0):
    cu = bpy.data.curves.new("words", "FONT")
    cu.body = text
    cu.size = size
    cu.extrude = deep
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.materials.append(mat)
    o = bpy.data.objects.new("words", cu)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.parent = at, rot, up
    return o


def holes(o, cutters, edge=0.0003):
    """Cut shapes out of an object, and soften the new edges a little."""
    for c in cutters:
        x = o.modifiers.new("cut", "BOOLEAN")
        x.operation = "DIFFERENCE"
        x.solver = "EXACT"
        x.object = c
        c.hide_render = True
        c.display_type = "WIRE"
    b = o.modifiers.new("edge", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = edge, 2, "ANGLE", math.radians(48)
    w = o.modifiers.new("flat", "WEIGHTED_NORMAL")
    w.keep_sharp = False
    w.weight = 100
    return o


# ---------- scanned things ----------
def model(name, at=(0, 0, 0), rot=(0, 0, 0), size=1.0, pick=None, up=None, move=True):
    """A scanned object. `pick` chooses parts by name; with `move` its base sits in the middle of `at`."""
    if name not in _models:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(CACHE / "models" / name / f"{name}.gltf"))
        _models[name] = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()
        for o in _models[name]:
            o["rest"] = [x for r in o.matrix_world for x in r]
            o.hide_render = True
    holder = empty(at, rot, up)
    holder.scale = (size,) * 3
    out = []
    for o in _models[name]:
        if o.type != "MESH" or (pick and not pick(o.name)):
            continue
        c = o.copy()
        bpy.context.scene.collection.objects.link(c)
        r = o["rest"]
        c.parent = None
        c.matrix_world = Matrix([r[i * 4:i * 4 + 4] for i in range(4)])
        c.hide_render = False
        out.append(c)
    if not out:
        raise ValueError(f"{name}: nothing picked from {[o.name for o in _models[name]]}")
    pts = [c.matrix_world @ Vector(v) for c in out for v in c.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    off = Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)) if move else Vector())
    for c in out:
        m = off @ c.matrix_world
        c.parent = holder
        c.matrix_parent_inverse = Matrix()
        c.matrix_basis = m
    holder["parts"] = [c.name for c in out]
    return holder


def parts(holder):
    return [bpy.data.objects[n] for n in holder["parts"]]


def repaint(holder, mat):
    for o in parts(holder):
        o.data = o.data.copy()
        o.data.materials.clear()
        o.data.materials.append(mat)
    return holder


# ---------- light ----------
def lamp(kind, at, power, color=(1, 1, 1), size=0.1, look=None, up=None, spread=None, cone=None):
    d = bpy.data.lights.new("lamp", kind)
    d.energy = power
    d.color = color
    if kind == "AREA":
        d.size = size
        if spread:
            d.spread = spread
    elif kind == "SUN":
        d.angle = size
    else:
        d.shadow_soft_size = size
    if kind == "SPOT":
        d.spot_size, d.spot_blend = cone or (1.0, 0.6)
    o = bpy.data.objects.new("lamp", d)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.parent = at, up
    if look is not None:
        o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


def sky(name=None, power=1.0, turn=0.0, color=(0.05, 0.07, 0.12), seen=True, tint=None):
    """Light from all round: a photographed sky, or one colour."""
    t = bpy.context.scene.world.node_tree
    t.nodes.clear()
    b, o = t.nodes.new("ShaderNodeBackground"), t.nodes.new("ShaderNodeOutputWorld")
    b.inputs["Strength"].default_value = power
    b.inputs["Color"].default_value = (*color, 1)
    if name:
        e, m, c = t.nodes.new("ShaderNodeTexEnvironment"), t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeTexCoord")
        e.image = bpy.data.images.load(str(CACHE / "skies" / f"{name}.hdr"), check_existing=True)
        m.inputs["Rotation"].default_value = (0, 0, turn)
        t.links.new(c.outputs["Generated"], m.inputs["Vector"])
        t.links.new(m.outputs["Vector"], e.inputs["Vector"])
        out = e.outputs["Color"]
        if tint:
            x = t.nodes.new("ShaderNodeMix")
            x.data_type = "RGBA"
            x.blend_type = "MULTIPLY"
            x.inputs["Factor"].default_value = 1
            x.inputs["B"].default_value = (*tint, 1)
            t.links.new(out, x.inputs["A"])
            out = x.outputs["Result"]
        t.links.new(out, b.inputs["Color"])
    t.links.new(b.outputs[0], o.inputs[0])
    bpy.context.scene.world.cycles_visibility.camera = seen


def turned(at, rot):
    return Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
