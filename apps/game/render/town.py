"""The street of the night game, seen from above. Each house has its own light, rendered alone, so that the game can add them up.

python town.py OUT_DIR [--small 0.4] [--samples 48] [--only base,dawn,wide,1,2,...]"""
import argparse
import json
import math
import random
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from PIL import Image

import kit as k
import places  # before `more`, which it loads
import more

pi = math.pi
TOWN = json.loads((HERE.parent / "src" / "town.json").read_text())
POLES = [(p["id"], p["kind"], *p["at"]) for p in TOWN["poles"]]
WARM, TUBE, SODIUM = (1.0, 0.46, 0.12), (0.72, 0.92, 1.0), (1.0, 0.52, 0.17)
HIGH, TALL = 6.6, 1000 / 1728
TOP = 8.0  # light above this is cut off in the files; src/town.ts knows it
AIM, FAR, PITCH, HALF = Vector((-0.2, 29.0, 2)), 125.0, 47, 32.0
SIZE = (3840, 1728)
BRIGHT = 3.6  # the eye opens wide at night
lights: dict = {}
candles: dict = {}


# ---------- light that can be switched ----------
def glow(group, color, power):
    """A shining surface that belongs to one house."""
    m = bpy.data.materials.new(f"shine-{group}")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e, o = t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeOutputMaterial")
    d, a = t.nodes.new("ShaderNodeBsdfPrincipled"), t.nodes.new("ShaderNodeAddShader")
    d.inputs["Base Color"].default_value, d.inputs["Roughness"].default_value = (0.03, 0.04, 0.06, 1), 0.08
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = 0
    t.links.new(e.outputs[0], a.inputs[0]), t.links.new(d.outputs[0], a.inputs[1]), t.links.new(a.outputs[0], o.inputs[0])
    lights.setdefault(group, []).append(lambda on: setattr(e.inputs["Strength"], "default_value", power if on else 0))
    return m


def lamp(group, kind, at, power, color, size=0.1, **more_):
    o = k.lamp(kind, at, power * BRIGHT, color, size, **more_)
    o.hide_render = True
    lights.setdefault(group, []).append(lambda on: setattr(o, "hide_render", not on))
    return o


def switch(*on):
    for g, all_ in lights.items():
        for f in all_:
            f(g in on)


# ---------- houses. They face -y, towards the eye; (0, 0) is the middle of the front ----------
def win(g, group, x, z, w, h, wood, color=WARM, power=3.2, shade=True):
    k.sheet(w, h, glow(group, color, power), (x, -0.02, z), (pi / 2, 0, 0), up=g)
    for q in (-1, 1):
        k.box(0.09, 0.1, h + 0.16, wood, (x + q * (w / 2 + 0.04), -0.05, z), up=g)
        k.box(w + 0.16, 0.1, 0.09, wood, (x, -0.05, z + q * (h / 2 + 0.04)), up=g)
    k.box(0.05, 0.06, h, wood, (x, -0.04, z), up=g)
    if shade:
        k.box(w + 0.6, 0.6, 0.09, k.photo("dirty_concrete", 1.6), (x, -0.28, z + h / 2 + 0.24), r=0.01, up=g)


def door(g, x, wood, h=2.1):
    k.box(1.05, 0.1, h, wood, (x, -0.04, h / 2 + 0.12), r=0.01, up=g)
    k.box(1.7, 0.7, 0.14, k.photo("dirty_concrete", 1.6), (x, -0.35, 0.07), r=0.01, up=g)


def cloths(g, a, b, z, n, seed):
    rnd = random.Random(seed)
    k.tube([(a[0], a[1], z), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z - 0.12), (b[0], b[1], z)], 0.012, k.plain(0xBFC4C8, 0.6), up=g)
    for p in (a, b):
        k.rod(0.03, z - p[2], k.plain(0x6B6E70, 0.5, 0.5), (p[0], p[1], (z + p[2]) / 2), up=g, n=10)
    for i in range(n):
        t = (i + 0.7) / (n + 0.4)
        w, h = rnd.uniform(0.5, 0.85), rnd.uniform(0.6, 1.1)
        c = rnd.choice([0xD8432E, 0x2F6DB5, 0xE8B32C, 0xEFEAE0, 0x3E8E5A, 0xB5487F])
        k.sheet(w, h, k.photo("rough_linen", 0.5, tint=c, dark=1.5), (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z - h / 2 - 0.08), (pi / 2, 0, 0), up=g, cuts=10, shape=lambda p, q: 0.05 * math.sin(p * 9 + i))


