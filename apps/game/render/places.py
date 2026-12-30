"""The places in the game. Each builds its world; `on` says whether the machine has power."""
import math
import random

import bpy
from mathutils import Vector

import board
import kit as k

pi, rad = math.pi, math.radians
WARM, COOL, TUBE = (1, 0.62, 0.3), (0.35, 0.55, 1.0), (0.86, 0.95, 1.0)


ROOT = [None]


def start(eye, pitch, fstop=11.0):
    c, root = board.camera(eye, pitch, fstop=fstop)
    board.torch(root)
    ROOT[0] = root
    return root


def room(w, d, h, wall, floor, ceiling=None, back=None, z=0.0, low=None, side=None):
    """Four walls round the camera. `low` is the darker paint on the lower wall: (height, surface)."""
    t = 0.12
    k.box(w, d + 1.4, t, floor, (0, d / 2 - 0.7, z - t / 2), r=0)
    k.box(w, d + 1.4, t, ceiling or k.photo("painted_plaster_wall", 2.2, tint=0xF1EEE4), (0, d / 2 - 0.7, z + h + t / 2), r=0)
    b = back or wall
    k.box(w, t, h, b, (0, d + t / 2, z + h / 2), r=0)
    k.box(w, t, h, wall, (0, -1.4 - t / 2, z + h / 2), r=0)
    for s in (-1, 1):
        if side is None or side(s):
            k.box(t, d + 1.4, h, wall, (s * (w / 2 + t / 2), d / 2 - 0.7, z + h / 2), r=0)
    if low:
        k.box(w, 0.006, low[0], low[1], (0, d - 0.001, z + low[0] / 2), r=0)
        for s in (-1, 1):
            k.box(0.006, d + 1.4, low[0], low[1], (s * (w / 2 - 0.001), d / 2 - 0.7, z + low[0] / 2), r=0)


def bulb_lamp(at, on, power=22.0, cord=1.0, size=1.0, holder=0x1A1512, up=None, color=WARM):
    """A glass bulb in an old holder, hanging on its wire."""
    x, y, z = at
    g = k.empty(at, up=up)
    g.scale = (size,) * 3
    glass = k.lathe([(0.0, -0.052), (0.012, -0.0505), (0.022, -0.045), (0.0285, -0.034), (0.03, -0.022), (0.0275, -0.008), (0.021, 0.008), (0.0155, 0.02), (0.0135, 0.032), (0.0135, 0.04)],
                    k.plain(0xFFFFFF, 0.02, clear=1.0, wear=0), up=g, angle=80)
    glass.visible_shadow = False
    tin = k.plain(0xC9A860, 0.3, 1.0, wear=0.2)
    k.lathe([(0.0138, 0.036), (0.0142, 0.037), (0.0142, 0.056), (0.0, 0.057)], tin, up=g)
    k.lathe([(0.0165, 0.046), (0.0205, 0.047), (0.0215, 0.052), (0.0205, 0.057), (0.019, 0.06), (0.019, 0.082), (0.0205, 0.084), (0.018, 0.092), (0.011, 0.104), (0.006, 0.11), (0.0055, 0.125), (0, 0.126)], k.plain(holder, 0.32, coat=0.5, wear=0.2, bump=0.1), up=g)
    wire = k.plain(0x3A3733, 0.6)
    n = 26
    for s in (0, pi):
        k.tube([(0.0022 * math.cos(s + i * 0.9), 0.0022 * math.sin(s + i * 0.9), 0.12 + (cord / size - 0.12) * i / n) for i in range(n + 1)], 0.0021, wire, up=g)
    k.tube([(-0.0022, 0, 0.034), (-0.003, 0, 0.0), (-0.011, 0, -0.018)], 0.0005, k.plain(0x99958A, 0.3, 1), up=g)
    k.tube([(0.0022, 0, 0.034), (0.003, 0, 0.0), (0.011, 0, -0.018)], 0.0005, k.plain(0x99958A, 0.3, 1), up=g)
    coil = [(-0.011 + 0.022 * i / 40, 0.001 * math.cos(i * 1.7), -0.0185 - 0.002 * math.sin(pi * i / 40) + 0.001 * math.sin(i * 1.7)) for i in range(41)]
    f = k.tube(coil, 0.0006, k.glow((1, 0.5, 0.16), 2600.0) if on else k.plain(0x55514A, 0.3, 1), up=g)
    f.visible_diffuse = f.visible_glossy = False
    if on:
        k.lamp("POINT", (x, y, z - 0.018 * size), power, color, 0.018 * size, up=up)
    return g


def shelf(at, w, mat, d=0.24, up=None):
    x, y, z = at
    k.box(w, d, 0.028, mat, (x, y - d / 2, z - 0.014), r=0.003, up=up)
    for s in (-1, 1):
        k.box(0.03, d * 0.8, 0.03, mat, (x + s * w * 0.38, y - d * 0.4, z - 0.045), r=0.003, up=up)
        k.box(0.03, 0.03, 0.16, mat, (x + s * w * 0.38, y - 0.016, z - 0.11), r=0.003, up=up)


def tumbler(at, s=1.0):
    k.lathe([(0, 0.002), (0.026, 0.002), (0.028, 0.006), (0.034, 0.1), (0.0358, 0.102), (0.033, 0.1), (0.0265, 0.008), (0, 0.006)], k.plain(0xC9CBCC, 0.18, 1, wear=0.15), at, n=56).scale = (s,) * 3


def lota(at, s=1.0, mat=None):
    """A round metal water pot."""
    k.lathe([(0, 0), (0.05, 0.002), (0.085, 0.03), (0.1, 0.07), (0.092, 0.11), (0.06, 0.142), (0.05, 0.155), (0.055, 0.17), (0.072, 0.182), (0.074, 0.186), (0.068, 0.184), (0.048, 0.168), (0.044, 0.155)],
            mat or k.plain(0xD0D2D3, 0.16, 1, wear=0.18, scale=30), at, n=72, angle=60).scale = (s,) * 3


def window(x, y, z, w, h, glass, mat, bars=6, side=0):
    """A barred window in the back wall (side 0) or a side wall (-1, 1), with evening light behind it."""
    g = k.empty((x, y, z), (0, 0, -side * pi / 2))
    k.sheet(w, h, glass, (0, -0.004, 0), (pi / 2, 0, 0), up=g)
    for s in (-1, 1):
        k.box(0.06, 0.07, h + 0.12, mat, (s * (w / 2 + 0.03), -0.035, 0), r=0.003, up=g)
        k.box(w + 0.12, 0.07, 0.06, mat, (0, -0.035, s * (h / 2 + 0.03)), r=0.003, up=g)
    k.box(0.045, 0.05, h, mat, (0, -0.025, 0), r=0.003, up=g)
    iron = k.plain(0x23262A, 0.45, 0.6, bump=0.2)
    for i in range(1, bars):
        k.rod(0.0065, h, iron, (-w / 2 + w * i / bars, -0.045, 0), up=g, n=12)
    for s in (-0.25, 0.25):
        k.box(w, 0.006, 0.02, iron, (0, -0.045, h * s), r=0, up=g)
    return g


# ---------- 1. the kitchen bulb ----------
def bulb(on):
    eye = (0, 0, 0.98)
    root = start(eye, 0)
    lime, wood = k.photo("painted_plaster_wall", 1.9, tint=0x8FC9C2), k.photo("wood_table_worn", 0.8, rough=0.9)
    room(3.7, 3.0, 2.75, lime, k.photo("scuffed_cement", 1.8, tint=0xD0765C, rough=0.55, coat=0.2), low=None)
    k.sky(color=(0.05, 0.07, 0.12))
    board.table(root, eye, wood)
    dusk = k.glow((0.16, 0.27, 0.62), 2.2)
    window(-1.25, 3.0, 1.62, 0.8, 0.95, dusk, k.photo("blue_metal_plate", 0.9, rough=1.2))
    k.lamp("AREA", (-1.25, 2.86, 1.62), 14, (0.42, 0.6, 1.0), 0.8, look=(-0.2, 0.4, 0.7))
    k.lamp("AREA", (1.2, -1.0, 2.3), 16, (0.42, 0.58, 1.0), 1.2, look=(0, 2.6, 1.5))
    # shelves with the good vessels
    for z, w in ((1.78, 1.3), (2.16, 1.3)):
        shelf((0.55, 3.0, z), w, wood, 0.26)
    k.model("brass_pot_01", (0.22, 2.86, 1.78), (0, 0, 0.4), 0.72)
    lota((0.55, 2.86, 1.78), 1.15)
    k.model("brass_pot_02", (0.88, 2.86, 1.78), (0, 0, 2.7), 0.7)
    for i in range(4):
        tumbler((0.05 + i * 0.085, 2.88, 2.16), 1.0)
    lota((0.62, 2.87, 2.16), 1.0, k.plain(0xC98B52, 0.2, 1, wear=0.2, scale=30))
    for i in range(3):
        k.lathe([(0, 0), (0.1, 0.003), (0.132, 0.02), (0.135, 0.021), (0.1, 0.006), (0, 0.004)], k.plain(0xCFD1D2, 0.15, 1, wear=0.12), (0.88 + i * 0.03, 2.955 - i * 0.012, 2.3), (pi / 2 - 0.16, 0, 0), n=64)
    k.model("painted_wooden_cabinet", (1.05, 2.66, 0), (0, 0, 0), 1.0)
    k.model("small_lpg_tank", (-0.55, 2.68, 0), (0, 0, 0.4), 1.0)
    k.model("wicker_basket_01", (1.0, 2.66, 1.18), (0, 0, 0.3))
    bulb_lamp((-0.09, 1.28, 1.385), on, 75, cord=1.35)



def seen(eye, pitch, d, v):
    """Height of something `d` metres away that should appear at `v` (-1 bottom, 1 top) in the picture."""
    return eye[2] + d * math.tan(rad(pitch) + math.atan(v * board.HALF))


def tube_light(at, on, w=1.2, power=70, rot=0.0):
    """A plain fluorescent tube on its white fitting, on a wall."""
    g = k.empty(at, (0, 0, rot))
    tin = k.plain(0xE8E6DE, 0.4, wear=0.15)
    k.box(w + 0.06, 0.035, 0.05, tin, (0, -0.018, 0), r=0.004, up=g)
    for s in (-1, 1):
        k.box(0.02, 0.05, 0.045, tin, (s * w / 2, -0.05, 0), r=0.004, up=g)
        k.rod(0.013, 0.03, k.plain(0xBBBBBB, 0.3, 1), (s * (w / 2 - 0.02), -0.052, 0), (0, pi / 2, 0), up=g)
    k.rod(0.0128, w - 0.06, k.glow(TUBE, 30) if on else k.plain(0xF4F4F0, 0.25, coat=0.5, wear=0), (0, -0.052, 0), (0, pi / 2, 0), up=g)
    if on:
        l = k.lamp("AREA", (at[0], at[1] - 0.09, at[2]), power, TUBE, w, look=(at[0], at[1] - 2, at[2] - 0.35))
        l.data.shape, l.data.size_y = "RECTANGLE", 0.03


