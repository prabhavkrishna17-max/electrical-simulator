"""The experiments: a science room with a practice board, and seven places where something else is done by hand.
Positions on the board come from ../src/bench.json; places in a room are written into info.json by pack.py (see SPOTS)."""
import json
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

import board
import kit as k
import places
import more
from board import U
from more import again, flat, moon, proto
from places import COOL, TUBE, WARM, bucket, bulb_lamp, pillar, room, shelf, start, tube_light, tumbler, window

pi, rad = math.pi, math.radians
G = json.loads((Path(__file__).parent.parent / "src" / "bench.json").read_text())
FAR = {}  # how far a thing that is moved by the game stands from the camera, in metres


# ---------- parts of the practice board, in board units ----------
def teak():
    return k.photo("teak_veneer", 0.2, rough=0.55, coat=0.35, dark=0.8, bump=0.3)


def knob(x, y, z, r, h, mat, up, teeth=22):
    """A round nut with a rough edge, for fingers."""
    bm = bmesh.new()
    n = teeth * 2
    rim = lambda q, zz: [bm.verts.new((q * (1 if i % 2 else 0.94) * math.cos(2 * pi * i / n), q * (1 if i % 2 else 0.94) * math.sin(2 * pi * i / n), zz)) for i in range(n)]
    rings = [rim(r * 0.9, 0), rim(r, h * 0.12), rim(r, h * 0.8), rim(r * 0.86, h)]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0][::-1]), bm.faces.new(rings[-1])
    me = bpy.data.meshes.new("knob")
    bm.to_mesh(me)
    bm.free()
    k._smooth(me, 25)
    return k._object("knob", me, mat, (x * U, y * U, z * U), (0, 0, x * 3), up).__setattr__("scale", (U,) * 3)


def post(x, y, root, z=0.25, color=None):
    """A brass post: the wire goes under the nut. The game hides the end of a live wire at the same height."""
    b = board.brass()
    k.lathe([(0, 0), (0.24, 0), (0.24, 0.045), (0.2, 0.06), (0, 0.06)], b, (x * U, y * U, z * U), up=root, n=40).scale = (U,) * 3
    k.rod(0.09 * U, 0.5 * U, b, (x * U, y * U, (z + 0.25) * U), up=root, n=24)
    knob(x, y, z + 0.2, 0.25, 0.24, k.plain(color, 0.35, coat=0.4, wear=0.2) if color is not None else b, root)
    k.rod(0.085 * U, 0.12 * U, b, (x * U, y * U, (z + 0.47) * U), up=root, n=24)


def base(x, y, root):
    w, h = G["base"]
    k.box(w * U, h * U, 0.25 * U, teak(), (x * U, y * U, 0.125 * U), r=0.0014, up=root)
    for sx in (-1, 1):
        board.screw((x + sx * (w / 2 - 0.17)) * U, (y + h / 2 - 0.17) * U, 0.25 * U, 0.06 * U, root, sx + x, board.steel_())
    for px, py in G["posts"]:
        post(x + px, y + py, root)


def lead(root, pts, color=0xD8C9A4, r=0.055):
    k.tube([(a * U, b * U, c * U) for a, b, c in pts], r * U, k.plain(color, 0.45, coat=0.2, wear=0.15), up=root)


def halo(color, power):
    """Light that is strongest in the middle of a round thing and gone at its edge."""
    m = bpy.data.materials.new("halo")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e, o, w, p, x, r = [t.nodes.new(f"ShaderNode{q}") for q in ("Emission", "OutputMaterial", "LayerWeight", "Math", "MixShader", "BsdfTransparent")]
    e.inputs["Color"].default_value, e.inputs["Strength"].default_value = (*color, 1), power
    w.inputs["Blend"].default_value = 0.5
    p.operation, p.inputs[0].default_value = "SUBTRACT", 1.0
    q = t.nodes.new("ShaderNodeMath")
    q.operation, q.inputs[1].default_value = "POWER", 3.4
    t.links.new(w.outputs["Facing"], p.inputs[1]), t.links.new(p.outputs[0], q.inputs[0]), t.links.new(q.outputs[0], x.inputs[0])
    t.links.new(r.outputs[0], x.inputs[1]), t.links.new(e.outputs[0], x.inputs[2]), t.links.new(x.outputs[0], o.inputs[0])
    return m


def small_bulb(g, on, glass_r=0.44):
    """A bulb along y, its cap at 0. Units."""
    glass = k.lathe([(0.0, 1.36), (0.12, 1.345), (0.27, 1.27), (0.39, 1.12), (glass_r, 0.93), (0.42, 0.76), (0.33, 0.58), (0.23, 0.44), (0.185, 0.32), (0.185, 0.24)], k.plain(0xFFFFFF, 0.02, clear=1.0, wear=0), up=g, rot=(-pi / 2, 0, 0), angle=80, n=64)
    glass.visible_shadow = False
    tin = k.plain(0xC9A860, 0.3, 1.0, wear=0.2)
    k.lathe([(0, 0.0), (0.2, 0.0)] + [q for i in range(5) for q in ((0.2, 0.03 + i * 0.055), (0.175, 0.055 + i * 0.055))] + [(0.2, 0.32), (0.19, 0.34), (0.17, 0.34)], tin, up=g, rot=(-pi / 2, 0, 0), n=40)
    pin = k.plain(0x99958A, 0.3, 1)
    k.lathe([(0, 0.3), (0.07, 0.3), (0.05, 0.62), (0, 0.66)], k.plain(0xEEF4F4, 0.05, clear=0.9, wear=0), up=g, rot=(-pi / 2, 0, 0), n=20)
    for s in (-1, 1):
        k.tube([(s * 0.03, 0.4, 0), (s * 0.05, 0.7, 0), (s * 0.17, 0.95, 0)], 0.009, pin, up=g)
    coil = [(-0.17 + 0.34 * i / 40, 0.95 + 0.05 * math.sin(pi * i / 40), 0.016 * math.cos(i * 1.7)) for i in range(41)]
    f = k.tube(coil, 0.02 if on else 0.009, k.glow((1, 0.55, 0.2), 900.0) if on else k.plain(0x55514A, 0.3, 1), up=g)
    f.visible_diffuse = f.visible_glossy = f.visible_transmission = False
    if on:
        # a soft shine inside the glass, as a camera sees it
        c = k.lathe([(0, 1.3), (0.2, 1.24), (0.34, 1.08), (0.37, 0.93), (0.33, 0.76), (0.2, 0.6), (0, 0.54)], halo((1, 0.36, 0.05), 11.0), up=g, rot=(-pi / 2, 0, 0), n=64)
        c.visible_diffuse = c.visible_glossy = c.visible_shadow = False


def bulb_part(x, y, root, state="off"):
    base(x, y, root)
    white = k.plain(0xEDEAE0, 0.3, coat=0.5, wear=0.15)
    g = k.empty((x * U, (y - 0.42) * U, 0.68 * U), up=root)
    g.scale = (U,) * 3
    k.box(0.74, 0.5, 0.42, white, (0, 0.12, -0.24), r=0.06, up=g)
    k.lathe([(0.0, 0.0), (0.33, 0.0), (0.36, 0.03), (0.36, 0.36), (0.33, 0.4), (0.24, 0.4), (0.24, 0.1), (0, 0.1)], white, (0, -0.1, 0), (-pi / 2, 0, 0), up=g, n=56)
    if state == "out":
        b = k.empty((x * U + 0.62 * U, (y + 0.52) * U, 0.68 * U), (0, 0, pi / 2 + 0.12), up=root)
        b.scale = (U,) * 3
        small_bulb(b, False)
        k.lathe([(0, 0.02), (0.21, 0.02), (0.21, 0.25)], k.plain(0xC9A860, 0.35, 1.0), up=g, rot=(-pi / 2, 0, 0), n=40)
    else:
        b = k.empty((0, 0.06, 0), up=g)
        small_bulb(b, state == "on")
    for s in (-1, 1):
        lead(root, [(x + s * 0.3, y - 0.42, 0.42), (x + s * 0.55, y - 0.46, 0.33), (x + s * 0.92, y - 0.49, 0.33)])


def button_part(x, y, root, state="up"):
    base(x, y, root)
    cream, red = k.plain(0xEFE8D6, 0.3, coat=0.5, wear=0.15), k.plain(0xC2121A, 0.28, coat=0.6, wear=0.15)
    down = 0.13 if state == "down" else 0
    k.lathe([(0, 0), (0.72, 0), (0.74, 0.05), (0.7, 0.16), (0.55, 0.22), (0.47, 0.22), (0.47, 0.1), (0, 0.1)], cream, (x * U, (y + 0.1) * U, 0.25 * U), up=root, n=72).scale = (U,) * 3
    k.lathe([(0, 0.0), (0.43, 0.0), (0.44, 0.24), (0.4, 0.31), (0.2, 0.35), (0, 0.36)], red, (x * U, (y + 0.1) * U, (0.36 - down) * U), up=root, n=64).scale = (U,) * 3
    for s in (-1, 1):
        lead(root, [(x + s * 0.6, y - 0.1, 0.3), (x + s * 0.8, y - 0.3, 0.31), (x + s * 0.95, y - 0.46, 0.33)])


def switch_part(x, y, root, state="open"):
    """A knife switch: one sees at once whether the way is open."""
    base(x, y, root)
    b, black = board.brass(), k.plain(0x17181B, 0.35, coat=0.5, wear=0.2)
    for s in (-1, 1):
        k.box(0.3 * U, 0.44 * U, 0.07 * U, b, ((x + s * 0.58) * U, (y + 0.16) * U, 0.285 * U), r=0.0004, up=root)
        for q in (-0.09, 0.09):
            k.box(0.26 * U, 0.05 * U, 0.34 * U, b, ((x + s * 0.58) * U, (y + 0.16 + q) * U, 0.47 * U), r=0.0004, up=root)
        lead(root, [(x + s * 0.62, y - 0.04, 0.31), (x + s * 0.8, y - 0.28, 0.31), (x + s * 0.95, y - 0.46, 0.33)])
    g = k.empty(((x - 0.58) * U, (y + 0.16) * U, 0.52 * U), (0, 0 if state == "closed" else -0.95, 0), up=root)
    g.scale = (U,) * 3
    k.box(1.5, 0.09, 0.2, b, (0.68, 0, 0), r=0.02, up=g)
    k.lathe([(0, 0), (0.1, 0), (0.13, 0.08), (0.14, 0.4), (0.11, 0.5), (0, 0.53)], black, (1.34, 0, 0), (0, pi / 2, 0), up=g, n=32)


def bell_part(x, y, root, state="still"):
    base(x, y, root)
    chrome, red, steel = k.plain(0xD9DADC, 0.14, 1, wear=0.08), k.photo("rough_linen", 0.02, tint=0xC4381A, dark=1.4), board.steel_()
    gx, gy = x - 0.3, y + 0.14
    k.lathe([(0.63, 0.0), (0.64, 0.03), (0.6, 0.16), (0.46, 0.3), (0.24, 0.38), (0.09, 0.4), (0.09, 0.45), (0, 0.46)], chrome, (gx * U, gy * U, 0.42 * U), up=root, n=96, angle=60).scale = (U,) * 3
    k.rod(0.1 * U, 0.2 * U, steel, (gx * U, gy * U, 0.34 * U), up=root)
    for q in (0.5, 0.1):  # two coils
        k.rod(0.17 * U, 0.34 * U, red, ((x + 0.86) * U, (y + q) * U, 0.46 * U), (0, pi / 2, 0), up=root, n=40)
        for e in (-0.19, 0.19):
            k.rod(0.21 * U, 0.035 * U, k.plain(0x1B1B1D, 0.4), ((x + 0.86 + e) * U, (y + q) * U, 0.46 * U), (0, pi / 2, 0), up=root, n=40)
    k.box(0.06 * U, 0.72 * U, 0.3 * U, steel, ((x + 0.6) * U, (y + 0.3) * U, 0.42 * U), r=0.0004, up=root)
    k.tube([((x + 0.58) * U, (y + 0.62) * U, 0.5 * U), ((x + 0.5) * U, (y + 0.72) * U, 0.52 * U), ((x + 0.34) * U, (y + 0.6) * U, 0.52 * U)], 0.03 * U, steel, up=root)
    k.lathe([(0, -0.1), (0.07, -0.07), (0.1, 0), (0.07, 0.07), (0, 0.1)], steel, ((x + 0.33) * U, (y + 0.58) * U, 0.52 * U), up=root, n=24).scale = (U,) * 3
    for s in (-1, 1):
        lead(root, [(x + 0.5 + s * 0.2, y - 0.12, 0.3), (x + s * 0.6 + 0.1, y - 0.36, 0.31), (x + s * 0.95, y - 0.47, 0.33)])


def motor_part(x, y, root, state="still"):
    """The motor seen from the front. The game draws its wheel."""
    base(x, y, root)
    tin, cream = k.plain(0xBFC2C4, 0.28, 1, wear=0.2, scale=5), k.plain(0x2B2D33, 0.4, coat=0.3)
    cy = y + 0.14
    k.lathe([(0, 0), (0.6, 0), (0.62, 0.03), (0.62, 0.6), (0.58, 0.66), (0.24, 0.66), (0.22, 0.74), (0.1, 0.74)], tin, (x * U, cy * U, 0.25 * U), up=root, n=80).scale = (U,) * 3
    k.box(1.42 * U, 0.2 * U, 0.12 * U, cream, (x * U, cy * U, 0.31 * U), r=0.0006, up=root)
    for s in (-1, 1):
        board.screw((x + s * 0.66) * U, cy * U, 0.37 * U, 0.055 * U, root, s, board.steel_())
        lead(root, [(x + s * 0.4, y - 0.3, 0.3), (x + s * 0.7, y - 0.42, 0.31), (x + s * 0.95, y - 0.48, 0.33)])