def block(g, group, w, d, floors, paint, seed, tank=True, terrace=True):
    """A plastered house with a flat roof, as in every small town."""
    rnd = random.Random(seed)
    wall = k.photo("painted_plaster_wall", 2.4, tint=paint, shift=(seed * 0.37, seed * 0.21, 0))
    grey, wood = k.photo("dirty_concrete", 1.8), k.photo("wood_table_001", 0.9, dark=1.5)
    floor = k.photo("clay_roof_tiles_02" if False else "scuffed_cement", 2.2, tint=0xC98E6B if seed % 2 else 0xB9BDBB)
    h = 3.15 * floors
    k.box(w, d, h, wall, (0, d / 2, h / 2), r=0.02, up=g)
    k.box(w + 0.12, d + 0.12, 0.14, grey, (0, d / 2, 0.07), r=0.02, up=g)
    k.box(w - 0.3, d - 0.3, 0.05, floor, (0, d / 2, h + 0.03), r=0, up=g)
    for a, b, c, e in ((w, 0.14, 0, 0.07), (w, 0.14, 0, d - 0.07), (0.14, d, -w / 2 + 0.07, d / 2), (0.14, d, w / 2 - 0.07, d / 2)):
        k.box(a, b, 0.85, wall, (c, e, h + 0.42), r=0.015, up=g)
        k.box(a + 0.1, b + 0.1, 0.07, grey, (c, e, h + 0.87), r=0.01, up=g)
    for f in range(floors):
        z = 3.15 * f
        xs = [-w * 0.3, w * 0.3] if f == 0 else [-w * 0.3, 0.05, w * 0.32]
        for x in xs:
            win(g, group, x, z + 1.7, 1.25, 1.3, wood, TUBE if rnd.random() < 0.3 else WARM, 3.2)
        if f == 0:
            door(g, 0, wood)
        else:  # a balcony
            k.box(w * 0.94, 1.0, 0.12, grey, (0, -0.5, z), r=0.01, up=g)
            rail = k.plain(0xE8E4DA, 0.5, 0.2)
            for q in range(int(w * 0.94 / 0.24)):
                k.rod(0.018, 0.8, rail, (-w * 0.47 + 0.06 + q * 0.24, -0.96, z + 0.46), up=g, n=8)
            k.box(w * 0.94, 0.07, 0.06, rail, (0, -0.96, z + 0.88), up=g)
    lamp(group, "POINT", (0, 0, 0), 55, WARM, 0.08, up=k.empty((0.0, -0.55, 2.75), up=g))
    k.lathe([(0, -0.07), (0.06, -0.04), (0.06, 0.03), (0, 0.06)], glow(group, WARM, 60), (0, -0.45, 2.72), up=g, n=14)
    lamp(group, "AREA", (0, 0, 0), 60, WARM, 2.5, up=k.empty((0, -1.2, 2.3), (pi * 0.62, 0, 0), up=g))
    if terrace:  # the little room over the stairs, with a lamp for the roof
        k.box(2.3, 2.2, 2.3, wall, (w / 2 - 1.3, d - 1.25, h + 1.15), r=0.02, up=g)
        k.box(2.6, 2.5, 0.12, grey, (w / 2 - 1.3, d - 1.25, h + 2.34), r=0.01, up=g)
        k.box(0.8, 0.06, 1.8, wood, (w / 2 - 1.5, d - 2.37, h + 0.95), up=g)
        k.lathe([(0, -0.07), (0.07, -0.03), (0.07, 0.03), (0, 0.06)], glow(group, WARM, 60), (w / 2 - 0.75, d - 2.5, h + 1.95), up=g, n=14)
        lamp(group, "POINT", (0, 0, 0), 45, WARM, 0.08, up=k.empty((w / 2 - 0.75, d - 2.7, h + 1.9), up=g))
        if tank:
            places.water_tank((w / 2 - 1.5, d - 1.2, h + 2.4), up=g, s=1.1)
    elif tank:
        places.water_tank((w / 2 - 1.1, d - 1.1, h + 0.05), up=g, s=1.2)
    return h


def tiled(g, group, w, d, paint, seed):
    """An older house: a tiled roof and a porch on wooden pillars."""
    wall = k.photo("painted_plaster_wall", 2.4, tint=paint, shift=(seed * 0.3, 0, 0))
    wood, red = k.photo("wood_table_001", 0.9, dark=1.5), k.photo("scuffed_cement", 1.8, tint=0xB8523E, coat=0.25)
    tiles = k.photo("clay_roof_tiles_02", 1.9, dark=1.15)
    h, porch = 2.8, 1.7
    k.box(w, d - porch, h, wall, (0, porch + (d - porch) / 2, h / 2), r=0.02, up=g)
    k.box(w, porch + 0.2, 0.4, red, (0, porch / 2, 0.2), r=0.02, up=g)
    f = k.empty((0, porch, 0), up=g)
    for x in (-w * 0.3, w * 0.3):
        win(f, group, x, 1.65, 1.15, 1.15, wood, WARM, 3.2, shade=False)
    door(f, 0, wood)
    for i in range(5):
        k.rod(0.09, 2.2, wood, (-w / 2 + 0.2 + i * (w - 0.4) / 4, 0.15, 1.5), up=g, n=16)
    mid, rise = d / 2 + 0.1, 1.9
    for s in (-1, 1):
        run = d / 2 + 0.65
        slope = math.atan2(rise, run)
        long = math.hypot(rise, run)
        k.sheet(w + 1.1, long, tiles, (0, mid + s * run / 2, h - 0.25 + rise / 2), (-s * slope, 0, 0), up=g, cuts=120, shape=lambda a, b: 0.045 * abs(math.sin(a * pi / 0.3)) + 0.02 * ((b / 0.42) % 1))
    for s in (-1, 1):
        more.flat([(s * w / 2, 0.4, h - 0.3), (s * w / 2, d - 0.2, h - 0.3), (s * w / 2, mid, h + rise - 0.3)], [(0, 1, 2) if s > 0 else (2, 1, 0)], wall, up=g)
    k.rod(0.13, w + 1.15, tiles, (0, mid, h - 0.22 + rise), (0, pi / 2, 0), up=g, n=16)
    for x in (-w * 0.22, w * 0.22):
        k.lathe([(0, -0.07), (0.06, -0.04), (0.06, 0.03), (0, 0.06)], glow(group, WARM, 60), (x, 0.5, 2.25), up=g, n=14)
        lamp(group, "POINT", (0, 0, 0), 42, WARM, 0.08, up=k.empty((x, 0.3, 2.15), up=g))
    for i in range(7):
        k.lathe([(0, -0.09), (0.07, -0.05), (0.07, 0.03), (0, 0.07)], glow(group, WARM, 24), (-w / 2 + 0.3 + i * (w - 0.6) / 6, -0.72, 2.34), up=g, n=12)
    lamp(group, "AREA", (0, 0, 0), 60, WARM, 2.5, up=k.empty((0, -0.9, 2.2), (pi * 0.62, 0, 0), up=g))