def curtain(x, y, z, w, h, mat, folds=7, up=None, rot=0.0, seed=0.0):
    """Hanging cloth in folds; z is the top."""
    f = lambda a, b: (0.022 * math.sin(a / w * folds * 2 * pi + seed + 0.5 * math.sin(b * 3)) + 0.008 * math.sin(a / w * folds * 4.6 * pi + seed)) * (0.75 - 0.4 * b / h)
    return k.sheet(w, h, mat, (x, y, z - h / 2), (pi / 2, 0, rot), up=up, cuts=90, shape=f)


# ---------- 2. the bedroom fan ----------
PHASE, BLUR = [0.0], [False]


def ceiling_fan(at, drop=0.4, size=1.0):
    x, y, z = at
    g = k.empty(at)
    g.scale = (size,) * 3
    paint, gold = k.plain(0x5A3420, 0.3, coat=0.5, wear=0.12), k.plain(0xD0A85A, 0.28, 1, wear=0.15)
    k.rod(0.011, drop, paint, (0, 0, drop / 2 + 0.03), up=g, n=20)
    k.lathe([(0.014, 0), (0.05, 0.012), (0.062, 0.05), (0.064, 0.075), (0, 0.076)], paint, (0, 0, drop - 0.05), up=g)
    k.lathe([(0, -0.062), (0.03, -0.061), (0.06, -0.05), (0.098, -0.034), (0.112, -0.012), (0.114, 0.012), (0.1, 0.034), (0.062, 0.05), (0.03, 0.062), (0.014, 0.075)], paint, up=g, n=72, angle=60)
    k.lathe([(0.1135, -0.01), (0.1165, -0.006), (0.1165, 0.006), (0.1135, 0.01)], gold, up=g, n=72)
    k.lathe([(0.0, -0.066), (0.022, -0.064), (0.03, -0.058)], gold, up=g)
    b = k.empty((0, 0, 0), (0, 0, PHASE[0]), up=g)
    for i in range(3):
        a = k.empty((0, 0, -0.012), (0, 0, i * 2 * pi / 3), up=b)
        k.box(0.13, 0.05, 0.005, gold, (0.15, 0, 0), (0.12, 0, 0), r=0.002, up=a)
        blade = k.box(0.45, 0.13, 0.004, paint, (0.405, 0, 0), (0.2, 0, 0), r=0.0018, up=a)
        for v in blade.data.vertices:  # wider towards the tip, as pressed blades are
            v.co.y *= 0.86 + 0.32 * (v.co.x + 0.225)
        k.box(0.3, 0.012, 0.0046, gold, (0.42, 0, -0.0002), (0.2, 0, 0), r=0.001, up=a)
    if BLUR[0]:
        s = bpy.context.scene
        s.frame_start, s.frame_end = 1, 2
        for f, q in ((1, 0.0), (2, 0.6)):
            b.rotation_euler.z = PHASE[0] + q
            b.keyframe_insert("rotation_euler", index=2, frame=f)
        for layer in b.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for c in bag.fcurves:
                        for p in c.keyframe_points:
                            p.interpolation = "LINEAR"
        s.frame_set(1)
        s.render.use_motion_blur, s.render.motion_blur_shutter, s.render.motion_blur_position = True, 1.0, "START"
        for o in bpy.data.objects:
            if o.type == "MESH" and o.parent and o.parent.parent == b:
                o.cycles.use_motion_blur, o.cycles.motion_steps = True, 5
    return g


def fan(on):
    eye, pitch = (0, 0, 1.0), 9
    root = start(eye, pitch)
    wall = k.photo("painted_plaster_wall", 2.1, tint=0xF0B79E)
    room(3.6, 3.9, 2.8, wall, k.photo("scuffed_cement", 1.8, tint=0xC9705A, rough=0.55, coat=0.2), k.photo("painted_plaster_wall", 2.4, tint=0xF3F1EA))
    k.sky(color=(0.05, 0.07, 0.12))
    board.table(root, eye, k.photo("wood_table_001", 0.9, rough=0.8, dark=1.8))
    ceiling_fan((0, 2.55, 2.27), 0.5, 0.95)
    tube_light((0.12, 3.9, 2.46), on, power=95)
    blue = k.photo("blue_metal_plate", 0.9)
    window(-1.15, 3.9, 1.55, 0.85, 1.05, k.glow((0.2, 0.3, 0.66), 2.2), blue)
    k.rod(0.009, 1.5, k.plain(0xB8B8B8, 0.3, 1), (-1.15, 3.79, 2.24), (0, pi / 2, 0))
    cloth = k.photo("rough_linen", 0.3, tint=0xF0B04C, bump=0.3, dark=1.3)
    curtain(-1.7, 3.79, 2.23, 0.42, 1.4, cloth, 4)
    curtain(-0.6, 3.79, 2.23, 0.42, 1.4, cloth, 4, seed=2)
    k.lamp("AREA", (-1.15, 3.7, 1.6), 16, (0.42, 0.6, 1.0), 0.8, look=(0, 0.6, 1.4))
    k.lamp("AREA", (1.2, -1.0, 1.4), 20, (0.45, 0.6, 1.0), 1.2, look=(0, 2.6, 2.2))
    k.model("vintage_day_bed", (1.0, 3.35, 0), (0, 0, 0))
    k.model("wall_clock", (0.95, 3.86, 1.95), (0, 0, 0))
    k.model("plastic_monobloc_chair_01", (-1.25, 2.6, 0), (0, 0, 0.7))


# ---------- 3. cricket on the old television ----------
SCREEN = (-0.082, -0.257, 0.47, 0.36, 0.333)  # middle x, y, width, height, middle z, from the foot of the set


def picture(path, power, size=(1, 1)):
    m = bpy.data.materials.new("picture")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    i, u, e, o = [t.nodes.new(x) for x in ("ShaderNodeTexImage", "ShaderNodeUVMap", "ShaderNodeEmission", "ShaderNodeOutputMaterial")]
    i.image = bpy.data.images.load(path)
    e.inputs["Strength"].default_value = power
    t.links.new(u.outputs[0], i.inputs[0])
    t.links.new(i.outputs[0], e.inputs[0])
    t.links.new(e.outputs[0], o.inputs[0])
    return m


def tv(on):
    eye, pitch = (0, 0, 1.0), -2
    root = start(eye, pitch)
    room(3.8, 3.0, 2.8, k.photo("painted_plaster_wall", 2.1, tint=0xC5D88F), k.photo("floor_tiles_06", 1.6))
    k.sky(color=(0.05, 0.07, 0.12))
    board.table(root, eye, k.photo("wood_table_worn", 0.8))
    k.model("painted_wooden_cabinet", (0, 2.62, 0), (0, 0, 0), 1.0)
    lace = k.photo("rough_linen", 0.2, bump=0.3, dark=1.4)
    k.box(0.98, 0.42, 0.004, lace, (0, 2.55, 1.183), r=0.0015)
    k.model("Television_01", (0, 2.58, 1.187), (0, 0, 0), 1.28)
    k.box(0.162, 0.006, 0.052, k.plain(0x3A3B3D, 0.4, bump=0.2), (0.272, 2.58 - 0.262, 1.187 + 0.527), r=0.002)
    if on:
        g = k.empty((0, 2.58, 1.187))
        glass = k.sheet(SCREEN[2], SCREEN[3], picture(str(k.CACHE / f"cricket-{FLOW[0]}.png"), 1.15), (SCREEN[0], SCREEN[1], SCREEN[4]), (pi / 2, 0, 0), up=g, cuts=24)
        for v in glass.data.vertices:  # the bulge of a picture tube
            a, b = v.co.x * 2 / SCREEN[2], v.co.y * 2 / SCREEN[3]
            v.co = (v.co.x * (1 - 0.05 * b**4), v.co.y * (1 - 0.05 * a**4), 0.022 * (1 - a * a) * (1 - b * b))
        k.lamp("AREA", (SCREEN[0], 2.58 + SCREEN[1] - 0.03, 1.187 + SCREEN[4]), 7, (0.7, 1.0, 0.75), 0.4, look=(0, 0, 1.0))
        k.lamp("AREA", (0.9, 1.0, 2.7), 60, WARM, 0.25, look=(0, 2.4, 0.9))
    k.lamp("AREA", (-1.6, 1.0, 2.0), 14, (0.42, 0.6, 1.0), 0.9, look=(0.2, 2.8, 1.4))
    k.lamp("AREA", (1.2, -1.0, 1.6), 16, (0.45, 0.6, 1.0), 1.2, look=(0, 2.6, 1.6))
    k.model("potted_plant_04", (0.47, 2.5, 1.18), (0, 0, 0.5), 1.15)
    lota((-0.5, 2.5, 1.18), 0.75, k.plain(0xC98B52, 0.2, 1, wear=0.2, scale=30))
    k.model("sofa_02", (-1.35, 1.7, 0), (0, 0, pi / 2 - 0.1))
    k.model("potted_plant_01", (1.35, 2.5, 0), (0, 0, 1))



# ---------- 4. the street light ----------
def shutter(x, y, w, h, mat, up=None, rot=0.0):
    """A rolled-down shop shutter."""
    g = k.empty((x, y, 0), (0, 0, rot), up=up)
    n = int(h / 0.075)
    k.sheet(w, h, mat, (0, 0, h / 2), (pi / 2, 0, 0), up=g, cuts=n * 4, shape=lambda a, b: 0.014 * abs(math.sin((b / h + 0.5) * n * pi)))
    k.box(w + 0.1, 0.3, 0.32, mat, (0, 0.02, h + 0.15), r=0.02, up=g)
    k.box(w, 0.05, 0.07, k.plain(0x3A3C3F, 0.5, 0.7), (0, -0.02, 0.035), up=g)
    return g


def pane(x, z, w, h, up, glass, wood, y=0.0, bars=5):
    """A window in a house front that faces -y."""
    k.sheet(w, h, glass, (x, y - 0.01, z), (pi / 2, 0, 0), up=up)
    for q in (-1, 1):
        k.box(0.07, 0.1, h + 0.14, wood, (x + q * (w / 2 + 0.035), y - 0.05, z), up=up)
        k.box(w + 0.14, 0.1, 0.07, wood, (x, y - 0.05, z + q * (h / 2 + 0.035)), up=up)
    k.box(w + 0.5, 0.5, 0.07, k.photo("dirty_concrete", 1.6), (x, y - 0.22, z + h / 2 + 0.2), r=0.01, up=up)
    iron = k.plain(0x25282B, 0.5, 0.6)
    for i in range(1, bars):
        k.rod(0.008, h, iron, (x - w / 2 + w * i / bars, y - 0.06, z), up=up, n=10)