def fuse_part(x, y, root, state="ok"):
    base(x, y, root)
    b, cy, z = board.brass(), y + 0.16, 0.62
    black = k.plain(0x232428, 0.4, coat=0.3)
    k.box(1.72 * U, 0.5 * U, 0.12 * U, black, (x * U, cy * U, 0.31 * U), r=0.0008, up=root)
    for s in (-1, 1):
        for q in (-1, 1):
            k.tube([((x + s * 0.62) * U, (cy + q * 0.02) * U, 0.37 * U), ((x + s * 0.62) * U, (cy + q * 0.22) * U, 0.5 * U), ((x + s * 0.62) * U, (cy + q * 0.23) * U, 0.66 * U), ((x + s * 0.62) * U, (cy + q * 0.16) * U, 0.8 * U), ((x + s * 0.62) * U, (cy + q * 0.22) * U, 0.88 * U)], 0.045 * U, b, up=root)
        k.rod(0.2 * U, 0.34 * U, k.plain(0xD5D7D9, 0.2, 1, wear=0.12), ((x + s * 0.62) * U, cy * U, z * U), (0, pi / 2, 0), up=root)
        lead(root, [(x + s * 0.7, cy - 0.2, 0.33), (x + s * 0.85, y - 0.25, 0.31), (x + s * 0.95, y - 0.46, 0.33)])
    glass = k.rod(0.18 * U, 0.94 * U, k.plain(0xFFFFFF, 0.02, clear=1, wear=0), (x * U, cy * U, z * U), (0, pi / 2, 0), up=root)
    glass.visible_shadow = False
    wire = k.plain(0xD9DADC, 0.25, 1)
    if state == "ok":
        k.tube([((x + a) * U, (cy + 0.03 * math.sin(a * 9)) * U, z * U) for a in [-0.48 + 0.96 * i / 12 for i in range(13)]], 0.018 * U, wire, up=root)
    else:  # melted: two ends, and black smoke on the glass
        for s in (-1, 1):
            k.tube([((x + s * 0.48) * U, cy * U, z * U), ((x + s * 0.34) * U, (cy - 0.02) * U, z * U), ((x + s * 0.27) * U, (cy - 0.07) * U, (z - 0.03) * U)], 0.02 * U, wire, up=root)
            k.lathe([(0, -0.03), (0.035, 0), (0, 0.035)], wire, ((x + s * 0.26) * U, (cy - 0.075) * U, (z - 0.03) * U), up=root, n=14).scale = (U,) * 3
        soot = bpy.data.materials.new("soot")
        soot.use_nodes = True
        t = soot.node_tree
        s_, m_, o_ = t.nodes["Principled BSDF"], t.nodes.new("ShaderNodeMixShader"), t.nodes["Material Output"]
        s_.inputs["Base Color"].default_value = (0.012, 0.009, 0.007, 1)
        tr, co, no, ra = (t.nodes.new(f"ShaderNode{n}") for n in ("BsdfTransparent", "TexCoord", "TexNoise", "ValToRGB"))
        no.inputs["Scale"].default_value = 300
        ra.color_ramp.elements[0].position, ra.color_ramp.elements[1].position = 0.36, 0.62
        t.links.new(co.outputs["Object"], no.inputs["Vector"]), t.links.new(no.outputs["Fac"], ra.inputs["Fac"]), t.links.new(ra.outputs["Color"], m_.inputs[0])
        t.links.new(tr.outputs[0], m_.inputs[1]), t.links.new(s_.outputs[0], m_.inputs[2]), t.links.new(m_.outputs[0], o_.inputs[0])
        k.rod(0.17 * U, 0.6 * U, soot, (x * U, cy * U, z * U), (0, pi / 2, 0), up=root)


def led_part(x, y, root, state="off"):
    base(x, y, root)
    cy = y + 0.24
    ink = k.plain(0xF6F3EA, 0.5, wear=0)
    k.lathe([(0, 0), (0.52, 0), (0.52, 0.06), (0.44, 0.12), (0.36, 0.12), (0.36, 0.05), (0, 0.05)], k.plain(0x1B1B1D, 0.4, coat=0.3), (x * U, cy * U, 0.25 * U), up=root, n=56).scale = (U,) * 3
    red = k.glow((1.0, 0.012, 0.004), 1.5) if state == "on" else k.plain(0x8E1212, 0.12, coat=1, clear=0.45, wear=0)
    d = k.lathe([(0.3, 0.0), (0.33, 0.02), (0.33, 0.08), (0.3, 0.1), (0.3, 0.3), (0.24, 0.45), (0.13, 0.54), (0, 0.57)], red, (x * U, cy * U, 0.3 * U), up=root, n=48)
    d.scale = (U,) * 3
    d.visible_diffuse = state != "on"
    if state == "on":  # the bright grain inside
        c = k.lathe([(0, 0.6), (0.12, 0.59), (0.2, 0.5)], halo((1.0, 0.16, 0.08), 16), (x * U, cy * U, 0.3 * U), up=root, n=40)
        c.scale, c.visible_diffuse, c.visible_glossy = (U,) * 3, False, False
    # the sign for one-way: an arrow against a wall. Power passes from left to right
    k.tube([((x + a) * U, (y - 0.5 + b) * U, 0.254 * U) for a, b in ((-0.5, 0), (-0.18, 0), (-0.18, 0.17), (0.12, 0), (-0.18, -0.17), (-0.18, 0))], 0.026 * U, ink, up=root, soft=False)
    k.tube([((x + a) * U, (y - 0.5 + b) * U, 0.254 * U) for a, b in ((0.14, 0.17), (0.14, -0.17))], 0.026 * U, ink, up=root, soft=False)
    k.tube([((x + a) * U, (y - 0.5) * U, 0.254 * U) for a in (0.14, 0.5)], 0.026 * U, ink, up=root, soft=False)


PARTS = {"bulb": (bulb_part, ("off", "on", "out")), "button": (button_part, ("up", "down")), "switch": (switch_part, ("open", "closed")), "bell": (bell_part, ("still",)),
         "motor": (motor_part, ("still",)), "fuse": (fuse_part, ("ok", "blown")), "led": (led_part, ("off", "on"))}
STATES = [(p, s) for p, (_, ss) in PARTS.items() for s in ss]


def cells(x, y, root, posts=None):
    """Four small cells one after another: 6 volts. `posts` stand beside or below them."""
    black, tin = k.plain(0x17181B, 0.42, coat=0.2, wear=0.2), k.plain(0xC9CBCD, 0.22, 1, wear=0.15)
    side = posts is None
    posts = posts or G["battery"]["posts"]
    if side:
        k.box(3.5 * U, 0.86 * U, 0.25 * U, black, (x * U, posts[0][1] * U, 0.125 * U), r=0.002, up=root)
    else:
        k.box(2.36 * U, 2.6 * U, 0.25 * U, black, (x * U, (y - 0.3) * U, 0.125 * U), r=0.002, up=root)
    k.box(2.36 * U, 2.06 * U, 0.3 * U, black, (x * U, y * U, 0.15 * U), r=0.002, up=root)
    for s in (-1, 1):
        k.box(2.36 * U, 0.08 * U, 0.62 * U, black, (x * U, (y + s * 0.99) * U, 0.31 * U), r=0.0008, up=root)
    skin, band = k.plain(0x1C4F96, 0.3, coat=0.5, wear=0.12), k.plain(0xF2B51C, 0.3, coat=0.5, wear=0.12)
    for i in range(4):
        cx, turn = x + (i - 1.5) * 0.555, i % 2
        g = k.empty((cx * U, y * U, 0.56 * U), (0, 0, pi * turn), up=root)
        g.scale = (U,) * 3
        k.lathe([(0, -0.89), (0.24, -0.89), (0.262, -0.87), (0.262, 0.4), (0.262, 0.4)], skin, rot=(-pi / 2, 0, 0), up=g, n=48)
        k.lathe([(0.262, 0.4), (0.262, 0.8), (0.24, 0.82), (0.1, 0.82)], band, rot=(-pi / 2, 0, 0), up=g, n=48)
        k.lathe([(0, 0.815), (0.09, 0.815), (0.09, 0.9), (0, 0.905)], tin, rot=(-pi / 2, 0, 0), up=g, n=24)
        k.words("1.5V", 0.23, k.plain(0xF6F3EA, 0.4, wear=0), (0.0, -0.3, 0.2632), (0, 0, pi / 2 * (1 - 2 * turn) + pi * turn), up=g)
        k.words("+", 0.34, k.plain(0x111214, 0.4, wear=0), (0, 0.6, 0.2632), (0, 0, pi * turn), up=g)
        for e in (-1, 1):
            k.box(0.3 * U, 0.03 * U, 0.36 * U, tin, (cx * U, (y + e * 0.94) * U, 0.5 * U), r=0.0003, up=root)
    white = k.plain(0xF6F3EA, 0.5, wear=0)
    for (px, py), c, sign in zip(posts, (0x17181B, 0xC2121A), "-+"):
        post(px, py, root, color=0x2A2B30 if sign == "-" else c)
        if side:
            k.words(sign, 0.62 * U, white if sign == "-" else k.plain(0xFF4A3C, 0.5, wear=0), (px * U, (py + (0.2 if sign == "-" else 0.2) - 0.52) * U, 0.2505 * U), up=root) if False else None
            k.box(0.5 * U, 0.42 * U, 0.03 * U, white, ((px + (0.0)) * U, (py + 0.68) * U, 0.02 * U), r=0.0006, up=root)
            k.words(sign, 0.6 * U, k.plain(0x111214 if sign == "-" else 0xC2121A, 0.5, wear=0), (px * U, (py + 0.7) * U, 0.037 * U), up=root)
        else:
            k.words(sign, 0.5 * U, white if sign == "-" else k.plain(0xFF5A48, 0.5, wear=0), ((px + (0.42 if sign == "-" else -0.42)) * U, py * U, 0.2505 * U), up=root)


# ---------- the science room ----------
def chalk(pts, r=0.006):
    k.tube([(x, 0, z) for x, z in pts], r, k.plain(0xE9ECE6, 0.95, wear=0), up=chalk.on, soft=False, n=1).scale = (1, 0.15, 1)