def tea_shop(g, group):
    """Open in front, the brightest place of the street."""
    wall, tin = k.photo("painted_plaster_wall", 2.0, tint=0x3F9C8F), k.photo("rusty_corrugated_iron", 2.2, dark=1.2)
    wood, grey = k.photo("wood_table_001", 0.9, dark=1.5), k.photo("dirty_concrete", 1.8)
    w, d, h = 6.4, 4.4, 2.9
    k.box(w, 0.16, h, wall, (0, d, h / 2), up=g)
    for s in (-1, 1):
        k.box(0.16, d, h, wall, (s * w / 2, d / 2, h / 2), up=g)
    k.box(w, d, 0.16, grey, (0, d / 2, 0.08), up=g)
    k.sheet(w + 0.9, d + 2.4, tin, (0, d / 2 - 0.9, h + 0.22), (0.13, 0, 0), up=g, cuts=150, shape=lambda a, b: 0.035 * math.sin(a * 2 * pi / 0.16))
    k.box(3.6, 0.7, 0.95, k.photo("teak_veneer", 1.0), (-1.2, 0.5, 0.55), r=0.01, up=g)
    k.box(w * 0.94, 0.12, 0.8, k.plain(0xC8372B, 0.4, coat=0.3, wear=0.3), (0, -1.9, h - 0.15), (0.0, 0, 0), up=g)
    board_ = k.empty((0, -1.75, h + 0.85), (-0.45, 0, 0), up=g)
    k.box(4.3, 0.16, 1.5, k.plain(0xA3261B, 0.4, coat=0.3), r=0.04, up=board_)
    k.box(4.0, 0.12, 1.22, glow(group, (1.0, 0.56, 0.1), 2.6), (0, -0.05, 0), r=0.03, up=board_)
    ink = k.plain(0x3A0F08, 0.6)
    more.flat([(-0.42, 0, 0.3), (0.36, 0, 0.3), (0.24, 0, -0.38), (-0.3, 0, -0.38)], [(0, 3, 2, 1)], ink, (0, -0.13, -0.05), up=board_)
    k.tube([(0.3, -0.13, 0.16), (0.56, -0.13, 0.1), (0.5, -0.13, -0.14), (0.24, -0.13, -0.2)], 0.045, ink, up=board_)
    for q in (-0.2, 0.05):
        k.tube([(q, -0.13, 0.32), (q + 0.07, -0.13, 0.4), (q - 0.02, -0.13, 0.48), (q + 0.05, -0.13, 0.55)], 0.03, ink, up=board_)
    for q in (-1.4, 1.4):
        more.flat([(-0.35, 0, 0), (0, 0, 0.3), (0.35, 0, 0), (0, 0, -0.3)], [(0, 3, 2, 1)], ink, (q, -0.13, 0), up=board_)
    for i in range(4):
        k.box(0.5, 0.02, 1.4, k.plain([0xE2B13C, 0xCC3A2B, 0x2F7FB8, 0x4C9A53][i], 0.5), (-2.3 + i * 1.4, d - 0.1, 1.9), up=g)
    for x in (-1.6, 1.6):
        k.rod(0.03, 1.2, glow(group, TUBE, 26), (x, 1.8, h - 0.25), (0, pi / 2, 0), up=g, n=12)
    lamp(group, "AREA", (0, 0, 0), 260, (1.0, 0.8, 0.55), 3.0, up=k.empty((0, 1.0, h - 0.3), up=g))
    lamp(group, "AREA", (0, 0, 0), 190, WARM, 2.5, up=k.empty((0, -2.2, 2.4), (pi * 0.2, 0, 0), up=g))
    for x, y in ((-1.8, -2.9), (1.9, -3.0)):
        k.model("painted_wooden_bench", (x, y, 0), (0, 0, 0.05 * x), 1.1, up=g)
    k.model("plastic_monobloc_chair_01", (3.9, -1.4, 0), (0, 0, 0.7), 1.1, up=g)