def water_tank(at, up=None, s=1.0):
    """The black plastic tank on every roof."""
    ribs = [(0, 0), (0.5, 0.0), (0.52, 0.03)]
    for i in range(5):
        z = 0.08 + i * 0.17
        ribs += [(0.52, z), (0.545, z + 0.03), (0.545, z + 0.08), (0.52, z + 0.11)]
    ribs += [(0.52, 0.98), (0.44, 1.08), (0.24, 1.16), (0.24, 1.2), (0.2, 1.23), (0, 1.24)]
    k.lathe(ribs, k.plain(0x101114, 0.45, bump=0.2), at, up=up, angle=30).scale = (s,) * 3


def street(on):
    eye, pitch = (0, 0, 1.25), 9
    root = start(eye, pitch)
    k.sky("rooftop_night", 0.16, turn=2.4, tint=(0.42, 0.58, 1.25))
    k.sheet(40, 60, k.photo("worn_asphalt", 2.6, rough=0.75, bump=0.6), (0, 25, 0), cuts=1)
    kerb = k.photo("dirty_concrete", 1.8)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1)
    night, lit = k.glow((0.02, 0.035, 0.07), 1.0), k.glow((1.0, 0.62, 0.28), 1.6)
    wood, steel = k.photo("wood_table_001", 0.8, dark=1.6), k.photo("painted_metal_shutter", 1.4)
    # houses on both sides of the lane, each its own colour
    rows = [(1, 5.4, 4.6, 3.6, 0x5EB2C9), (1, 10.2, 4.8, 6.4, 0xF1B955), (1, 15.4, 5.2, 3.8, 0xE58B7D), (1, 21, 5.6, 6.6, 0x9CC48C), (-1, 6.6, 5.4, 6.2, 0xEFC15A), (-1, 12.2, 5.4, 3.5, 0xDD8093), (-1, 17.6, 5.0, 6.8, 0x7FB6D8), (-1, 23, 5.4, 4, 0xE9C99A)]
    for i, (side, y, long, high, paint) in enumerate(rows):
        g = k.empty((side * 2.75, y, 0), (0, 0, -side * pi / 2))
        k.box(long, 4, high, k.photo("painted_plaster_wall", 2.4, tint=paint, shift=(i * 0.37, i * 0.21, 0)), (0, 2, high / 2), r=0.02, up=g)
        k.box(long + 0.1, 0.5, 0.14, kerb, (0, 0.02, high + 0.05), r=0.01, up=g)
        k.box(long, 0.5, 0.16, kerb, (0, -0.25, 0.08), r=0.02, up=g)
        for f in range(int(high // 3)):
            z = 3 * f
            home = i in (4, 1) and f == 1
            if f == 0 and i % 2 == 0:
                shutter(-long * 0.18, -0.02, 2.0, 2.2, steel, up=g)
            elif f == 0:
                k.box(1.0, 0.09, 2.1, wood, (-long * 0.2, -0.03, 1.13), up=g)
            pane(long * 0.27, z + 1.65, 1.0, 1.15, g, lit if home and on else night, wood)
            if f:
                pane(-long * 0.2, z + 1.65, 1.0, 1.15, g, night, wood)
                k.box(long * 0.9, 0.75, 0.1, kerb, (0, -0.36, z), r=0.01, up=g)
                for q in range(int(long * 0.9 / 0.13)):
                    k.rod(0.009, 0.85, k.plain(0x2A2C30, 0.5, 0.6), (-long * 0.45 + q * 0.13, -0.7, z + 0.45), up=g, n=8)
                k.box(long * 0.9, 0.05, 0.04, k.plain(0x2A2C30, 0.5, 0.6), (0, -0.7, z + 0.9), up=g)
        if high > 6:
            water_tank((0.8, 1.6, high + 0.05), up=g)
    # the pole, its lamp and the usual cobweb of cables
    px, py = -1.02, 6.0
    top = seen(eye, pitch, py, 0.55)
    k.lathe([(0.095, 0), (0.085, 1.5), (0.06, 5.6), (0, 5.62)], k.plain(0x8E9296, 0.5, 0.5, bump=0.4, scale=30), (px, py, 0), n=32)
    arm = k.plain(0x8E9296, 0.45, 0.6, bump=0.2)
    k.tube([(px, py, top - 0.75), (px + 0.12, py, top - 0.2), (px + 0.45, py, top + 0.08), (px + 0.92, py, top + 0.1)], 0.026, arm)
    head = k.empty((px + 1.12, py, top + 0.08), (0, 0.06, 0))
    k.lathe([(0, 0.075), (0.09, 0.07), (0.15, 0.045), (0.17, 0), (0.165, -0.012), (0.14, -0.01)], k.plain(0xA9ADB0, 0.4, 0.7, wear=0.2), up=head, n=48).scale = (1.7, 1, 1)
    k.lathe([(0, -0.03), (0.08, -0.026), (0.13, -0.012), (0.14, 0)], k.glow((1.0, 0.72, 0.42), 60) if on else k.plain(0xD9DCDD, 0.15, clear=0.3, coat=0.6), up=head, n=48).scale = (1.7, 1, 1)
    if on:
        k.lamp("SPOT", (px + 1.12, py, top + 0.03), 1500, (1.0, 0.7, 0.4), 0.12, look=(px + 1.0, py - 0.4, 0), cone=(2.5, 0.5))
        k.lamp("POINT", (px + 1.12, py, top - 0.06), 60, (1.0, 0.7, 0.4), 0.1)
        for y in (13.5, 21):
            k.lamp("SPOT", (-1.1, y, 5), 900, (1.0, 0.7, 0.4), 0.12, look=(0, y, 0), cone=(2.4, 0.5))
    k.box(0.5, 0.12, 0.05, arm, (px, py - 0.02, 5.2))
    wire = k.plain(0x0A0A0B, 0.6)
    for i in range(7):
        a, z = -0.22 + i * 0.075, 5.24 - (i % 3) * 0.09
        for q, (ex, ey, ez) in enumerate(((2.7, 8.5 + i * 0.7, 5.6 - i * 0.22), (-1.1 + a * 0.5, 13.5, 5.3))):
            if (i + q) % 2:
                continue
            sag = 0.35 + 0.08 * i
            k.tube([(px + a + (ex - px - a) * t, py + (ey - py) * t, z + (ez - z) * t - sag * 4 * t * (1 - t)) for t in [j / 12 for j in range(13)]], 0.007 + 0.002 * (i % 2), wire)
    for y in (13.5, 21):
        k.rod(0.08, 6, k.plain(0x8E9296, 0.5, 0.4), (-1.6, y, 3), n=20)
    k.model("covered_car", (1.35, 11.5, 0), (0, 0, 0.02)) if (k.CACHE / "models" / "covered_car").exists() else None
    k.model("plastic_monobloc_chair_01", (1.75, 4.4, 0), (0, 0, -1.2))
    k.model("potted_plant_01", (1.95, 6.6, 0.1), (0, 0, 0.5))
    k.lamp("AREA", (0, -3, 5), 90, (0.4, 0.55, 1.0), 4, look=(0, 6, 1))


# ---------- 5. the washing machine ----------
TURN = [0.0]


def washer(at, on):
    g = k.empty(at)
    white, grey = k.plain(0xEEF0F0, 0.3, coat=0.5, wear=0.1), k.plain(0x9DA2A6, 0.35, coat=0.3, wear=0.12)
    body = k.box(0.6, 0.56, 0.85, white, (0, 0, 0.425), r=0.012, up=g, steps=4)
    front = -0.28
    k.holes(body, [k.rod(0.158, 0.3, None, (0, front, 0.43), (pi / 2, 0, 0), edge=0, up=g, n=72), k.box(0.6 - 0.02, 0.004, 0.003, None, (0, front, 0.7), r=0, up=g), k.box(0.17, 0.004, 0.1, None, (-0.2, front, 0.765), r=0, up=g)])
    k.lathe([(0.158, 0.002), (0.165, 0.028), (0.19, 0.038), (0.208, 0.03), (0.216, 0.0)], grey, (0, front, 0.43), (pi / 2, 0, 0), up=g, n=96, angle=60)
    k.lathe([(0.15, 0.03), (0.158, 0.036), (0.166, 0.034), (0.166, 0.028)], k.plain(0xD8DADC, 0.12, 1, wear=0.05), (0, front, 0.43), (pi / 2, 0, 0), up=g, n=96)
    bowl = k.lathe([(0, -0.055), (0.05, -0.052), (0.1, -0.036), (0.135, -0.008), (0.152, 0.03)], k.plain(0xFFFFFF, 0.02, clear=1.0, wear=0), (0, front, 0.43), (pi / 2, 0, 0), up=g, n=72, angle=80)
    bowl.visible_shadow = False
    # inside: a drilled steel drum and wet clothes
    drum = k.empty((0, front + 0.02, 0.43), (0, TURN[0], 0), up=g)
    k.lathe([(0.155, 0), (0.2, -0.02), (0.2, -0.26), (0, -0.27)], k.plain(0xB9BCBE, 0.3, 1, wear=0.2), up=drum, n=72, rot=(pi / 2, 0, 0))
    for i in range(3):
        k.box(0.03, 0.2, 0.05, k.plain(0xC9CCCE, 0.3, 0.8), (0.17 * math.cos(i * 2.09), 0.14, 0.17 * math.sin(i * 2.09)), (0, -i * 2.09, 0), r=0.01, up=drum)
    rnd = random.Random(5)
    for i, c in enumerate((0xC8323A, 0xE9E3D2, 0x2F62B4, 0xE7A83A, 0x3E8E6B, 0xDB6A8E, 0xF1EEE6, 0x7A3E9A, 0x2F62B4, 0xE9E3D2, 0xC8323A)):
        a = -pi / 2 + (rnd.random() - 0.5) * 2.5
        q = 0.045 + 0.075 * rnd.random()
        blob = k.lathe([(0, -0.06), (0.03, -0.055), (0.055, -0.03), (0.062, 0), (0.05, 0.035), (0.025, 0.055), (0, 0.06)], k.photo("rough_linen", 0.12, tint=c, dark=1.6, rough=0.7, bump=0.6), (q * math.cos(a), 0.05 + rnd.random() * 0.1, q * math.sin(a)), (rnd.random() * 3, rnd.random() * 3, rnd.random() * 3), up=drum, n=36, angle=180)
        n = [(rnd.random() * 60 - 30, rnd.random() * 60 - 30, rnd.random() * 60 - 30, rnd.random() * 6) for _ in range(6)]
        for v in blob.data.vertices:
            f = sum(math.sin(v.co.x * p[0] * 2 + v.co.y * p[1] * 2 + v.co.z * p[2] * 2 + p[3]) for p in n) / 6
            v.co *= 1 + 0.5 * f
    # controls
    k.lathe([(0, 0.03), (0.026, 0.03), (0.029, 0.026), (0.031, 0.004), (0.036, 0)], k.plain(0xC9CCCE, 0.2, 0.9, wear=0.08), (0.03, front, 0.765), (pi / 2, 0, 0), up=g, n=64)
    k.box(0.004, 0.006, 0.02, k.plain(0x222428, 0.4), (0.03, front - 0.031, 0.78), up=g)
    k.box(0.15, 0.004, 0.05, k.plain(0x0C0D10, 0.12, coat=0.6, wear=0.03), (0.175, front - 0.001, 0.768), r=0.002, up=g)
    if on:
        k.words("0:42", 0.036, k.glow((0.35, 0.95, 1.0), 6), (0.175, front - 0.0045, 0.767), (pi / 2, 0, 0), up=g)
    k.box(0.11, 0.012, 0.012, grey, (-0.2, front - 0.004, 0.79), r=0.004, up=g)
    for i in range(3):
        k.rod(0.006, 0.006, grey, (0.13 + i * 0.045, front - 0.002, 0.728), (pi / 2, 0, 0), up=g, n=20)
    return g


def bucket(at, color, s=1.0, water=False):
    m = k.plain(color, 0.4, coat=0.2, wear=0.15, bump=0.1)
    g = k.empty(at)
    g.scale = (s,) * 3
    k.lathe([(0, 0.004), (0.098, 0.004), (0.1, 0), (0.104, 0.004), (0.14, 0.24), (0.15, 0.243), (0.152, 0.262), (0.145, 0.264), (0.136, 0.246), (0.1, 0.012), (0, 0.01)], m, up=g, n=64, angle=50)
    k.tube([(0.15 * math.cos(a), 0.05 * math.sin(a) * 1.0, 0.245 - 0.11 * math.sin(a)) for a in [pi * i / 14 for i in range(15)]], 0.0035, k.plain(0xC2C5C8, 0.3, 1), up=g)
    if water:
        k.lathe([(0, 0), (0.132, 0)], k.plain(0x9FC4CC, 0.03, coat=1, wear=0, clear=0.6), (0, 0, 0.21), up=g)
    return g


def wash(on):
    eye, pitch = (0, 0, 1.24), -33
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    tile, up = k.photo("long_white_tiles", 1.5, rough=0.7), k.photo("painted_plaster_wall", 2.0, tint=0x9ED3DA)
    room(2.8, 2.55, 2.7, up, k.photo("floor_tiles_06", 1.5, rough=0.8), low=(1.35, tile))
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.62, deep=0.12)
    k.box(0.72, 0.68, 0.12, k.photo("dirty_concrete", 1.2, dark=1.4), (0.0, 2.12, 0.06), r=0.01)
    washer((0.0, 2.1, 0.12), on)
    pipe = k.plain(0xBDBFC0, 0.3, 1, wear=0.2)
    k.tube([(0.45, 2.49, 1.12), (0.45, 2.39, 1.12), (0.45, 2.37, 1.08)], 0.011, pipe)
    k.rod(0.016, 0.05, pipe, (0.45, 2.42, 1.12), (pi / 2, 0, 0))
    k.box(0.05, 0.012, 0.012, pipe, (0.45, 2.41, 1.155), r=0.004)
    k.tube([(0.45, 2.37, 1.07), (0.46, 2.35, 0.9), (0.5, 2.35, 0.5), (0.44, 2.38, 0.3), (0.26, 2.38, 0.4)], 0.012, k.plain(0x9BA3A8, 0.5))
    bucket((0.6, 1.8, 0), 0x2B6BC4, 1.15, True)
    bucket((-0.62, 1.85, 0), 0xC43A3A, 1.0)
    k.model("plastic_container", (-0.9, 2.25, 0), (0, 0, 0.1), 0.6)
    k.model("cleaner_tin_01", (0.17, 2.15, 0.97), (0, 0, 0.3)) if (k.CACHE / "models" / "cleaner_tin_01").exists() else None
    soap = k.box(0.13, 0.07, 0.19, k.plain(0x2F62B4, 0.5, coat=0.2), (-0.17, 2.18, 1.066), (0, 0, 0.25), r=0.004)
    k.words("WASH", 0.036, k.plain(0xF4E04A, 0.5), (0, -0.0355, 0.03), (pi / 2, 0, 0), up=soap)
    towel = k.photo("rough_linen", 0.25, tint=0xE6799A, dark=1.4, bump=0.5)
    k.rod(0.009, 0.7, pipe, (-0.82, 2.45, 1.55), (0, pi / 2, 0))
    curtain(-0.86, 2.43, 1.56, 0.42, 0.7, towel, 2)
    if on:
        tube_light((0.1, 2.5, 2.2), on, w=0.9, power=52)
        k.lamp("AREA", (0.2, 0.6, 2.6), 26, TUBE, 0.5, look=(0, 2.0, 0.4))
    k.lamp("AREA", (-1.2, 0.6, 2.2), 18, (0.42, 0.6, 1.0), 0.9, look=(0.1, 1.9, 0.5))
    k.lamp("AREA", (0.9, -0.6, 1.9), 9, (0.45, 0.6, 1.0), 0.8, look=(0, 1.8, 0.4))



# ---------- 6. festival stars ----------
def star(at, size, paper, on, power=6.0, turn=0.0, tip=0.45):
    """A folded paper star with a bulb inside, hung on a string."""
    g = k.empty(at, (0, turn, 0))
    m = bpy.data.materials.new("paper")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N = lambda x: t.nodes.new(x)
    mix, dif, tra, out, co, noise, ramp = N("ShaderNodeMixShader"), N("ShaderNodeBsdfDiffuse"), N("ShaderNodeBsdfTranslucent"), N("ShaderNodeOutputMaterial"), N("ShaderNodeTexCoord"), N("ShaderNodeTexNoise"), N("ShaderNodeMix")
    ramp.data_type = "RGBA"
    noise.inputs["Scale"].default_value = 90 / size * 0.2
    c = k.rgb(paper)
    ramp.inputs["A"].default_value, ramp.inputs["B"].default_value = tuple(v * 0.72 for v in c[:3]) + (1,), tuple(min(1, v * 1.15) for v in c[:3]) + (1,)
    t.links.new(co.outputs["Object"], noise.inputs["Vector"])
    t.links.new(noise.outputs["Fac"], ramp.inputs["Factor"])
    for b in (dif, tra):
        t.links.new(ramp.outputs["Result"], b.inputs["Color"])
    mix.inputs[0].default_value = 0.62
    t.links.new(dif.outputs[0], mix.inputs[1])
    t.links.new(tra.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    import bmesh
    bm = bmesh.new()
    ring = []
    for i in range(10):
        a, q = pi / 2 + i * pi / 5, size * (1 if i % 2 == 0 else tip)
        ring.append(bm.verts.new((q * math.cos(a), 0, q * math.sin(a))))
    ends = [bm.verts.new((0, s_ * size * 0.3, 0)) for s_ in (-1, 1)]
    for i in range(10):
        for e in ends:
            bm.faces.new((ring[i], ring[(i + 1) % 10], e))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("star")
    edges = [(tuple(v.co), tuple(e.co)) for v in ring for e in ends[:1]] + [(tuple(ring[i].co), tuple(ring[(i + 1) % 10].co)) for i in range(10)]
    bm.to_mesh(me)
    bm.free()
    k._object("star", me, m, (0, 0, 0), (0, 0, 0), g)
    gold = k.plain(0xD9B45A, 0.35, 0.8, wear=0.1)
    for a, b in edges:
        k.tube([a, b], size * 0.012, gold, up=g, soft=False, n=2)
    # little punched holes in rows, brighter than the paper
    dot = k.glow((1.0, 0.86, 0.55), 9) if on else k.plain(0x2A2018, 0.9)
    for i in range(0, 10, 2):
        a = pi / 2 + i * pi / 5
        for q in (0.34, 0.5, 0.66):
            y = -size * 0.3 * (1 - q) - size * 0.004
            k.rod(size * 0.02 * (1.25 - q * 0.6), size * 0.006, dot, (size * q * math.cos(a), y, size * q * math.sin(a)), (pi / 2, 0, 0), up=g, n=16)
    k.tube([(0, 0, size), (0, 0, size + 1.4)], 0.0025, k.plain(0x1C1A18, 0.7), up=g)
    for i in range(9):  # paper tail
        k.box(size * 0.035, 0.0008, size * 0.55, m, ((i - 4) * size * 0.04, 0, -size * 1.1), (0.05 * math.sin(i * 2), 0.04 * (i - 4), 0), r=0, up=g)
    if on:
        k.lamp("POINT", at, power, (1.0, 0.76, 0.42), size * 0.07)


def garland(a, b, sag, n=46, size=0.024, seed=1):
    """Marigolds on a string."""
    rnd = random.Random(seed)
    orange, yellow = k.photo("rough_linen", 0.03, tint=0xFF8A10, dark=1.5, bump=1), k.photo("rough_linen", 0.03, tint=0xFFC21C, dark=1.5, bump=1)
    proto = {}
    for name, m in (("o", orange), ("y", yellow)):
        f = k.empty((0, 0, -50))
        balls = []
        for ring in range(4):
            for i in range(5 + ring * 3):
                t, p = ring * 0.42 + 0.1, i * 2 * pi / (5 + ring * 3) + ring
                balls.append(k.box(0.5, 0.16, 0.42, m, (0.55 * math.sin(t) * math.cos(p), 0.55 * math.sin(t) * math.sin(p), 0.55 * math.cos(t)), (t * math.sin(p), t * math.cos(p) * 0.5, p + pi / 2), r=0.07, steps=1))
        bpy.ops.object.select_all(action="DESELECT")
        for o in balls:
            o.select_set(True)
        bpy.context.view_layer.objects.active = balls[0]
        bpy.ops.object.join()
        proto[name] = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        proto[name].hide_render = True
    for i in range(n):
        t = i / (n - 1)
        p = [a[j] + (b[j] - a[j]) * t for j in range(3)]
        p[2] -= sag * 4 * t * (1 - t)
        o = proto["o" if (i // 3) % 2 else "y"].copy()
        o.hide_render = False
        bpy.context.scene.collection.objects.link(o)
        o.location = [v + (rnd.random() - 0.5) * size * 0.25 for v in p]
        o.rotation_euler = (pi / 2 + rnd.random() - 0.5, rnd.random() * 6, rnd.random() - 0.5)
        o.scale = (size * (0.9 + rnd.random() * 0.25),) * 3


def diya(at, s=1.0):
    """A clay lamp with a small flame. It needs no electricity."""
    g = k.empty(at)
    g.scale = (s,) * 3
    clay = k.plain(0xA2512E, 0.85, bump=0.4, scale=120)
    b = k.lathe([(0, 0), (0.018, 0), (0.03, 0.01), (0.036, 0.022), (0.033, 0.023), (0.026, 0.013), (0, 0.009)], clay, up=g, n=40)
    for v in b.data.vertices:
        if v.co.y < -0.02:
            v.co.y *= 1.35
    k.lathe([(0, 0), (0.028, 0)], k.plain(0xC79A3A, 0.08, coat=1, wear=0), (0, 0, 0.0165), up=g)
    f = k.lathe([(0, 0), (0.0035, 0.004), (0.0045, 0.01), (0.003, 0.02), (0.001, 0.029), (0, 0.032)], k.glow((1.0, 0.5, 0.12), 55), (0, -0.036, 0.022), up=g, n=20)
    f.visible_shadow = False
    k.lamp("POINT", (at[0], at[1] - 0.036 * s, at[2] + 0.045 * s), 0.35, (1.0, 0.55, 0.2), 0.01)


def lights(on):
    eye, pitch = (0, 0, 1.15), 7
    root = start(eye, pitch)
    k.sky("rooftop_night", 0.1, turn=1.0, tint=(0.45, 0.6, 1.2))
    wall, wood = k.photo("painted_plaster_wall", 2.0, tint=0x3E86B8), k.photo("wood_table_001", 0.9, dark=2.0, rough=0.8)
    k.box(9, 0.3, 4.4, wall, (0, 3.35, 2.2), r=0)
    k.box(9, 6, 0.1, k.photo("scuffed_cement", 1.8, tint=0xC9705A, rough=0.55, coat=0.2), (0, 0.6, -0.05), r=0)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.0)
    # the front door in its carved frame, with a garland over it
    k.box(1.06, 0.06, 2.12, wood, (0, 3.19, 1.06), r=0.004)
    for sx in (-1, 1):
        k.box(0.12, 0.14, 2.3, wood, (sx * 0.6, 3.15, 1.15), r=0.008)
        for z in (0.45, 1.0, 1.62):
            k.box(0.38, 0.03, 0.42, wood, (sx * 0.26, 3.155, z), r=0.012)
        pane(sx * 1.65, 1.5, 0.8, 1.0, k.empty((0, 3.2, 0)), k.glow((1.0, 0.6, 0.26), 1.2) if on else k.glow((0.02, 0.03, 0.06), 1), wood)
    k.box(1.5, 0.16, 0.14, wood, (0, 3.15, 2.36), r=0.01)
    k.box(9, 1.2, 0.12, k.photo("dirty_concrete", 1.8), (0, 2.75, 3.1), r=0.01)
    garland((-0.72, 3.03, 2.42), (0.0, 3.03, 2.42), 0.16, 30, 0.03, 1)
    garland((0.0, 3.03, 2.42), (0.72, 3.03, 2.42), 0.16, 30, 0.03, 2)
    for sx in (-1, 1):
        garland((sx * 0.72, 3.03, 2.42), (sx * 0.73, 3.03, 1.55), 0, 26, 0.03, 3)
    z = seen(eye, pitch, 1.9, 0.5)
    star((-0.225, 1.9, z), 0.19, 0xE8392C, on, 9, 0.05)
    star((0.225, 1.93, z + 0.015), 0.19, 0xF2B21E, on, 9, -0.06)
    # strings of rice lights along the edge of the roof
    for i in range(44):
        t = i / 43
        x, q = -2.6 + 5.2 * t, 2.98 - 0.09 * abs(math.sin(t * pi * 6))
        k.lathe([(0, -0.012), (0.006, -0.008), (0.007, 0.003), (0.004, 0.011), (0, 0.012)], k.glow([(1, 0.62, 0.25), (1, 0.25, 0.2), (0.3, 1, 0.45), (0.35, 0.55, 1)][i % 4], 38) if on else k.plain(0x6C6E70, 0.2, coat=0.6), (x, 2.13, q), n=12)
    k.tube([(-2.6 + 5.2 * j / 72, 2.13, 2.995 - 0.09 * abs(math.sin(j / 72 * pi * 6))) for j in range(73)], 0.0025, k.plain(0x16301C, 0.6))
    for x in (-0.95, -0.8, 0.8, 0.95):
        diya((x, 2.7, 0.0), 1.4)
    k.model("potted_plant_02", (1.25, 2.85, 0), (0, 0, 1))
    k.model("brass_diya_lantern", (-1.12, 2.6, 1.9), (0, 0, 0), 1.0)
    if on:
        k.lamp("AREA", (0, 0.4, 3.2), 24, WARM, 0.8, look=(0, 2.6, 1.6))
    k.lamp("AREA", (-2.4, 0.2, 2.8), 30, (0.4, 0.55, 1.0), 1.5, look=(0, 2.8, 1.6))


# ---------- 7. the temple festival's sound system ----------
def speaker(at, turn=0.0, s=1.0):
    g = k.empty(at, (0, 0, turn))
    g.scale = (s,) * 3
    skin, edge = k.plain(0x141416, 0.75, bump=1.0, scale=420), k.plain(0xA9ACB0, 0.35, 1, wear=0.25)
    body = k.box(0.6, 0.5, 1.0, skin, (0, 0, 0.5), r=0.012, up=g)
    k.holes(body, [k.rod(q, 0.3, None, (0, -0.25, z), (pi / 2, 0, 0), edge=0, up=g, n=64) for q, z in ((0.205, 0.29), (0.118, 0.71))])
    for q, z in ((0.205, 0.29), (0.118, 0.71)):
        cone = k.plain(0x26262A, 0.6, coat=0.1, wear=0.15)
        k.lathe([(0, 0.055), (q * 0.12, 0.052), (q * 0.24, 0.036), (q * 0.27, 0.02), (q * 0.8, 0.075), (q * 0.86, 0.088), (q * 0.93, 0.08), (q * 0.99, 0.085)], cone, (0, -0.17, z), (pi / 2, 0, 0), up=g, n=80, angle=50)
        k.lathe([(q * 0.96, 0), (q * 0.97, 0.012), (q * 1.13, 0.012), (q * 1.15, 0)], edge, (0, -0.25, z), (pi / 2, 0, 0), up=g, n=80)
        for i in range(8):
            a = i * pi / 4 + 0.2
            k.rod(0.008, 0.01, edge, (q * 1.06 * math.cos(a), -0.264, z + q * 1.06 * math.sin(a)), (pi / 2, 0, 0), up=g, n=12)
    horn = k.box(0.42, 0.02, 0.13, k.plain(0x1C1C1F, 0.4, coat=0.3), (0, -0.252, 0.91), r=0.006, up=g)
    k.holes(horn, [k.box(0.36, 0.1, 0.085, None, (0, -0.25, 0.91), r=0.01, up=g)])
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (0, 1):
                k.box(0.07, 0.07, 0.07, edge, (x * 0.271, y * 0.221, 0.029 + z * 0.942), r=0.012, up=g)
    return g


SPEAKERS = [(sx * x, y, z, sx * turn) for sx in (-1, 1) for x, y, z, turn in ((0.36, 3.1, 1.62, 0.1), (1.42, 3.3, 1.62, 0.2), (1.42, 3.3, 2.62, 0.2))]


def sound(on):
    eye, pitch = (0, 0, 1.2), 5
    root = start(eye, pitch)
    k.sky("rooftop_night", 0.09, turn=2.4, tint=(0.4, 0.55, 1.2))
    k.sheet(30, 30, k.photo("red_dirt_mud_01", 2.0, dark=0.9), (0, 10, 0), cuts=1)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1)
    base = 1.62
    k.box(4.6, 2.2, 0.1, k.photo("plywood", 1.4, dark=0.7), (0, 3.7, base - 0.05), r=0.004)
    red, cream = k.photo("rough_linen", 0.35, tint=0xB4202A, dark=1.4, bump=0.5), k.photo("rough_linen", 0.35, tint=0xF2C23A, dark=1.4, bump=0.5)
    for i in range(24):  # the pleated cloth of the pandal
        curtain(-2.3 + i * 0.2, 4.4, 4.6, 0.205, 3.0, red if i % 2 else cream, 1, seed=1.5)
    for i in range(30):
        curtain(-2.3 + i * 0.16, 2.58, base - 0.02, 0.165, 1.6, cream if i % 2 else red, 1, seed=1.5)
    for sx in (-1, 1):
        k.rod(0.04, 4.8, k.photo("wood_table_worn", 0.5), (sx * 2.2, 2.75, 2.4), n=20)
    for x, y, z, turn in SPEAKERS:
        speaker((x, y, z), turn)
    garland((-2.2, 2.7, 4.25), (0, 2.7, 4.15), 0.4, 90, 0.034, 5)
    garland((0, 2.7, 4.15), (2.2, 2.7, 4.25), 0.4, 90, 0.034, 6)
    colours = [(1, 0.12, 0.35), (1, 0.6, 0.1), (0.15, 0.5, 1), (0.6, 0.15, 1)]
    for i in range(6):
        x = -1.5 + i * 0.6
        g = k.empty((x, 3.6, 3.86), (0.9, 0, 0.0))
        k.lathe([(0, 0.1), (0.07, 0.1), (0.085, 0.06), (0.085, -0.06), (0.078, -0.06)], k.plain(0x111114, 0.4, 0.5), up=g)
        c = colours[i % 4]
        k.lathe([(0, 0), (0.077, 0)], k.glow(c, 45) if on else k.plain(0x3A3D42, 0.15, coat=0.7), (0, 0, -0.045), up=g)
        if on:
            k.lamp("SPOT", (x, 3.5, 3.78), 300, c, 0.05, look=(x * 0.75, 2.9, base + 0.4), cone=(1.05, 0.7))
            k.lamp("SPOT", (x, 3.7, 3.8), 190, c, 0.05, look=(x * 1.1, 4.4, 2.0), cone=(1.0, 0.8))
    k.box(4.4, 0.05, 0.05, k.plain(0x9A9DA0, 0.35, 1), (0, 3.66, 4.0), r=0.004)
    if on:
        k.lamp("AREA", (0, 0.2, 3.3), 75, WARM, 1.0, look=(0, 3.1, 2.1))
        k.lamp("POINT", (-3, 6, 3.5), 200, WARM, 0.2)
    k.lamp("AREA", (-2.4, 0.0, 3.2), 34, (0.4, 0.55, 1.0), 1.5, look=(0, 3.2, 1.6))


# ---------- 8. the water pump ----------
def pump(on):
    eye, pitch = (0, 0, 1.12), -20
    root = start(eye, pitch)
    k.sky("rooftop_night", 0.22, turn=0.6, tint=(0.5, 0.62, 1.1))
    k.sheet(14, 14, k.photo("red_dirt_mud_01", 1.8, dark=1.0), (0, 5, 0), cuts=1)
    k.box(9, 0.25, 2.1, k.photo("damaged_plaster", 2.2), (0, 3.6, 1.05), r=0.01)
    k.box(9.2, 0.36, 0.09, k.photo("dirty_concrete", 1.5), (0, 3.6, 2.12), r=0.01)
    board.table(root, eye, k.photo("wood_table_worn", 0.8), w=0.62, deep=0.12)
    top, y = 0.72, 1.36
    stone = k.photo("dirty_concrete", 1.3, dark=1.2)
    k.box(0.95, 0.44, top, stone, (-0.06, y, top / 2), r=0.012)
    blue = k.plain(0x1D5E9E, 0.36, coat=0.4, wear=0.22, bump=0.25, scale=70)
    g = k.empty((-0.05, y, top + 0.012))
    # the motor, lying along x, with its cooling ribs
    mz = 0.1
    side = (0, pi / 2, 0)
    k.rod(0.066, 0.19, blue, (-0.085, 0, mz), side, up=g, n=64)
    for i in range(26):
        a = i * 2 * pi / 26
        k.box(0.18, 0.0042, 0.018, blue, (-0.085, 0.073 * math.cos(a), mz + 0.073 * math.sin(a)), (a - pi / 2, 0, 0), r=0.0012, up=g, steps=2)
    k.lathe([(0, 0.034), (0.03, 0.034), (0.062, 0.03), (0.08, 0.018), (0.084, 0), (0.084, -0.02), (0.078, -0.022)], k.plain(0x17181B, 0.5, bump=0.3), (-0.2, 0, mz), (0, -pi / 2, 0), up=g, n=64)
    for q in (0.022, 0.036, 0.05, 0.064):
        k.lathe([(q - 0.003, 0.0), (q - 0.003, 0.004), (q + 0.003, 0.004), (q + 0.003, 0)], k.plain(0x050506, 0.8), (-0.2 - 0.033 + (q - 0.02) * 0.12, 0, mz), (0, -pi / 2, 0), up=g, n=48)
    k.lathe([(0.06, -0.012), (0.082, -0.01), (0.086, 0), (0.082, 0.01), (0.06, 0.012)], blue, (0.018, 0, mz), side, up=g, n=64)
    # the pump casing and its two pipes
    k.lathe([(0, -0.042), (0.07, -0.042), (0.09, -0.032), (0.098, 0), (0.09, 0.03), (0.07, 0.042), (0.042, 0.048), (0.036, 0.075), (0, 0.075)], blue, (0.078, 0, mz), side, up=g, n=72)
    for i in range(6):
        a = i * pi / 3 + 0.3
        k.rod(0.0055, 0.01, k.plain(0xC9CBCC, 0.3, 1), (0.112, 0.078 * math.cos(a), mz + 0.078 * math.sin(a)), side, up=g, n=6)
    k.rod(0.03, 0.07, blue, (0.078, 0, mz + 0.115), up=g)
    pvc = k.plain(0xD9DDD8, 0.4, coat=0.2, wear=0.15)
    iron = k.plain(0x9DA3A6, 0.4, 0.85, bump=0.3, wear=0.3)
    k.lathe([(0.03, -0.018), (0.036, -0.016), (0.036, 0.016), (0.03, 0.018)], iron, (0.078, 0, mz + 0.155), up=g, n=6, angle=20)
    k.rod(0.021, 0.2, pvc, (0.078, 0, mz + 0.265), up=g)
    zt = mz + 0.37
    k.tube([(0.078, 0, zt - 0.03), (0.078, 0, zt - 0.008), (0.1, 0, zt + 0.014), (0.13, 0, zt + 0.014)], 0.0265, pvc, up=g)
    k.rod(0.021, 0.17, pvc, (0.2, 0, zt + 0.014), side, up=g)
    k.tube([(0.27, 0, zt + 0.014), (0.29, 0, zt + 0.014), (0.312, 0, zt - 0.008), (0.312, 0, zt - 0.03)], 0.0265, pvc, up=g)
    k.lathe([(0.0265, 0.02), (0.0265, -0.02), (0.022, -0.02), (0.022, 0.02)], pvc, (0.312, 0, zt - 0.04), up=g)
    k.tube([(0.14, 0, mz), (0.2, 0, mz), (0.225, 0, mz - 0.02), (0.225, 0, mz - 0.4)], 0.022, pvc, up=g)
    # feet and the box where the wires go in
    for x in (-0.15, -0.02):
        k.box(0.028, 0.17, 0.034, blue, (x, 0, 0.017), r=0.003, up=g)
        for q in (-0.07, 0.07):
            k.rod(0.008, 0.012, iron, (x, q, 0.039), up=g, n=6)
    k.box(0.09, 0.075, 0.045, k.plain(0x17181B, 0.45, coat=0.3), (-0.085, -0.005, mz + 0.09), r=0.006, up=g)
    k.tube([(-0.05, -0.03, mz + 0.09), (0.0, -0.09, mz + 0.05), (0.02, -0.16, -0.01), (-0.1, -0.26, -0.2)], 0.0055, k.plain(0x8E9094, 0.5), up=g)
    k.box(0.07, 0.001, 0.035, k.plain(0xC9CBCC, 0.35, 0.9), (-0.085, -0.0785, mz + 0.018), (0.12, 0, 0), r=0, up=g)
    # the tank it fills
    tx = -0.05 + 0.312
    tub = k.empty((tx + 0.06, y - 0.02, 0.0))
    k.lathe([(0.0, 0.02), (0.2, 0.02), (0.215, 0.05), (0.25, 0.86), (0.262, 0.875), (0.262, 0.895), (0.245, 0.897), (0.236, 0.87), (0.205, 0.06), (0, 0.045)], k.plain(0x2F7F56, 0.42, coat=0.2, wear=0.2, bump=0.2), up=tub, n=96, angle=50)
    water = k.plain(0x8FBAC0, 0.02, coat=1, wear=0, clear=0.55)
    rip = k.sheet(0.47, 0.47, water, (0, 0, 0.83 if on else 0.42), up=tub, cuts=80, shape=(lambda a, b: 0.0035 * math.sin(math.hypot(a + 0.06, b - 0.02) * 150) * math.exp(-math.hypot(a + 0.06, b - 0.02) * 9)) if on else None)
    for v in rip.data.vertices:
        q = math.hypot(v.co.x, v.co.y)
        if q > 0.233:
            v.co.x *= 0.233 / q
            v.co.y *= 0.233 / q
    if on:
        jet((tx, y, top + 0.012 + zt - 0.06), 0.83, water)
    k.model("potted_plant_02", (-0.72, 2.3, 0), (0, 0, 1), 1.3)
    k.model("potted_plant_01", (0.95, 2.6, 0), (0, 0, 2), 1.2)
    k.model("metal_jug", (-0.42, 1.95, 0), (0, 0, 0.4), 1.4)
    k.model("plastic_jerrycan", (0.55, 2.3, 0), (0, 0, 0.6), 1.2)
    k.model("shrub_01", (-0.2, 3.3, 0), (0, 0, 0.0), 1.4)
    if on:
        bulb_lamp((-0.38, 3.38, 1.52), on, 90, cord=0.4)
        k.lamp("AREA", (-0.7, 0.6, 2.3), 26, WARM, 0.35, look=(0.05, y, 0.85))
    else:
        bulb_lamp((-0.38, 3.38, 1.52), on, cord=0.4)
    k.lamp("AREA", (1.2, -0.4, 2.6), 22, (0.45, 0.6, 1.0), 1.2, look=(0, 1.5, 0.8))


FLOW = [0]


def jet(at, floor, water):
    """Water falling from the pipe: a wavering glassy rope that breaks into drops."""
    x, y, z = at
    rnd = random.Random(FLOW[0] * 7 + 3)
    n, m = 60, 28
    import bmesh
    bm = bmesh.new()
    rings = []
    for i in range(n + 1):
        t = i / n
        q = 0.0195 * (1 - 0.32 * t)
        ring = []
        for j in range(m):
            a = j * 2 * pi / m
            f = 1 + 0.16 * math.sin(3 * a + t * 9 - FLOW[0] * 2.1) * t + 0.12 * math.sin(5 * a - t * 23 + FLOW[0] * 1.7) + 0.13 * math.sin(t * 40 - FLOW[0] * 2 * pi / 4 * 1.0 + a) * t
            ring.append(bm.verts.new((x + q * f * math.cos(a) + 0.004 * t * math.sin(t * 11 - FLOW[0]), y + q * f * math.sin(a), z + (floor - z) * t)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    me = bpy.data.meshes.new("jet")
    bm.to_mesh(me)
    bm.free()
    k._smooth(me, 180)
    foam = k.plain(0xE9F4F6, 0.05, clear=0.75, wear=0)
    k._object("jet", me, foam, (0, 0, 0), (0, 0, 0), None)
    for i in range(70):  # splash
        a, q, h = rnd.random() * 6.28, rnd.random() ** 0.7, rnd.random()
        k.lathe([(0, -1), (0.7, -0.7), (1, 0), (0.7, 0.7), (0, 1)], foam, (x + 0.085 * q * math.cos(a), y + 0.085 * q * math.sin(a), floor + 0.004 + 0.055 * h * (1 - q * 0.6)), n=10, angle=180).scale = (0.0012 + 0.0024 * rnd.random(),) * 3
    k.lathe([(0, 0.006), (0.02, 0.007), (0.045, 0.004), (0.06, 0)], k.plain(0xF2F8F8, 0.5, bump=1, scale=200, thin=0.2), (x, y, floor), n=40)


# ---------- 9. the air conditioner ----------
def cooler(on):
    eye, pitch = (0, 0, 1.05), 8
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    room(3.6, 2.7, 2.75, k.photo("painted_plaster_wall", 2.1, tint=0xD9CFE8), k.photo("floor_tiles_06", 1.6), back=k.photo("painted_plaster_wall", 2.1, tint=0xB9C9EA))
    board.table(root, eye, k.photo("wood_table_worn", 0.8))
    z = seen(eye, pitch, 2.45, 0.53)
    g = k.empty((0, 2.7, z))
    white, line = k.plain(0xF2F3F2, 0.28, coat=0.5, wear=0.08), k.plain(0xC9CDD0, 0.4)
    import bmesh
    w = 0.86
    prof = [(0, 0.145), (-0.17, 0.145), (-0.2, 0.13), (-0.215, 0.09), (-0.22, 0.0), (-0.215, -0.06), (-0.19, -0.105), (-0.12, -0.14), (0, -0.145)]
    bm = bmesh.new()
    a = [bm.verts.new((-w / 2, y, h)) for y, h in prof]
    b = [bm.verts.new((w / 2, y, h)) for y, h in prof]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(prof)):
        j = (i + 1) % len(prof)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("ac")
    bm.to_mesh(me)
    bm.free()
    k._smooth(me, 50)
    body = k._object("ac", me, white, (0, 0, 0), (0, 0, 0), g)
    k.holes(body, [k.box(w - 0.1, 0.1, 0.075, None, (0, -0.19, -0.118), (0.6, 0, 0), r=0, up=g), k.box(w - 0.02, 0.006, 0.003, None, (0, -0.2175, -0.052), r=0, up=g), k.box(w - 0.02, 0.006, 0.003, None, (0, -0.19, 0.137), r=0, up=g)], 0.004)
    for i in range(14):
        k.box(0.004, 0.06, 0.06, line, (-w / 2 + 0.09 + i * 0.052, -0.165, -0.11), (0.6, 0, 0.25), r=0, up=g)
    k.box(w - 0.11, 0.075, 0.006, white, (0, -0.196, -0.128) if on else (0, -0.183, -0.1255), (-0.25, 0, 0) if on else (0.62, 0, 0), r=0.0028, up=g)
    k.box(w * 0.9, 0.001, 0.012, k.plain(0xB9BEC4, 0.2, 0.9), (0, -0.2195, -0.036), r=0, up=g)
    if on:
        k.box(0.085, 0.002, 0.052, k.plain(0x07080A, 0.95), (0.3, -0.2215, 0.03), r=0.0008, up=g)
        k.words("24", 0.043, k.glow((0.5, 0.95, 1.0), 4), (0.3, -0.2232, 0.03), (pi / 2, 0, 0), up=g)
        k.rod(0.004, 0.002, k.glow((0.2, 1.0, 0.35), 14), (0.385, -0.2212, 0.03), (pi / 2, 0, 0), up=g, n=12)
    # the pipes in their white trunking, up to the wall
    k.box(0.07, 0.05, 0.62, white, (w / 2 + 0.09, -0.025, 0.28), r=0.006, up=g)
    k.box(0.12, 0.044, 0.064, white, (w / 2 + 0.05, -0.022, 0.006), r=0.006, up=g)
    ribbons = [0xE23B3B, 0xF1C21D, 0x2D8BD6]
    for i, c in enumerate(ribbons):  # the shop's ribbons show the air moving
        x, q = -0.27 + i * 0.075, 1.0 if on else 0.0
        n = [(x, -0.215 - (0.17 * t) * q - 0.006 * t, -0.1 - (0.13 * t if q else 0.15 * t) + 0.016 * q * t * math.sin(t * 9 + i * 1.3 - FLOW[0] * pi / 4)) for t in [j / 10 for j in range(11)]]
        for a_, b_ in zip(n, n[1:]):
            d = math.hypot(b_[1] - a_[1], b_[2] - a_[2])
            k.box(0.016, d * 1.12, 0.0008, k.plain(c, 0.35, coat=0.4), ((a_[0] + b_[0]) / 2, (a_[1] + b_[1]) / 2, (a_[2] + b_[2]) / 2), (math.atan2(b_[2] - a_[2], b_[1] - a_[1]), 0, 0), r=0, up=g)
    cloth = k.photo("rough_linen", 0.3, tint=0x5F8F4F, dark=1.5, bump=0.4)
    window(-1.35, 2.7, 1.5, 0.7, 1.1, k.glow((0.2, 0.3, 0.66), 2.2), k.photo("wood_table_001", 0.9, dark=1.8))
    k.rod(0.009, 1.2, k.plain(0xB8B8B8, 0.3, 1), (-1.35, 2.58, 2.2), (0, pi / 2, 0))
    curtain(-1.75, 2.58, 2.19, 0.36, 1.5, cloth, 3)
    curtain(-0.94, 2.58, 2.19, 0.36, 1.5, cloth, 3, seed=2)
    k.model("vintage_day_bed", (0.9, 2.1, 0), (0, 0, 0))
    k.model("side_table_01", (1.55, 2.35, 0), (0, 0, 0))
    if on:
        tube_light((1.25, 2.7, 2.35), on, w=0.6, power=30)
        k.lamp("AREA", (0.3, 0.9, 2.7), 50, (1.0, 0.86, 0.68), 0.5, look=(0, 2.7, 1.5))
    k.lamp("AREA", (-1.35, 2.5, 1.6), 14, (0.42, 0.6, 1.0), 0.8, look=(0, 0.6, 1.4))
    k.lamp("AREA", (1.2, -1.0, 1.6), 18, (0.45, 0.6, 1.0), 1.2, look=(0, 2.6, 2.0))


# ---------- 10. the giant wheel ----------
SPOKES = 14


def giant_wheel(at, r, on, turn=0.0, show=("wheel", "cars", "legs", "front")):
    """`show` picks the pieces, because the game turns the wheel by itself."""
    x, y, z = at
    g = k.empty(at)
    steel = k.plain(0xD9DCE0, 0.45, 0.3, wear=0.1)
    if "wheel" in show:
        w = k.empty((0, 0, 0), (0, turn, 0), up=g)
        cols = [(1, 0.18, 0.12), (1, 0.75, 0.2), (0.2, 1, 0.45), (0.25, 0.55, 1), (1, 0.25, 0.75)]
        glows = [k.glow(c, 5) if on else k.plain(0x53565C, 0.3) for c in cols]
        white = k.glow((1, 0.62, 0.22), 5) if on else k.plain(0x53565C, 0.3)
        for s in (-0.55, 0.55):
            k.tube([(r * math.cos(a), s, r * math.sin(a)) for a in [i * 2 * pi / 84 for i in range(84)]], 0.055, steel, up=w, closed=True, soft=False, n=3)
            k.tube([(r * 0.82 * math.cos(a), s, r * 0.82 * math.sin(a)) for a in [i * 2 * pi / 84 for i in range(84)]], 0.04, steel, up=w, closed=True, soft=False, n=3)
            for i in range(SPOKES):
                a = i * 2 * pi / SPOKES
                k.tube([(0.3 * math.cos(a), s, 0.3 * math.sin(a)), (r * math.cos(a), s, r * math.sin(a))], 0.045, steel, up=w, soft=False, n=3)
                b = a + pi / SPOKES
                k.tube([(r * 0.82 * math.cos(a), s, r * 0.82 * math.sin(a)), (r * math.cos(b), s, r * math.sin(b)), (r * 0.82 * math.cos(b + pi / SPOKES), s, r * 0.82 * math.sin(b + pi / SPOKES))], 0.026, steel, up=w, soft=False, n=2)
        for i in range(SPOKES):
            a = i * 2 * pi / SPOKES
            k.tube([(r * math.cos(a), -0.6, r * math.sin(a)), (r * math.cos(a), 0.6, r * math.sin(a))], 0.05, steel, up=w, soft=False, n=3)
            for j in range(1, 17):
                q = 0.5 + (r - 0.6) * j / 17
                k.box(0.11, 0.05, 0.11, glows[i % 2 * 2 if j % 3 else 1], (q * math.cos(a), -0.63, q * math.sin(a)), r=0.03, up=w, steps=1)
        for i in range(126):
            a = i * 2 * pi / 126
            k.box(0.12, 0.05, 0.12, white if i % 3 else glows[(i // 3) % 5], (r * 1.012 * math.cos(a), -0.64, r * 1.012 * math.sin(a)), r=0.03, up=w, steps=1)
        k.rod(0.4, 1.5, steel, (0, 0, 0), (pi / 2, 0, 0), up=w)
        k.lathe([(0, 0.02), (0.55, 0.02), (0.6, 0)], k.glow((1, 0.6, 0.12), 3) if on else k.plain(0xB03030, 0.4), (0, -0.76, 0), (pi / 2, 0, 0), up=w)
    if "cars" in show:
        for i in range(SPOKES):
            a = i * 2 * pi / SPOKES - turn
            gondola((x + r * math.cos(a), y, z + r * math.sin(a)), i)
    for s in (-1, 1):
        if ("front" if s < 0 else "legs") not in show:
            continue
        for q in (-1, 1):
            k.tube([(0, s * 1.0, 0), (q * r * 0.52, s * 1.7, -z)], 0.13, steel, up=g, soft=False, n=4)
        k.tube([(-r * 0.3, s * 1.45, -z * 0.58), (r * 0.3, s * 1.45, -z * 0.58)], 0.07, steel, up=g, soft=False, n=3)
    return g


def gondola(at, i=0):
    g = k.empty(at)
    c = [0xD8323A, 0x2E6FD0, 0xF0B21E, 0x2FA35C, 0xC9489A][i % 5]
    m = k.plain(c, 0.35, coat=0.4, wear=0.1)
    k.box(0.95, 0.85, 0.42, m, (0, 0, -1.02), r=0.1, up=g)
    k.lathe([(0.0, 0.2), (0.3, 0.14), (0.62, 0), (0.6, -0.02)], m, (0, 0, -0.28), up=g, n=28)
    for x in (-0.4, 0.4):
        for y in (-0.36, 0.36):
            k.rod(0.025, 0.62, k.plain(0xD9DCE0, 0.4, 0.6), (x, y, -0.56), up=g, n=8)
    k.rod(0.04, 0.3, k.plain(0xD9DCE0, 0.4, 0.6), (0, 0, -0.08), up=g, n=8)
    return g


def stall(x, y, turn, on, a, b, s=1.0):
    g = k.empty((x, y, 0), (0, 0, turn))
    g.scale = (s,) * 3
    wood = k.photo("wood_table_worn", 0.8)
    for q in (-1.2, 1.2):
        for v in (-0.8, 0.8):
            k.rod(0.04, 2.3, wood, (q, v, 1.15), up=g, n=10)
    k.box(2.5, 0.5, 0.9, k.photo("rough_linen", 0.4, tint=a, dark=1.4), (0, -0.7, 0.45), r=0.01, up=g)
    for i in range(10):
        m = k.photo("rough_linen", 0.4, tint=a if i % 2 else b, dark=1.4)
        k.box(0.262, 1.3, 0.012, m, (-1.18 + i * 0.262, -0.45, 2.42), (0.42, 0, 0), r=0, up=g)
        k.box(0.262, 1.0, 0.012, m, (-1.18 + i * 0.262, 0.55, 2.46), (-0.5, 0, 0), r=0, up=g)
        k.lathe([(0, 0), (0.13, 0)], m, (-1.18 + i * 0.262, -1.05, 2.16), (pi / 2, 0, 0), up=g, n=18)
    if on:
        for q in (-0.7, 0.0, 0.7):
            k.lathe([(0, -0.05), (0.035, -0.035), (0.045, 0), (0.02, 0.05)], k.glow((1, 0.72, 0.36), 70), (q, -0.75, 1.95), up=g, n=12)
        k.lamp("POINT", (x, y - 0.3, 1.9 * s), 90, WARM, 0.1)
    rnd = random.Random(int(x * 10))
    for i in range(16):
        k.lathe([(0, -0.09), (0.06, -0.07), (0.09, 0), (0.06, 0.07), (0, 0.09)], k.plain([0xE23B3B, 0xF1C21D, 0x2D8BD6, 0x35A05A, 0xE66AA8][i % 5], 0.3, coat=0.5), (-1.0 + i * 0.135, -0.65 + rnd.random() * 0.2, 0.98), up=g, n=18)


WHEEL_SHOW = [("wheel", "cars", "legs", "front")]
WHEEL = (0.0, 38.0, 7.7, 6.0)


def wheel(on):
    eye, pitch = (0, 0, 1.3), -7
    root = start(eye, pitch)
    k.sky("solitude_night", 0.35, turn=2.2, tint=(0.62, 0.72, 1.35))
    if len(WHEEL_SHOW[0]) != 1:
        k.sheet(120, 120, k.photo("dirt_floor", 3.0, tint=0xB98A62), (0, 50, 0), cuts=1)
        board.table(root, eye, k.photo("wood_table_worn", 0.8), w=1.1)
    giant_wheel(WHEEL[:3], WHEEL[3], on, show=WHEEL_SHOW[0])
    if len(WHEEL_SHOW[0]) == 1:
        return
    stall(-4.6, 14, 0.35, on, 0xC4282E, 0xF4E9D2)
    stall(4.4, 13, -0.35, on, 0x2A5FB4, 0xF4E9D2)
    stall(-7.0, 24, 0.4, on, 0xE8A81E, 0x2F8A58)
    stall(7.0, 23, -0.4, on, 0x9A3E9A, 0xF4E9D2)
    stall(-1.4, 29, 0.1, on, 0xE8A81E, 0xC4282E)
    for x, y, h in ((-3, 10.5, 4.4), (3.1, 10, 4.4), (-6, 16, 5), (6.2, 15.5, 5)):
        k.rod(0.045, h, k.photo("wood_table_worn", 0.6), (x, y, h / 2), n=10)
    for (a, b) in (((-22, 48, 11), (0, 50, 9.4)), ((0, 50, 9.4), (22, 48, 11)), ((-3, 10.5, 4.35), (-6, 16, 4.9)), ((3.1, 10, 4.35), (6.2, 15.5, 4.9)), ((-6, 16, 4.9), (-22, 48, 11)), ((6.2, 15.5, 4.9), (22, 48, 11))):
        pts = [tuple(a[j] + (b[j] - a[j]) * t - (0.7 * 4 * t * (1 - t) if j == 2 else 0) for j in range(3)) for t in [i / 26 for i in range(27)]]
        k.tube(pts, 0.012, k.plain(0x0C0C0D, 0.7))
        for i, p in enumerate(pts[1:-1]):
            f = max(1, p[1] / 22)
            k.lathe([(0, -0.05 * f), (0.032 * f, -0.03 * f), (0.036 * f, 0), (0.016 * f, 0.045 * f)], k.glow([(1, 0.72, 0.36), (1, 0.3, 0.2), (0.35, 1, 0.5), (0.4, 0.6, 1)][i % 4], 40) if on else k.plain(0x5A5C60, 0.3), (p[0], p[1], p[2] - 0.06), n=12)
    if on:
        k.lamp("AREA", (0, 8, 6), 500, WARM, 3, look=(0, 16, 0))
        k.lamp("AREA", (0, 32, 7.7), 1100, (1.0, 0.7, 0.5), 8, look=(0, 38, 5))
    k.lamp("AREA", (-6, 2, 12), 900, (0.4, 0.55, 1.0), 6, look=(0, 24, 6))



# ---------- the home screen: a village house with ten bulbs in the yard ----------
STRING = [(-0.62, 4.3, 2.42), (0.0, 4.5, 2.3), (0.64, 4.7, 2.44), (0.92, 5.5, 2.46), (0.1, 5.7, 2.3), (-0.78, 5.9, 2.45), (-1.28, 6.8, 2.42), (-0.42, 6.95, 2.26), (0.45, 7.1, 2.26), (1.3, 7.25, 2.44)]


def pillar(x, y, h, wood, stone):
    k.box(0.26, 0.26, 0.22, stone, (x, y, 0.11 + 0.45), r=0.012)
    k.lathe([(0.0, 0), (0.1, 0), (0.105, 0.04), (0.075, 0.1), (0.07, 0.16), (0.095, 0.2), (0.098, 0.26), (0.08, 0.34), (0.074, h - 0.62), (0.09, h - 0.56), (0.075, h - 0.5), (0.1, h - 0.42), (0.1, h - 0.36), (0, h - 0.36)], wood, (x, y, 0.67), n=40)
    k.box(0.5, 0.16, 0.12, wood, (x, y, 0.45 + h - 0.08), r=0.012)


def kolam(at, r, up=None):
    """White rice-flour lines drawn on the ground in front of the door."""
    flour = k.plain(0xF6F2E8, 0.95, wear=0, bump=0.6, scale=300)
    g = k.empty(at, up=up)
    g.scale = (r, r, 0.12)
    n = 220
    for f in (lambda a: 0.72 + 0.26 * math.cos(8 * a), lambda a: 0.72 - 0.26 * math.cos(8 * a), lambda a: 0.36 + 0.16 * math.cos(4 * a), lambda a: 0.36 - 0.16 * math.cos(4 * a), lambda a: 1.08 + 0.05 * math.cos(24 * a)):
        k.tube([(f(a) * math.cos(a), f(a) * math.sin(a), 0) for a in [i * 2 * pi / n for i in range(n)]], 0.0125, flour, up=g, closed=True, soft=False, n=3)
    for q, m in ((0.2, 8), (0.52, 8), (0.86, 16)):
        for i in range(m):
            a = (i + 0.5) * 2 * pi / m
            k.lathe([(0, 0.02), (0.022, 0.016), (0.03, 0)], flour, (q * math.cos(a), q * math.sin(a), 0), up=g, n=14)


def home(on):
    c, root = board.camera((0, 0, 1.45), 1.5, fstop=32)
    ROOT[0] = None
    c.data.dof.focus_distance = 6
    k.sky("rooftop_night", 0.2 if on else 0.42, turn=0.7, tint=(0.5, 0.62, 1.25))
    earth = k.photo("red_dirt_mud_01", 2.2, dark=1.0)
    k.sheet(60, 60, earth, (0, 25, 0), cuts=1)
    lime = k.photo("painted_plaster_wall", 2.4, tint=0xE9CF9C)
    wood, red = k.photo("wood_table_001", 0.9, dark=1.6, rough=0.85), k.photo("scuffed_cement", 1.8, tint=0xB8523E, rough=0.6, coat=0.25)
    y = 8.9
    k.box(9.4, 4, 3.0, lime, (0, y + 2, 1.5), r=0.01)
    k.box(9.4, 1.5, 0.45, red, (0, y - 0.72, 0.225), r=0.02)  # the raised porch
    k.box(1.5, 0.4, 0.22, red, (0, y - 1.65, 0.11), r=0.015)
    blue = k.photo("blue_metal_plate", 1.1)
    for sx in (-1, 1):  # double door
        k.box(0.5, 0.05, 2.0, wood, (sx * 0.26, y - 0.03, 1.46), r=0.004)
        for z in (0.85, 1.45, 2.05):
            k.box(0.36, 0.03, 0.42, wood, (sx * 0.26, y - 0.06, z), r=0.014)
        k.box(0.12, 0.13, 2.15, wood, (sx * 0.58, y - 0.06, 1.5), r=0.008)
        pane(sx * 1.75, 1.72, 0.85, 1.05, k.empty((0, y, 0)), k.glow((1.0, 0.6, 0.27), 1.8) if on else k.glow((0.02, 0.03, 0.06), 1), blue)
        pane(sx * 3.6, 1.72, 0.85, 1.05, k.empty((0, y, 0)), k.glow((1.0, 0.6, 0.27), 1.8) if on else k.glow((0.02, 0.03, 0.06), 1), blue)
        for x in (1.02, 2.65, 4.3):
            pillar(sx * x, y - 1.3, 2.35, wood, red)
        garland((sx * 0.66, y - 0.15, 2.62), (0, y - 0.15, 2.62), 0.2, 26, 0.035, 2 + sx)
        garland((sx * 0.68, y - 0.15, 2.62), (sx * 0.69, y - 0.15, 1.7), 0, 22, 0.035, 5 + sx)
    k.box(1.4, 0.14, 0.13, wood, (0, y - 0.06, 2.6), r=0.01)
    k.box(9.4, 0.14, 0.16, wood, (0, y - 1.3, 2.86), r=0.01)
    # the tiled roof
    tiles = k.photo("clay_roof_tiles_02", 1.7, dark=1.25)
    slope = 0.5
    ln = 3.6
    k.sheet(10.4, ln, tiles, (0, y - 1.85 + ln / 2 * math.cos(slope), 2.72 + ln / 2 * math.sin(slope)), (slope, 0, 0), cuts=260, shape=lambda a, b: 0.03 * abs(math.sin(a * pi / 0.21)) + 0.012 * ((b / 0.3) % 1))
    for i in range(24):
        k.box(0.06, 0.5, 0.07, wood, (-4.6 + i * 0.4, y - 1.6, 2.8), (slope, 0, 0), r=0.004)
    k.rod(0.09, 10.4, tiles, (0, y - 1.85 + ln * math.cos(slope), 2.76 + ln * math.sin(slope)), (0, pi / 2, 0))
    kolam((0, 5.6, 0.004), 0.78)
    k.model("vintage_day_bed", (-2.0, y - 0.62, 0.45), (0, 0, 0), 0.9)
    k.model("plastic_monobloc_chair_01", (1.6, 8.25, 0.45), (0, 0, -0.3))
    k.model("potted_plant_02", (-1.2, 6.85, 0), (0, 0, 1), 1.25)
    k.model("potted_plant_01", (0.98, 6.98, 0), (0, 0, 2), 0.86)
    k.model("brass_pot_01", (-0.8, y - 0.3, 0.45), (0, 0, 0.3), 0.9)
    k.model("wooden_ladder", (-2.45, 6.7, 0), (0, 0, 0.2)) if (k.CACHE / "models" / "wooden_ladder").exists() else None
    k.model("tree_small_02", (-8.2, 10.5, 0), (0, 0, 0), 1.4)
    k.model("tree_small_02", (3.4, 17.0, 0), (0, 0, 2), 1.6)
    k.model("shrub_01", (5.0, 6.7, 0), (0, 0, 0.1), 1.3)  # a row of small plants, over 3 m long
    # the string of bulbs, from pole to pole
    pole = k.photo("wood_table_worn", 0.5)
    ends = [(-1.75, 3.9, 2.75), (1.7, 5.05, 2.8), (-1.95, 6.3, 2.8), (2.1, 7.5, 2.8)]
    for x, q, z in ends:
        k.rod(0.032, z + 0.1, pole, (x, q, (z + 0.1) / 2), n=14)
    wire = k.plain(0x141210, 0.6)
    line = [ends[0], *STRING[0:3], ends[1], *STRING[3:6], ends[2], *STRING[6:10], ends[3]]
    up_ = [(x, q, z + (0.2 if (x, q, z) in STRING else 0)) for x, q, z in line]
    path = []
    for a_, b_ in zip(up_, up_[1:]):
        for i in range(8):
            t = i / 8
            path.append((a_[0] + (b_[0] - a_[0]) * t, a_[1] + (b_[1] - a_[1]) * t, a_[2] + (b_[2] - a_[2]) * t - 0.03 * 4 * t * (1 - t)))
    k.tube(path + [up_[-1]], 0.006, wire, soft=False, n=3)
    for x, q, z in STRING:
        bulb_lamp((x, q, z), on, 46, cord=0.21, size=1.5)
    k.lamp("AREA", (-4, 1, 5), 160 if on else 700, (0.4, 0.55, 1.0), 3, look=(0, 7, 1.5))


PLACES = {"bulb": bulb, "fan": fan, "tv": tv, "street": street, "wash": wash, "lights": lights, "sound": sound, "pump": pump, "cooler": cooler, "wheel": wheel, "home": home}


import more  # noqa: E402  levels 11 to 20 use the helpers above

PLACES.update(more.MORE)