def lab_room():
    eye, pitch = (0, 0, 1.5), -12
    root = start(eye, pitch)
    k.sky(color=(0.05, 0.07, 0.12))
    room(6.4, 4.1, 3.0, k.photo("painted_plaster_wall", 2.4, tint=0xEFE6C8), k.photo("terrazzo_tiles", 1.4, rough=0.5, coat=0.2), low=(1.12, k.photo("painted_plaster_wall", 2.0, tint=0x4F8F86)))
    board.table(root, eye, k.photo("wood_table_001", 0.9, dark=0.9), w=1.5, d=0.7)
    # the blackboard, with what the class drew this morning
    wood = k.photo("teak_veneer", 0.6, dark=0.8, coat=0.2)
    g = k.empty((0.0, 4.06, 1.86))
    k.box(2.5, 0.03, 1.06, k.plain(0x1E2B27, 0.85, wear=0.12, bump=0.05), (0, 0, 0), r=0.002, up=g)
    for s in (-1, 1):
        k.box(2.62, 0.05, 0.06, wood, (0, -0.01, s * 0.55), r=0.004, up=g), k.box(0.06, 0.05, 1.16, wood, (s * 1.28, -0.01, 0), r=0.004, up=g)
    k.box(2.4, 0.09, 0.02, wood, (0, -0.06, -0.57), r=0.003, up=g)
    chalk.on = k.empty((0, -0.017, 0), up=g)
    circle = lambda x, z, r, a=0, b=2 * pi, n=26: [(x + r * math.cos(a + (b - a) * i / n), z + r * math.sin(a + (b - a) * i / n)) for i in range(n + 1)]
    chalk(circle(0.0, 0.2, 0.16)), chalk([(-0.09, 0.11), (0.09, 0.3)]), chalk([(0.09, 0.11), (-0.09, 0.3)])  # lamp
    chalk([(-0.16, 0.2), (-0.55, 0.2), (-0.55, -0.26), (-0.1, -0.26)]), chalk([(0.16, 0.2), (0.55, 0.2), (0.55, -0.26), (0.1, -0.26)])
    for i in range(4):  # cells
        chalk([(-0.1 + i * 0.067, -0.16 if i % 2 else -0.21), (-0.1 + i * 0.067, -0.36 if i % 2 else -0.31)], 0.006 if i % 2 else 0.01)
    for i in range(8):
        a = i * pi / 4 + 0.2
        chalk([(0.23 * math.cos(a), 0.2 + 0.23 * math.sin(a)), (0.31 * math.cos(a), 0.2 + 0.31 * math.sin(a))], 0.005)
    chalk([(-1.05, -0.3), (-1.05, -0.02), (-0.9, 0.12), (-0.75, -0.02), (-0.75, -0.3), (-1.05, -0.3)], 0.005), chalk([(-0.93, -0.3), (-0.93, -0.12), (-0.84, -0.12), (-0.84, -0.3)], 0.005)  # a house
    chalk([(0.86, -0.3), (0.86, 0.1), (0.8, 0.34)], 0.006)
    for a in (0.1, 0.8, 1.6, 2.4, 3.0):
        chalk([(0.8 + 0.2 * t * math.cos(a), 0.34 + 0.16 * math.sin(a) * t - 0.1 * t * t) for t in (0, 0.35, 0.7, 1.0)], 0.005)
    k.box(0.07, 0.03, 0.018, k.plain(0xF4F2EC, 0.9), (0.3, -0.08, -0.55), up=g), k.box(0.15, 0.05, 0.04, k.photo("rough_linen", 0.1, dark=0.6), (-0.5, -0.07, -0.54), up=g)
    # shelves with glass, copper and coils
    glass = k.plain(0xF4FAFA, 0.03, clear=0.95, wear=0)
    for s in (-1, 1):
        for z in (1.3, 1.72, 2.14):
            shelf((s * 2.15, 4.09, z), 1.2, wood, 0.28)
    rnd = random.Random(3)
    juice = [k.plain(c, 0.05, coat=1, clear=0.55, wear=0) for c in (0x2E86C8, 0xD98A1C, 0x3E9A54, 0xB23A6A)]
    for i in range(18):
        s, row = (-1, 1)[i % 2], (i // 2) % 3
        x, z = s * 2.15 + (i // 6 - 1) * 0.36 + rnd.uniform(-0.05, 0.05), 1.302 + 0.42 * row
        c = juice[i % 4]
        kind = (i * 7) % 4
        if kind == 0:  # a round flask
            k.lathe([(0, 0.0), (0.05, 0.0), (0.08, 0.05), (0.075, 0.1), (0.03, 0.15), (0.022, 0.24), (0.027, 0.245)], glass, (x, 3.95, z), n=40), k.lathe([(0, 0.004), (0.048, 0.004), (0.076, 0.05), (0.073, 0.085), (0, 0.085)], c, (x, 3.95, z), n=40)
        elif kind == 1:
            k.lathe([(0, 0), (0.09, 0), (0.02, 0.17), (0.02, 0.23), (0.026, 0.235)], glass, (x, 3.95, z), n=40), k.lathe([(0, 0.004), (0.084, 0.004), (0.055, 0.07), (0, 0.07)], c, (x, 3.95, z), n=40)
        elif kind == 2:  # a coil of copper wire
            k.lathe([(0.03, 0), (0.1, 0), (0.1, 0.012), (0.045, 0.012), (0.045, 0.1), (0.1, 0.1), (0.1, 0.112), (0.03, 0.112)], wood, (x, 3.95, z), n=40), k.lathe([(0.045, 0.012), (0.082, 0.014), (0.084, 0.098), (0.045, 0.1)], k.plain(0xC97A45, 0.3, 1, bump=0.8, scale=300), (x, 3.95, z), n=40)
        else:
            k.lathe([(0, 0), (0.055, 0), (0.055, 0.15), (0.035, 0.17), (0.035, 0.2), (0, 0.2)], k.plain(0x5A2E12, 0.08, coat=1, clear=0.4, wear=0), (x, 3.95, z), n=40), k.box(0.07, 0.002, 0.05, k.plain(0xF1EBDD, 0.7), (x, 3.894, z + 0.08), r=0)
    # tables and stools of the class
    for x, y in ((-1.7, 2.6), (1.7, 2.6), (-1.9, 1.3), (1.9, 1.3)):
        k.box(1.5, 0.62, 0.05, k.photo("wood_table_001", 1.2, dark=0.8), (x, y, 0.86), r=0.006)
        for a in (-0.68, 0.68):
            for b in (-0.25, 0.25):
                k.box(0.06, 0.06, 0.84, wood, (x + a, y + b, 0.42), r=0.004)
        k.model("wooden_stool_01", (x + 0.3, y - 0.55, 0), (0, 0, x), 0.9)
    k.model("wall_clock", (0.0, 4.07, 2.62), (0, 0, 0), 1.0) if False else None
    window(-3.2, 2.2, 1.75, 1.2, 1.3, k.glow((0.16, 0.24, 0.5), 0.6), wood, side=-1), window(3.2, 2.2, 1.75, 1.2, 1.3, k.glow((0.16, 0.24, 0.5), 0.6), wood, side=1)
    tube_light((0.0, 4.07, 2.66), True, w=1.2, power=52)
    k.lamp("AREA", (-1.2, 1.6, 2.9), 26, TUBE, 0.9, look=(0, 3.6, 1.4)), k.lamp("AREA", (1.6, 1.0, 2.9), 20, (1, 0.93, 0.82), 0.9, look=(0.4, 3.8, 1.5))
    return root


def lab(on, parts=()):
    root = lab_room()
    board.plank(root)
    cells(*G["battery"]["at"], root)
    for (name, state), slot in parts:
        PARTS[name][0](*G["slots"][slot], root, state)


def baked(root, pts, color, r=0.1):
    k.tube([(x * U, y * U, z * U) for x, y, z in pts], r * U, k.plain(color, 0.36, coat=0.3, wear=0.12), up=root)


RED, BLACK = board.PVC["L"], board.PVC["N"]


def through(on):
    root = lab_room()
    board.plank(root)
    g = G["through"]
    (nx, ny), (px, py) = g["batteryPosts"]
    cells(*g["battery"], root, g["batteryPosts"])
    lx, ly = g["lamp"]
    bulb_part(lx, ly, root, "on" if on else "off")
    if on:
        k.lamp("POINT", (lx * U, (ly + 0.55) * U, 1.5 * U), 0.35, WARM, 0.012, up=root)
    (ax, ay), (bx, by) = g["clips"]
    b = board.brass()
    for x in (ax, bx):
        k.box(0.62 * U, 0.72 * U, 0.16 * U, k.plain(0x232428, 0.4, coat=0.3), (x * U, ay * U, 0.08 * U), r=0.001, up=root)
        for q in (-1, 1):  # two springs that hold what lies between them
            k.tube([(x * U, (ay + q * 0.06) * U, 0.17 * U), (x * U, (ay + q * 0.3) * U, 0.22 * U), (x * U, (ay + q * 0.32) * U, 0.4 * U), (x * U, (ay + q * 0.22) * U, 0.52 * U), (x * U, (ay + q * 0.34) * U, 0.62 * U)], 0.055 * U, b, up=root)
        k.box(0.3 * U, 0.6 * U, 0.05 * U, b, (x * U, ay * U, 0.18 * U), r=0.0004, up=root)
    z = 0.13
    baked(root, [(px, py, 0.36), (px + 0.25, py - 0.3, 0.2), (px + 0.75, py - 0.28, z), (lx - 0.98 - 0.12, ly - 1.05, z + 0.03), (lx - 0.98, ly - 0.5, 0.36)], RED)
    baked(root, [(nx, ny, 0.36), (nx - 0.02, ny - 0.4, 0.18), (nx + 0.16, ny - 0.92, z), (ax - 0.75, ay, z), (ax - 0.1, ay, 0.2)], BLACK)
    baked(root, [(lx + 0.98, ly - 0.5, 0.36), (lx + 1.06, ly - 1.0, 0.16), (lx + 0.95, ay + 0.22, z), (lx + 0.35, ay, z), (bx + 0.1, by, 0.2)], RED)
    # a cloth under the things that are tried
    k.box(5.9 * U, 2.62 * U, 0.03 * U, k.photo("rough_linen", 0.16, tint=0x3E6FA8, dark=1.1, bump=0.5), (0, 1.03 * U, 0.015 * U), r=0.0003, up=root)


def broken(on):
    root = lab_room()
    board.plank(root)
    g = G["break"]
    cells(*G["battery"]["at"], root)
    lx, ly = g["lamp"]
    bulb_part(lx, ly, root, "on" if on else "off")
    if on:
        k.lamp("POINT", (lx * U, (ly + 0.55) * U, 1.5 * U), 0.35, WARM, 0.012, up=root)
    P = g["posts"]
    for x, y in P[1:-1]:
        k.box(0.62 * U, 0.62 * U, 0.2 * U, k.plain(0x232428, 0.4, coat=0.3), (x * U, y * U, 0.1 * U), r=0.0012, up=root)
        post(x, y, root, 0.18)
    for i, ((x0, y0), (x1, y1)) in enumerate(zip(P, P[1:])):
        z0, z1 = 0.36 if i == 0 else 0.29, 0.36 if i == len(P) - 2 else 0.29
        if i == 0:
            mid = [(x0 + 0.42, y0 + 0.2, 0.2), (x0 + 1.12, y0 + 0.8, 0.13), (x1 + 0.12, y1 - 0.75, 0.13)]
        elif i == len(P) - 2:
            mid = [(x0 + 0.25, y0 + 0.5, 0.13)]
        elif x0 == x1:
            mid = [(x0 + 0.06, (y0 + y1) / 2, 0.13)]
        else:
            mid = [(x0 + (x1 - x0) * 0.3, y0 - 0.07, 0.12), (x0 + (x1 - x0) * 0.7, y0 - 0.07, 0.12)]
        baked(root, [(x0, y0, z0), *mid, (x1, y1, z1)], RED)
    (nx, ny) = G["battery"]["posts"][0]
    baked(root, [(lx - 0.98, ly - 0.5, 0.36), (lx - 1.5, ly - 0.62, 0.14), (-2.72, 4.7, 0.13), (-2.9, 3.9, 0.12), (-2.9, 1.7, 0.12), (-2.55, 0.62, 0.13), (nx - 0.4, ny + 0.02, 0.2), (nx, ny, 0.36)], BLACK)


# ---------- things a finger moves over the board: seen by the same camera, with their own shadow ----------
def lying(name):
    """Each thing lies round the point (0, 0) along x, about 2.2 long."""
    g = k.empty()
    steel, gold = k.plain(0xD5D7D9, 0.16, 1, wear=0.1), k.plain(0xE0B04A, 0.2, 1, wear=0.12)
    z = 0.12
    if name == "spoon":
        k.lathe([(0, 0), (0.12, 0.012), (0.27, 0.07), (0.36, 0.17), (0.37, 0.18), (0.35, 0.18), (0.26, 0.1), (0.1, 0.035), (0, 0.025)], steel, (-0.78, 0, 0.02), up=g, n=64).scale = (1.25, 0.94, 1)
        h = k.tube([(-0.42, 0, 0.17), (-0.2, 0, 0.13), (0.3, 0, 0.09), (0.9, 0, 0.07), (1.12, 0, 0.08)], 0.085, steel, up=g)
        h.scale = (1, 1, 0.55)
        k.lathe([(0, 0), (0.16, 0.0), (0.16, 0.05), (0, 0.06)], steel, (1.12, 0, 0.03), up=g, n=40).scale = (1.3, 0.95, 1)
    elif name == "key":
        ring = k.lathe([(0.2, 0), (0.42, 0), (0.44, 0.03), (0.44, 0.11), (0.42, 0.14), (0.2, 0.14), (0.18, 0.11), (0.18, 0.03), (0.2, 0)], gold, (-0.78, 0, 0.02), up=g, n=56)
        ring.scale = (1, 0.92, 1)
        k.rod(0.085, 1.55, gold, (0.4, 0, 0.1), (0, pi / 2, 0), up=g)
        for x, w, h in ((0.98, 0.12, 0.34), (0.74, 0.12, 0.26), (0.86, 0.14, 0.14)):
            k.box(w, h, 0.1, gold, (x, -h / 2 - 0.03, 0.1), r=0.015, up=g)
        k.rod(0.12, 0.09, gold, (-0.3, 0, 0.1), (0, pi / 2, 0), up=g)
    elif name in ("bangle", "glass"):
        m = k.plain(0xDDA53A, 0.2, 1, wear=0.1, bump=0.5, scale=26) if name == "bangle" else k.plain(0x12A05A, 0.04, coat=1, clear=0.75, wear=0)
        r = 0.86
        k.tube([(r * math.cos(a), r * math.sin(a), z) for a in [i * 2 * pi / 40 for i in range(40)]], 0.1, m, up=g, closed=True)
        dots = 24 if name == "bangle" else 16
        for i in range(dots):
            a = i * 2 * pi / dots
            k.lathe([(0, -0.045), (0.045, 0), (0, 0.045)], gold if name == "glass" else steel, (r * math.cos(a), r * math.sin(a), z + 0.09), up=g, n=12)
    elif name == "pin":  # a big safety pin
        k.tube([(-0.95, 0.16, z), (0.7, 0.16, z), (1.0, 0.1, z), (1.08, 0, z), (1.0, -0.1, z), (0.85, -0.06, z), (0.9, 0.03, z), (1.0, 0.0, z), (0.7, -0.17, z), (-0.8, -0.13, z), (-0.98, -0.1, z)], 0.045, steel, up=g)
        k.box(0.32, 0.52, 0.16, steel, (-0.98, 0.02, z), r=0.06, up=g)
    elif name == "comb":
        m = k.plain(0xC4342C, 0.22, coat=0.6, wear=0.1, thin=0.1)
        k.box(2.3, 0.26, 0.13, m, (0, 0.28, 0.08), r=0.05, up=g)
        for i in range(24):
            k.box(0.045, 0.62, 0.09, m, (-1.06 + i * 0.092, -0.1, 0.07), r=0.018, up=g, steps=2)
        for s in (-1, 1):
            k.box(0.09, 0.66, 0.12, m, (s * 1.11, -0.06, 0.08), r=0.035, up=g)
    elif name == "stick":
        k.box(2.35, 0.4, 0.09, k.photo("oak_veneer_01", 1.3, dark=1.35, rough=1.1, bump=0.5), (0, 0, 0.05), r=0.04, up=g)
        for s in (-1, 1):
            k.lathe([(0, 0), (0.2, 0), (0.2, 0.09), (0, 0.09)], k.photo("oak_veneer_01", 1.3, dark=1.35, rough=1.1, bump=0.5), (s * 1.17, 0, 0.005), up=g, n=40)
    elif name == "eraser":
        k.box(2.0, 0.8, 0.36, k.plain(0xE98A96, 0.75, wear=0.1, bump=0.3, scale=40), (0, 0, 0.18), r=0.1, up=g, steps=5)
        k.box(1.16, 0.83, 0.385, k.plain(0x2A62B8, 0.55, wear=0.1), (0.26, 0, 0.18), r=0.05, up=g)
        k.box(1.17, 0.832, 0.12, k.plain(0xF4F1E8, 0.55, wear=0.1), (0.26, 0, 0.18), r=0.02, up=g).scale = (1, 0.3, 3.22)
    elif name in ("probe", "probelit"):  # a tester: a lamp in a clear handle, a thin point
        lit = name == "probelit"
        t = k.empty((0, 0, 0.55), (0, 0, 0), up=g)
        k.lathe([(0, 0), (0.03, 0.06), (0.05, 0.6), (0.05, 0.9)], steel, up=t, rot=(-pi / 2, 0, 0), n=24)
        k.lathe([(0.0, 0.85), (0.12, 0.88), (0.15, 0.95), (0.15, 1.1), (0.2, 1.16)], k.plain(0xF2B51C, 0.35, coat=0.5, wear=0.1), up=t, rot=(-pi / 2, 0, 0), n=40)
        hull = k.lathe([(0.19, 1.14), (0.24, 1.2), (0.25, 1.5), (0.25, 2.3), (0.2, 2.42)], k.plain(0xFFF4DC, 0.04, clear=0.92, coat=1, wear=0), up=t, rot=(-pi / 2, 0, 0), n=48)
        hull.visible_shadow = False
        k.lathe([(0.0, 2.38), (0.21, 2.38), (0.23, 2.44), (0.22, 2.66), (0.12, 2.74), (0.1, 2.9), (0, 2.92)], k.plain(0xF2B51C, 0.35, coat=0.5, wear=0.1), up=t, rot=(-pi / 2, 0, 0), n=40)
        lamp = k.lathe([(0, 1.4), (0.09, 1.44), (0.13, 1.6), (0.13, 1.8), (0.09, 1.95), (0, 1.98)], k.glow((1.0, 0.13, 0.008), 2.2) if lit else k.plain(0x8A3A1E, 0.1, coat=1, clear=0.5), up=t, rot=(-pi / 2, 0, 0), n=32)
        lamp.visible_diffuse = not lit
        for a, b in ((1.2, 1.42), (1.96, 2.4)):
            k.tube([(0, a, 0), (0, b, 0)], 0.03, steel, up=t)
    elif name == "tape":
        k.lathe([(0.115, -0.32), (0.16, -0.32), (0.175, -0.28), (0.17, -0.1), (0.18, -0.06), (0.172, 0.1), (0.18, 0.14), (0.17, 0.28), (0.155, 0.32), (0.115, 0.32)], k.plain(0x131416, 0.4, coat=0.35, wear=0.25, bump=0.4), (0, 0, 0.12), (0, pi / 2, 0), up=g, n=36)
    elif name == "pulley":  # the wheel on the motor's shaft
        c = [k.plain(q, 0.35, coat=0.5, wear=0.12) for q in (0xF2B51C, 0xC4222A)]
        z = 1.0
        for i in range(6):
            a0, a1 = i * pi / 3, (i + 1) * pi / 3
            pts = [(0, 0)] + [(0.56 * math.cos(a0 + (a1 - a0) * j / 10), 0.56 * math.sin(a0 + (a1 - a0) * j / 10)) for j in range(11)]
            v = [(x, y, z) for x, y in pts] + [(x, y, z + 0.1) for x, y in pts]
            n = len(pts)
            flat(v, [list(range(n))[::-1], list(range(n, 2 * n))] + [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], c[i % 2], up=g)
        k.lathe([(0.52, 0), (0.62, 0.0), (0.64, 0.03), (0.64, 0.12), (0.62, 0.15), (0.54, 0.15), (0.52, 0.12)], k.plain(0x1D3F8A, 0.35, coat=0.5), (0, 0, z - 0.02), up=g, n=80)
        k.lathe([(0, 0), (0.14, 0), (0.14, 0.1), (0.1, 0.14), (0, 0.14)], steel, (0, 0, z + 0.08), up=g, n=32)
    elif name == "bucket":  # a small tin pail full of water, seen from the side: down is -y
        t = k.empty((0, -0.62, 0.55), (-pi / 2, 0, 0), up=g)
        tin = k.photo("blue_metal_plate", 0.6, dark=1.5, rough=0.8)
        k.lathe([(0, 0.02), (0.3, 0.02), (0.31, 0), (0.33, 0.02), (0.45, 0.74), (0.48, 0.75), (0.48, 0.79), (0.44, 0.8), (0.42, 0.74), (0.31, 0.05)], tin, up=t, n=64, angle=50)
        k.lathe([(0, 0.66), (0.42, 0.66)], k.plain(0x9FC4CC, 0.03, coat=1, wear=0, clear=0.6), up=t, n=48)
        k.tube([(0.46 * math.cos(a), 0, 0.74 + 0.55 * math.sin(a)) for a in [pi * i / 14 for i in range(15)]], 0.022, steel, up=t)
    return g


THINGS = {"spoon": (2.7, 1.3), "key": (2.5, 1.3), "bangle": (2.1, 2.1), "glass": (2.1, 2.1), "pin": (2.5, 1.0), "comb": (2.6, 1.3), "stick": (2.9, 0.8), "eraser": (2.4, 1.2),
          "probe": (1.1, 3.4), "probelit": (1.1, 3.4), "tape": (0.95, 0.75), "pulley": (1.6, 1.6), "bucket": (1.5, 2.1)}


# ---------- places without a board. VIEW: where the camera stands ----------
VIEW = {"birds": ((0, 0, 4.4), 14), "meter": ((0, 0, 1.25), 0), "crank": ((0, 0, 1.35), -4), "yard": ((0, 0, 1.6), -6), "danger": ((0, 0, 1.4), -6)}


def look(name, fstop=16, focus=3):
    c, _ = board.camera(*VIEW[name], fstop=fstop)
    places.ROOT[0] = None
    c.data.dof.focus_distance = focus


# ---------- birds on the wire, seen from a roof ----------
WIRES = [(3.6, 6.68), (3.6, 6.2), (3.6, 5.74)]  # y and z at the pole
POLE = -0.9
sag = lambda x: 0.012 * ((x - POLE) - 6) ** 2 - 0.012 * 36  # the next pole stands 12 metres on
wire_at = lambda i, x: (x, WIRES[i][0], WIRES[i][1] + (sag(x) if x > POLE else sag(2 * POLE - x)))


def birds(on):
    look("birds", 16, 4)
    k.sky(SKY[0], 0.5 if on else 0.62, turn=SKY[1])
    rust, dark = k.photo("rusty_metal_02", 0.7, dark=0.7), k.plain(0x17181B, 0.5, bump=0.2)
    white = k.plain(0xE4E0D4, 0.18, coat=0.8, wear=0.1)
    k.rod(0.075, 9, rust, (POLE, 3.75, 2.75), n=40)
    k.lathe([(0.078, 0), (0.05, 0.05), (0, 0.06)], rust, (POLE, 3.75, 7.25), n=40)
    for y, z in WIRES:
        k.box(0.05, 0.2, 0.05, rust, (POLE, 3.66, z + 0.075), r=0.004), k.box(0.05, 0.2, 0.05, rust, (POLE, 3.66, z - 0.075), r=0.004)
        k.lathe([(0, -0.055), (0.05, -0.055), (0.055, -0.03), (0.032, -0.012), (0.032, 0.012), (0.055, 0.03), (0.05, 0.055), (0, 0.055)], white, (POLE, y, z), n=40)
    for i in range(3):
        k.tube([wire_at(i, POLE - 9 + 18 * j / 60) for j in range(61)], 0.011, dark, n=3)
        k.tube([(POLE + 0.03 * math.cos(a), WIRES[i][0] + 0.034 * math.sin(a), WIRES[i][1] + 0.004 * a) for a in [j * 0.5 for j in range(14)]], 0.009, dark, n=3)
    # roofs, palms and a temple tower below
    lime = lambda c: k.photo("painted_plaster_wall", 2.4, tint=c, dark=0.55)
    rnd = random.Random(5)
    lit = [k.glow((1.0, 0.36, 0.07), 1.0), k.glow((1.0, 0.6, 0.26), 0.9)]
    out = k.plain(0x0B0D14, 0.2)
    for i, (x, y, w, h, c) in enumerate(((-7, 16, 5, 6.0, 0xE6B98A), (-1.8, 19, 4.6, 5.2, 0x9CC4B4), (3.4, 15, 5, 5.7, 0xE8D49A), (9, 21, 6, 7.4, 0xC98A86), (-13, 24, 7, 7.0, 0xA9B7D6), (15, 17, 5, 6.2, 0xE3C7A0), (0.8, 32, 6, 6.6, 0xD8B08A), (-6, 34, 6, 7.2, 0xB9C7A4), (8, 38, 8, 7.6, 0xD9C0A6), (22, 30, 8, 8.2, 0xB4A8C4), (-22, 30, 8, 7.6, 0xD6B48C))):
        k.box(w, 4, h, lime(c), (x, y + 2, h / 2), r=0.02), k.box(w + 0.2, 4.2, 0.16, lime(0xE9E2D2), (x, y + 2, h), r=0.02)
        k.box(w, 0.12, 0.5, lime(c), (x, y, h + 0.3), r=0.02)
        for j in range(int(w / 1.5)):
            for z in (h - 1.4, h - 4.2):
                k.box(0.8, 0.08, 1.0, lit[rnd.random() < 0.35] if on and rnd.random() < 0.85 else out, (x - w / 2 + 0.95 + j * 1.5, y - 0.03, z), r=0.01)
        if i % 3 == 0:
            places.water_tank((x + w * 0.2, y + 1.4, h + 0.1), s=1.1)
    for x, y, h, l, s in ((-4.6, 13, 8.2, 0.7, 2), (1.6, 17, 7.8, -0.8, 4), (6.4, 13, 7.6, 0.8, 6), (-10, 18, 9.4, -0.9, 9), (12.5, 26, 11, 0.9, 7), (-1.6, 28, 10, 0.7, 11), (-16, 30, 11, 0.9, 12), (19, 24, 11, -0.8, 13)):
        more.palm(x, y, h, l, s, 1.15, s)
    g = k.empty((4.4, 52, 0))
    stone = k.photo("patterned_clay_wall", 1.5, dark=0.7)
    for i in range(7):  # the temple tower
        k.box(7.4 - i * 0.85, 5 - i * 0.55, 1.65, stone, (0, 0, 4.8 + i * 1.6), r=0.12, up=g)
    if on:
        k.lamp("POINT", (4.4, 46, 9), 900, WARM, 0.4), k.lamp("POINT", (-1.0, 14.5, 3.2), 260, WARM, 0.2), k.lamp("POINT", (6.0, 13.5, 3.6), 260, WARM, 0.2)
    k.sheet(300, 300, k.photo("dirt_floor", 4, dark=0.4), (0, 140, 0), cuts=1)


SKY = ("the_sky_is_on_fire", 3.45)


def feathered(color, rough=0.45):
    return k.plain(color, rough, coat=0.15, wear=0.15, bump=0.35, scale=70)


def smooth(rows, n):
    """More rows between the given ones, on a soft line through them."""
    out = []
    P = [rows[0]] + list(rows) + [rows[-1]]
    for i in range(1, len(P) - 2):
        for j in range(n):
            t = j / n
            out.append([0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3) for p0, p1, p2, p3 in zip(*P[i - 1:i + 3])])
    return out + [list(rows[-1])]


def body(g, rows, mat, shift=0.0, n=8, m=28):
    """A soft body along a line in the x-z plane. Each row: x, z, half its height, half its width."""
    R = smooth(rows, n)
    bm = bmesh.new()
    rings = []
    for i, (x, z, h, w) in enumerate(R):
        q, p = R[min(len(R) - 1, i + 1)], R[max(0, i - 1)]
        d = Vector((q[0] - p[0], 0, q[1] - p[1])).normalized()
        up_ = Vector((-d.z, 0, d.x))
        rings.append([bm.verts.new(Vector((x, shift, z)) + up_ * max(h, 1e-4) * math.sin(2 * pi * j / m) + Vector((0, max(w, 1e-4) * math.cos(2 * pi * j / m), 0))) for j in range(m)])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]))
    bm.faces.new(rings[0][::-1]), bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("body")
    bm.to_mesh(me)
    bm.free()
    k._smooth(me, 70)
    return k._object("body", me, mat, (0, 0, 0), (0, 0, 0), g)