def temple(g, group):
    stone, trim = k.photo("painted_plaster_wall", 1.6, tint=0xEAD9B4), k.photo("painted_plaster_wall", 1.4, tint=0xC96B4E)
    paints = [k.plain(c, 0.5, coat=0.2, wear=0.25, bump=0.2, scale=20) for c in (0xD9483B, 0x2D8BC0, 0xE9B02B, 0x3F9A63, 0xD7739C, 0xEDE3CC, 0x7D59A6)]
    gold, dark = k.plain(0xE0AE3E, 0.25, 1.0, wear=0.12), k.plain(0x17120E, 0.8)
    k.box(9.4, 8.6, 0.3, k.photo("granite_tile", 2.0, tint=0xC9B79C), (0, 4.0, 0.15), r=0.03, up=g)
    for a, b, c, e in ((9.4, 0.3, 0, 8.2), (0.3, 8.6, -4.6, 4.0), (0.3, 8.6, 4.6, 4.0)):  # the striped wall round the yard
        n = int(max(a, b) / 0.55)
        for i in range(n):
            t = (i + 0.5) / n - 0.5
            k.box(a / n if a > b else a, b / n if b > a else b, 1.5, k.photo("painted_plaster_wall", 1.0, tint=0xB4382C if i % 2 else 0xF1EDE2), (c + (t * a if a > b else 0), e + (t * b if b > a else 0), 0.9), r=0, up=g)
    shine = glow(group, (1.0, 0.5, 0.14), 11)
    one = more.proto(k.lathe([(0, -0.085), (0.06, -0.05), (0.08, 0), (0.06, 0.05), (0, 0.085)], shine, n=8))
    y, z = 2.0, 0.3
    tiers = [(5.2, 3.0), (4.5, 1.35), (3.9, 1.2), (3.3, 1.05), (2.7, 0.95)]
    for i, (w, h) in enumerate(tiers):
        f, d = y + 0.34 * i, 3.8 - 0.6 * i
        k.box(w, d, h, stone, (0, f + d / 2, z + h / 2), r=0.02, up=g)
        k.box(w + 0.35, d + 0.35, 0.16, paints[(i * 2 + 1) % 7], (0, f + d / 2, z + h - 0.06), r=0.05, up=g)
        n = 2 * round(w / 0.9) + 1
        for j in range(n):
            x = (j - (n - 1) / 2) * w / n
            if abs(x) > 0.5:
                k.box(0.2, 0.18, h * 0.72, paints[(i + j) % 7], (x, f - 0.05, z + h * 0.45), r=0.04, up=g)
        k.box(0.9 if i else 1.5, 0.3, h * (0.7 if i else 0.8), trim, (0, f - 0.05, z + h * 0.42), r=0.03, up=g)
        k.box(0.55 if i else 1.05, 0.34, h * (0.52 if i else 0.72), glow(group, (1.0, 0.5, 0.18), 7), (0, f - 0.06, z + h * 0.38), r=0.02, up=g)
        e = z + h + 0.06
        more.beads([(-w / 2 - 0.2, f + d + 0.1, e), (-w / 2 - 0.2, f - 0.24, e), (w / 2 + 0.2, f - 0.24, e), (w / 2 + 0.2, f + d + 0.1, e)], 0.42, one, up=g)
        z += h
    f, w, r = y + 2.2, 2.4, 0.62
    k.lathe([(0, -w / 2), (r, -w / 2), (r * 1.05, 0), (r, w / 2), (0, w / 2)], paints[5], (0, f, z + 0.1), (0, pi / 2, 0), up=g, n=32)
    for j in range(5):
        k.lathe([(0.05, 0), (0.12, 0.08), (0.14, 0.18), (0.07, 0.3), (0.1, 0.38), (0.03, 0.5), (0, 0.7)], gold, ((j - 2) * 0.45, f, z + r + 0.06), up=g, n=16)
    lamp(group, "AREA", (0, 0, 0), 260, (1.0, 0.5, 0.18), 3.0, look=None, up=k.empty((0, -1.6, 3.4), (pi * 0.55, 0, 0), up=g))
    lamp(group, "AREA", (0, 0, 0), 120, (1.0, 0.5, 0.18), 3.0, up=k.empty((0, 0.5, 4.4), up=g))


def hall(g, group):
    """The wedding hall. Its festival lights are a light of their own."""
    h = block(g, group, 9.2, 6.4, 2, 0xF2E3C2, 31, tank=True, terrace=False)
    fest = f"{group}w"
    gold = k.plain(0xD9A53A, 0.3, 0.7, coat=0.3)
    for s in (-1, 1):
        k.rod(0.13, 4.2, k.plain(0xE8E0D0, 0.5), (s * 2.0, -3.0, 2.1), up=g, n=20)
    k.tube([(-2.0, -3.0, 4.1), (-1.5, -3.0, 4.9), (0, -3.0, 5.4), (1.5, -3.0, 4.9), (2.0, -3.0, 4.1)], 0.17, gold, up=g)
    colors = [(1.0, 0.1, 0.04), (1.0, 0.6, 0.05), (0.08, 1.0, 0.2), (0.1, 0.3, 1.0), (1.0, 0.1, 0.6)]
    dots = [more.proto(k.lathe([(0, -0.08), (0.06, -0.045), (0.075, 0), (0.06, 0.045), (0, 0.08)], glow(fest, c, 10), n=8)) for c in colors]
    gold_dot = more.proto(k.lathe([(0, -0.07), (0.05, -0.04), (0.065, 0), (0.05, 0.04), (0, 0.07)], glow(fest, (1.0, 0.55, 0.16), 11), n=8))
    for i in range(20):  # a curtain of light down the front
        x = -4.4 + i * 8.8 / 19
        more.beads([(x, -1.08, h + 0.9), (x, -1.08, h - 2.6 - 0.9 * (i % 3))], 0.36, dots[i % 5] if i % 2 else gold_dot, up=g)
    for i, c in enumerate(colors):  # strings over the yard
        more.beads([(-4.5 + i * 2.25, -1.0, h + 0.8), (-3.0 + i * 1.5, -3.2, 5.0), (-4.5 + i * 2.25, -6.4, 4.4)], 0.5, dots[i], up=g)
    more.beads([(-2.0, -3.2, 0.3), (-2.0, -3.2, 4.1), (-1.5, -3.2, 4.95), (0, -3.2, 5.45), (1.5, -3.2, 4.95), (2.0, -3.2, 4.1), (2.0, -3.2, 0.3)], 0.3, gold_dot, up=g)
    lamp(fest, "AREA", (0, 0, 0), 170, (1.0, 0.42, 0.2), 5, up=k.empty((0, -3.0, 5.6), up=g))
    lamp(fest, "AREA", (0, 0, 0), 110, (1.0, 0.25, 0.45), 5, up=k.empty((0, -3.6, 4.0), (pi * 0.55, 0, 0), up=g))


