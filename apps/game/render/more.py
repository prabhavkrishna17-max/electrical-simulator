"""Levels 11 to 20: ten more places. `on` says whether there is power. STEP[0] turns the moving parts."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

import board
import kit as k
from places import COOL, TUBE, WARM, bucket, bulb_lamp, lota, pillar, room, shelf, start, tube_light, tumbler, water_tank, window

pi, rad = math.pi, math.radians
STEP = [0]
BELT, WHEEL_STEPS = 10, 8  # steps after which the belt and the mill wheel look the same again
WEAK = [False]  # too little voltage: the lamp glows but the pump stands still


def again(o, at, rot=(0, 0, 0), s=1.0, up=None):
    """The same shape once more, without using more memory."""
    c = o.copy()
    bpy.context.scene.collection.objects.link(c)
    c.location, c.rotation_euler, c.parent = at, rot, up
    c.scale = (s,) * 3 if not isinstance(s, tuple) else s
    c.hide_render = False
    return c


def proto(o):
    """A shape that is only there to be repeated."""
    o.hide_render = True
    return o


def flat(verts, faces, mat, at=(0, 0, 0), rot=(0, 0, 0), up=None, smooth=False):
    me = bpy.data.meshes.new("flat")
    me.from_pydata(verts, [], faces)
    if smooth:
        k._smooth(me, 60)
    return k._object("flat", me, mat, at, rot, up)


def leaf(color, dark=1.0):
    """Green that lets some light through."""
    m = bpy.data.materials.new("leaf")
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    c = tuple(v * dark for v in k.rgb(color)[:3]) + (1,)
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = 0.42
    tr, mix, out = t.nodes.new("ShaderNodeBsdfTranslucent"), t.nodes.new("ShaderNodeMixShader"), t.nodes["Material Output"]
    tr.inputs["Color"].default_value = tuple(min(1, v * 1.5) for v in c[:3]) + (1,)
    mix.inputs[0].default_value = 0.3
    t.links.new(b.outputs[0], mix.inputs[1]), t.links.new(tr.outputs[0], mix.inputs[2]), t.links.new(mix.outputs[0], out.inputs[0])
    return m


def frond(mat, long=2.8, n=34, droop=0.55, seed=0):
    """One leaf of a coconut palm, along x."""
    rnd = random.Random(seed)
    v, f = [], []
    at = lambda t: Vector((long * t * (1 - 0.16 * t * t), 0, long * (0.34 * t - (0.34 + droop) * t * t)))
    for i in range(n):
        t = 0.1 + 0.88 * i / n
        p, q = at(t), at(t + 0.013)
        w = 0.62 * math.sin(pi * min(1, 0.16 + 0.86 * t)) ** 0.7 * (0.9 + rnd.random() * 0.2)
        for s in (-1, 1):
            tip = p + Vector((0.34 * w + 0.08, s * w * 0.86, -0.32 * w - rnd.random() * 0.12))
            mid = (p + tip) / 2 + Vector((0.012, 0, 0.05))
            j = len(v)
            v += [p, q, mid + Vector((0.026, 0, 0)), tip, mid]
            f += [(j, j + 1, j + 2, j + 4), (j + 4, j + 2, j + 3)]
    o = flat(v, f, mat)
    k.tube([tuple(at(t / 8)) for t in range(9)], 0.016, k.plain(0x8C9A4A, 0.6), up=o, n=2)
    return o


def palm(x, y, h, lean=0.0, turn=0.0, s=1.0, seed=1):
    rnd = random.Random(seed)
    g = k.empty((x, y, 0), (0, 0, turn))
    top = (lean, 0, h)
    pts = [(lean * (t / 10) ** 1.7, 0, h * t / 10) for t in range(11)]
    k.tube(pts, 0.11 * s, k.photo("wood_table_worn", 0.7, tint=0xB8AFA2, bump=1), up=g)
    mats = [leaf(0x3E7A2E), leaf(0x55892F), leaf(0x2F6428)]
    kinds = [proto(frond(m, 2.7 * s, seed=i + seed)) for i, m in enumerate(mats)]
    for q in kinds:
        q.children[0].hide_render = True
    for i in range(20):
        a, up_ = i * 2.4 + rnd.random() * 0.4, 0.75 - 1.35 * i / 20 + rnd.random() * 0.15
        c = again(kinds[i % 3], top, (0, -up_, a), 0.85 + rnd.random() * 0.25, g)
        r = again(kinds[i % 3].children[0], (0, 0, 0), up=c)
        r.matrix_parent_inverse.identity()
    for i in range(6):
        a = i * 1.05
        k.lathe([(0, -0.13), (0.09, -0.08), (0.12, 0), (0.08, 0.1), (0, 0.13)], k.plain(0x6E8A2C, 0.45), (top[0] + 0.2 * math.cos(a), 0.2 * math.sin(a), h - 0.2 - 0.06 * (i % 2)), up=g, n=16)
    return g


def beads(points, step, one, up=None, jitter=0.0):
    """Little lamps along a line, one every `step` metres."""
    rnd = random.Random(3)
    left = 0.0
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        long = (b - a).length
        t = left
        while t < long:
            p = a.lerp(b, t / long)
            again(one, tuple(p + Vector((rnd.random() - 0.5, 0, rnd.random() - 0.5)) * jitter), up=up)
            t += step
        left = t - long


def moon(power, at, look, size=5, color=(0.42, 0.58, 1.0)):
    return k.lamp("AREA", at, power, color, size, look=look)


# ---------- 11. the temple tower ----------
def temple(on):
    eye, pitch = (0, 0, 1.3), 1
    root = start(eye, pitch)
    k.sky("solitude_night", 0.42, turn=1.1, tint=(0.55, 0.66, 1.4))
    k.sheet(160, 160, k.photo("granite_tile", 2.4, dark=0.8), (0, 70, 0), cuts=1)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1)
    y, stone = 28.5, k.photo("painted_plaster_wall", 1.6, tint=0xEAD9B4)
    trim = k.photo("painted_plaster_wall", 1.4, tint=0xC96B4E)
    paints = [k.plain(c, 0.5, coat=0.2, wear=0.25, bump=0.2, scale=20) for c in (0xD9483B, 0x2D8BC0, 0xE9B02B, 0x3F9A63, 0xD7739C, 0xEDE3CC, 0x7D59A6)]
    gold, dark = k.plain(0xE0AE3E, 0.25, 1.0, wear=0.12), k.plain(0x17120E, 0.8)
    one = proto(k.lathe([(0, -0.075), (0.05, -0.05), (0.07, 0), (0.05, 0.05), (0, 0.075)], k.glow((1.0, 0.56, 0.2), 30) if on else k.plain(0xC9C2B0, 0.3, coat=0.4), n=10))
    doll = proto(k.lathe([(0, 0), (0.16, 0), (0.13, 0.12), (0.19, 0.42), (0.12, 0.6), (0.06, 0.66), (0.1, 0.74), (0.1, 0.84), (0.05, 0.95), (0, 1.08)], paints[0], n=12))
    dolls = []
    for m in paints:
        d = proto(again(doll, (0, 0, 0)))
        d.data = d.data.copy()
        d.data.materials.clear()
        d.data.materials.append(m)
        dolls.append(d)
    z = 0.0
    k.box(10.6, 6, 4.6, k.photo("granite_tile", 2.0, tint=0xC9B79C), (0, y + 3, 2.3), r=0.03)
    z = 4.6
    tiers = [(9.4, 1.95), (8.3, 1.8), (7.25, 1.65), (6.25, 1.5), (5.3, 1.35)]
    for i, (w, h) in enumerate(tiers):
        f = y + 0.45 * i  # each storey steps back
        d = 5.2 - 0.7 * i
        k.box(w, d, h, stone, (0, f + d / 2, z + h / 2), r=0.02)
        k.box(w + 0.5, d + 0.5, 0.17, trim, (0, f + d / 2, z + 0.085), r=0.05)
        k.box(w + 0.62, d + 0.6, 0.2, paints[(i * 2 + 1) % 7], (0, f + d / 2, z + h - 0.06), r=0.07)
        n = 2 * round(w / 1.05) + 1
        for j in range(n):  # pillars, and painted figures between them
            x = (j - (n - 1) / 2) * w / n
            if abs(x) < 0.62:
                continue
            if j % 2:
                k.box(0.17, 0.2, h - 0.35, paints[(i + j) % 7], (x, f - 0.06, z + h / 2), r=0.03)
                k.box(0.27, 0.27, 0.1, gold, (x, f - 0.08, z + h - 0.27), r=0.03)
            else:
                again(dolls[(i * 3 + j) % 7], (x, f - 0.18, z + 0.17), (0, 0, j), h * 0.62)
        k.box(0.98, 0.3, h * 0.74, trim, (0, f - 0.05, z + h * 0.47), r=0.04)
        k.box(0.62, 0.34, h * 0.56, k.glow((1.0, 0.55, 0.2), 5) if on else dark, (0, f - 0.06, z + h * 0.42), r=0.02)
        for s in (-1, 1):  # little roofs at the corners
            g = k.empty((s * (w / 2 - 0.35), f, z + h))
            k.lathe([(0.34, 0), (0.36, 0.1), (0.3, 0.32), (0.14, 0.5), (0, 0.55)], paints[(i + 2) % 7], up=g, n=20)
            k.lathe([(0.06, 0.5), (0.09, 0.6), (0.02, 0.72), (0, 0.86)], gold, up=g, n=12)
        edge = f - 0.36
        beads([(-w / 2 - 0.3, edge, z + h + 0.06), (w / 2 + 0.3, edge, z + h + 0.06)], 0.27, one)
        for s in (-1, 1):
            beads([(s * (w / 2 + 0.05), f - 0.14, z + 0.25), (s * (w / 2 + 0.05), f - 0.14, z + h - 0.2)], 0.27, one)
        beads([(-0.52, f - 0.24, z + 0.25), (-0.52, f - 0.24, z + h * 0.84), (0.52, f - 0.24, z + h * 0.84), (0.52, f - 0.24, z + 0.25)], 0.25, one)
        z += h
    # the barrel roof with its golden pots
    f, w = y + 2.6, 4.7
    r = 1.15
    k.lathe([(0, -w / 2), (r, -w / 2), (r * 1.03, -w / 2 + 0.12), (r, -w / 2 + 0.25), (r, w / 2 - 0.25), (r * 1.03, w / 2 - 0.12), (r, w / 2), (0, w / 2)], paints[5], (0, f, z + 0.15), (0, pi / 2, 0), n=48)
    for j in range(9):
        a = rad(12 + j * 19.5)
        k.box(w - 0.3, 0.07, 0.07, paints[(j * 2) % 7], (0, f - (r + 0.01) * math.cos(a), z + 0.15 + (r + 0.01) * math.sin(a)), (a, 0, 0), r=0.02)
    for s in (-1, 1):
        k.lathe([(0, -0.1), (r * 1.25, -0.1), (r * 1.28, 0), (r * 1.25, 0.1), (0, 0.1)], paints[2], (s * w / 2, f, z + 0.3), (0, pi / 2, 0), n=40)
        beads([(s * (w / 2), f - r * 1.32 * math.cos(a), z + 0.3 + r * 1.32 * math.sin(a)) for a in [pi * i / 14 for i in range(15)]], 0.25, one)
    beads([(-w / 2, f - r - 0.1, z + 0.35), (w / 2, f - r - 0.1, z + 0.35)], 0.27, one)
    beads([(-w / 2, f - 0.1, z + r + 0.28), (w / 2, f - 0.1, z + r + 0.28)], 0.27, one)
    for j in range(7):
        k.lathe([(0.05, 0), (0.17, 0.1), (0.2, 0.24), (0.1, 0.4), (0.15, 0.5), (0.05, 0.62), (0.03, 0.8), (0, 1.0)], gold, ((j - 3) * 0.66, f, z + r + 0.1), n=24)
    # the wall, the lane and its trees
    wall = k.photo("painted_plaster_wall", 1.0, tint=0xF1EDE2)
    red = k.photo("painted_plaster_wall", 1.0, tint=0xB4382C)
    for s in (-1, 1):
        for j in range(18):
            k.box(0.62, 0.5, 3.4, red if j % 2 else wall, (s * (5.6 + j * 0.62), y + 0.8, 1.7), r=0)
        beads([(s * 5.4, y + 0.5, 3.5), (s * 16, y + 0.5, 3.5)], 0.3, one)
    palm(-7.4, 25, 9.6, 1.1, 0.5, 1.15, 3)
    palm(8.0, 27, 11.2, -1.0, 0.2, 1.15, 5)
    palm(-11.5, 36, 12.5, 0.9, 0.0, 1.2, 8)
    if on:
        for i, (w, h) in enumerate(tiers):
            k.lamp("AREA", (0, y - 2.6, 5.4 + i * 1.75), 95, (1.0, 0.62, 0.28), 4.5, look=(0, y + 1, 5.6 + i * 1.75))
        k.lamp("AREA", (0, 9, 7), 260, WARM, 3, look=(0, 24, 0))
    moon(5200, (-22, 4, 26), (0, y, 8), 8)
    moon(700, (7, -2, 7), (0, 8, 1), 4)


# ---------- 12. the pump in the rice field ----------
def paddy(x0, x1, y0, y1, gap, seed=4, tall=0.42):
    """Rows of young rice in shallow water."""
    rnd = random.Random(seed)
    kinds = []
    for q in range(5):
        v, f = [], []
        for i in range(22):
            a, r, h = rnd.random() * 2 * pi, rnd.random() * 0.03, tall * (0.65 + rnd.random() * 0.45)
            dx, dy, out = math.cos(a), math.sin(a), 0.05 + rnd.random() * 0.13
            w = 0.0045
            j = len(v)
            for t in (0, 0.4, 0.75, 1):
                cx, cy, cz = r * dx + out * dx * t * t, r * dy + out * dy * t * t, h * (t - 0.18 * t * t * t)
                ww = w * (1 - t * 0.85)
                v += [(cx - dy * ww, cy + dx * ww, cz), (cx + dy * ww, cy - dx * ww, cz)]
            f += [(j + s, j + s + 1, j + s + 3, j + s + 2) for s in (0, 2, 4)]
        kinds.append(proto(flat(v, f, leaf([0x5E9A2C, 0x6EA832, 0x4F8A2A, 0x7DB13A, 0x5C9430][q]))))
    y = y0
    while y < y1:
        g = gap * (1 + max(0, y - 6) * 0.05)
        lim = min(x1, 0.36 * (y + 1.2)), max(x0, -0.36 * (y + 1.2))
        x = lim[1]
        while x < lim[0]:
            again(kinds[rnd.randrange(5)], (x + rnd.random() * gap * 0.3, y + rnd.random() * gap * 0.3, 0), (0, 0, rnd.random() * 6.28), (0.85 + rnd.random() * 0.3) * (1 + max(0, y - 6) * 0.02))
            x += g
        y += g


def gush(at, reach, fall, r, seed, mat):
    """A thick, white-streaked jet of water that leaves a pipe towards +x and falls."""
    rnd = random.Random(11)
    bm = bmesh.new()
    n, m = 46, 40
    rings = []
    ph = seed * 2 * pi / 8
    for i in range(n + 1):
        t = i / n
        ring = []
        for j in range(m):
            a = j * 2 * pi / m
            q = r * (1 - 0.1 * t) * (1 + (0.05 + 0.13 * t) * math.sin(5 * a + t * 17 - ph) + (0.04 + 0.1 * t) * math.sin(9 * a - t * 31 + 2 * ph) + 0.09 * t * math.sin(t * 46 - 3 * ph + 2 * a))
            # around the falling line
            sl = math.atan2(2 * fall * t, reach)
            ring.append(bm.verts.new((at[0] + reach * t + q * math.cos(a) * math.sin(sl), at[1] + q * math.sin(a), at[2] - fall * t * t + q * math.cos(a) * math.cos(sl))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("gush")
    bm.to_mesh(me), bm.free()
    k._smooth(me, 180)
    k._object("gush", me, mat, (0, 0, 0), (0, 0, 0), None)
    foam = k.plain(0xF4FAFA, 0.5, bump=1, scale=160, thin=0.3)
    drop = proto(k.lathe([(0, -1), (0.7, -0.7), (1, 0), (0.7, 0.7), (0, 1)], k.plain(0xEAF4F6, 0.08, clear=0.6, wear=0), n=10, angle=180))
    x, y, z = at[0] + reach, at[1], at[2] - fall
    rnd = random.Random(seed * 5 + 1)
    for i in range(230):
        a, q, h = rnd.random() * 6.28, rnd.random() ** 0.6 * 0.3, rnd.random()
        again(drop, (x + q * math.cos(a), y + q * math.sin(a) * 0.8, z + 0.2 * h * (1 - q * 2.4)), s=0.002 + 0.006 * rnd.random() ** 2)
    for i in range(26):
        a, q = rnd.random() * 6.28, rnd.random() * 0.17
        k.lathe([(0, 0.03), (0.04, 0.024), (0.07, 0.006), (0.08, -0.01)], foam, (x + q * math.cos(a), y + q * math.sin(a) * 0.8, z - 0.005), n=18, angle=180).scale = (0.6 + rnd.random() * 0.8,) * 3


def farm(on):
    eye, pitch = (0, 0, 1.75), -24
    root = start(eye, pitch)
    k.sky("solitude_night", 0.5, turn=2.6, tint=(0.62, 0.7, 1.35))
    mud = k.photo("brown_mud", 1.6, rough=0.8)
    k.sheet(200, 200, k.photo("leafy_grass", 3, dark=0.35), (0, 110, -0.06), cuts=1)
    k.sheet(9, 8, mud, (0, 2, 0.02), cuts=1)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.62, deep=0.12)
    # water stands between the plants
    k.sheet(60, 34, k.plain(0x29301F, 0.04, coat=1, wear=0.02), (0, 23.2, -0.01), cuts=1)
    paddy(-14, 14, 6.4, 26, 0.17)
    for y in (6.05, 13.2, 21.5):
        k.box(60, 0.42, 0.24, mud, (0, y, 0.05), r=0.1)
    # the old cement tank
    stone, rim = k.photo("dirty_concrete", 1.3, dark=1.25), k.photo("dirty_concrete", 1.0, dark=1.5)
    cx, cy, w, d, h = 0.36, 3.3, 1.6, 1.25, 0.9
    for x, y, a, b in ((cx - w / 2, cy, 0.14, d), (cx + w / 2, cy, 0.14, d), (cx, cy - d / 2, w + 0.14, 0.14), (cx, cy + d / 2, w + 0.14, 0.14)):
        k.box(a, b, h, stone, (x, y, h / 2), r=0.012)
        k.box(a + 0.05, b + 0.05, 0.06, rim, (x, y, h + 0.02), r=0.015)
    water = k.plain(0x7FAAA6, 0.03, coat=1, wear=0, clear=0.45)
    top = h - 0.09
    ph = STEP[0] * 2 * pi / 8
    sx, sy = 0.24, cy
    k.sheet(w, d, water, (cx, cy, top), cuts=110, shape=(lambda a, b: 0.012 * math.sin(math.hypot(a + cx - sx, b) * 42 - ph) * math.exp(-math.hypot(a + cx - sx, b) * 2.2) + 0.004 * math.sin(a * 31 + b * 17 + ph)) if on and not WEAK[0] else None)
    k.box(w, d, 0.02, k.plain(0x2E3A2C, 0.8), (cx, cy, 0.3), r=0)
    # the thick pipe out of the well
    iron, blue = k.plain(0x8E9698, 0.42, 0.8, bump=0.35, wear=0.3, scale=40), k.plain(0x1E63A8, 0.4, coat=0.3, wear=0.25, bump=0.3)
    px, pz = -0.8, 1.42
    k.rod(0.085, pz - 0.1, iron, (px, cy, (pz - 0.1) / 2))
    k.tube([(px, cy, pz - 0.14), (px, cy, pz - 0.05), (px + 0.09, cy, pz + 0.045), (px + 0.2, cy, pz + 0.045)], 0.088, blue)
    k.rod(0.085, 0.46, iron, (px + 0.4, cy, pz + 0.045), (0, pi / 2, 0))
    for x, z, r in ((px, pz - 0.13, (0, 0, 0)), (px + 0.2, pz + 0.045, (0, pi / 2, 0))):
        k.lathe([(0.085, -0.02), (0.135, -0.02), (0.135, 0.02), (0.085, 0.02)], blue, (x, cy, z), r, n=48)
        for i in range(6):
            a = i * pi / 3
            p = (0.112 * math.cos(a), 0.112 * math.sin(a))
            k.rod(0.012, 0.06, iron, (x + p[0], cy + p[1], z) if r == (0, 0, 0) else (x, cy + p[0], z + p[1]), r, n=6)
    k.box(0.62, 0.62, 0.1, stone, (px, cy, 0.05), r=0.01)
    mouth = (px + 0.63, cy, pz + 0.045)
    if on and not WEAK[0]:
        gush(mouth, sx - mouth[0] + 0.12, mouth[2] - top, 0.074, STEP[0], k.plain(0xD6E8EA, 0.06, clear=0.55, wear=0.02))
    else:
        for i in range(3):
            k.lathe([(0, -0.012), (0.008, -0.006), (0.006, 0.004), (0, 0.016)], water, (mouth[0] - 0.005, cy - 0.03 + 0.03 * i, mouth[2] - 0.1 - 0.05 * i), n=12)
    # the hut with its bulb
    lime = k.photo("damaged_plaster", 2.0, tint=0xE8DCC2)
    k.box(1.5, 1.4, 2.0, lime, (-1.95, 6.6, 1.0), r=0.02)
    for i in range(9):
        k.box(1.9, 0.24, 0.03, k.photo("clay_roof_tiles_02", 0.9), (-1.95, 5.75 + i * 0.215, 2.06 + 0.05 * i), (0.22, 0, 0), r=0.004)
    k.box(0.62, 0.05, 1.5, k.photo("blue_metal_plate", 0.9, rough=1.2), (-1.75, 5.88, 0.75), r=0.004)
    bulb_lamp((-1.0, 5.55, 1.66), on, 14 if WEAK[0] else 120, cord=0.3)
    # poles with the long wire that comes from the house far away
    wood = k.photo("wood_table_worn", 0.7)
    poles = [(-1.05, 6.9, 3.6), (0.4, 14, 4.2), (2.6, 23, 4.4), (5.6, 34, 4.6), (9.4, 47, 4.8), (14, 62, 5)]
    for x, y, z in poles:
        k.rod(0.05 + y * 0.0012, z, wood, (x, y, z / 2), n=12)
        k.box(0.5, 0.06, 0.06, wood, (x, y, z - 0.18), r=0.005)
    for q in (-0.2, 0.2):
        for (a, b, c), (d_, e, f) in zip(poles, poles[1:]):
            k.tube([(a + q + (d_ - a) * t, b + (e - b) * t, c - 0.12 + (f - c) * t - 0.42 * 4 * t * (1 - t)) for t in [i / 14 for i in range(15)]], 0.008 + b * 0.0004, k.plain(0x0A0A0B, 0.6), n=2)
    g = k.empty((15.5, 66, 0))
    k.box(6, 5, 3, lime, (0, 2, 1.5), up=g)
    k.box(7, 6, 0.2, k.photo("clay_roof_tiles_02", 1.2), (0, 1, 3.4), (0.3, 0, 0), up=g)
    k.box(0.9, 0.1, 1.0, k.glow((1.0, 0.62, 0.28), 14), (-1, -0.55, 1.6), up=g)
    for x, y, h, l, s in ((-6.5, 30, 8.5, 0.8, 2), (-3.4, 38, 10.5, -0.7, 4), (1.6, 44, 9, 0.8, 6), (6.6, 41, 10, 0.9, 7), (11.5, 52, 11.5, -0.9, 9), (-10, 44, 11, 1.0, 12), (20, 60, 11, 0.6, 13)):
        palm(x, y, h, l, s, 1.2, s)
    for x, y, s in ((-22, 80, 3), (-9, 88, 3.4), (6, 92, 3), (24, 86, 3.6), (38, 84, 3)):
        k.model("shrub_01", (x, y, 0), (0, 0, x), s * 5)
    k.model("metal_jug", (0.42, 2.3, 0.02), (0, 0, 0.8), 1.5)
    if on and not WEAK[0]:
        k.lamp("AREA", (-1.1, 2.2, 2.7), 46, WARM, 0.5, look=(0.1, 3.4, 0.9))
        k.lamp("AREA", (-1.0, 5.3, 2.4), 60, WARM, 0.4, look=(0.8, 9, 0))
    moon(60, (3.2, 0.2, 4), (0, 4, 0.8), 1.6)
    moon(2600, (14, 6, 16), (0, 16, 0), 7)


# ---------- 13. the staircase ----------
def stairs(on):
    eye, pitch = (0, 0, 1.45), -7
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    wall, low = k.photo("painted_plaster_wall", 2.1, tint=0xF0DDA8), k.photo("painted_plaster_wall", 2.1, tint=0x3F7F74)
    oxide = k.photo("scuffed_cement", 1.7, tint=0xC4543F, rough=0.42, coat=0.35)
    room(5.6, 5.0, 5.2, wall, oxide, low=(1.1, low))
    board.table(root, eye, k.photo("wood_table_worn", 0.8))
    n, rise, go, deep, x0, y1 = 17, 0.19, 0.235, 1.05, -2.45, 5.0
    side = k.photo("painted_plaster_wall", 2.0, tint=0xE9D39A)
    wood = k.photo("wood_table_001", 0.7, dark=1.5, coat=0.3)
    for i in range(n):  # the steps climb along the back wall, from left to right
        x, z = x0 + i * go, (i + 1) * rise
        k.box(go + 0.03, deep + 0.05, 0.045, oxide, (x + go / 2 - 0.012, y1 - deep / 2 - 0.025, z - 0.0225), r=0.012)
        k.box(go, deep, rise, k.photo("scuffed_cement", 1.7, tint=0xD98568, rough=0.6), (x + go / 2, y1 - deep / 2, z - rise / 2 - 0.03), r=0.002)
    # the slab under them
    a = math.atan2(rise, go)
    v = [(x0, z) for z in (0, 0.02)]
    xs, xe = x0 + 0.35, x0 + n * go
    f, b = y1 - deep, y1
    poly = [(x0, 0), (x0 + go, 0), (xe, n * rise - 0.28 - rise), (xe, n * rise - 0.03), (x0, rise - 0.03)]
    zig = [(x0, 0.0)] + [p for i in range(n) for p in ((x0 + i * go, (i + 1) * rise - 0.04), (x0 + (i + 1) * go, (i + 1) * rise - 0.04))] + [(xe, n * rise - 0.42), (x0 + 0.42, 0.0)]
    bm = bmesh.new()
    vs = [bm.verts.new((x, f - 0.004, z)) for x, z in zig]
    face = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, deep, 0), verts=[q for q in ex["geom"] if isinstance(q, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("slab")
    bm.to_mesh(me), bm.free()
    k._object("slab", me, side, (0, 0, 0), (0, 0, 0), None)
    # iron bars and a wooden rail
    iron = k.plain(0x20242A, 0.42, 0.6, bump=0.2)
    yb = f + 0.07
    for i in range(n):
        for q in (0.06, 0.175):
            x = x0 + i * go + q
            z = (i + 1) * rise
            k.rod(0.0085, 0.86 + q / go * rise - 0.04, iron, (x, yb, z + (0.86 + q / go * rise - 0.04) / 2), n=10)
        x = x0 + i * go + 0.118
        k.lathe([(0.022, -0.004), (0.03, -0.004), (0.03, 0.004), (0.022, 0.004)], k.plain(0xC9A24A, 0.3, 1), (x, yb, (i + 1) * rise + 0.42), (pi / 2, 0, 0), n=20)
    rail = [(x0 + t * go, yb, rise + 0.9 + t * rise) for t in (-0.2, n + 0.2)]
    m, L = [(p + q) / 2 for p, q in zip(*rail)], math.dist(*rail)
    k.box(L, 0.065, 0.05, wood, m, (0, -a, 0), r=0.016)
    k.box(0.11, 0.11, 1.18, wood, (x0 - 0.08, yb, 0.59), r=0.012)
    k.lathe([(0.05, 0), (0.07, 0.02), (0.075, 0.07), (0.05, 0.12), (0, 0.135)], wood, (x0 - 0.08, yb, 1.18), n=32)
    # the upper floor
    k.box(1.6, 1.2, 0.16, side, (xe + 0.8, y1 - 0.55, n * rise - 0.08), r=0.004)
    # family pictures climb with the steps
    rnd = random.Random(2)
    for i, (x, z, w, h, c) in enumerate(((-1.35, 2.18, 0.3, 0.38, 0x6B4A2B), (-0.72, 2.62, 0.36, 0.28, 0x2A2A2C), (0.06, 3.2, 0.3, 0.38, 0x8A6A2E))):
        k.box(w + 0.06, 0.025, h + 0.06, k.plain(c, 0.35, coat=0.4), (x, y1 - 0.013, z), r=0.006)
        k.box(w, 0.006, h, k.photo("rough_linen", 0.3, tint=[0x9CB7C9, 0xD9C39A, 0xC98F7C][i], dark=1.3), (x, y1 - 0.028, z), r=0)
        for q, s in ((-0.07, 1.0), (0.06, 0.86)):  # two people, only as shapes
            k.lathe([(0, 0), (0.032 * s, 0), (0.032 * s, 0.002), (0, 0.002)], k.plain(0x6B4630, 0.8), (x + q, y1 - 0.031, z + 0.05 * s), (pi / 2, 0, 0), n=24)
            k.box(0.1 * s, 0.002, 0.12 * s, k.plain([0xB23A48, 0xE8E2D4, 0x2F6E8E][(i + (q > 0)) % 3], 0.8), (x + q, y1 - 0.0315, z - 0.045 * s), r=0.0008)
    bulb_lamp((0.72, 3.75, 2.2), on, 170, cord=2.8, size=1.25)
    k.model("potted_plant_02", (1.55, 3.9, 0), (0, 0, 1.0), 1.5)
    if on:
        k.lamp("AREA", (0.5, 1.6, 3.6), 60, WARM, 1.2, look=(0, 4.6, 1.5))
    k.lamp("AREA", (-2.3, 1.5, 3.4), 34, (0.42, 0.6, 1.0), 1.2, look=(0.4, 4.8, 1.8))
    k.lamp("AREA", (1.6, -0.9, 2.5), 14, (0.42, 0.58, 1.0), 1.2, look=(0, 3, 1.5))


# ---------- 14. the tea shop ----------
def mixer(at, on, turn=0.0):
    g = k.empty(at, (0, 0, turn))
    body, dark = k.plain(0xE9E7E0, 0.3, coat=0.5, wear=0.12), k.plain(0x1D1F24, 0.4, coat=0.3)
    k.lathe([(0, 0), (0.1, 0), (0.105, 0.012), (0.098, 0.1), (0.07, 0.125), (0, 0.125)], body, up=g, n=64)
    k.rod(0.02, 0.014, dark, (0, -0.1, 0.05), (pi / 2, 0, 0), up=g)
    k.lathe([(0.052, 0.12), (0.058, 0.135), (0.076, 0.32), (0.078, 0.325), (0.072, 0.325), (0.05, 0.14)], k.plain(0xC9CBCC, 0.16, 1, wear=0.12), up=g, n=64)
    k.lathe([(0.08, 0.325), (0.08, 0.345), (0.04, 0.352), (0.036, 0.375), (0, 0.378)], k.plain(0x23262C, 0.3, coat=0.4), up=g, n=48)
    k.tube([(0.07, 0, 0.3), (0.12, 0, 0.29), (0.125, 0, 0.2), (0.066, 0, 0.17)], 0.011, dark, up=g)
    return g


def fridge(at, w, h, d, color, on, glass=False, turn=0.0):
    g = k.empty(at, (0, 0, turn))
    paint = k.plain(color, 0.28, coat=0.6, wear=0.1)
    chrome = k.plain(0xD2D4D6, 0.18, 1, wear=0.08)
    if not glass:
        k.box(w, d, h, paint, (0, 0, h / 2), r=0.03, up=g, steps=5)
        for z0, z1 in ((0.05, h * 0.66), (h * 0.675, h - 0.02)):
            k.box(w - 0.004, 0.05, z1 - z0, paint, (0, -d / 2 - 0.02, (z0 + z1) / 2), r=0.02, up=g, steps=5)
            k.tube([(-w * 0.38, -d / 2 - 0.045, z0 + 0.12 if z0 > 0.5 else z1 - 0.34), (-w * 0.38, -d / 2 - 0.085, (z0 + 0.14) if z0 > 0.5 else z1 - 0.32), (-w * 0.38, -d / 2 - 0.085, (z0 + 0.3) if z0 > 0.5 else z1 - 0.12), (-w * 0.38, -d / 2 - 0.045, (z0 + 0.32) if z0 > 0.5 else z1 - 0.1)], 0.009, chrome, up=g)
        return g
    t = 0.05
    for s in (-1, 1):
        k.box(t, d, h, paint, (s * (w / 2 - t / 2), 0, h / 2), r=0.008, up=g)
        k.box(0.055, 0.035, h - 0.42, paint, (s * (w / 2 - 0.03), -d / 2 - 0.02, (h - 0.42) / 2 + 0.12), r=0.006, up=g)
    k.box(w, 0.03, h, paint, (0, d / 2 - 0.015, h / 2), r=0.004, up=g)
    k.box(w, d, 0.12, paint, (0, 0, 0.06), r=0.008, up=g)
    k.box(w, d + 0.04, 0.3, paint, (0, -0.01, h - 0.15), r=0.012, up=g)
    for z in (0.14, h - 0.33):
        k.box(w - 0.02, 0.035, 0.05, paint, (0, -d / 2 - 0.02, z), r=0.006, up=g)
    k.box(w - 2 * t, d - 0.05, 0.004, k.plain(0xF4F6F6, 0.4), (0, 0, h - 0.302), r=0, up=g)
    k.box(w - 2 * t, 0.004, h - 0.42, k.plain(0xF4F6F6, 0.4), (0, d / 2 - 0.035, (h - 0.42) / 2 + 0.12), r=0, up=g)
    glass_ = k.box(w - 0.1, 0.006, h - 0.46, k.plain(0xFFFFFF, 0.02, clear=1.0, wear=0), (0, -d / 2 - 0.02, (h - 0.42) / 2 + 0.12), r=0, up=g)
    glass_.visible_shadow = False
    k.tube([(w * 0.36, -d / 2 - 0.045, h * 0.45), (w * 0.36, -d / 2 - 0.08, h * 0.47), (w * 0.36, -d / 2 - 0.08, h * 0.63), (w * 0.36, -d / 2 - 0.045, h * 0.65)], 0.01, chrome, up=g)
    return g


def tea(on):
    eye, pitch = (0, 0, 1.42), -18
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    wall = k.photo("painted_plaster_wall", 1.8, tint=0x5FA9C4)
    room(3.4, 3.45, 2.6, wall, k.photo("scuffed_cement", 1.6, tint=0xB9A48E), low=(1.42, k.photo("square_tiles_03", 0.9, tint=0xF2E7CC)))
    wood = k.photo("wood_table_worn", 0.8)
    board.table(root, eye, wood, w=1.0, deep=0.2)
    top, y = 1.0, 2.85
    k.box(3.3, 0.72, 0.05, k.photo("granite_tile", 0.9, tint=0x8B8F92, rough=0.5, coat=0.3), (0, y + 0.02, top - 0.025), r=0.008)
    k.box(3.2, 0.6, 0.94, k.photo("blue_metal_plate", 0.9, rough=1.2), (0, y + 0.05, 0.475), r=0.004)
    # the brass boiler, the heart of every tea shop
    bx = -0.5
    brass = k.plain(0xC98E3A, 0.22, 1.0, wear=0.2, bump=0.15, scale=40)
    k.lathe([(0, 0), (0.14, 0), (0.14, 0.05), (0.125, 0.06), (0.16, 0.09), (0.172, 0.13), (0.172, 0.36), (0.16, 0.4), (0.1, 0.43), (0.09, 0.45), (0.05, 0.46), (0, 0.46)], brass, (bx, y, top), n=96, angle=50)
    for z in (0.13, 0.25, 0.36):
        k.lathe([(0.172, -0.007), (0.18, 0), (0.172, 0.007)], brass, (bx, y, top + z), n=96)
    k.lathe([(0.03, 0.45), (0.03, 0.5), (0.05, 0.505), (0.03, 0.53), (0, 0.535)], brass, (bx, y, top), n=40)
    k.rod(0.012, 0.06, brass, (bx - 0.02, y - 0.2, top + 0.12), (pi / 2, 0, 0))
    k.tube([(bx - 0.02, y - 0.225, top + 0.12), (bx - 0.02, y - 0.24, top + 0.115), (bx - 0.02, y - 0.243, top + 0.08)], 0.009, brass)
    k.box(0.05, 0.012, 0.012, k.plain(0x23262C, 0.4), (bx - 0.02, y - 0.2, top + 0.15), r=0.004)
    if on:
        k.rod(0.009, 0.006, k.glow((1, 0.2, 0.08), 26), (bx + 0.09, y - 0.147, top + 0.1), (pi / 2, 0, 0.6))
    # the oven, the mixer, the fridge
    k.model("vintage_microwave", (0.0, y + 0.09, top), (0, 0, 0.06), 0.46)
    mixer((0.39, y - 0.02, top), on, 0.5)
    fridge((0.86, 3.12, 0), 0.6, 1.62, 0.56, 0xB3262B, on)
    # tea glasses on a tray, buns in jars, bananas on a hook
    tin = k.plain(0xC9CBCC, 0.2, 1, wear=0.15)
    k.box(0.36, 0.2, 0.008, tin, (-0.2, y - 0.22, top + 0.004), r=0.003)
    glass, chai = k.plain(0xFFFFFF, 0.03, clear=1.0, wear=0), k.plain(0xB06A2C, 0.15, coat=0.6, wear=0)
    for i in range(6):
        p = (-0.33 + (i % 3) * 0.085 + 0.045, y - 0.25 + (i // 3) * 0.08, top + 0.008)
        q = k.lathe([(0, 0), (0.021, 0), (0.028, 0.078), (0.026, 0.078), (0.0195, 0.006), (0, 0.006)], glass, p, n=40)
        q.visible_shadow = False
        k.lathe([(0, 0.007), (0.0192, 0.007), (0.0245, 0.058), (0, 0.058)], chai, p, n=40)
    shelf((-0.1, 3.45, 1.78), 2.3, wood, 0.22)
    for i, c in enumerate((0xD9A050, 0xE9D9B0, 0xB4552E, 0xF0C060, 0x9A5A2A)):
        x = -0.98 + i * 0.235
        q = k.lathe([(0, 0), (0.08, 0), (0.088, 0.02), (0.088, 0.17), (0.06, 0.2), (0.057, 0.2), (0.084, 0.168), (0.084, 0.022), (0, 0.006)], glass, (x, 3.33, 1.78), n=56)
        q.visible_shadow = False
        k.lathe([(0.062, 0.195), (0.066, 0.2), (0.066, 0.225), (0.03, 0.232), (0, 0.232)], k.plain([0xC4282E, 0x2A5FB4][i % 2], 0.35, coat=0.4), (x, 3.33, 1.78), n=40)
        rnd = random.Random(i)
        for j in range(26):
            a, r = rnd.random() * 6.28, 0.062 * rnd.random() ** 0.5
            k.box(0.034, 0.034, 0.011, k.plain(c, 0.75, bump=0.6, scale=300), (x + r * math.cos(a), 3.33 + r * math.sin(a), 1.795 + 0.0052 * j), (rnd.random(), rnd.random(), rnd.random() * 6), r=0.004, steps=2)
    for s in (0, 1, 2):
        k.model("hamburger_buns", (0.42 + s * 0.02, 3.32 - 0.02 * s, 1.782 + 0.055 * s), (0, 0, 0.1 * s), 0.85)
    k.tube([(-0.86, 2.3, 2.6), (-0.86, 2.3, 1.74)], 0.004, wood)
    k.model("bananas", (-0.86, 2.3, 1.4), (0, 0, 0.3), 1.35, pick=lambda n: "bunch" in n)
    k.model("bananas", (-0.8, 2.26, 1.22), (0.1, 0, 2.2), 1.3, pick=lambda n: "bunch" in n)
    tube_light((-0.25, 3.43, 2.32), on, w=1.2, power=70)
    if on:
        k.lamp("AREA", (-0.2, 1.0, 2.5), 34, TUBE, 0.6, look=(0, 2.9, 1.0))
    k.lamp("AREA", (-1.3, 0.3, 2.3), 15, (0.42, 0.6, 1.0), 0.9, look=(0, 2.3, 1.1))
    k.lamp("AREA", (1.2, -0.6, 2.0), 8, (0.45, 0.6, 1.0), 0.8, look=(0, 2.0, 1))


# ---------- 15. the painted lorry ----------
def lorry(on):
    eye, pitch = (0, 0, 1.45), -13
    root = start(eye, pitch)
    k.sky("solitude_night", 0.4, turn=0.4, tint=(0.55, 0.66, 1.35))
    k.sheet(60, 80, k.photo("worn_asphalt", 2.6, rough=0.75, bump=0.6), (0, 34, 0), cuts=1)
    k.sheet(120, 120, k.photo("dirt_floor", 3.0, dark=0.8), (0, 70, -0.01), cuts=1)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1, deep=0.3)
    P = lambda c, r=0.3: k.plain(c, r, coat=0.5, wear=0.16, bump=0.1, scale=14)
    orange, yellow, blue, red, green, white, pink = P(0xE8641A), P(0xF2BC1E), P(0x1F63B4), P(0xC4222A), P(0x2E8B4E), P(0xF3EDDF), P(0xE05C92)
    chrome, black, rubber = k.plain(0xD5D7D9, 0.16, 1, wear=0.12), k.plain(0x111214, 0.5, coat=0.1), k.plain(0x17181A, 0.85, bump=0.6, scale=120)
    g = k.empty((0, 8.3, 0))
    f = 0.0
    w = 2.34
    k.box(w, 1.9, 1.02, orange, (0, 0.95, 1.12), r=0.05, up=g, steps=4)  # nose
    k.box(w - 0.06, 1.8, 0.95, orange, (0, 1.0, 2.08), r=0.06, up=g, steps=4)  # cabin
    k.box(w + 0.12, 5.4, 2.3, k.photo("wood_table_001", 1.2, tint=0xC98A4A, dark=1.2), (0, 4.8, 2.05), r=0.02, up=g)  # load body
    k.box(w + 0.16, 0.08, 2.36, blue, (0, 2.06, 2.05), r=0.02, up=g)
    # the crown over the cabin with its painted board
    k.box(w + 0.14, 0.9, 0.52, yellow, (0, 0.62, 2.86), r=0.05, up=g, steps=4)
    k.box(w - 0.12, 0.02, 0.34, red, (0, 0.165, 2.86), r=0.02, up=g)
    k.words("HAPPY JOURNEY", 0.215, white, (0, 0.152, 2.85), (pi / 2, 0, 0), up=g, deep=0.002)
    # windscreen in two panes, wipers, sun strip
    k.box(w - 0.16, 0.03, 0.74, black, (0, 0.095, 2.1), r=0.03, up=g)
    pane = k.plain(0x20303A, 0.05, coat=1, wear=0.02)
    for s in (-1, 1):
        k.box(w / 2 - 0.16, 0.03, 0.64, pane, (s * (w / 4 - 0.045), 0.083, 2.1), r=0.05, up=g)
        k.tube([(s * 0.12 - 0.05, 0.05, 1.78), (s * 0.12 - 0.42, 0.045, 2.08)], 0.009, black, up=g, soft=False)
        # mirrors, side lamps, headlamps
        k.tube([(s * (w / 2 - 0.02), 0.2, 2.35), (s * (w / 2 + 0.26), 0.02, 2.38), (s * (w / 2 + 0.26), 0.02, 1.9), (s * (w / 2 - 0.02), 0.2, 1.86)], 0.013, black, up=g, soft=False)
        k.box(0.2, 0.05, 0.36, black, (s * (w / 2 + 0.26), 0.02, 2.13), r=0.02, up=g)
        x = s * 0.86
        k.lathe([(0, 0.0), (0.2, 0.0), (0.21, 0.03), (0.19, 0.06), (0.17, 0.045)], chrome, (x, -0.0, 1.06), (pi / 2, 0, 0), up=g, n=64)
        k.lathe([(0, 0.03), (0.1, 0.035), (0.165, 0.045)], k.glow((1.0, 0.86, 0.62), 210) if on else k.plain(0xD9DEE2, 0.06, 0.3, coat=1, wear=0.03), (x, -0.004, 1.06), (pi / 2, 0, 0), up=g, n=64)
        if not on:
            k.lathe([(0, 0.05), (0.03, 0.04), (0.035, 0.0)], k.plain(0xF6F2E4, 0.15), (x, 0, 1.06), (pi / 2, 0, 0), up=g, n=24)
        k.lathe([(0, 0.0), (0.06, 0.0), (0.06, 0.03), (0, 0.045)], k.glow((1.0, 0.42, 0.06), 14) if on else k.plain(0xC25A12, 0.15, coat=1), (s * 1.06, 0.0, 1.32), (pi / 2, 0, 0), up=g, n=32)
        # tassels and a wheel
        k.lathe([(0, 0), (0.47, 0), (0.5, 0.05), (0.5, 0.25), (0.47, 0.3), (0, 0.3)], rubber, (s * (w / 2 - 0.02), 1.0, 0.5), (0, pi / 2, 0), up=g, n=64)
        for j in range(6):
            t = k.lathe([(0.012, 0), (0.03, -0.05), (0.036, -0.2), (0, -0.21)], [black, red][j % 2], (s * (0.62 + j * 0.09), -0.06, 0.62), up=g, n=14)
        # painted flowers
        for q, (px, pz, c) in enumerate(((0.55, 1.42, pink), (0.33, 1.26, white), (0.55, 1.16, yellow))):
            for j in range(8):
                a_ = j * pi / 4
                k.rod(0.03, 0.006, c, (s * px + 0.045 * math.cos(a_), -0.004, pz + 0.045 * math.sin(a_)), (pi / 2, 0, 0), up=g, n=18)
            k.rod(0.024, 0.01, [yellow, red, red][q], (s * px, -0.005, pz), (pi / 2, 0, 0), up=g, n=18)
            for j in (-1, 1):
                k.lathe([(0, -0.07), (0.022, -0.02), (0.02, 0.02), (0, 0.07)], green, (s * px + j * 0.1, -0.002, pz - 0.06), (0, j * 0.9, 0), up=g, n=12).scale = (1, 0.2, 1)
    # grille
    k.box(0.92, 0.03, 0.5, black, (0, 0.0, 1.06), r=0.02, up=g)
    for j in range(6):
        k.box(0.88, 0.04, 0.032, chrome, (0, -0.012, 0.87 + j * 0.077), r=0.01, up=g)
    k.lathe([(0, 0), (0.12, 0), (0.12, 0.014), (0.1, 0.024), (0, 0.026)], yellow, (0, -0.035, 1.06), (pi / 2, 0, 0), up=g, n=48)
    k.lathe([(0, 0.024), (0.06, 0.024), (0.05, 0.034), (0, 0.036)], red, (0, -0.035, 1.06), (pi / 2, 0, 0), up=g, n=48)
    # bands of colour, bumper with stripes, number plate
    k.box(w + 0.01, 0.03, 0.06, yellow, (0, 0.0, 1.57), r=0.01, up=g)
    k.box(w + 0.01, 0.03, 0.045, white, (0, 0.002, 1.635), r=0.01, up=g)
    k.box(w + 0.01, 0.03, 0.06, blue, (0, 0.0, 1.7), r=0.01, up=g)
    k.box(w + 0.16, 0.2, 0.27, yellow, (0, -0.06, 0.66), r=0.03, up=g)
    for j in range(13):
        k.box(0.09, 0.012, 0.3, black, (-1.2 + j * 0.2, -0.162, 0.66), (0, 0.6, 0), r=0, up=g) if abs(-1.2 + j * 0.2) > 0.36 and abs(-1.2 + j * 0.2) < 1.16 else None
    k.box(0.6, 0.02, 0.17, white, (0, -0.168, 0.66), r=0.01, up=g)
    k.words("TN 00 A 0024", 0.082, k.plain(0x111111, 0.5), (0, -0.18, 0.655), (pi / 2, 0, 0), up=g)
    # a garland of marigolds under the windscreen, lemon and chillies on the bumper
    from places import garland
    garland((-1.0, 8.2, 1.76), (1.0, 8.2, 1.76), 0.16, 40, 0.05, 4)
    k.lathe([(0, -0.035), (0.028, -0.01), (0.026, 0.02), (0, 0.035)], yellow, (0.0, -0.2, 0.44), up=g, n=20)
    for j in range(5):
        k.lathe([(0, -0.05), (0.008, -0.02), (0.008, 0.03), (0, 0.04)], green, (0.012 * (j - 2), -0.2, 0.37 - 0.01 * j), (0.3 * (j - 2), 0.3, 0), up=g, n=10)
    # the roadside eating place behind
    k.model("island_tree_01", (-6.8, 21, 0), (0, 0, 1), 1.5)
    k.model("island_tree_01", (10.5, 23, 0), (0, 0, 3), 1.4)
    k.model("old_tyre", (1.9, 7.2, 0.0), (0.0, 0, 0.3), 1.5)
    k.model("barrel_03", (-2.0, 8.0, 0.0), (0, 0, 0.3), 1.0)
    for x, y, h in ((-6, 24, 3.4), (5.4, 27, 3.2)):
        s = k.empty((x, y, 0))
        k.box(6, 4, h, k.photo("painted_plaster_wall", 2.4, tint=0x9CC4B4 if x < 0 else 0xE2B07A), (0, 2, h / 2), r=0.02, up=s)
        k.box(6.6, 1.6, 0.08, k.photo("clay_roof_tiles_02", 1.0), (0, -0.7, h - 0.3), (0.25, 0, 0), r=0.01, up=s)
        for q in (-1.6, 0.8):
            k.box(1.1, 0.06, 1.3, k.glow((1.0, 0.6, 0.26), 3.5), (q, -0.02, 1.5), up=s)
        k.lamp("POINT", (x, y - 1.2, 2.6), 130, WARM, 0.15)
    if on:
        for s in (-1, 1):
            k.lamp("SPOT", (s * 0.86, 8.2, 1.06), 900, (1.0, 0.86, 0.62), 0.12, look=(s * 0.7, 3, 0.1), cone=(1.5, 0.7))
        k.lamp("AREA", (0, 5.4, 0.25), 60, (1.0, 0.86, 0.62), 2.2, look=(0, 9.2, 1.4))
    moon(230, (-5, 2.5, 5.5), (0, 9.2, 1.6), 1.8)
    moon(70, (4.5, 4, 3), (0, 9.2, 1.4), 1.5)


# ---------- 16. the hot shower ----------
def bath(on):
    eye, pitch = (0, 0, 1.45), 1
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    tile = k.photo("square_tiles_03", 0.8, tint=0xD9ECEC, rough=0.5, coat=0.2)
    room(2.3, 2.3, 2.75, k.photo("painted_plaster_wall", 2.0, tint=0xE9EFEA), k.photo("floor_tiles_06", 1.2, rough=0.8), low=(2.18, tile))
    k.box(2.3, 0.02, 0.09, k.photo("square_tiles_03", 0.2, tint=0x2F7FA0, rough=0.5, coat=0.3), (0, 2.292, 2.17), r=0.002)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.62, deep=0.12)
    white, chrome = k.plain(0xF1F2F0, 0.25, coat=0.6, wear=0.08), k.plain(0xD5D7D9, 0.14, 1, wear=0.08)
    # the water heater
    gx, gz = -0.19, 2.12
    k.lathe([(0, -0.37), (0.08, -0.368), (0.17, -0.345), (0.205, -0.3), (0.212, -0.25), (0.212, 0.25), (0.205, 0.3), (0.17, 0.345), (0.08, 0.368), (0, 0.37)], white, (gx, 2.06, gz), (0, pi / 2, 0), n=96, angle=70)
    k.box(0.44, 0.05, 0.2, white, (gx, 2.27, gz), r=0.004)
    for x in (-0.25, 0.25):
        k.lathe([(0.213, -0.006), (0.2155, 0), (0.213, 0.006)], k.plain(0xBFC4C6, 0.3, 0.6), (gx + x, 2.06, gz), (0, pi / 2, 0), n=96)
    k.lathe([(0, 0.02), (0.05, 0.02), (0.055, 0.012), (0.055, 0)], k.plain(0x2A2D33, 0.35, coat=0.4), (gx + 0.12, 1.852, gz - 0.03), (pi / 2, 0, 0), n=48)
    k.box(0.006, 0.006, 0.035, k.plain(0xF6F3EA, 0.5), (gx + 0.12, 1.83, gz - 0.01), r=0)
    lit = k.glow((1.0, 0.16, 0.05), 40) if on else k.plain(0x4A1512, 0.2, coat=1)
    k.rod(0.013, 0.012, lit, (gx - 0.13, 1.848, gz - 0.02), (pi / 2, 0, 0))
    k.lathe([(0.013, 0), (0.02, 0), (0.018, 0.008), (0.013, 0.006)], chrome, (gx - 0.13, 1.852, gz - 0.02), (pi / 2, 0, 0), n=32)
    k.words("HOT WATER", 0.03, k.plain(0xA8231C, 0.5), (gx - 0.13, 1.849, gz + 0.028), (pi / 2, 0, 0))
    # its pipes: cold in, hot out, up to the shower
    for x, c in ((gx - 0.1, 0x2A6FC0), (gx + 0.03, 0xC4322A)):
        k.tube([(x, 2.12, gz - 0.2), (x, 2.13, gz - 0.29), (x, 2.24, gz - 0.36), (x, 2.27, gz - 0.62), (x, 2.27, gz - 1.0)], 0.0085, chrome)
        k.lathe([(0.012, -0.012), (0.016, -0.01), (0.016, 0.01), (0.012, 0.012)], k.plain(c, 0.35, coat=0.3), (x, 2.12, gz - 0.23), n=24)
    k.tube([(gx + 0.03, 2.27, gz - 0.75), (0.3, 2.27, gz - 0.78), (0.4, 2.27, gz - 0.74), (0.4, 2.27, 2.0), (0.4, 2.25, 2.16), (0.4, 2.12, 2.24), (0.4, 1.98, 2.21)], 0.0095, chrome)
    head = k.empty((0.4, 1.95, 2.185), (-0.5, 0, 0))
    k.lathe([(0.012, 0.03), (0.02, 0.02), (0.062, -0.004), (0.066, -0.016), (0.062, -0.02), (0, -0.02)], chrome, up=head, n=64)
    if on:
        drop = k.plain(0xE6F2F4, 0.05, clear=0.8, wear=0)
        rnd = random.Random(4 + STEP[0])
        for i in range(74):
            a, r = rnd.random() * 6.28, 0.055 * rnd.random() ** 0.5
            x, y = 0.4 + r * math.cos(a), 1.94 + r * math.sin(a)
            dx, dy = r * math.cos(a) * 0.8, -0.16 + r * math.sin(a) * 0.5
            z = 2.17
            pts = [(x + dx * t, y + dy * t, z - 0.05 * t - 1.5 * t * t) for t in (0, 0.25, 0.5, 0.75, 1)]
            k.tube(pts, 0.0011 + 0.0007 * rnd.random(), drop, n=2)
    # soap shelf, towel, bucket and mug
    k.box(0.3, 0.1, 0.008, k.plain(0xFFFFFF, 0.05, clear=0.7, wear=0), (-0.78, 2.24, 1.75), r=0.002)
    for x, c, h in ((-0.87, 0x3E8E6B, 0.17), (-0.78, 0xE8A81E, 0.13), (-0.69, 0xDB6A8E, 0.15)):
        k.lathe([(0, 0), (0.024, 0), (0.026, 0.006), (0.026, h * 0.72), (0.012, h * 0.82), (0.012, h * 0.98), (0, h)], k.plain(c, 0.35, coat=0.4), (x, 2.24, 1.754), n=32)
    from places import curtain
    k.rod(0.009, 0.7, chrome, (1.1, 1.55, 1.95), (pi / 2, 0, 0))
    curtain(1.085, 1.5, 1.96, 0.45, 0.85, k.photo("rough_linen", 0.25, tint=0xE8743A, dark=1.4, bump=0.5), 2, rot=pi / 2)
    bucket((0.4, 1.95, 0), 0x2B6BC4, 1.3, True)
    tube_light((-0.1, 2.27, 2.58), on, w=0.9, power=46)
    if on:
        k.lamp("AREA", (0.1, 0.4, 2.6), 20, TUBE, 0.6, look=(0, 2.0, 1.9))
    k.lamp("AREA", (-0.95, 0.3, 2.45), 11, (0.42, 0.6, 1.0), 0.7, look=(0.1, 2.1, 1.9))
    k.lamp("AREA", (0.8, -0.8, 1.9), 7, (0.45, 0.6, 1.0), 0.8, look=(0, 2.0, 1.6))


# ---------- 17. the village clinic ----------
def clinic(on):
    eye, pitch = (0, 0, 1.5), -15
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    room(4.0, 3.3, 2.75, k.photo("painted_plaster_wall", 2.0, tint=0xE6EDE4), k.photo("terrazzo_tiles", 1.4, rough=0.5, coat=0.2), low=(1.35, k.photo("painted_plaster_wall", 2.0, tint=0x5FA58F)))
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.9, deep=0.3)
    # the fridge for the medicines
    fx, fy, w, h, d = 0.02, 2.92, 0.78, 1.86, 0.6
    fridge((fx, fy, 0), w, h, d, 0xF2F4F4, on, glass=True)
    k.box(0.2, 0.006, 0.09, k.plain(0x0C0D10, 0.12, coat=0.6, wear=0.03), (fx + 0.2, fy - d / 2 - 0.034, h - 0.14), r=0.002)
    if on:
        k.words("4°C", 0.07, k.glow((0.3, 0.95, 1.0), 6), (fx + 0.2, fy - d / 2 - 0.039, h - 0.142), (pi / 2, 0, 0))
    cross = k.plain(0x1F8A57, 0.45, wear=0)  # green: the red cross is a protected sign
    k.box(0.12, 0.004, 0.036, cross, (fx - 0.22, fy - d / 2 - 0.034, h - 0.14), r=0.001)
    k.box(0.036, 0.004, 0.12, cross, (fx - 0.22, fy - d / 2 - 0.034, h - 0.14), r=0.001)
    glass, cap = k.plain(0xF4FAFA, 0.05, clear=0.8, wear=0), [k.plain(c, 0.35, coat=0.3) for c in (0xC4282E, 0x2A62B8, 0x3A9A5C, 0xE8A81E, 0x8A4FA0)]
    paper = k.plain(0xF4F1E8, 0.7, wear=0)
    vial = proto(k.lathe([(0, 0), (0.016, 0), (0.017, 0.003), (0.017, 0.045), (0.009, 0.055), (0.009, 0.062), (0, 0.062)], glass, n=20))
    wrap = proto(k.lathe([(0.0174, 0.01), (0.0174, 0.036)], paper, n=20))
    caps = [proto(k.lathe([(0, 0.076), (0.011, 0.075), (0.011, 0.06), (0, 0.06)], c, n=20)) for c in cap]
    rnd = random.Random(8)
    wire = k.plain(0xC9CDCF, 0.3, 0.8)
    for s, z in enumerate((0.34, 0.62, 0.86, 1.08, 1.3)):
        for q in range(13):
            k.rod(0.0025, w - 0.12, wire, (fx, fy - 0.2 + q * 0.034, z), (0, pi / 2, 0), n=6)
        if s % 2 == 0 or s == 3:
            for j in range(13):
                for r in range(4):
                    if rnd.random() < 0.08:
                        continue
                    p = (fx - 0.3 + j * 0.05, fy - 0.2 + r * 0.055, z + 0.003)
                    again(vial, p), again(wrap, p), again(caps[(j // 3 + s) % 5], p)
        else:
            for j in range(4):
                c = (0xF2F0EA, 0xCFE4EC, 0xF6D9C8, 0xD9ECD2)[j]
                bw = 0.14
                k.box(bw, 0.2, 0.11, k.plain(c, 0.7, wear=0.05), (fx - 0.255 + j * 0.17, fy - 0.1, z + 0.058), r=0.002)
                k.box(bw + 0.001, 0.002, 0.03, cap[j], (fx - 0.255 + j * 0.17, fy - 0.2008, z + 0.07), r=0)
    if on:
        for s in (-1, 1):
            k.box(0.012, 0.012, h - 0.5, k.glow((0.86, 0.95, 1.0), 12), (fx + s * (w / 2 - 0.062), fy - d / 2 + 0.035, h / 2 - 0.04), r=0)
        k.lamp("AREA", (fx, fy - 0.16, h - 0.34), 6, (0.86, 0.95, 1.0), 0.5, look=(fx, fy, 0.3))
        k.lamp("AREA", (fx, fy - d / 2 - 0.05, 1.3), 5, (0.86, 0.95, 1.0), 0.8, look=(fx, 0, 1.2))
    # the letters for testing the eyes, a clock, a curtain, a wheelchair
    k.box(0.44, 0.02, 0.7, paper, (-0.82, 3.285, 1.86), r=0.003)
    z = 2.1
    for i, (row, s) in enumerate((("E", 0.17), ("F P", 0.115), ("T O Z", 0.08), ("L P E D", 0.058), ("P E C F D", 0.043))):
        k.words(row, s, k.plain(0x111214, 0.6, wear=0), (-0.82, 3.273, z), (pi / 2, 0, 0))
        z -= s * 0.62 + 0.055
    from places import curtain
    chrome = k.plain(0xD5D7D9, 0.2, 1, wear=0.1)
    k.rod(0.012, 1.5, chrome, (1.35, 2.7, 2.12), (0, pi / 2, 0))
    curtain(1.35, 2.7, 2.11, 1.45, 1.75, k.photo("rough_linen", 0.4, tint=0x3FA38C, dark=1.5, bump=0.4), 9)
    k.model("wheelchair_01", (-1.05, 2.6, 0), (0, 0, 0.7), 1.0)
    k.model("medical_box", (0.02, 2.86, h + 0.01), (0, 0, 0.05), 0.8)
    tube_light((0.0, 3.28, 2.45), on, w=1.2, power=64)
    if on:
        k.lamp("AREA", (0.2, 1.0, 2.65), 34, TUBE, 0.8, look=(0, 3.0, 1.2))
    k.lamp("AREA", (-1.6, 0.8, 2.4), 22, (0.42, 0.6, 1.0), 1.0, look=(0, 3.0, 1.6))
    k.lamp("AREA", (1.4, -0.6, 2.0), 10, (0.45, 0.6, 1.0), 0.9, look=(0, 2.6, 1.3))


# ---------- 18. the biscuit factory ----------
GAP = 0.36


def factory(on):
    eye, pitch = (0, 0, 1.6), -25
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    room(9, 8.5, 4.4, k.photo("painted_plaster_wall", 2.6, tint=0xCFDDE2), k.photo("concrete_floor_worn_001", 2.4, tint=0xB9C7C0, rough=0.6), low=(1.5, k.photo("painted_plaster_wall", 2.6, tint=0x3E77A6)), ceiling=k.photo("box_profile_metal_sheet", 1.4))
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1, deep=0.3)
    steel, blue = k.plain(0xC2C6C8, 0.3, 0.95, wear=0.25, bump=0.15), k.plain(0x1F5F9E, 0.38, coat=0.3, wear=0.2)
    green = k.plain(0x1F6B4C, 0.62, wear=0.15, bump=0.4, scale=220)
    top, y, move = 1.06, 2.35, STEP[0] / BELT * GAP
    k.box(7, 0.5, 0.02, green, (0, y, top - 0.01), r=0.004)
    k.box(7, 0.5, 0.02, green, (0, y, top - 0.17), r=0.004)
    for q in (-0.275, 0.275):
        k.box(7, 0.045, 0.15, blue, (0, y + q, top - 0.075), r=0.006)
        k.rod(0.012, 7, steel, (0, y + q, top + 0.1), (0, pi / 2, 0), n=16)
        for i in range(15):
            k.rod(0.008, 0.12, steel, (-3.4 + i * 0.49, y + q, top + 0.05), n=10)
            k.rod(0.013, 0.012, steel, (-3.3 + i * 0.49, y + q - 0.026, top - 0.075), (pi / 2, 0, 0), n=6)
    for i in range(8):
        for q in (-0.24, 0.24):
            k.box(0.06, 0.06, top - 0.15, blue, (-3.2 + i * 0.92, y + q, (top - 0.15) / 2), r=0.006)
    # seams on the belt and the packets that ride on it
    for i in range(-10, 11):
        k.box(0.008, 0.49, 0.003, k.plain(0x14493A, 0.7), (i * GAP + move + 0.18, y, top + 0.001), r=0)
    foil = [k.plain(c, 0.26, coat=0.6, wear=0.1, bump=0.12, scale=30) for c in (0xD8322A,)]
    white, gold = k.plain(0xF4EBD6, 0.4, wear=0.05), k.photo("wood_table_001", 0.2, tint=0xF2C27A, dark=2.2, bump=0.5)
    for i in range(-9, 10):
        g = k.empty((i * GAP + move, y - 0.02, top), (0, 0, 0.05))
        k.box(0.23, 0.13, 0.19, foil[0], (0, 0, 0.095), r=0.012, up=g, steps=4)
        k.box(0.2, 0.004, 0.09, white, (0, -0.0655, 0.1), r=0.002, up=g)
        for q in (-0.045, 0.045):
            k.lathe([(0, 0.008), (0.034, 0.008), (0.038, 0.004), (0.038, 0)], gold, (q, -0.067, 0.1), (pi / 2, 0, 0), up=g, n=28)
            for j in range(6):
                a = j * pi / 3
                k.rod(0.0032, 0.002, k.plain(0x8A5A2A, 0.8), (q + 0.02 * math.cos(a), -0.0755, 0.1 + 0.02 * math.sin(a)), (pi / 2, 0, 0), up=g, n=8)
        for q in (-0.128, 0.128):
            k.box(0.028, 0.12, 0.006, foil[0], (q, 0, 0.185), (0, 0.3 if q > 0 else -0.3, 0), r=0.001, up=g)
    # the tunnel oven the packets come from
    ox = -1.42
    k.box(1.7, 1.0, 0.85, steel, (ox - 0.1, y + 0.02, top + 0.68), r=0.012)
    for s in (-1, 1):
        k.box(1.7, 0.1, 0.36, steel, (ox - 0.1, y + 0.02 + s * 0.45, top + 0.12), r=0.008)
    k.box(0.02, 0.8, 0.26, k.plain(0x15171A, 0.8), (ox + 0.752, y, top + 0.16), r=0)
    for i in range(3):
        k.box(0.3, 0.02, 0.2, k.plain(0x23282E, 0.35), (ox - 0.55 + i * 0.42, y - 0.485, top + 0.72), r=0.006)
    k.rod(0.16, 3, steel, (ox - 0.2, y + 0.2, top + 2.4))
    k.rod(0.03, 0.05, k.glow((0.2, 1.0, 0.35), 22) if on else k.plain(0x1C4A2A, 0.3), (ox + 0.5, y - 0.3, top + 1.15))
    # and the wrapping machine they go into
    k.box(1.7, 0.9, 0.95, blue, (1.52, y + 0.02, top + 0.72), r=0.02)
    for s in (-1, 1):
        k.box(1.7, 0.1, 0.36, blue, (1.52, y + 0.02 + s * 0.42, top + 0.12), r=0.008)
    k.box(0.02, 0.8, 0.26, k.plain(0x15171A, 0.8), (0.68, y, top + 0.16), r=0)
    k.box(0.7, 0.02, 0.36, k.plain(0x20303A, 0.06, coat=1), (1.5, y - 0.435, top + 0.8), r=0.01)
    # far away: racks with cartons, pillars, lamps
    card = k.photo("rough_linen", 0.7, tint=0xC2915A, dark=1.5, bump=0.2)
    rnd = random.Random(6)
    iron = k.plain(0xD0761E, 0.45, coat=0.2, wear=0.2)
    for x in (-3.0, -1.0, 1.0, 3.0):
        for q in (-0.95, 0.95):
            k.box(0.08, 0.7, 3.4, iron, (x + q, 7.8, 1.7), r=0.005)
        for z in (0.25, 1.25, 2.25, 3.25):
            k.box(1.9, 0.7, 0.07, iron, (x, 7.8, z), r=0.005)
            for j in range(3):
                if rnd.random() < 0.88:
                    h = 0.5 + rnd.random() * 0.25
                    k.box(0.52, 0.5, h, card, (x - 0.6 + j * 0.6, 7.75, z + 0.035 + h / 2), (0, 0, rnd.random() * 0.1), r=0.006)
    for x in (-1.6, 1.6):
        for y_ in (4.2, 6.6):
            l = k.empty((x, y_, 3.35))
            k.lathe([(0.05, 0.16), (0.12, 0.13), (0.27, 0.0), (0.262, -0.002), (0.11, 0.12)], k.plain(0x2A5E54, 0.4, coat=0.3), up=l, n=48)
            k.lathe([(0, -0.035), (0.05, -0.02), (0.07, 0.03), (0.04, 0.1)], k.glow((1.0, 0.95, 0.85), 60) if on else k.plain(0xE4E6E4, 0.2, coat=0.5), up=l, n=32)
            k.rod(0.006, 1.0, steel, (0, 0, 0.6), up=l, n=8)
            if on:
                k.lamp("SPOT", (x, y_, 3.3), 520, (1.0, 0.95, 0.86), 0.1, look=(x, y_, 0), cone=(2.5, 0.5))
    if on:
        k.lamp("AREA", (0.2, 1.2, 3.4), 90, (1.0, 0.95, 0.86), 1.4, look=(0, 2.9, 1.1))
    moon(44, (-2.8, 0.6, 3.6), (0, 3.4, 1.0), 1.4)
    moon(40, (3.4, 3.4, 3.8), (0, 7, 1.4), 1.6)


# ---------- 19. the rice mill ----------
SPOKE = 6


def belt_wheel(at, r, mat, up=None, turn=0.0, spokes=SPOKE, wide=0.11):
    """An iron belt wheel that turns round y."""
    g = k.empty(at, (0, turn, 0), up)
    side = (pi / 2, 0, 0)
    k.lathe([(r - 0.022, -wide / 2), (r, -wide / 2), (r + 0.004, 0), (r, wide / 2), (r - 0.022, wide / 2), (r - 0.022, -wide / 2)], mat, (0, 0, 0), side, up=g, n=96)
    k.lathe([(0.0, -wide / 2 - 0.02), (0.05, -wide / 2 - 0.02), (0.06, -wide / 2), (0.06, wide / 2), (0, wide / 2 + 0.01)], mat, (0, 0, 0), side, up=g, n=48)
    for i in range(spokes):
        a = i * 2 * pi / spokes
        # the spokes of old cast wheels bend a little
        k.tube([(0.045 * math.cos(a), 0, 0.045 * math.sin(a)), (r * 0.5 * math.cos(a + 0.1), 0, r * 0.5 * math.sin(a + 0.1)), ((r - 0.02) * math.cos(a), 0, (r - 0.02) * math.sin(a))], 0.017, mat, up=g)
    return g


def mill(on):
    eye, pitch = (0, 0, 1.45), -9
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    room(4.4, 4.0, 3.3, k.photo("damaged_plaster", 2.4, tint=0xE6DAC4), k.photo("scuffed_cement", 1.8, tint=0xA79C8C), ceiling=k.photo("box_profile_metal_sheet", 1.2, tint=0x9A8F80))
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.9, deep=0.3)
    iron, green, red = k.plain(0x2F3439, 0.42, 0.7, wear=0.25, bump=0.35, scale=60), k.plain(0x2C7A4B, 0.4, coat=0.35, wear=0.25, bump=0.25, scale=30), k.plain(0xB8322A, 0.4, coat=0.3, wear=0.2)
    wood = k.photo("wood_table_001", 0.8, dark=1.4)
    turn = STEP[0] / WHEEL_STEPS * 2 * pi / SPOKE
    wx, wy, wz, r = 0.06, 2.9, 1.7, 0.42
    # the mill: a body on legs, a wooden hopper, a spout with a sack
    k.box(0.72, 0.62, 0.62, green, (wx, wy + 0.5, wz - 0.04), r=0.02)
    k.lathe([(0.27, -0.03), (0.29, 0), (0.27, 0.03), (0, 0.035)], green, (wx, wy + 0.19, wz), (pi / 2, 0, 0), n=72)
    for x in (-0.3, 0.3):
        for y in (0.26, 0.74):
            k.box(0.08, 0.08, 1.4, iron, (wx + x, wy + y, 0.7), r=0.006)
    k.rod(0.032, 0.6, k.plain(0xC2C6C8, 0.25, 1), (wx, wy + 0.1, wz), (pi / 2, 0, 0))
    v = []
    for s, z in ((0.42, 2.72), (0.13, 2.27)):
        v += [(-s, -s, z), (s, -s, z), (s, s, z), (-s, s, z)]
    hop = flat(v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], wood, (wx, wy + 0.5, 0))
    m = hop.modifiers.new("thick", "SOLIDIFY")
    m.thickness = 0.022
    for a in range(4):
        q = a * pi / 2
        k.box(0.9, 0.03, 0.05, wood, (wx + 0.43 * math.sin(q), wy + 0.5 - 0.43 * math.cos(q), 2.71), (0, 0, q), r=0.004)
    grain = k.photo("rough_linen", 0.05, tint=0xE8C98A, dark=1.6, bump=1)
    k.lathe([(0, 0.13), (0.12, 0.1), (0.28, 0.03), (0.38, 0)], grain, (wx, wy + 0.5, 2.62), n=40)
    # the wheel, its red arrow, the belt and the motor
    belt_wheel((wx, wy, wz), r, iron, turn=turn)
    mx, mz, mr = wx - 0.72, 1.44, 0.13
    belt_wheel((mx, wy, mz), mr, red, turn=STEP[0] / WHEEL_STEPS * 4 * pi / 3, spokes=3)
    leather = k.plain(0x4A2E1C, 0.62, wear=0.2, bump=0.3, scale=120)
    dx, dz = mx - wx, mz - wz
    L = math.hypot(dx, dz)
    base, tilt = math.atan2(dz, dx), math.acos((r - mr) / L)
    out = []
    for i in range(41):
        a = base + tilt + (2 * pi - 2 * tilt) * i / 40
        out.append((wx + (r + 0.008) * math.cos(a), wz + (r + 0.008) * math.sin(a)))
    for i in range(17):
        a = base - tilt + 2 * tilt * i / 16
        out.append((mx + (mr + 0.008) * math.cos(a), mz + (mr + 0.008) * math.sin(a)))
    vs, fs = [], []
    n = len(out)
    for i, (x, z) in enumerate(out):
        px, pz = out[i - 1]
        qx, qz = out[(i + 1) % n]
        t = Vector((qx - px, qz - pz)).normalized()
        nx, nz = t.y, -t.x
        vs += [(x, wy - 0.042, z), (x, wy + 0.042, z), (x + nx * 0.007, wy + 0.042, z + nz * 0.007), (x + nx * 0.007, wy - 0.042, z + nz * 0.007)]
        j, q = i * 4, (i + 1) % n * 4
        fs += [(j, j + 1, q + 1, q), (j + 1, j + 2, q + 2, q + 1), (j + 2, j + 3, q + 3, q + 2), (j + 3, j, q, q + 3)]
    flat(vs, fs, leather, smooth=True)
    mo = k.empty((mx, wy + 0.32, mz))
    side = (pi / 2, 0, 0)
    blue = k.plain(0x3A6EA5, 0.38, coat=0.35, wear=0.2, bump=0.2, scale=60)
    k.rod(0.125, 0.4, blue, (0, 0, 0), side, up=mo, n=64)
    for i in range(24):
        a = i * 2 * pi / 24
        k.box(0.008, 0.36, 0.034, blue, (0.137 * math.cos(a), 0, 0.137 * math.sin(a)), (0, pi / 2 - a, 0), r=0.002, up=mo, steps=2)
    k.box(0.15, 0.13, 0.09, iron, (0, 0.02, 0.17), r=0.01, up=mo)
    k.box(0.5, 0.6, 0.06, iron, (mx, wy + 0.32, mz - 0.17), r=0.006)
    k.box(0.46, 0.52, mz - 0.2, k.photo("dirty_concrete", 1.2, dark=1.2), (mx, wy + 0.32, (mz - 0.2) / 2), r=0.012)
    # which way it must turn: a big arrow over the wheel
    R = r + 0.12
    pts = [(R * math.cos(a), R * math.sin(a)) for a in [rad(50 - 6 * i) for i in range(11)]]
    vs, fs = [], []
    for i, (x, z) in enumerate(pts):
        s = 0.026 / R
        vs += [(wx + x * (1 - s), wy - 0.06, wz + z * (1 - s)), (wx + x * (1 + s), wy - 0.06, wz + z * (1 + s))]
        if i:
            fs.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
    a = rad(50 - 6 * 10)
    c, t = (R * math.cos(a), R * math.sin(a)), (math.sin(a), -math.cos(a))
    e = len(vs)
    vs += [(wx + c[0] * (1 - 0.07 / R), wy - 0.06, wz + c[1] * (1 - 0.07 / R)), (wx + c[0] * (1 + 0.07 / R), wy - 0.06, wz + c[1] * (1 + 0.07 / R)), (wx + c[0] + 0.15 * t[0], wy - 0.06, wz + c[1] + 0.15 * t[1])]
    fs.append((e, e + 1, e + 2))
    ar = flat(vs, fs, k.plain(0xE89A00, 0.7, wear=0.2))
    m = ar.modifiers.new("thick", "SOLIDIFY")
    m.thickness = 0.008
    for q in (38, 4):  # two irons hold it
        c, z = math.cos(rad(q)), math.sin(rad(q))
        k.tube([(wx + 0.3 * c, wy + 0.2, wz + 0.3 * z), (wx + R * c, wy + 0.06, wz + R * z), (wx + R * c, wy - 0.05, wz + R * z)], 0.008, iron)
    # sacks of rice, a scale, sieves on the wall
    jute = k.photo("rough_linen", 0.22, tint=0xD0A56A, dark=1.4, bump=1)
    rnd = random.Random(5)
    for x, y, z, a in ((1.35, 3.3, 0.2, 0.2), (1.4, 3.32, 0.56, -0.1), (1.33, 3.3, 0.92, 0.15), (1.38, 3.3, 1.28, 0.0), (1.36, 3.32, 1.62, 0.1), (1.62, 2.7, 0.2, 1.3), (-1.75, 3.4, 0.2, 0.1), (-1.72, 3.42, 0.56, -0.1), (-1.76, 3.4, 0.92, 0.1), (-1.72, 3.4, 1.27, 0.0)):
        s = k.box(0.72, 0.44, 0.36, jute, (x, y, z), (0, 0, a), r=0.15, steps=7)
        for q in s.data.vertices:
            q.co.z *= 1 - 0.3 * (abs(q.co.x) / 0.36) ** 3
            q.co += Vector((0, 0, 0.012 * math.sin(q.co.x * 21 + z * 9) * math.cos(q.co.y * 17)))
        for e_ in (-1, 1):
            k.tube([(x + e_ * 0.34 * math.cos(a) - 0.1 * math.sin(a) * w_, y + e_ * 0.34 * math.sin(a) + 0.1 * math.cos(a) * w_, z + 0.012 * w_ * w_) for w_ in (-1.4, -0.5, 0.5, 1.4)], 0.004, k.plain(0xF0E3C4, 0.8))
    for x, z, q in ((-1.05, 2.25, 0.24), (-0.55, 2.4, 0.2)):
        k.lathe([(q - 0.012, -0.05), (q, -0.05), (q, 0.03), (q - 0.012, 0.03), (q - 0.012, -0.05)], wood, (x, 3.95, z), (pi / 2, 0, 0), n=64)
        k.lathe([(0, 0), (q - 0.01, 0)], k.photo("rough_linen", 0.06, tint=0x8A7F6A, dark=0.8, bump=1), (x, 3.96, z), (pi / 2, 0, 0), n=48)
    bulb_lamp((-0.35, 2.45, 2.5), on, 190, cord=0.8, size=1.15)
    if on:
        k.lamp("AREA", (-0.6, 1.0, 3.0), 46, WARM, 0.8, look=(0.1, 3.0, 1.6))
    k.lamp("AREA", (1.7, 0.6, 3.0), 30, (0.42, 0.6, 1.0), 1.0, look=(0, 3.0, 1.6))
    k.lamp("AREA", (-1.7, -0.4, 2.3), 13, (0.45, 0.6, 1.0), 0.9, look=(0, 2.8, 1.5))


# ---------- 20. the cricket stadium ----------
def tower(x, y, h, on, s=1.0):
    g = k.empty((x, y, 0))
    steel = k.plain(0xB9BFC4, 0.4, 0.7, wear=0.2)
    n = 9
    leg = lambda t: 1.5 * (1 - 0.62 * t)
    for i in range(n):
        a, b = i / n, (i + 1) / n
        for sx in (-1, 1):
            for sy in (-1, 1):
                k.tube([(sx * leg(a), sy * leg(a), h * a), (sx * leg(b), sy * leg(b), h * b)], 0.15 * s, steel, up=g, soft=False, n=2)
            k.tube([(sx * leg(a), -leg(a), h * a), (-sx * leg(b), -leg(b), h * b)], 0.09 * s, steel, up=g, soft=False, n=2)
        k.box(leg(b) * 2, 0.16, 0.16, steel, (0, -leg(b), h * b), r=0, up=g)
    head = k.empty((0, -0.8, h + 2.0), (0.22, 0, 0), g)
    k.box(8.4, 0.3, 5.0, k.plain(0x3A3E44, 0.5, 0.4), (0, 0.3, 0), r=0.05, up=head)
    one = k.glow((0.94, 0.97, 1.0), 260) if on else k.plain(0xAEB6BC, 0.12, 0.3, coat=1, wear=0.03)
    p = proto(k.rod(0.46, 0.2, one, n=20))
    q = proto(k.lathe([(0.46, -0.1), (0.54, -0.1), (0.54, 0.14), (0.46, 0.14)], steel, n=20))
    for i in range(7):
        for j in range(4):
            at = (-3.45 + i * 1.15, 0, -1.72 + j * 1.15)
            again(p, at, (pi / 2, 0, 0), up=head), again(q, at, (pi / 2, 0, 0), up=head)


def stadium(on):
    eye, pitch = (0, 0, 12.0), -17
    root = start(eye, pitch)
    k.sky("solitude_night", 0.4, turn=1.7, tint=(0.55, 0.66, 1.4))
    k.sheet(700, 700, k.photo("dirt_floor", 6.0, dark=0.35), (0, 200, -0.3), cuts=1)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.4)
    cy, rx, ry = 95.0, 66.0, 60.0
    grass = [k.photo("leafy_grass", 7.0, tint=c, dark=1.0, rough=0.9) for c in (0x7FC85A, 0x5FA844)]
    # the mown stripes of the ground
    n = 16
    for i in range(n):
        a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
        up_, down = [], []
        for t in [a + (b - a) * q / 6 for q in range(7)]:
            e = math.sqrt(max(0, 1 - t * t))
            up_.append((t * rx, cy + e * ry, 0.0)), down.append((t * rx, cy - e * ry, 0.0))
        vs = down + up_[::-1]
        flat(vs, [tuple(range(len(vs)))], grass[i % 2])
    chalk = k.plain(0xF4F3EC, 0.7, wear=0)
    k.tube([(rx * 0.95 * math.cos(a), cy + ry * 0.95 * math.sin(a), 0.1) for a in [i * 2 * pi / 90 for i in range(90)]], 0.22, chalk, closed=True, n=2)
    k.tube([(27 * math.cos(a), cy + 27 * math.sin(a), 0.03) for a in [i * 2 * pi / 90 for i in range(90)]], 0.12, chalk, closed=True, n=2)
    k.box(3.4, 21, 0.04, k.photo("dirt_floor", 4.0, tint=0xE8D0A0, dark=1.9), (0, cy, 0.03), r=0)
    for s in (-1, 1):
        k.box(3.0, 0.1, 0.02, chalk, (0, cy + s * 8.9, 0.06), r=0)
        for q in (-0.13, 0, 0.13):
            k.rod(0.05, 0.8, k.plain(0xF1D9A4, 0.5), (q, cy + s * 9.6, 0.4), n=8)
    # players: blue against yellow
    skin = k.plain(0x7A4A30, 0.6)
    teams = [k.plain(0x1E57B8, 0.6), k.plain(0xF2C21E, 0.6), k.plain(0xF4F3EC, 0.6)]
    for x, y, t, bat in ((0.9, cy - 9.2, 1, 1), (-0.6, cy + 10.5, 1, 1), (0.6, cy + 13.5, 0, 0), (0, cy - 14, 0, 0), (-14, cy - 8, 0, 0), (15, cy - 13, 0, 0), (-24, cy + 12, 0, 0), (26, cy + 6, 0, 0), (-9, cy + 25, 0, 0), (12, cy + 27, 0, 0), (-34, cy - 22, 0, 0), (33, cy - 26, 0, 0), (2.4, cy + 11.5, 2, 0)):
        g = k.empty((x, y, 0), (0, 0, x))
        g.scale = (1.25,) * 3
        for s in (-1, 1):
            k.rod(0.09, 0.85, teams[t], (s * 0.12, 0, 0.42), (0, s * 0.08, 0), up=g, n=10)
            k.tube([(s * 0.2, 0, 1.38), (s * 0.36, -0.08, 1.12), (s * 0.3, -0.24, 0.95)], 0.055, skin, up=g, n=2)
        k.lathe([(0.15, 0.8), (0.18, 1.0), (0.23, 1.35), (0.12, 1.46), (0, 1.48)], teams[t], up=g, n=16)
        k.lathe([(0, 1.45), (0.1, 1.53), (0.12, 1.62), (0.1, 1.71), (0, 1.76)], skin if not bat else teams[t], up=g, n=14)
        if bat:
            k.box(0.11, 0.05, 0.7, k.plain(0xE8C98A, 0.5), (0.3, -0.34, 0.55), (0.3, 0, 0), up=g)
    # the stands with their crowd
    tier = k.photo("dirty_concrete", 3.0, dark=1.0)
    rnd = random.Random(9)
    fans = []
    for c in (0x1E57B8, 0xF2C21E, 0xD8322A, 0xF1EEE6, 0x2E9A5A, 0xE8742A, 0x3A3E44, 0xDB6A8E):
        fans.append(proto(k.lathe([(0.2, 0), (0.27, 0.35), (0.1, 0.62), (0.13, 0.78), (0.09, 0.95), (0, 0.98)], k.plain(c, 0.8, wear=0), n=7)))
    seg = 40
    for i in range(seg):
        a0, a1 = pi * (-0.09 + 1.18 * i / seg), pi * (-0.09 + 1.18 * (i + 1) / seg)
        am = (a0 + a1) / 2
        for row in range(13):
            r0, z = 1.09 + row * 0.018, 1.5 + row * 0.72
            p = lambda a, r: (rx * r * math.cos(a), cy + ry * r * math.sin(a))
            A, B, C, D = p(a0, r0), p(a1, r0), p(a1, r0 + 0.02), p(a0, r0 + 0.02)
            flat([(*A, z - 0.8), (*B, z - 0.8), (*B, z), (*A, z), (*C, z), (*D, z)], [(0, 1, 2, 3), (3, 2, 4, 5)], tier)
            if i % 5 == 0:
                continue
            m = 9
            for q in range(m):
                if rnd.random() < 0.12:
                    continue
                a = a0 + (a1 - a0) * (q + 0.5) / m
                x, y = p(a, r0 + 0.01)
                again(fans[rnd.randrange(8)], (x, y, z), s=1.25)
        x, y = p(am, 1.35)
        k.box(rx * (a1 - a0) * 1.5, 0.5, 12.5, k.photo("painted_plaster_wall", 5, tint=0x2F5F9E if i % 2 else 0xE9E6DC), (x, y, 6), (0, 0, math.atan2(ry * math.cos(am), -rx * math.sin(am))), r=0)
        x, y = p(am, 1.24)
        if 6 < i < 34:
            k.box(rx * (a1 - a0) * 1.45, 17, 0.35, k.plain(0xE8ECEE, 0.4, coat=0.2), (x, y, 14.4), (0.12, 0, math.atan2(ry * math.cos(am), -rx * math.sin(am)) + pi), r=0.05)
        x, y = p(am, 1.075)
        k.box(rx * (a1 - a0) * 1.3, 0.2, 1.1, [k.plain(c, 0.4, wear=0) for c in (0x1E57B8, 0xF4F3EC, 0xD8322A, 0xF2C21E)][i % 4], (x, y, 0.6), (0, 0, math.atan2(ry * math.cos(am), -rx * math.sin(am))), r=0)
    # the scoreboard
    b = k.empty((1.5, cy + ry * 1.3, 20.5), (0, 0, 0))
    k.box(19, 0.8, 7.4, k.plain(0x15181D, 0.5), (0, 0, 0), r=0.05, up=b)
    ink = k.glow((1.0, 0.72, 0.16), 5) if on else k.plain(0x3A3426, 0.6)
    k.words("241 / 3", 4.0, ink, (0, -0.45, 0.4), (pi / 2, 0, 0), up=b)
    for x, y, h in ((-60, 146, 27), (-24.5, 168, 29), (26, 168, 29), (62, 144, 27)):
        tower(x, y, h, on)
    if on:
        for x, y in ((-58, 140), (58, 140), (-50, 30), (50, 30)):
            k.lamp("AREA", (x, y, 40), 115000, (0.93, 0.97, 1.0), 9, look=(0, cy, 0))
        k.lamp("AREA", (0, 40, 46), 90000, (0.93, 0.97, 1.0), 12, look=(0, 165, 6))
        k.lamp("AREA", (-0.6, -1.2, 13.6), 5, (0.93, 0.97, 1.0), 1.0, look=(0, 0.4, 11.8))
    moon(30000, (-90, 20, 90), (0, 110, 0), 20)
    moon(22, (2.2, -0.6, 14.2), (0, 1.2, 11.8), 1.2)


MORE = {"temple": temple, "farm": farm, "stairs": stairs, "tea": tea, "lorry": lorry, "bath": bath, "clinic": clinic, "factory": factory, "mill": mill, "stadium": stadium}