def spread(g, side, lift, long, wide, mat, tips=6, z=0.02):
    """A spread wing with single feathers at its end. `lift`: how far its tip is above the shoulder."""
    rows = smooth([(-0.05, 0.0, 0.0), (-0.085, 0.36, 0.45), (-0.03, 0.7, 0.85), (0.05, 0.9, 1.0)], 6)  # the front edge: x, share of the length, share of the lift
    back = [0.95, 1.0, 1.0, 1.0, 1.0, 0.98, 0.96, 0.93, 0.9, 0.86, 0.8, 0.74, 0.68, 0.6, 0.52, 0.44, 0.36, 0.3, 0.25]
    top = lambda u: lift * (u ** 1.15) + z
    ring = [(x, side * (0.02 + long * u), top(u)) for x, u, _ in rows] + [(rows[-1 - i][0] + wide * back[len(back) - 1 - i], side * (0.02 + long * rows[-1 - i][1]), top(rows[-1 - i][1]) - 0.012) for i in range(len(rows))]
    flat(ring, [list(range(len(ring)))], mat, up=g)
    for i in range(tips):  # the long feathers
        t = i / (tips - 1)
        u0, x0 = 0.86 - 0.24 * t, 0.03 + wide * 0.34 * t
        a = 0.2 + 1.05 * t
        ln = long * (0.3 - 0.07 * t)
        p0 = Vector((x0, side * (0.02 + long * u0), top(u0)))
        d = Vector((math.sin(a) * ln, side * math.cos(a) * ln, (top(1.0) - top(0.8)) * (1.5 - 0.9 * t)))
        n_ = Vector((math.cos(a), -side * math.sin(a), 0)) * 0.02
        flat([tuple(p0 - n_), tuple(p0 + d * 0.8 - n_ * 0.9), tuple(p0 + d), tuple(p0 + d * 0.8 + n_ * 0.7), tuple(p0 + n_)], [[0, 1, 2, 3, 4]], mat, up=g)


def feet(g, mat, x=0.0, high=0.085, r=0.0045, gap=0.02):
    for s in (-1, 1):
        k.tube([(x, s * gap, 0.0), (x + 0.014, s * gap, high * 0.5), (x + 0.004, s * gap * 0.9, high)], r, mat, up=g)
        for a, b in ((-0.036, -0.006), (-0.03, 0.004), (0.024, -0.008)):
            k.tube([(x, s * gap, 0.006), (x + a * 0.6, s * gap + b, 0.012), (x + a, s * gap + b, -0.002)], r * 0.8, mat, up=g)


def crow(g, pose):
    """Feet at (0, 0, 0). It looks to the left."""
    m, grey, horn = feathered(0x14151B), feathered(0x57565C, 0.6), k.plain(0x15161A, 0.3, coat=0.4)
    if pose == "sit":
        body(g, [(-0.118, 0.258, 0.004, 0.004), (-0.112, 0.262, 0.026, 0.022), (-0.088, 0.268, 0.039, 0.034), (-0.058, 0.25, 0.043, 0.038), (-0.036, 0.215, 0.05, 0.044), (-0.012, 0.165, 0.067, 0.057), (0.02, 0.12, 0.067, 0.056), (0.062, 0.082, 0.045, 0.04), (0.11, 0.05, 0.024, 0.026), (0.16, 0.018, 0.013, 0.024), (0.225, -0.022, 0.008, 0.026), (0.232, -0.027, 0.002, 0.02)], m)
        body(g, [(-0.066, 0.258, 0.036, 0.034), (-0.05, 0.242, 0.0455, 0.0405), (-0.034, 0.212, 0.052, 0.046), (-0.02, 0.182, 0.062, 0.054)], grey)
        for s in (-1, 1):
            body(g, [(-0.03, 0.19, 0.012, 0.004), (-0.005, 0.165, 0.044, 0.014), (0.045, 0.117, 0.042, 0.017), (0.1, 0.066, 0.026, 0.012), (0.16, 0.02, 0.012, 0.007), (0.19, 0.0, 0.003, 0.003)], m, s * 0.05)
        body(g, [(-0.108, 0.264, 0.017, 0.013), (-0.13, 0.261, 0.0135, 0.01), (-0.155, 0.254, 0.0085, 0.006), (-0.178, 0.243, 0.002, 0.002)], horn)
        k.lathe([(0, 0), (0.0055, 0.002), (0, 0.005)], k.plain(0x050505, 0.05, coat=1), (-0.094, -0.033, 0.272), (pi / 2, 0, 0), up=g, n=16)
        feet(g, horn)
    elif pose == "peck":
        body(g, [(-0.19, 0.115, 0.004, 0.004), (-0.186, 0.118, 0.025, 0.022), (-0.165, 0.128, 0.038, 0.034), (-0.135, 0.136, 0.041, 0.038), (-0.095, 0.136, 0.048, 0.044), (-0.045, 0.128, 0.063, 0.057), (0.005, 0.125, 0.062, 0.056), (0.06, 0.125, 0.044, 0.04), (0.11, 0.128, 0.025, 0.026), (0.165, 0.132, 0.012, 0.024), (0.235, 0.136, 0.008, 0.026), (0.243, 0.137, 0.002, 0.02)], m)
        body(g, [(-0.142, 0.134, 0.036, 0.034), (-0.125, 0.137, 0.0435, 0.0405), (-0.1, 0.137, 0.0495, 0.0455), (-0.072, 0.133, 0.057, 0.0515)], grey)
        for s in (-1, 1):
            body(g, [(-0.08, 0.137, 0.012, 0.004), (-0.05, 0.137, 0.04, 0.014), (0.01, 0.135, 0.038, 0.017), (0.075, 0.136, 0.024, 0.012), (0.14, 0.14, 0.01, 0.007), (0.17, 0.142, 0.003, 0.003)], m, s * 0.05)
        body(g, [(-0.18, 0.117, 0.016, 0.013), (-0.2, 0.103, 0.0125, 0.01), (-0.217, 0.083, 0.008, 0.006), (-0.228, 0.06, 0.002, 0.002)], horn)
        k.lathe([(0, 0), (0.0055, 0.002), (0, 0.005)], k.plain(0x050505, 0.05, coat=1), (-0.172, -0.033, 0.13), (pi / 2, 0, 0), up=g, n=16)
        feet(g, horn)
    else:
        b = k.empty((0, 0, 0), (0.25, -0.12, 0.85), up=g)
        body(b, [(-0.185, 0.0, 0.004, 0.004), (-0.18, 0.004, 0.026, 0.024), (-0.15, 0.008, 0.038, 0.034), (-0.11, 0.004, 0.042, 0.04), (-0.05, -0.002, 0.057, 0.055), (0.02, 0.0, 0.05, 0.05), (0.08, 0.004, 0.028, 0.034), (0.13, 0.006, 0.01, 0.04), (0.215, 0.008, 0.005, 0.062), (0.222, 0.008, 0.002, 0.05)], m)
        body(b, [(-0.175, 0.002, 0.016, 0.013), (-0.2, -0.002, 0.012, 0.01), (-0.24, -0.012, 0.002, 0.002)], horn)
        for s in (-1, 1):
            spread(b, s, 0.24 if pose == "up" else -0.2, 0.36, 0.17, m)