# ---------- poles, lanes, trees ----------
def pole(i, x, y, group):
    grey = k.photo("dirty_concrete", 1.2, dark=1.25)
    iron = k.plain(0x6E7377, 0.45, 0.6, bump=0.2)
    k.lathe([(0.17, 0), (0.15, 2), (0.11, HIGH), (0, HIGH + 0.02)], grey, (x, y, 0), n=20)
    k.box(1.5, 0.12, 0.12, iron, (x, y, HIGH - 0.25), r=0.01)
    for q in (-0.6, 0, 0.6):
        k.lathe([(0.05, 0), (0.09, 0.03), (0.05, 0.1), (0.1, 0.15), (0.06, 0.25), (0, 0.28)], k.plain(0x7A3B24, 0.2, coat=0.8), (x + q, y, HIGH - 0.19 + (0.1 if q == 0 else 0)), n=14)
    side = -1 if x > 0 else 1
    k.tube([(x, y, HIGH - 1.5), (x + side * 0.5, y - 0.3, HIGH - 1.05), (x + side * 1.3, y - 0.8, HIGH - 0.95)], 0.035, iron)
    k.box(0.62, 0.3, 0.1, iron, (x + side * 1.5, y - 0.92, HIGH - 0.95), (0, 0, -side * 0.55), r=0.04)
    k.box(0.5, 0.22, 0.03, glow(group, SODIUM, 90), (x + side * 1.5, y - 0.92, HIGH - 1.01), (0, 0, -side * 0.55), r=0.01)
    lamp(group, "SPOT", (x + side * 1.5, y - 0.92, HIGH - 1.06), 900, SODIUM, 0.15, look=(x + side * 1.5, y - 1.3, 0), cone=(2.35, 0.7))


def transformer(x, y, group, lit):
    """The grey box that feeds the street, on its platform between two poles, behind a fence."""
    steel, dark = k.plain(0x8B969C, 0.4, 0.3, coat=0.2, bump=0.3, scale=14), k.plain(0x5E686E, 0.45, 0.4, bump=0.2)
    grey = k.photo("dirty_concrete", 1.2, dark=1.25)
    for s in (-1, 1):
        k.lathe([(0.19, 0), (0.16, 3), (0.12, HIGH), (0, HIGH + 0.02)], grey, (x + s * 1.7, y, 0), n=20)
    k.box(4.3, 0.16, 0.18, dark, (x, y, HIGH - 0.3), r=0.01), k.box(4.0, 1.5, 0.2, dark, (x, y, 2.5), r=0.01)
    k.box(2.1, 1.25, 1.75, steel, (x, y, 3.5), r=0.08)
    for s in (-1, 1):
        for i in range(9):
            k.box(0.05, 0.42, 1.35, dark, (x - 0.88 + i * 0.22, y + s * 0.83, 3.45), r=0.01)
    k.rod(0.24, 1.7, steel, (x, y + 0.2, 4.85), (0, pi / 2, 0), n=24)
    for i in range(3):
        k.lathe([(0.1, 0), (0.17, 0.05), (0.08, 0.14), (0.17, 0.2), (0.08, 0.3), (0.15, 0.36), (0.07, 0.5), (0.03, 0.75), (0, 0.76)], k.plain(0x7A3B24, 0.2, coat=0.8), (x - 0.6 + i * 0.6, y - 0.3, 4.38), n=18)
        k.tube([(x - 0.6 + i * 0.6, y - 0.3, 5.1), (x - 0.9 + i * 0.9, y - 0.2, 5.8), (x - 1.2 + i * 1.2, y, HIGH - 0.2)], 0.025, k.plain(0x101012, 0.5))
    k.box(0.5, 0.06, 0.5, k.plain(0xE8B821, 0.5), (x + 0.4, y - 0.66, 3.5), (0, pi / 4, 0), r=0.01)
    more.flat([(0.1, 0, 0.2), (-0.1, 0, 0.02), (0.0, 0, 0.02), (-0.06, 0, -0.2), (0.12, 0, 0.05), (0.02, 0, 0.05)], [(0, 1, 2, 5), (2, 3, 4, 5)], k.plain(0x111111, 0.5), (x + 0.4, y - 0.7, 3.5))
    fence = k.plain(0x3E6E57, 0.5, 0.4, bump=0.3)
    for a, b in (((-3.2, -2.3), (3.2, -2.3)), ((-3.2, 2.2), (3.2, 2.2)), ((-3.2, -2.3), (-3.2, 2.2)), ((3.2, -2.3), (3.2, 2.2))):
        n = int(math.dist(a, b) / 0.24)
        for i in range(n + 1):
            k.rod(0.022, 1.5, fence, (x + a[0] + (b[0] - a[0]) * i / n, y + a[1] + (b[1] - a[1]) * i / n, 0.75), n=6)
        for z in (0.3, 1.4):
            k.tube([(x + a[0], y + a[1], z), (x + b[0], y + b[1], z)], 0.03, fence, soft=False, n=3)
    k.sheet(6.2, 4.4, k.photo("dirty_concrete", 2.0), (x, y, 0.03))
    c = (0.35, 1.0, 0.5) if lit else (0.35, 1.0, 0.5)
    k.lathe([(0, -0.1), (0.12, -0.05), (0.13, 0.03), (0, 0.1)], glow(group, c, 60), (x - 0.5, y - 0.72, 3.9), n=14)
    lamp(group, "POINT", (x - 0.5, y - 1.3, 3.9), 120, c, 0.1)
    lamp(group, "SPOT", (x, y - 1.2, HIGH - 0.4), 1100, (0.75, 0.95, 1.0), 0.2, look=(x, y - 0.9, 0), cone=(2.0, 0.8))


def lane(points, w, mat, z):
    left, right = [], []
    for i, p in enumerate(points):
        a, b = Vector(points[max(0, i - 1)]), Vector(points[min(len(points) - 1, i + 1)])
        n = (b - a).normalized()
        n = Vector((-n.y, n.x)) * w / 2
        left.append((*(Vector(p) + n), z)), right.append((*(Vector(p) - n), z))
    c = len(points)
    more.flat(left + right, [(i, i + c, i + 1 + c, i + 1) for i in range(c - 1)], mat)


def curve(a, b, n=14, bend=0.0):
    return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n + bend * math.sin(pi * i / n)) for i in range(n + 1)]


def tree(x, y, s, seed, kind="island_tree_01"):
    return k.model(kind, (x, y, 0), (0, 0, seed * 1.7), s)


HOUSES = {  # pole: how the house stands behind it
    "h1": lambda g, n: block(g, n, 7.4, 6.2, 2, 0x58B4C6, 3),
    "h2": lambda g, n: tiled(g, n, 7.8, 6.4, 0xF0D9A0, 4),
    "h3": lambda g, n: block(g, n, 7.0, 6.0, 1, 0xE88B76, 5),
    "h4": lambda g, n: tiled(g, n, 7.6, 6.2, 0x9CC8B0, 6),
    "h5": lambda g, n: block(g, n, 7.2, 6.0, 1, 0xF1B955, 7),
    "h6": lambda g, n: block(g, n, 7.0, 6.2, 1, 0xB79AD0, 8),
    "h7": lambda g, n: block(g, n, 7.4, 6.0, 1, 0x86C07E, 9),
    "h8": lambda g, n: tiled(g, n, 7.8, 6.2, 0xE9A9A0, 10),
    "h9": lambda g, n: block(g, n, 7.6, 6.0, 2, 0xE7CD8C, 11),
    "h10": lambda g, n: block(g, n, 7.2, 6.0, 2, 0xDE8C6C, 12),
    "tea": tea_shop, "temple": temple, "hall": hall,
}
SHIFT = {"h1": 1.3, "h4": 1.4, "h6": 0.4, "h8": 1.2, "h10": 0.3, "tea": -1.0, "h2": -0.6, "h5": -1.4, "h7": -0.5, "h9": -1.3, "h3": 0.4, "temple": 0.2, "hall": 0.3}


def build():
    random.seed(5)
    earth, road = k.photo("red_dirt_mud_01", 4.0, dark=0.95), k.photo("worn_asphalt", 4.5, rough=0.8, bump=0.6)
    k.sheet(420, 420, k.photo("sparse_grass", 5.0, dark=0.8), (0, 60, -0.02), cuts=1)
    lane([(-21, -30), (-21, 90)], 2, earth, -0.01)
    more.flat([(-19, -16, 0), (19.5, -16, 0), (19.5, 130, 0), (-19, 130, 0)], [(0, 1, 2, 3)], earth)
    for a, b, bend in (((-70, 0.2), (70, -0.6), -0.9), ((-70, 13.2), (70, 13.6), -0.6), ((-70, 26.2), (70, 27.6), -0.5), ((-70, 39.4), (70, 41.2), -0.6), ((-70, 52.8), (70, 54.6), -0.5)):
        lane(curve(a, b, 30, bend), 3.5, road, 0.012)
    for x in (-6.0, 5.4):
        lane([(x + 0.5 * math.sin(y / 11), y) for y in range(-60, 110, 4)], 2.9, road, 0.008)
    more.flat([(-140, -60, 0.02), (140, -60, 0.02), (140, -11.5, 0.02), (-140, -11.5, 0.02)], [(0, 1, 2, 3)], k.photo("leafy_grass", 5.0, dark=0.7))
    lane([(-140, -10), (140, -10.6)], 6.5, k.photo("asphalt_02", 5.0, rough=0.8), 0.03)
    for i in range(30):
        k.box(1.8, 0.16, 0.01, k.plain(0xD8D4C4, 0.8), (-58 + i * 4, -10.25, 0.036), r=0)
    stands = {}
    for i, (name, kind, x, y) in enumerate(POLES):
        g = str(i)
        if kind in ("source", "second"):
            transformer(x, y, g, kind == "source")
            continue
        pole(i, x, y, g)
        h = k.empty((x + SHIFT[name], y + 2.2, 0))
        HOUSES[name](h, g)
        stands[name] = h
    # everyday things
    rnd = random.Random(8)
    for x, y, h, lean, s in ((-17.5, 9, 9.5, 1.2, 1.15), (-5.8, 20.6, 10, -0.9, 1.1), (17.6, 24, 10.5, -1.3, 1.2), (-18, 35, 9.5, 0.8, 1.1), (6.3, 48, 9, 0.9, 1.05), (-5.4, 62, 10, 0.9, 1.1), (18, 50, 10, -1.0, 1.15), (5.0, 7.6, 8.6, 0.8, 1.0)):
        more.palm(x, y, h, lean, rnd.random() * 6, s, int(x * 3 + y))
    for x, y, s, n in ((-18.4, 22, 0.8, 1), (18.8, 11, 0.85, 2), (-5.9, 34.6, 0.55, 3), (19, 38, 0.8, 4), (-18.6, 50, 0.85, 5), (6.2, 64, 0.8, 6)):
        tree(x, y, s, n, "tree_small_02")
    for x, y, r in ((-14.8, 4.2, 0.4), (14.9, 14.6, 1.2), (4.0, 16.2, 2.0), (-8.6, 30.6, 0.3), (8.4, 32.0, 2.6), (-9.2, 44.0, 1.0)):
        k.model("potted_plant_01", (x, y, 0), (0, 0, r), 1.5)
    k.model("covered_car", (6.9, 20.4, 0.02), (0, 0, 1.55), 1.0)
    for x, y, r, c in ((-7.6, 6.5, 1.3, 0xB51F1F), (7.4, 33.5, 1.7, 0x17325C), (-7.4, 46.5, 1.5, 0x1C1C1E), (3.6, 1.4, 0.3, 0x7A1D1D)):
        scooter(x, y, r, c)
    rickshaw(8.2, -0.6, 1.45)
    rickshaw(-16.5, 27.0, 1.75)
    tree(2.6, 8.6, 0.75, 9, "tree_small_02"), places.kolam((-1.6, 5.4, 0.02), 0.95), places.kolam((-3.4, 62.5, 0.02), 1.2)
    k.model("painted_wooden_bench", (-3.3, 8.6, 0), (0, 0, 0.3), 1.1), k.lathe([(1.0, 0), (1.0, 0.75), (0.82, 0.75), (0.82, 0.1), (0, 0.1)], k.photo("brick_wall_10", 1.6), (-3.6, 60.2, 0), n=40)
    cloths(stands["h3"], (-3.0, 1.0, 3.2), (-3.0 + 3.6, 1.3, 3.2), 4.9, 4, 2)
    cloths(stands["h5"], (-3.0, 1.2, 3.2), (0.8, 1.0, 3.2), 4.9, 4, 5)
    cloths(stands["h7"], (-3.1, 1.2, 3.2), (0.6, 1.2, 3.2), 4.9, 4, 6)
    cloths(stands["h1"], (-3.1, 1.2, 6.35), (0.8, 1.1, 6.35), 8.0, 4, 7)
    # the rest of the village lies in the dark on both sides
    for side in (-1, 1):
        for row in range(5):
            for col in range(3):
                src = stands[rnd.choice(["h2", "h3", "h4", "h5", "h6", "h7", "h8"])]
                copy(src, (side * (27.5 + col * 12.6 + rnd.uniform(-1, 1)), 2.6 + row * 13.3 + rnd.uniform(-0.8, 0.8), 0))
        for i in range(16):
            more_x = side * rnd.uniform(22, 62)
            y = 9.6 + 13.3 * rnd.randrange(5) + rnd.uniform(-0.5, 0.8)
            (more.palm(more_x, y, rnd.uniform(8.5, 11), rnd.uniform(-1, 1), rnd.random() * 6, 1.1, i + 50) if i % 3 else tree(more_x, y, 0.85, i, "tree_small_02"))