def bat(g, pose):
    """A fruit bat that hangs from the upper wire: its feet are at (0, 0, 0)."""
    fur, skin, face = feathered(0x8A4E22, 0.75), k.plain(0x241A16, 0.55, coat=0.1, thin=0.02), feathered(0x9A6230, 0.75)
    if pose == "hang":
        body(g, [(0.0, -0.05, 0.004, 0.004), (0.002, -0.07, 0.02, 0.02), (0.004, -0.12, 0.042, 0.04), (0.004, -0.18, 0.056, 0.052), (0.0, -0.235, 0.05, 0.046), (-0.004, -0.268, 0.032, 0.032), (-0.008, -0.29, 0.033, 0.032), (-0.012, -0.318, 0.029, 0.028), (-0.018, -0.342, 0.004, 0.004)], fur)
        body(g, [(-0.012, -0.302, 0.02, 0.018), (-0.036, -0.312, 0.015, 0.013), (-0.058, -0.318, 0.009, 0.009), (-0.066, -0.319, 0.002, 0.002)], face)
        for s in (-1, 1):
            body(g, [(-0.004, -0.33, 0.01, 0.004), (0.0, -0.35, 0.011, 0.005), (0.004, -0.368, 0.003, 0.002)], skin, s * 0.02)
            k.tube([(0, s * 0.012, 0.012), (-0.008, s * 0.013, 0.004), (0.002, s * 0.014, -0.03), (0.003, s * 0.015, -0.075)], 0.0045, skin, up=g)
        body(g, [(-0.016, -0.075, 0.006, 0.01), (-0.026, -0.12, 0.024, 0.04), (-0.03, -0.19, 0.026, 0.05), (-0.02, -0.25, 0.012, 0.03), (-0.016, -0.265, 0.002, 0.01)], skin)  # the folded wing
        # the other wing is stretched down to the next wire
        out = smooth([(0.035, -0.085, 0), (0.1, -0.09, 0), (0.17, -0.15, 0), (0.2, -0.25, 0), (0.195, -0.36, 0), (0.165, -0.478, 0)], 6)
        rear = [q for (x0, z0), (x1, z1), deep in (((0.165, -0.478), (0.135, -0.355), 0.02), ((0.135, -0.355), (0.09, -0.32), 0.018), ((0.09, -0.32), (0.03, -0.27), 0.016)) for q in [(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t + deep * math.sin(pi * t)) for t in (0.2, 0.4, 0.6, 0.8, 1.0)]]
        ring = [(x, 0.0, z) for x, z, _ in out] + [(x, 0.0, z) for x, z in rear]
        flat(ring, [list(range(len(ring)))], skin, up=g)
        k.tube([(x, -0.003, z) for x, z, _ in out], 0.0058, fur, up=g, soft=False)
        for x, z in ((0.135, -0.355), (0.09, -0.32)):
            k.tube([(0.17, -0.003, -0.15), ((0.17 + x) / 2 + 0.012, -0.003, (z - 0.15) / 2), (x, -0.003, z)], 0.0028, fur, up=g)
    else:
        b = k.empty((0, 0, 0), (0.25, -0.1, 0.85), up=g)
        body(b, [(-0.165, 0.004, 0.004, 0.004), (-0.15, 0.006, 0.016, 0.014), (-0.125, 0.012, 0.03, 0.028), (-0.09, 0.006, 0.032, 0.032), (-0.03, 0, 0.05, 0.048), (0.04, 0, 0.042, 0.042), (0.1, 0.0, 0.004, 0.006)], fur)
        for s in (-1, 1):
            spread(b, s, 0.22 if pose == "up" else -0.18, 0.4, 0.2, skin, 0)
            body(b, [(-0.112, 0.03, 0.01, 0.005), (-0.106, 0.05, 0.009, 0.005), (-0.102, 0.062, 0.002, 0.002)], skin, s * 0.018)


def stork(g, pose):
    """A tall bird: feet at (0, 0, 0), the tip of its beak 0.46 m higher."""
    white, black, red = feathered(0xE9E4DA, 0.6), feathered(0x17181C), k.plain(0xC8402A, 0.4, coat=0.2, wear=0.1)
    if pose == "sit":
        feet(g, red, 0.02, 0.165, 0.0055, 0.016)
        body(g, [(-0.118, 0.392, 0.003, 0.003), (-0.112, 0.394, 0.017, 0.015), (-0.09, 0.392, 0.023, 0.021), (-0.068, 0.372, 0.017, 0.016), (-0.066, 0.342, 0.0145, 0.014), (-0.082, 0.305, 0.0155, 0.015), (-0.082, 0.27, 0.021, 0.019), (-0.055, 0.238, 0.038, 0.034), (-0.01, 0.216, 0.056, 0.05), (0.05, 0.196, 0.052, 0.048), (0.105, 0.17, 0.03, 0.03), (0.15, 0.148, 0.008, 0.016), (0.155, 0.146, 0.002, 0.01)], white)
        for s in (-1, 1):
            body(g, [(-0.03, 0.236, 0.008, 0.004), (0.0, 0.226, 0.034, 0.013), (0.05, 0.206, 0.038, 0.016), (0.105, 0.18, 0.026, 0.012), (0.165, 0.15, 0.012, 0.007), (0.2, 0.134, 0.002, 0.003)], black, s * 0.045)
        body(g, [(-0.106, 0.397, 0.0115, 0.0095), (-0.14, 0.412, 0.009, 0.007), (-0.18, 0.434, 0.006, 0.005), (-0.218, 0.458, 0.0015, 0.0015)], red)
        k.lathe([(0, 0), (0.004, 0.0015), (0, 0.004)], k.plain(0x050505, 0.05, coat=1), (-0.097, -0.02, 0.397), (pi / 2, 0, 0), up=g, n=16)
    else:
        b = k.empty((0, 0, 0), (0.25, -0.08, 0.85), up=g)
        body(b, [(-0.33, 0.02, 0.003, 0.003), (-0.32, 0.021, 0.018, 0.016), (-0.295, 0.02, 0.021, 0.019), (-0.265, 0.012, 0.014, 0.013), (-0.2, 0.004, 0.015, 0.014), (-0.14, 0.0, 0.026, 0.025), (-0.06, 0, 0.05, 0.048), (0.02, 0, 0.044, 0.044), (0.09, 0.004, 0.02, 0.026), (0.15, 0.006, 0.003, 0.02)], white)
        body(b, [(-0.32, 0.02, 0.011, 0.009), (-0.38, 0.014, 0.007, 0.006), (-0.45, 0.006, 0.0015, 0.0015)], red)
        for s in (-1, 1):
            k.tube([(0.1, s * 0.012, -0.008), (0.22, s * 0.012, -0.012), (0.33, s * 0.014, -0.016)], 0.0052, red, up=b)
            spread(b, s, 0.27 if pose == "up" else -0.2, 0.44, 0.18, black)


BIRDS = {"crow": crow, "bat": bat, "stork": stork}


# ---------- the meter on the kitchen wall, and six machines ----------
MACHINES = {"led": (-0.25, 1.16), "fan": (0.25, 1.16), "tv": (-0.25, 0.79), "mixer": (0.25, 0.79), "iron": (-0.25, 0.42), "kettle": (0.25, 0.42)}
DIAL = (0.0, 2.1, 1.83)  # the window of the meter with the turning disc: 0.2 wide


def table_fan(at, on, s=1.0):
    g = k.empty(at)
    g.scale = (s,) * 3
    body, steel = k.plain(0x2E7D6E, 0.3, coat=0.5, wear=0.15), k.plain(0xD5D7D9, 0.2, 1, wear=0.1)
    k.lathe([(0, 0), (0.085, 0), (0.088, 0.012), (0.05, 0.03), (0.018, 0.05), (0.016, 0.1), (0, 0.1)], body, up=g, n=56)
    k.lathe([(0, -0.05), (0.03, -0.045), (0.042, 0.0), (0.04, 0.05), (0, 0.06)], body, (0, 0.03, 0.175), (pi / 2, 0, 0), up=g, n=40)
    for r in (0.122, 0.122):
        for y in (-0.055, -0.005):
            k.tube([(r * math.cos(a), y, 0.175 + r * math.sin(a)) for a in [i * 2 * pi / 40 for i in range(40)]], 0.0032, steel, up=g, closed=True)
    for q in (0.045, 0.085):
        k.tube([(q * math.cos(a), -0.066 + q * 0.09, 0.175 + q * math.sin(a)) for a in [i * 2 * pi / 40 for i in range(40)]], 0.0016, steel, up=g, closed=True)
    for i in range(24):
        a = i * 2 * pi / 24
        k.tube([(0.024 * math.cos(a), -0.066, 0.175 + 0.024 * math.sin(a)), (0.09 * math.cos(a), -0.064, 0.175 + 0.09 * math.sin(a)), (0.122 * math.cos(a), -0.052, 0.175 + 0.122 * math.sin(a))], 0.0013, steel, up=g, n=2)
    k.lathe([(0, 0), (0.026, 0.0), (0.026, 0.004), (0, 0.006)], body, (0, -0.066, 0.175), (pi / 2, 0, 0), up=g, n=32)
    if on:
        blur = bpy.data.materials.new("blur")
        blur.use_nodes = True
        t = blur.node_tree
        x, r = t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeBsdfTransparent")
        t.nodes["Principled BSDF"].inputs["Base Color"].default_value = k.rgb(0xDDE6E4)
        x.inputs[0].default_value = 0.42
        t.links.new(r.outputs[0], x.inputs[1]), t.links.new(t.nodes["Principled BSDF"].outputs[0], x.inputs[2]), t.links.new(x.outputs[0], t.nodes["Material Output"].inputs[0])
        k.lathe([(0.02, 0), (0.112, 0)], blur, (0, -0.032, 0.175), (pi / 2, 0, 0), up=g, n=64)
    else:
        for i in range(4):
            a = i * pi / 2 + 0.35
            b = k.sheet(0.084, 0.07, k.plain(0xDDE6E4, 0.25, coat=0.4), (0, 0, 0), (0, 0, 0), cuts=10, shape=lambda p, q: 0.16 * q)
            b.parent = k.empty((0.066 * math.cos(a), -0.03, 0.175 + 0.066 * math.sin(a)), (pi / 2, 0, 0), up=g)
            b.rotation_euler = (0, 0, a)
    k.lathe([(0, -0.02), (0.024, -0.018), (0.024, 0.01), (0, 0.016)], body, (0, -0.036, 0.175), (pi / 2, 0, 0), up=g, n=32)


def iron(at, on, s=1.0):
    """A clothes iron, standing flat; its nose to the left."""
    g = k.empty(at)
    g.scale = (s,) * 3
    steel, blue, dark = k.plain(0xD5D7D9, 0.18, 1, wear=0.1), k.plain(0x2A62B8, 0.28, coat=0.6, wear=0.12), k.plain(0x1D1F24, 0.4, coat=0.3)
    ring = [(-0.13, 0)] + [(-0.13 + 0.24 * t, 0.058 * math.sin(min(1, t * 1.35) * pi / 2)) for t in (0.08, 0.2, 0.35, 0.55, 0.75, 1.0)]
    ring = ring + [(x, -y) for x, y in ring[1:][::-1]]
    n = len(ring)

    def slab(z0, z1, a, b, mat):
        v = [(x * a, y * a, z0) for x, y in ring] + [(x * b + (1 - b) * 0.03, y * b, z1) for x, y in ring]
        flat(v, [list(range(n))[::-1], list(range(n, 2 * n))] + [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], mat, up=g)
    slab(0.004, 0.02, 1, 0.99, steel), slab(0.02, 0.06, 0.97, 0.86, blue), slab(0.06, 0.076, 0.8, 0.66, blue)
    k.tube([(-0.055, 0, 0.07), (-0.05, 0, 0.13), (0.0, 0, 0.148), (0.075, 0, 0.142), (0.092, 0, 0.12), (0.092, 0, 0.066)], 0.0145, dark, up=g)
    k.rod(0.02, 0.012, dark, (0.01, 0, 0.082), up=g)
    k.lathe([(0, 0), (0.007, 0), (0.006, 0.006), (0, 0.008)], k.glow((1.0, 0.2, 0.05), 40) if on else k.plain(0x5A1410, 0.2, coat=1), (-0.03, -0.028, 0.079), (0.5, 0, 0), up=g, n=20)
    k.tube([(0.095, 0, 0.11), (0.14, 0.01, 0.1), (0.16, 0.05, 0.03), (0.15, 0.12, 0.01)], 0.004, k.photo("rough_linen", 0.02, tint=0x2B2B30, dark=1), up=g)


def meter(on):
    look("meter", 16, 2.0)
    k.sky(color=(0.05, 0.07, 0.12))
    room(3.0, 2.35, 2.7, k.photo("painted_plaster_wall", 2.0, tint=0xE9D08E), k.photo("floor_tiles_06", 1.4), low=None)
    wood = k.photo("wood_table_001", 0.9, dark=1.25, rough=0.85)
    for z in (0.42, 0.79, 1.16):
        k.box(1.06, 0.36, 0.026, wood, (0, 2.15, z - 0.013), r=0.003)
        k.box(1.06, 0.008, 0.05, wood, (0, 1.972, z - 0.012), r=0.002)
    for x in (-0.535, 0.535):
        k.box(0.03, 0.36, 1.5, wood, (x, 2.15, 0.75), r=0.003)
    # sockets behind the machines
    for i, (x, z) in enumerate(MACHINES.values()):
        k.box(0.075, 0.012, 0.075, k.plain(0xF1EDE2, 0.3, coat=0.4), (x + (0.17 if x > 0 else -0.17), 2.342, z + 0.24), r=0.006)
    x, z = MACHINES["led"]
    # a small table lamp with an LED bulb
    stem = k.plain(0xB8862E, 0.25, 1, wear=0.2)
    k.lathe([(0, 0), (0.06, 0), (0.06, 0.008), (0.02, 0.02), (0.008, 0.03), (0.008, 0.12), (0.02, 0.125), (0.02, 0.15), (0, 0.15)], stem, (x, 2.1, z), n=48)
    k.lathe([(0.02, 0.15), (0.027, 0.165), (0.03, 0.19)], k.plain(0xE9E9E6, 0.3, coat=0.4), (x, 2.1, z), n=40)
    k.lathe([(0.03, 0.19), (0.036, 0.205), (0.036, 0.225), (0.026, 0.246), (0, 0.254)], k.glow((0.93, 0.96, 1.0), 16) if on else k.plain(0xF4F4F0, 0.35, thin=0.2), (x, 2.1, z), n=48)
    if on:
        k.lamp("POINT", (x, 2.05, z + 0.225), 2.6, (0.93, 0.96, 1.0), 0.03)
    x, z = MACHINES["fan"]
    table_fan((x, 2.1, z), on, 0.95)
    x, z = MACHINES["tv"]
    s = 0.56
    k.model("Television_01", (x - 0.01, 2.13, z), (0, 0, 0), s)
    k.box(0.162 * s, 0.004, 0.052 * s, k.plain(0x3A3B3D, 0.4, bump=0.2), (x - 0.01 + 0.272 / 1.28 * s, 2.13 - 0.262 / 1.28 * s, z + 0.527 / 1.28 * s), r=0.001)
    if on:
        q = s / 1.28
        glass = k.sheet(places.SCREEN[2] * q, places.SCREEN[3] * q, places.picture(str(k.CACHE / "cricket-2.png"), 1.3), (x - 0.01 + places.SCREEN[0] * q, 2.128 + places.SCREEN[1] * q, z + places.SCREEN[4] * q), (pi / 2, 0, 0), cuts=24)
        for v in glass.data.vertices:
            a, b = v.co.x * 2 / (places.SCREEN[2] * q), v.co.y * 2 / (places.SCREEN[3] * q)
            v.co = (v.co.x * (1 - 0.05 * b**4), v.co.y * (1 - 0.05 * a**4), 0.022 * q * (1 - a * a) * (1 - b * b))
        k.lamp("AREA", (x, 1.95, z + 0.15), 0.35, (0.7, 1.0, 0.75), 0.16, look=(x, 0, z))
    x, z = MACHINES["mixer"]
    more.mixer((x, 2.1, z), on, 0.25).scale = (0.82,) * 3
    if on:
        k.lathe([(0, 0), (0.012, 0.0), (0.01, 0.006), (0, 0.007)], k.glow((1.0, 0.35, 0.06), 30), (x - 0.055, 2.028, z + 0.045), (pi / 2, 0, 0), n=20)
    x, z = MACHINES["iron"]
    iron((x + 0.005, 2.08, z), on, 1.18)
    k.box(0.4, 0.26, 0.006, k.photo("rough_linen", 0.2, tint=0xE8E2D2, dark=1.2), (x, 2.1, z + 0.003), r=0.002)
    x, z = MACHINES["kettle"]
    k.model("vintage_electric_kettle", (x, 2.1, z), (0, 0, 0.5), KETTLE[0])
    if on:
        k.lathe([(0, 0), (0.009, 0.0), (0.007, 0.005), (0, 0.006)], k.glow((1.0, 0.2, 0.05), 60), (x + 0.02, 2.0, z + 0.03), (pi / 2, 0, 0), n=20)
    # the old black meter on its board
    mx, my, mz = DIAL
    black, glass = k.plain(0x15161A, 0.3, coat=0.5, wear=0.2, bump=0.1), k.plain(0xFFFFFF, 0.02, clear=1, wear=0)
    k.box(0.5, 0.03, 0.56, k.photo("teak_veneer", 0.5, dark=0.9), (0, 2.335, 1.81), r=0.004)
    k.box(0.36, 0.12, 0.44, black, (0, 2.26, 1.81), r=0.035, steps=5)
    k.box(0.3, 0.02, 0.3, k.plain(0xECE7DA, 0.6, wear=0.05), (0, 2.196, 1.86), r=0.004)
    ink = k.plain(0x1D1F24, 0.6, wear=0)
    k.box(0.235, 0.012, 0.058, ink, (0, 2.184, 1.925), r=0.002)
    for i, d in enumerate("04173"):  # units used so far
        k.box(0.037, 0.004, 0.044, k.plain(0xB3121A if i == 4 else 0x26282D, 0.5, wear=0), (-0.09 + i * 0.045, 2.176, 1.925), r=0.001)
        k.words(d, 0.044, k.plain(0xF4F1E8, 0.5, wear=0), (-0.09 + i * 0.045, 2.1735, 1.925), (pi / 2, 0, 0))
    k.words("kWh", 0.034, ink, (0, 2.185, 1.975), (pi / 2, 0, 0))
    k.box(0.236, 0.012, 0.066, k.plain(0x1A1B1F, 0.6), (0, 2.186, 1.83), r=0.002)  # the disc turns in here: the game draws it
    for i, (r, z) in enumerate(((0.014, 1.755), (0.014, 1.755))):
        board.screw((-0.13, 0.13)[i], z, -2.19, 0.012, k.empty((0, 0, 0), (pi / 2, 0, 0)), i, board.steel_())
    pane = k.box(0.31, 0.012, 0.31, glass, (0, 2.155, 1.86), r=0.006)
    pane.visible_shadow = False
    pane.visible_camera = False
    k.tube([(x_, 2.2, 1.6 - 0.02 * abs(x_)) for x_ in (-0.09, -0.09)] + [(-0.09, 2.3, 1.5), (-0.62, 2.33, 1.47), (-0.62, 2.33, 0.6)], 0.011, k.plain(0x3A3B40, 0.5, coat=0.2)) if False else None
    for s in (-1, 1):
        k.tube([(s * 0.07, 2.26, 1.6), (s * 0.07, 2.3, 1.545), (s * 0.12, 2.335, 1.5), (s * 0.6, 2.335, 1.49), (s * 0.62, 2.335, 1.2)], 0.01, k.plain(0xA80F16 if s > 0 else 0x131316, 0.36, coat=0.3))
    k.lamp("AREA", (-0.7, 0.5, 2.5), 26, WARM, 0.5, look=(0, 2.2, 1.1)), k.lamp("AREA", (0.9, -0.4, 1.9), 10, (0.6, 0.72, 1.0), 0.9, look=(0, 2.2, 1.1))
    # beside the shelf
    k.model("small_lpg_tank", (1.0, 2.05, 0), (0, 0, 0.4), 1.0), k.model("potted_plant_01", (-1.05, 2.0, 0), (0, 0, 1), 1.0)
    shelf((1.02, 2.35, 1.5), 0.6, wood, 0.2), shelf((-1.02, 2.35, 1.5), 0.6, wood, 0.2)
    k.model("brass_pot_01", (0.95, 2.25, 1.5), (0, 0, 0), 0.6), k.model("tea_set_01", (-1.0, 2.24, 1.5), (0, 0, 0), 0.7)


KETTLE = [1.0]


# ---------- the hand dynamo in a hut without power ----------
LAMPS3 = [(-0.42, 2.3, 1.98), (0.0, 2.45, 2.06), (0.42, 2.3, 1.98)]
HUB = (0.0, 1.25, 0.965, 0.27)  # x, y, z and the way of the handle round it


def crank(on):
    look("crank", 16, 2)
    k.sky(color=(0.02, 0.03, 0.06))
    room(4.2, 3.4, 2.7, k.photo("brown_mud", 1.7, tint=0xD9A878, dark=1.35, rough=1.2), k.photo("dirt_floor", 1.6), k.photo("wood_table_worn", 0.7, dark=0.5))
    wood = k.photo("wood_table_worn", 0.6)
    for i in range(6):
        k.rod(0.045, 4.2, k.photo("wood_table_worn", 0.7), (0, 0.4 + i * 0.6, 2.62), (0, pi / 2, 0), n=16)
    for x, y, z in LAMPS3:
        bulb_lamp((x, y, z), on, 15, cord=0.62, size=1.5)
    # the stand
    x, y, z, r = HUB
    iron_ = k.plain(0x2B2E33, 0.45, 0.6, bump=0.3, wear=0.3)
    k.box(0.9, 0.5, 0.05, wood, (0, y + 0.22, 0.52), r=0.006)
    for sx in (-0.38, 0.38):
        for sy in (0.02, 0.42):
            k.box(0.06, 0.06, 0.5, wood, (sx, y + sy, 0.25), r=0.005)
    for sx in (-1, 1):
        k.box(0.05, 0.05, z - 0.5, wood, (sx * 0.1, y + 0.13, (z + 0.52) / 2), (0, sx * 0.2, 0), r=0.005)
    k.rod(0.035, 0.14, iron_, (0, y + 0.1, z), (pi / 2, 0, 0))
    # the small dynamo and its belt
    red = k.plain(0xA8231C, 0.35, coat=0.4, wear=0.3, bump=0.2)
    dx, dz = 0.31, 0.64
    k.rod(0.085, 0.2, red, (dx, y + 0.24, dz), (pi / 2, 0, 0)), k.box(0.2, 0.18, 0.03, iron_, (dx, y + 0.24, 0.555), r=0.004)
    for a in range(10):
        k.box(0.012, 0.19, 0.012, iron_, (dx + 0.086 * math.cos(a * pi / 5), y + 0.24, dz + 0.086 * math.sin(a * pi / 5)), r=0.002)
    k.rod(0.036, 0.05, k.plain(0xC9CBCD, 0.25, 1), (dx, y + 0.1, dz), (pi / 2, 0, 0))
    k.tube([(dx - 0.05, y + 0.3, dz + 0.06), (dx + 0.1, y + 0.4, dz + 0.2), (0.62, y + 0.9, 1.3), (0.7, 2.2, 2.2), (0.5, 2.4, 2.6)], 0.008, k.plain(0xA80F16, 0.4, coat=0.2)), k.tube([(dx + 0.02, y + 0.3, dz + 0.06), (dx + 0.14, y + 0.4, dz + 0.18), (0.66, y + 0.9, 1.26), (0.74, 2.2, 2.2), (0.55, 2.4, 2.6)], 0.008, k.plain(0x131316, 0.4, coat=0.2))
    # what one sees when there is light: pots, a cot, a calendar without words, a window with the moon
    window(-0.95, 3.38, 1.45, 0.6, 0.7, k.glow((0.12, 0.2, 0.45), 0.5), wood, bars=5)
    shelf((0.98, 3.38, 1.45), 0.9, wood, 0.24)
    for i, m in enumerate(("brass_pot_01", "brass_pot_02", "metal_jug")):
        k.model(m, (0.7 + i * 0.28, 3.25, 1.45), (0, 0, i), 0.62)
    k.model("vintage_day_bed", (0.3, 2.9, 0), (0, 0, 0), 0.95), k.model("wicker_basket_01", (-1.45, 2.8, 0), (0, 0, 0), 1.0), k.model("cement_bag", (1.6, 2.6, 0), (0, 0, 1.2), 0.9)
    k.box(0.34, 0.01, 0.44, k.photo("fabric_pattern_05", 0.3) if False else k.plain(0xC4502E, 0.7), (0.12, 3.39, 1.5), r=0.002), k.lathe([(0, 0), (0.1, 0), (0.1, 0.004), (0, 0.004)], k.plain(0xF2C230, 0.6), (0.12, 3.383, 1.56), (pi / 2, 0, 0), n=48)
    places.diya((-0.36, y + 0.2, 0.547), 1.6)
    k.lamp("AREA", (-1.7, 0.4, 2.2), 7, (0.4, 0.56, 1.0), 0.9, look=(0.1, 2.2, 1.0)), k.lamp("AREA", (0.3, 0.1, 2.3), 5 if on else 3.4, (1.0, 0.75, 0.5), 0.5, look=(0, 1.4, 0.8))


def crank_wheel(g):
    """The big wheel with its handle, seen from the front. Its middle is (0, 0, 0)."""
    iron_, wood, brass = k.plain(0x2E5D8C, 0.35, coat=0.4, wear=0.35, bump=0.25, scale=30), k.photo("wood_table_001", 0.3, dark=1.3), board.brass()
    r = 0.285
    k.lathe([(r - 0.035, -0.02), (r, -0.02), (r + 0.006, -0.012), (r - 0.006, 0.0), (r + 0.006, 0.012), (r, 0.02), (r - 0.035, 0.02), (r - 0.04, 0.012), (r - 0.04, -0.012), (r - 0.035, -0.02)], iron_, rot=(pi / 2, 0, 0), up=g, n=128)
    for i in range(5):
        a = i * 2 * pi / 5 + pi / 2
        k.tube([(0.03 * math.cos(a), 0, 0.03 * math.sin(a)), (0.13 * math.cos(a + 0.1), 0, 0.13 * math.sin(a + 0.1)), ((r - 0.03) * math.cos(a), 0, (r - 0.03) * math.sin(a))], 0.0135, iron_, up=g)
    k.lathe([(0, -0.035), (0.045, -0.035), (0.05, -0.025), (0.05, 0.025), (0, 0.03)], iron_, rot=(pi / 2, 0, 0), up=g, n=56), k.lathe([(0, 0.03), (0.022, 0.03), (0.02, 0.045), (0, 0.047)], brass, rot=(pi / 2, 0, 0), up=g, n=6)
    k.lathe([(0, 0.0), (0.03, 0.0), (0.034, 0.02), (0.028, 0.06), (0.036, 0.1), (0.03, 0.125), (0, 0.13)], wood, (0, -0.01, HUB[3]), (pi / 2, 0, 0), up=g, n=40)
    k.lathe([(0, 0.13), (0.012, 0.13), (0.01, 0.136), (0, 0.137)], brass, (0, -0.01, HUB[3]), (pi / 2, 0, 0), up=g, n=24)


# ---------- the crane in the scrap yard ----------
FLOOR = 0.56  # the height of the table of planks, 3 metres away
BIN = (0.5, 3.0, 0.46, 0.27)  # middle x, y, width, height


def yard(on):
    look("yard", 11, 3)
    k.sky("festival_island_dusk", 0.42, turn=0.0)
    k.sheet(60, 60, k.photo("dirt_floor", 2.4, dark=0.75), (0, 20, 0), cuts=1)
    planks, rust, tin = k.photo("wood_table_worn", 0.8, dark=0.9), k.photo("rusty_metal_02", 0.8), k.photo("rusty_corrugated_iron", 1.6, dark=0.8)
    for i in range(4):
        k.box(3.4, 0.2, 0.06, planks, (0, 2.62 + i * 0.205, FLOOR - 0.03), (0, 0, 0.002 * i), r=0.006)
    for x in (-1.5, -0.5, 0.5, 1.5):
        k.box(0.12, 0.7, FLOOR - 0.06, planks, (x, 2.95, (FLOOR - 0.06) / 2), r=0.01)
    # the iron box for the good scrap
    bx, by, bw, bh = BIN
    paint = k.photo("green_metal_rust", 0.7, dark=1.3)
    k.box(bw, 0.02, bh, paint, (bx, by - 0.2, FLOOR + bh / 2), r=0.003), k.box(bw, 0.02, bh + 0.05, paint, (bx, by + 0.2, FLOOR + (bh + 0.05) / 2), r=0.003)
    for s in (-1, 1):
        k.box(0.02, 0.42, bh, paint, (bx + s * bw / 2, by, FLOOR + bh / 2), r=0.003)
    k.box(bw + 0.04, 0.035, 0.035, rust, (bx, by - 0.2, FLOOR + bh), r=0.005)
    for s in (-1, 1):
        k.box(0.035, 0.03, bh, rust, (bx + s * (bw / 2 - 0.01), by - 0.2, FLOOR + bh / 2), r=0.004)
    # the magnet is painted on the box
    m = k.plain(0xF4F1E8, 0.6, wear=0.2)
    k.tube([(bx - 0.055, by - 0.2115, FLOOR + 0.075), (bx - 0.055, by - 0.2115, FLOOR + 0.14), (bx, by - 0.2115, FLOOR + 0.195), (bx + 0.055, by - 0.2115, FLOOR + 0.14), (bx + 0.055, by - 0.2115, FLOOR + 0.075)], 0.0145, m).scale = (1, 1, 1)
    # behind: a wall of sheet iron, heaps of scrap, a lamp on a pole
    for i in range(9):
        k.box(1.42, 0.03, 3.7, tin, (-5.6 + i * 1.4, 7.4 + (i % 2) * 0.05, 1.85), (0, 0.01 * (i % 3 - 1), 0), r=0.002)
    rnd = random.Random(4)
    for x, y, q, h in ((-2.0, 5.8, 1.5, 1.35), (2.1, 6.0, 1.6, 1.6), (0.1, 6.5, 1.3, 1.0), (-4.2, 5.4, 1.4, 1.6), (4.6, 5.4, 1.5, 1.5)):
        for i in range(70):
            a, b = rnd.random() * 2 * pi, rnd.random() ** 0.6
            p = (x + q * b * math.cos(a), y + 0.7 * q * b * math.sin(a), max(0.05, h * (1 - b) + rnd.random() * 0.12))
            rot = (rnd.random() * 3, rnd.random() * 3, rnd.random() * 3)
            c = i % 6
            mat = [rust, tin, k.photo("blue_metal_plate", 0.6), k.photo("green_metal_rust", 0.7), rust, k.plain(0x8D8F92, 0.4, 0.9, wear=0.3, bump=0.4)][c]
            if c < 3:
                k.box(0.4 + rnd.random() * 0.4, 0.3 + rnd.random() * 0.3, 0.015, mat, p, rot, r=0.002)
            elif c == 3:
                k.rod(0.12, 0.34, mat, p, rot, n=24)
            else:
                k.rod(0.03, 0.7, mat, p, rot, n=14)
    k.model("old_tyre", (-1.4, 4.3, 0), (0, 0, 0.4), 1.2), k.model("rusted_wheel_rim_01", (1.5, 4.4, 0.0), (0, 0, 0.6), 1.3), k.model("barrel_03", (-2.3, 4.4, 0), (0, 0, 1), 1.0), k.model("barrel_03", (2.6, 4.5, 0), (0, 0, 2), 1.0)
    k.rod(0.05, 5, rust, (-1.3, 6.6, 2.5), n=16), k.model("industrial_wall_lamp", (-1.3, 6.5, 4.2), (0, 0, 0), 1.2)
    for x in (-2.6, 2.6):  # the crane's own beam
        k.box(0.16, 0.16, 5.4, k.plain(0xD9A417, 0.45, coat=0.2, wear=0.35, bump=0.3), (x, 4.0, 2.7), r=0.01)
    k.box(5.6, 0.2, 0.26, k.plain(0xD9A417, 0.45, coat=0.2, wear=0.35, bump=0.3), (0, 4.0, 3.62), r=0.01)
    k.lamp("SPOT", (-1.6, 1.4, 3.8), 260, (1.0, 0.9, 0.74), 0.12, look=(0, 3, FLOOR), cone=(1.0, 0.7)), k.lamp("POINT", (-1.3, 6.2, 4.1), 160, WARM, 0.12), k.lamp("AREA", (2.5, 1, 3), 30, (0.6, 0.72, 1.0), 1.4, look=(0, 3, 1))