def copy(g, at):
    """The same house again, without its lamps."""
    def walk(o, up):
        if o.type == "LIGHT":
            return
        c = o.copy()
        bpy.context.scene.collection.objects.link(c)
        c.parent = up
        if o.type in ("MESH", "CURVE") and any(m and m.name.startswith("shine") for m in o.data.materials):
            c.data = o.data.copy()
            c.data.materials.clear()
            c.data.materials.append(k.plain(0x0C1016, 0.1, coat=0.5))
        for q in o.children:
            walk(q, c)
        return c
    c = walk(g, None)
    c.location = at


def scooter(x, y, turn, color):
    g = k.empty((x, y, 0), (0, 0, turn))
    body, dark = k.plain(color, 0.25, coat=0.7, wear=0.15), k.plain(0x141416, 0.6)
    for q in (-0.62, 0.62):
        k.lathe([(0.0, -0.06), (0.2, -0.06), (0.26, -0.04), (0.26, 0.04), (0.2, 0.06), (0, 0.06)], dark, (q, 0, 0.26), (pi / 2, 0, 0), up=g, n=24)
    k.box(0.75, 0.34, 0.42, body, (-0.42, 0, 0.58), r=0.14, up=g), k.box(0.5, 0.28, 0.1, body, (0.12, 0, 0.33), r=0.04, up=g)
    k.box(0.12, 0.4, 0.66, body, (0.47, 0, 0.66), (0, -0.25, 0), r=0.05, up=g), k.box(0.8, 0.3, 0.12, dark, (-0.38, 0, 0.84), r=0.05, up=g)
    k.rod(0.022, 0.66, dark, (0.4, 0, 1.03), (pi / 2, 0, 0), up=g, n=10)


def rickshaw(x, y, turn):
    """The yellow and green three-wheeler."""
    g = k.empty((x, y, 0), (0, 0, turn))
    g.scale = (1.15,) * 3
    yellow, green, dark = k.plain(0xE8B31C, 0.3, coat=0.6), k.plain(0x1F6B3A, 0.3, coat=0.6), k.plain(0x141416, 0.5)
    k.box(1.7, 1.25, 0.6, green, (-0.3, 0, 0.62), r=0.12, up=g), k.box(0.8, 0.9, 0.62, green, (0.85, 0, 0.6), (0, 0, 0), r=0.22, up=g)
    k.box(2.1, 1.3, 0.2, yellow, (-0.15, 0, 1.72), r=0.1, up=g), k.box(0.5, 1.28, 0.85, yellow, (-1.0, 0, 1.25), r=0.1, up=g)
    k.box(0.06, 1.05, 0.65, k.plain(0x223038, 0.05, coat=1), (0.86, 0, 1.27), (0, -0.3, 0), r=0.03, up=g)
    for a, b in ((-0.75, 0.55), (-0.75, -0.55), (1.0, 0)):
        k.lathe([(0, -0.07), (0.2, -0.07), (0.25, -0.04), (0.25, 0.04), (0.2, 0.07), (0, 0.07)], dark, (a, b, 0.25), (pi / 2, 0, 0), up=g, n=20)