def scrap(g, name):
    """Things of the scrap yard, about 0.2 m wide, lying on z = 0 with the middle at x = 0. Seen from the front."""
    steel, rust, copper, brass = k.plain(0xB4B8BC, 0.3, 1, wear=0.3, bump=0.2), k.photo("rusty_metal_02", 0.25), k.plain(0xD07A48, 0.22, 1, wear=0.2), k.plain(0xD9AA45, 0.2, 1, wear=0.2)
    if name == "magnet":  # iron core, copper wire round it. The wire hangs from (0, 0, 0)
        k.tube([(0, 0, 0.0), (0, 0, -0.03)], 0.012, steel, up=g)
        k.lathe([(0, 0), (0.06, 0), (0.13, 0.03), (0.16, 0.05), (0.16, 0.075), (0, 0.075)], k.plain(0xB3121A, 0.35, coat=0.4, wear=0.3), (0, 0, -0.1), up=g, n=72)
        for i in range(9):
            k.lathe([(0.118 + 0.0085 * math.cos(a), 0.0085 * math.sin(a)) for a in [j * pi / 4 for j in range(9)]], copper, (0, 0, -0.112 - i * 0.0162), up=g, n=72, angle=80)
        k.rod(0.112, 0.17, k.plain(0x3B2417, 0.6), (0, 0, -0.18), up=g)
        k.lathe([(0, 0), (0.15, 0), (0.165, 0.01), (0.165, 0.035), (0, 0.035)], steel, (0, 0, -0.29), up=g, n=72)
        for s, c in ((-1, 0xA80F16), (1, 0x131316)):
            k.tube([(s * 0.012, -0.01, 0.0), (s * 0.03, -0.05, -0.02), (s * 0.1, -0.09, -0.03), (s * 0.135, -0.05, -0.1)], 0.0075, k.plain(c, 0.4, coat=0.3), up=g)
    elif name == "gear":
        bm = [(r * math.cos(a), r * math.sin(a)) for i in range(12) for r, a in ((0.075, i * pi / 6), (0.098, i * pi / 6 + 0.1), (0.098, i * pi / 6 + 0.28), (0.075, i * pi / 6 + 0.38))]
        n = len(bm)
        o = flat([(x, -0.03, z + 0.098) for x, z in bm] + [(x, 0.03, z + 0.098) for x, z in bm], [list(range(n))[::-1], list(range(n, 2 * n))] + [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], rust, up=g)
        k.holes(o, [k.rod(0.026, 0.2, None, (0, 0, 0.098), (pi / 2, 0, 0), edge=0, up=g)] + [k.rod(0.014, 0.2, None, (0.052 * math.cos(q), 0, 0.098 + 0.052 * math.sin(q)), (pi / 2, 0, 0), edge=0, up=g) for q in [j * pi / 3 for j in range(6)]])
    elif name == "nut":
        o = k.lathe([(0, -0.045), (0.085, -0.045), (0.092, -0.038), (0.092, 0.038), (0.085, 0.045), (0, 0.045)], steel, (0, 0, 0.08), (pi / 2, 0, 0), up=g, n=6, angle=30)
        k.holes(o, [k.rod(0.046, 0.3, None, (0, 0, 0.08), (pi / 2, 0, 0), edge=0, up=g)])
    elif name == "can":
        k.lathe([(0, 0), (0.052, 0), (0.055, 0.004), (0.053, 0.01)] + [q for i in range(8) for q in ((0.0535, 0.018 + i * 0.014), (0.051, 0.025 + i * 0.014))] + [(0.053, 0.13), (0.055, 0.137), (0.052, 0.14), (0.049, 0.138), (0.048, 0.02), (0, 0.02)], steel, (0, 0, 0.0), (0.0, 0, 0), up=g, n=56, angle=25)
        k.lathe([(0, 0), (0.05, 0), (0.05, 0.003), (0, 0.003)], steel, (0.058, -0.0, 0.17), (0.4, 1.0, 0), up=g, n=48)
    elif name == "nails":
        rnd = random.Random(2)
        for i in range(16):
            a, x = rnd.uniform(-0.35, 0.35) + (pi if i % 2 else 0), rnd.uniform(-0.03, 0.03)
            z = 0.008 + 0.009 * (i // 4) + rnd.random() * 0.006
            o = k.empty((x, rnd.uniform(-0.03, 0.03), z), (0, 0, a), up=g)
            k.rod(0.0042, 0.17, steel, (0, 0, 0), (0, pi / 2, 0), up=o, n=12), k.lathe([(0, 0), (0.011, 0), (0.011, 0.004), (0, 0.004)], steel, (-0.086, 0, 0), (0, pi / 2, 0), up=o, n=18)
    elif name == "spanner":
        k.box(0.17, 0.018, 0.026, steel, (0, 0, 0.03), r=0.006, up=g)
        for s in (-1, 1):
            o = k.lathe([(0, -0.011), (0.036, -0.011), (0.036, 0.011), (0, 0.011)], steel, (s * 0.098, 0, 0.034), (pi / 2, 0, 0), up=g, n=32)
            k.holes(o, [k.box(0.05, 0.1, 0.03, None, (s * 0.128, 0, 0.044), (0, -s * 0.35, 0), r=0, up=g)])
    elif name == "copper":  # a roll of old copper wire
        rnd = random.Random(6)
        for i in range(9):
            r, a0 = 0.07 + rnd.uniform(-0.006, 0.006), rnd.random() * 6
            k.tube([(r * math.cos(a) * 1.05, -0.02 + 0.045 * rnd.random() * 0.2 + 0.005 * i - 0.02, 0.078 + r * math.sin(a) + 0.003 * math.sin(3 * a + i)) for a in [a0 + j * 2 * pi / 24 for j in range(24)]], 0.0055, copper, up=g, closed=True)
        for q in (0.6, 2.9):
            k.lathe([(0.012, -0.012), (0.02, -0.012), (0.02, 0.012), (0.012, 0.012)], k.plain(0x18191C, 0.5), (0.073 * math.cos(q), -0.018, 0.078 + 0.07 * math.sin(q)), (0, -q, 0), up=g, n=20)
    elif name == "tap":  # a brass water tap
        k.tube([(0.085, 0, 0.1), (0.02, 0, 0.1), (-0.04, 0, 0.098), (-0.062, 0, 0.07), (-0.062, 0, 0.03)], 0.021, brass, up=g)
        k.lathe([(0.024, 0), (0.03, 0), (0.03, 0.018), (0.024, 0.018)], brass, (-0.062, 0, 0.018), up=g, n=32), k.rod(0.032, 0.026, brass, (0.09, 0, 0.1), (0, pi / 2, 0), up=g), k.rod(0.016, 0.05, brass, (-0.004, 0, 0.135), up=g)
        k.box(0.12, 0.014, 0.014, brass, (-0.004, 0, 0.165), r=0.006, up=g)
        k.tube([(0.1, 0.0, 0.08), (0.095, 0, 0.0)], 0.014, brass, up=g)
    elif name == "bottle":
        p = k.plain(0x3F9A5A, 0.08, coat=0.6, clear=0.65, wear=0.05)
        o = k.empty((0.1, 0, 0.042), (0, -pi / 2, 0), up=g)
        k.lathe([(0, 0.0), (0.036, 0.0), (0.041, 0.01), (0.039, 0.05), (0.041, 0.06), (0.041, 0.13), (0.026, 0.165), (0.014, 0.185), (0.014, 0.2)], p, up=o, n=48), k.lathe([(0.016, 0.192), (0.017, 0.194), (0.017, 0.212), (0, 0.213)], k.plain(0xF2F0EA, 0.4), up=o, n=32)
    elif name == "slipper":
        sole = k.plain(0x2A6AB0, 0.8, wear=0.1, bump=0.4)
        for i, (w, z, m) in enumerate(((1.0, 0.012, sole), (0.97, 0.026, k.plain(0xEDEBE3, 0.8, bump=0.3)))):
            k.box(0.24 * w, 0.085 * w, 0.016, m, (0, 0, z), r=0.0078, up=g, steps=4)
        for s in (-1, 1):
            k.tube([(-0.065, 0, 0.034), (-0.05, s * 0.018, 0.07), (0.0, s * 0.036, 0.062), (0.03, s * 0.04, 0.034)], 0.007, sole, up=g)


SCRAP = {"magnet": 0.36, "gear": 0.23, "nut": 0.2, "can": 0.24, "nails": 0.24, "spanner": 0.29, "copper": 0.2, "tap": 0.24, "bottle": 0.28, "slipper": 0.28}


# ---------- find the dangers ----------
def outlet(x, y, z, w):
    """A flat cover with a dark opening, where cables go through the wall. No cable may end in the air."""
    k.box(w, 0.012, 0.062, k.plain(0xF1EDE2, 0.3, coat=0.4, wear=0.15), (x, y - 0.005, z), r=0.005)
    k.box(w - 0.03, 0.004, 0.03, k.plain(0x0B0B0C, 0.8), (x, y - 0.011, z), r=0.0018)


def danger(on):
    """`on`: everything has been put right."""
    look("danger", 16, 2)
    k.sky(color=(0.05, 0.07, 0.12))
    y = 2.1
    room(3.4, y, 2.8, k.photo("painted_plaster_wall", 1.8, tint=0xA9C9C4), k.photo("scuffed_cement", 1.4, tint=0xB86A52, dark=1.2, rough=0.7, coat=0.15), low=(0.95, k.photo("painted_plaster_wall", 1.8, tint=0x6E9A92)))
    wood, cream, ink = k.photo("teak_veneer", 0.4, dark=0.9, coat=0.2), k.plain(0xF1EDE2, 0.3, coat=0.4, wear=0.15), k.plain(0x1B1C20, 0.45)
    red, black = k.plain(0xA80F16, 0.36, coat=0.3), k.plain(0x131316, 0.36, coat=0.3)
    # 1. a switchboard: bare wires pushed into the socket
    bx, bz = -0.24, 1.76
    k.box(0.42, 0.05, 0.24, wood, (bx, y - 0.025, bz), r=0.004)
    f = y - 0.05
    for i in range(3):
        k.box(0.052, 0.012, 0.08, cream, (bx - 0.155 + i * 0.062, f - 0.004, bz + 0.03), r=0.004), k.box(0.03, 0.014, 0.05, k.plain(0xFAF8F2, 0.25, coat=0.5), (bx - 0.155 + i * 0.062, f - 0.008, bz + 0.03), (0.12 if i else -0.12, 0, 0), r=0.004)
    sx, sz = bx + 0.115, bz + 0.0
    plate = k.box(0.135, 0.014, 0.135, cream, (sx, f - 0.006, sz), r=0.006)
    pin = lambda q, w, r: k.rod(r, 0.1, None, (sx + q, f, sz + w), (pi / 2, 0, 0), edge=0)
    if not on:
        k.holes(plate, [pin(0, 0.032, 0.0105), pin(-0.028, -0.022, 0.008), pin(0.028, -0.022, 0.008)])
        copper = k.plain(0xE09060, 0.25, 1, wear=0.1)
        for q, m in ((-1, red), (1, black)):
            k.tube([(sx + q * 0.028, f + 0.01, sz - 0.022), (sx + q * 0.029, f - 0.03, sz - 0.026), (sx + q * 0.03, f - 0.045, sz - 0.04)], 0.0036, copper)
            k.tube([(sx + q * 0.03, f - 0.044, sz - 0.038), (sx + q * 0.032, f - 0.05, sz - 0.07), (sx + q * 0.012, f - 0.035, sz - 0.16), (sx + q * 0.01, f - 0.02, sz - 0.34), (sx + 0.015 + q * 0.01, y - 0.045, 1.315), (sx + 0.02 + q * 0.01, y + 0.01, 1.275)], 0.0075, m)
            k.box(0.004, 0.05, 0.004, k.plain(0xD9B88A, 0.8), (sx + q * 0.021, f - 0.028, sz - 0.018), (0.2, 0, q * 0.2), r=0), k.lathe([(0, -0.005), (0.005, 0), (0, 0.006)], k.plain(0x7A1410, 0.7), (sx + q * 0.0165, f - 0.053, sz - 0.0135), n=14)
    else:
        k.box(0.082, 0.05, 0.082, k.plain(0x1D1F24, 0.35, coat=0.4, wear=0.15), (sx, f - 0.036, sz), r=0.014, steps=5)
        k.tube([(sx, f - 0.045, sz - 0.036), (sx, f - 0.05, sz - 0.08), (sx, f - 0.035, sz - 0.18), (sx + 0.01, f - 0.02, sz - 0.34), (sx + 0.015, y - 0.05, 1.32), (sx + 0.02, y + 0.01, 1.275)], 0.0125, k.plain(0xDCD9D0, 0.45, coat=0.2))
    outlet(sx + 0.02, y, 1.275, 0.07)
    # 2. a wet shirt on the electric wire
    line = lambda q: 1.99 - 0.075 * (1 - ((q - 0.23) / 0.33) ** 2) 
    k.tube([(q, y - 0.12, line(q)) for q in [-0.1 + 0.7 * i / 16 for i in range(17)]], 0.0075, red)
    k.tube([(q, y - 0.11, line(q) - 0.012) for q in [-0.1 + 0.7 * i / 16 for i in range(17)]], 0.0075, black)
    k.box(0.05, 0.12, 0.05, cream, (-0.1, y - 0.06, 2.0), r=0.006), k.box(0.05, 0.12, 0.05, cream, (0.6, y - 0.06, 2.0), r=0.006)
    if not on:
        cloth = k.photo("rough_linen", 0.25, tint=0xE4662E, dark=1.25, bump=0.5, rough=0.7)
        fold = lambda a, b: 0.012 * math.sin(a * 46 + 1) + 0.007 * math.sin(a * 90 + b * 9)
        for s in (-1, 1):
            k.sheet(0.25, 0.36, cloth, (0.215, y - 0.115 - s * 0.022, 1.745), (pi / 2 + s * 0.02, 0, 0), cuts=60, shape=fold)
            k.sheet(0.12, 0.16, cloth, (0.215 + s * 0.155, y - 0.118, 1.86), (pi / 2, s * 0.5, 0), cuts=30, shape=fold)
        for i, (q, z) in enumerate(((0.15, 1.535), (0.23, 1.5), (0.3, 1.54))):
            k.lathe([(0, -0.011), (0.0075, -0.005), (0.005, 0.004), (0, 0.014)], k.plain(0xDCEEF4, 0.03, coat=1, clear=0.8, wear=0), (q, y - 0.13, z), n=16)
    # 3. everything on one socket
    tx, tz = -0.27, 0.93
    k.model("painted_wooden_stool", (tx, y - 0.24, 0.42), (0, 0, 0.1), 1.0) if False else None
    shelf((tx, y, tz), 0.46, wood, 0.24)
    k.box(0.3, 0.075, 0.04, cream, (tx, y - 0.13, tz + 0.02), r=0.006)
    if not on:
        rnd = random.Random(3)
        for i, (q, c) in enumerate(((-0.105, 0x1D1F24), (-0.035, 0xF1EDE2), (0.035, 0xC4342C), (0.105, 0x1D1F24))):
            k.box(0.056, 0.056, 0.05, k.plain(c, 0.35, coat=0.4, wear=0.15), (tx + q, y - 0.13, tz + 0.066), (0, 0, rnd.uniform(-0.2, 0.2)), r=0.008)
        for i, (q, z, c) in enumerate(((-0.07, 0.118, 0xF1EDE2), (0.0, 0.118, 0x2A62B8), (0.075, 0.12, 0xF1EDE2), (-0.035, 0.168, 0x1D1F24), (0.04, 0.17, 0xC4342C))):
            k.box(0.06, 0.056, 0.05, k.plain(c, 0.35, coat=0.4, wear=0.15), (tx + q, y - 0.13, tz + z), (0, rnd.uniform(-0.12, 0.12), rnd.uniform(-0.3, 0.3)), r=0.008)
            m = [black, red, k.plain(0xDCD9D0, 0.45, coat=0.2)][i % 3]
            k.tube([(tx + q, y - 0.15, tz + z + 0.02), (tx + q * 1.2, y - 0.2, tz + z + 0.05), (tx + q * 2 - 0.02, y - 0.235, tz + 0.04), (tx + q * 2.2, y - 0.242, tz - 0.12), (tx + q * 1.6 + 0.03, y - 0.1, tz - 0.255), (tx + q * 1.4 + 0.03, y + 0.01, tz - 0.29)], 0.0062, m)
        k.box(0.13, 0.002, 0.09, soot(), (tx + 0.02, y - 0.001, tz + 0.2), r=0)
        k.lamp("POINT", (tx + 0.03, y - 0.19, tz + 0.1), 0.05, (1.0, 0.4, 0.1), 0.01)
    else:
        k.box(0.056, 0.056, 0.05, k.plain(0x1D1F24, 0.35, coat=0.4, wear=0.15), (tx - 0.035, y - 0.13, tz + 0.066), r=0.008)
        k.tube([(tx - 0.035, y - 0.15, tz + 0.085), (tx - 0.05, y - 0.2, tz + 0.1), (tx - 0.07, y - 0.235, tz + 0.03), (tx - 0.07, y - 0.24, tz - 0.12), (tx - 0.04, y - 0.1, tz - 0.255), (tx - 0.02, y + 0.01, tz - 0.29)], 0.0062, black)
    outlet(tx + 0.035, y, tz - 0.29, 0.27)
    # 4. a heating rod in the bucket, and its power is on
    qx, qy = 0.2, y - 0.42
    k.box(0.44, 0.44, 0.06, k.photo("dirty_concrete", 0.8, dark=1.3), (qx, qy, 0.4), r=0.01), k.box(0.36, 0.36, 0.38, k.photo("dirty_concrete", 0.8, dark=1.1), (qx, qy, 0.19), r=0.01)
    bucket((qx, qy, 0.43), 0x2E7FB8, 1.25, water=True)
    top = 0.43 + 0.31
    steel = k.plain(0xD5D7D9, 0.2, 1, wear=0.1)

    def rod(up_):
        k.tube([(0.02, 0, 0.12), (0.02, 0, -0.1), (0.0, 0, -0.14), (-0.02, 0, -0.1), (-0.02, 0, 0.12)], 0.006, steel, up=up_)
        k.tube([(0.025 * math.cos(a * 1.3), 0.025 * math.sin(a * 1.3), -0.13 + a * 0.0042) for a in range(34)], 0.0045, steel, up=up_)
        k.lathe([(0, 0.1), (0.032, 0.1), (0.034, 0.12), (0.022, 0.2), (0.012, 0.23), (0, 0.23)], k.plain(0x1D1F24, 0.35, coat=0.3), up=up_, n=32)
        k.tube([(0.02, 0, 0.17), (0.05, 0, 0.2), (0.075, 0, 0.17), (0.07, 0, 0.12)], 0.0045, steel, up=up_)
    if not on:
        rod(k.empty((qx + 0.06, qy, top - 0.05), (0, 0.12, 0)))
        k.tube([(qx + 0.09, qy, top + 0.17), (qx + 0.12, qy + 0.06, top + 0.3), (qx + 0.2, y - 0.05, top + 0.42), (qx + 0.17, y - 0.03, 1.32)], 0.0075, black)
        k.lathe([(0.0, 0), (0.02, 0.0), (0.03, 0.0)], k.glow((1.0, 0.25, 0.06), 3), (qx + 0.06, qy, top - 0.045), n=24)
        for i in range(7):  # small waves: the water is hot
            r = 0.02 + i * 0.012
            k.lathe([(r, 0.0), (r + 0.004, 0.0022), (r + 0.008, 0.0)], k.plain(0xCFE6EA, 0.03, coat=1, clear=0.5, wear=0), (qx + 0.06, qy, top - 0.049), n=40)
    else:
        rod(k.empty((qx + 0.17, y - 0.05, 1.14), (0, 0, 0))), k.rod(0.006, 0.05, steel, (qx + 0.235, y - 0.03, 1.325), (pi / 2, 0, 0))
    k.box(0.09, 0.012, 0.13, cream, (qx + 0.17, y - 0.006, 1.385), r=0.006), k.box(0.03, 0.014, 0.05, k.plain(0xFAF8F2, 0.25, coat=0.5), (qx + 0.17, y - 0.012, 1.41), (0.12 if on else -0.12, 0, 0), r=0.004)
    # 5. two wires twisted together, bare
    jx, jz = -0.25, 0.5
    for i, m in enumerate((red, black)):
        k.tube([(-1.69, y - 0.02, 0.7 - i * 0.03), (-1.1, y - 0.02, 0.715 - i * 0.03), (-0.62, y - 0.02, 0.66 - i * 0.03), (-0.47, y - 0.02, 0.6 - i * 0.03), (jx - 0.075, y - 0.03, jz - i * 0.045)], 0.011, m)
        k.tube([(jx + 0.075, y - 0.03, jz - i * 0.045), (-0.09, y - 0.02, 0.46 - i * 0.03), (-0.03, y - 0.02, 0.3 - i * 0.03), (-0.03, y - 0.02, 0.05)], 0.011, m)
        if on:
            k.lathe([(0.008, -0.092), (0.0175, -0.087), (0.0185, -0.03), (0.0175, -0.028), (0.0185, 0.02), (0.0175, 0.024), (0.018, 0.087), (0.008, 0.092)], k.plain(0x101114, 0.35, coat=0.4, wear=0.2), (jx, y - 0.03, jz - i * 0.045), (0, pi / 2, 0), n=28)
        else:
            c = k.plain(0xE09060, 0.25, 1, wear=0.1)
            for h in (0, pi):
                k.tube([(jx - 0.08 + 0.16 * t / 40, y - 0.03 + 0.0085 * math.cos(h + t * 0.62), jz - i * 0.045 + 0.0085 * math.sin(h + t * 0.62)) for t in range(41)], 0.006, c)
            for a, b in ((-0.03, 0.03), (0.035, 0.028), (0.01, -0.025)):
                k.tube([(jx + a, y - 0.032, jz - i * 0.045), (jx + a * 1.4, y - 0.05, jz - i * 0.045 + b)], 0.0016, c)
    # the room round it
    k.model("wall_clock", (0.0, y - 0.03, 2.42), (0, 0, 0), 0.9) if False else None
    window(0.98, y - 0.01, 1.6, 0.55, 0.8, k.glow((0.1, 0.16, 0.36), 0.6), wood, bars=5), k.model("plastic_broom", (-0.95, y - 0.12, 0), (0, 0, 0.2), 1.0), k.model("multi_cleaner_bottle", (0.86, y - 0.3, 0), (0, 0, 0.3), 1.0), k.model("wooden_stool_01", (-0.95, y - 0.6, 0), (0, 0, 0.4), 1.0)
    bulb_lamp((0.02, y - 0.5, 2.36), True, 9, cord=0.4, size=1.1)
    k.lamp("AREA", (-0.7, 0.3, 2.5), 24, WARM, 0.5, look=(0, 2.0, 1.1)), k.lamp("AREA", (1.0, -0.2, 1.7), 9, (0.6, 0.72, 1.0), 0.9, look=(0, 2.0, 1.0))


def soot():
    """Black smoke on a wall, gone at its edge."""
    m = bpy.data.materials.new("soot")
    m.use_nodes = True
    t = m.node_tree
    p, x, r, o = t.nodes["Principled BSDF"], t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeBsdfTransparent"), t.nodes["Material Output"]
    p.inputs["Base Color"].default_value = (0.01, 0.008, 0.007, 1)
    c, g, v = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeTexGradient"), t.nodes.new("ShaderNodeMapping")
    g.gradient_type = "SPHERICAL"
    v.inputs["Location"].default_value, v.inputs["Scale"].default_value = (-1, -1, -1), (2, 2, 2)
    t.links.new(c.outputs["Generated"], v.inputs["Vector"]), t.links.new(v.outputs["Vector"], g.inputs["Vector"]), t.links.new(g.outputs["Fac"], x.inputs[0])
    t.links.new(r.outputs[0], x.inputs[1]), t.links.new(p.outputs[0], x.inputs[2]), t.links.new(x.outputs[0], o.inputs[0])
    return m


# ---------- single pictures of what moves in these places: (half the size in metres, middle above the foot) ----------
def piece(name):
    """Build one thing round (0, 0, 0), seen along +y, and light it like its place. Returns how far the camera looks up and half the size it sees."""
    g = k.empty()
    kind, _, pose = name.partition("-")
    if kind in BIRDS:
        k.sky(SKY[0], 0.62, turn=SKY[1])
        k.lamp("AREA", (-2.5, -3, 1.5), 40, (1.0, 0.72, 0.55), 1.5, look=(0, 0, 0))
        BIRDS[kind](g, pose)
        return HALF_SIZE(name)
    if name == "wheel":
        k.sky(color=(0.10, 0.10, 0.11))
        k.lamp("AREA", (-0.9, -1.0, 1.3), 9, (1.0, 0.82, 0.6), 0.5, look=(0, 0, 0)), k.lamp("AREA", (1.2, -0.8, 0.5), 5, (0.55, 0.68, 1.0), 0.5, look=(0, 0, 0))
        crank_wheel(g)
        return HALF_SIZE(name)
    k.sky("festival_island_dusk", 0.42, turn=0.0)
    k.lamp("SPOT", (-1.6, -1.6, 3.2), 260, (1.0, 0.9, 0.74), 0.12, look=(0, 0, 0), cone=(1.0, 0.7)), k.lamp("AREA", (2.5, -2, 2.4), 30, (0.6, 0.72, 1.0), 1.4, look=(0, 0, 0.4))
    scrap(g, name)
    return HALF_SIZE(name)


SPOTS = {
    "birds": {"wires": [[wire_at(i, x) for x in (-0.55, 0.62)] for i in range(3)], "pole": [(POLE + 0.03, WIRES[i][0], WIRES[i][1]) for i in range(3)], "scale": (0, 3.6, 6.2)},
    "meter": {"machines": {n: (x, 2.1, z + {"led": 0.13, "fan": 0.17, "tv": 0.14, "mixer": 0.16, "iron": 0.1, "kettle": 0.14}[n]) for n, (x, z) in MACHINES.items()}, "dial": DIAL, "spout": (MACHINES["kettle"][0] - 0.11, 2.05, MACHINES["kettle"][1] + 0.2)},
    "crank": {"lamps": [(x, y, z - 0.03) for x, y, z in LAMPS3], "hub": HUB[:3], "way": HUB[3], "scale": HUB[:3]},
    "yard": {"floor": (0, 2.86, FLOOR), "bin": BIN, "scale": (0, 2.86, FLOOR)},
}
BOXES = {"danger": {"socket": (0.13, 0.165, 0.465, 0.485), "shirt": (0.475, 0.1, 0.9, 0.372), "plugs": (0.05, 0.5, 0.475, 0.765), "rod": (0.485, 0.378, 0.93, 0.89), "joint": (0.17, 0.77, 0.41, 0.865)}}


def HALF_SIZE(name):
    """Half the size of the picture of one piece in metres, and how far its middle is above the foot of the thing."""
    kind, _, pose = name.partition("-")
    if kind in BIRDS:
        half = {"crow": 0.262, "bat": 0.3, "stork": 0.3}[kind] if pose in ("sit", "peck", "hang") else {"crow": 0.4, "bat": 0.42, "stork": 0.5}[kind]
        return [half, {"sit": half - 0.02, "peck": half - 0.02, "hang": 0.06 - half}.get(pose, 0.02)]
    if name == "wheel":
        return [0.33, 0]
    half = SCRAP[name] / 2
    return [half, half - 0.01 if name != "magnet" else 0.02 - half]


PIECES = [f"{b}-{p}" for b, ps in (("crow", ("sit", "peck", "up", "down")), ("bat", ("hang", "up", "down")), ("stork", ("sit", "up", "down"))) for p in ps] + ["wheel"] + list(SCRAP)
LABS = {"lab": lab, "through": through, "broken": broken, "birds": birds, "meter": meter, "crank": crank, "yard": yard, "danger": danger}