# ---------- the camera, and what the game has to know ----------
def camera():
    c = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    s = bpy.context.scene
    s.collection.objects.link(c)
    s.camera = c
    a = math.radians(PITCH)
    c.location = AIM + FAR * Vector((0, -math.cos(a), math.sin(a)))
    c.rotation_euler = (pi / 2 - a, 0, 0)
    c.data.sensor_fit = "VERTICAL"
    c.data.sensor_height = 24
    c.data.lens = 12 / (HALF / FAR)
    c.data.clip_end = 900
    s.render.resolution_x, s.render.resolution_y = SIZE
    return c


def spot(p):
    """A point of the world in the picture: 0 is the middle, 1 is half its height."""
    bpy.context.view_layer.update()
    s = bpy.context.scene
    v = world_to_camera_view(s, s.camera, Vector(p))
    return [round((v.x * 2 - 1) * SIZE[0] / SIZE[1], 4), round(v.y * 2 - 1, 4)]


def shot(out, box=None, size=SIZE, small=1.0):
    """Light as numbers. `box` is left, top, right, bottom in the whole picture, from 0 to 1."""
    from shoot import frame, render

    frame(bpy.context.scene, size, small, box)
    return render(bpy.context.scene, out)[..., :3]


# The pictures without lamps are much darker than a lamp, so they have a finer scale of their own.
TOPS = {"base": 0.8, "wide": 0.8, "dawn": 2.5, "dawnwide": 2.5}


def save(a, to, quality=82):
    Image.fromarray((np.sqrt(np.clip(a / TOPS.get(to.stem, TOP), 0, 1)) * 255 + 0.5).astype("uint8")).save(to, quality=quality, method=6)


def night_sky():
    k.sky("rooftop_night", 0.9, turn=2.4, tint=(0.42, 0.6, 1.3))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("out"), p.add_argument("--small", type=float, default=1), p.add_argument("--samples", type=int, default=64), p.add_argument("--only", default="")
    o = p.parse_args()
    out = Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    only = o.only.split(",") if o.only else None
    want = lambda n: only is None or n in only
    from shoot import bloom

    s = k.reset(o.samples)
    s.render.use_persistent_data = True
    build()
    camera()
    moon = k.lamp("SUN", (0, 0, 50), 1.2, (0.5, 0.66, 1.0), 0.02)
    moon.rotation_euler = (0.75, -0.55, 0.3)
    whole = SIZE[1] * o.small
    half = 1000 / 3840 / 2
    middle = (0.5 - half, 0, 0.5 + half, 1)
    info = {
        "poles": [spot((x, y, HIGH - 0.1)) for _, _, x, y in POLES],
        "feet": [spot((x, y, 0)) for _, _, x, y in POLES],
        "doors": [spot((x + SHIFT.get(n, 0), y + 2.2, 1.6)) for n, _, x, y in POLES],
        "metre": round(1 / HALF, 5), "top": TOP, "night": TOPS["base"], "dawn": TOPS["dawn"],
    }
    night_sky()
    switch()
    if want("base"):
        save(shot(out / "base", middle, small=o.small), out / "base.webp", 84)
    if want("wide"):
        save(shot(out / "wide", None, (1600, 720), o.small), out / "wide.webp", 84)
    boxes = {}
    k.sky(color=(0, 0, 0), power=0)
    moon.hide_render = True
    for g in lights:
        if not want(g):
            continue
        i = int(g.rstrip("w"))
        x, y = info["feet"][i]
        m = info["metre"]
        l, r, up, down = (11.5, 11.5, 15, 8) if g != "7" else (11, 11, 17, 8)
        W = SIZE[0] / SIZE[1]
        box = [(x - l * m) / W / 2 + 0.5, 0.5 - (y + up * m) / 2, (x + r * m) / W / 2 + 0.5, 0.5 - (y - down * m) / 2]
        box = [max(0, min(1, v)) for v in box]
        switch(g)
        a = bloom(shot(out / f"light-{g}", box, small=o.small), whole)
        # nothing may end at a visible edge: fade the last few centimetres
        h, w = a.shape[:2]
        e = lambda n: np.minimum(1, np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / (n * 0.09))
        fade = lambda v: v * v * (3 - 2 * v)
        a *= (fade(e(h))[:, None] * fade(e(w))[None])[..., None]
        save(a, out / f"light-{g}.webp", 80)
        boxes[g] = [round(v, 5) for v in box]
        (out / f"light-{g}.json").write_text(json.dumps(boxes[g]))
    switch()
    if want("dawn") or want("dawnwide"):
        k.sky("the_sky_is_on_fire", 0.9, turn=1.2)
        moon.hide_render = False
        moon.data.energy, moon.data.color, moon.data.angle = 3.4, (1.0, 0.66, 0.4), 0.03
        moon.rotation_euler = (0.5, 1.05, 0.0)
        if want("dawn"):
            save(shot(out / "dawn", middle, small=o.small), out / "dawn.webp", 82)
        if want("dawnwide"):
            save(shot(out / "dawnwide", None, (1600, 720), o.small), out / "dawnwide.webp", 82)
    (out / "info.json").write_text(json.dumps(info))


if __name__ == "__main__":
    t = time.time()
    main()
    print("TOWN", round(time.time() - t), "s")
