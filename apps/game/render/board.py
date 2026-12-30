"""The work board in front of the camera, the same in every scene. Positions come from levels.json (tools/levels.mjs)."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

import kit as k

U = 0.0277  # one board unit in metres
LEVELS = json.loads((Path(__file__).parent / "levels.json").read_text())
B = LEVELS["board"]
# The camera, seen from the board. stage.ts uses the same four numbers.
AIM, FAR, LEAN, HALF = 4.83, 0.36, math.radians(12), math.tan(math.radians(28))
PVC = {"L": 0xA80F16, "N": 0x131316, "E": 0x0B6E33}


def camera(eye, pitch=0.0, yaw=0.0, fstop=11.0):
    """A camera at `eye` looking along +y, and the board standing in front of it."""
    c = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    s = bpy.context.scene
    s.collection.objects.link(c)
    s.camera = c
    c.location = eye
    c.rotation_euler = (math.pi / 2 + math.radians(pitch), 0, math.radians(yaw))
    d = c.data
    d.sensor_fit = "VERTICAL"
    d.sensor_height = 24
    d.lens = 12 / HALF
    d.clip_start, d.clip_end = 0.02, 2000
    d.dof.use_dof = True
    d.dof.focus_distance = FAR
    d.dof.aperture_fstop = fstop
    bpy.context.view_layer.update()
    pose = Matrix.Translation((0, AIM * U - FAR * math.sin(LEAN), FAR * math.cos(LEAN))) @ Matrix.Rotation(LEAN, 4, "X")
    root = k.empty()
    root.matrix_world = c.matrix_world @ pose.inverted()
    bpy.context.view_layer.update()
    return c, root


def brass():
    return k.plain(0xC9A24A, 0.3, 1.0, wear=0.3, bump=0.25, scale=180)


def screw(x, y, z, r, up, turn=0.6, mat=None):
    """A slotted screw head, face up."""
    m = mat or brass()
    h = k.lathe([(0, 0), (r, 0), (r, r * 0.35), (r * 0.82, r * 0.55), (0, r * 0.6)], m, (x, y, z), up=up, n=32)
    c = k.box(r * 2.4, r * 0.3, r * 0.6, None, (x, y, z + r * 0.6), (0, 0, turn), r=0, up=up)
    k.holes(h, [c])


BODY = {"L": 0xB3121A, "N": 0x18181B, "E": 0x0C7A3A, "X": 0x7A7F86}


def terminal(x, y, want, up, w=0.95, h=1.0, d=0.62, turn=0.5, tall=True, label=None):
    """Coloured body with a brass tunnel. Its mouth is at (x, y) and faces down the board."""
    body = k.box(w * U, h * U, d * U, k.plain(BODY[want], 0.34, coat=0.4, wear=0.22, scale=90), (x * U, (y + h / 2) * U, d / 2 * U), r=0.0022, up=up)
    r = w * 0.2
    z = d - r * 0.95
    side = (math.pi / 2, 0, 0)
    k.holes(body, [
        k.rod(r * U, 0.9 * h * U, None, (x * U, (y + h * 0.33) * U, z * U), side, edge=0, up=up),
        k.box(r * 2 * U, h * 0.76 * U, r * 2 * U, None, (x * U, (y - h * 0.02) * U, (z + r) * U), r=0, up=up),
        k.rod(w * 0.25 * U, d * U, None, (x * U, (y + h * 0.7) * U, d * 0.86 * U + d / 2 * U * 0.4), edge=0, up=up, n=40)])
    b = brass()
    tunnel = k.rod(r * 0.94 * U, h * 0.2 * U, b, (x * U, (y + h * 0.42) * U, z * U), side, edge=0.0004, up=up)
    k.holes(tunnel, [k.rod(r * 0.68 * U, h * 0.16 * U, None, (x * U, (y + h * 0.36) * U, z * U), side, edge=0, up=up)])
    screw(x * U, (y + h * 0.7) * U, d * 0.7 * U, w * 0.215 * U, up, turn)
    if tall:
        tall = 0.36
        k.box(w * U, tall * U, d * U, body.data.materials[0], (x * U, (y + h + tall / 2 - 0.004) * U, d / 2 * U), r=0.0016, up=up)
        text = (label or want).replace("\u2212", "-")
        k.words(text, {1: 0.34, 5: 0.25}.get(len(text), 0.215) * (1.5 if text in "+-" else 1) * U, k.plain(0xF6F3EA, 0.5, wear=0.05), (x * U, (y + h + 0.165) * U, (d + 0.002) * U), up=up)
        h += tall
    # The machine's own wire goes in from the other side.
    return (x, y + h, d * 0.45)


def steel_():
    return k.plain(0xB9B7B0, 0.35, 1.0, wear=0.3)


def shell_():
    return k.plain(0xE9E6DC, 0.42, coat=0.2, wear=0.2, bump=0.12, scale=260, thin=0.05)


def ink_():
    return k.plain(0x23242A, 0.6, wear=0)


def plank(root):
    wood = k.photo("plywood", 0.42, tint=0xF2DDBB, rough=0.8, bump=0.5, coat=0.04, dark=1.5)
    top, low, half = 7.0, -0.35, 3.08
    k.box(half * 2 * U, (top - low) * U, 0.012, wood, (0, (top + low) / 2 * U, -0.006), r=0.0012, up=root)
    steel = k.plain(0xB9B7B0, 0.35, 1.0, wear=0.3)
    for x in (-half + 0.3, half - 0.3):
        for y, t in ((low + 0.3, 0.4), (top - 0.32, 1.9)):
            screw(x * U, y * U, 0, 0.12 * U, root, t + x, steel)


def grommet(x, y, z, root):
    g = k.lathe([(0.15, -0.05), (0.21, -0.05), (0.21, 0.07), (0.17, 0.12), (0.15, 0.07)], k.plain(0x1B1B1D, 0.5), (x * U, y * U, z * U), (-math.pi / 2, 0, 0), up=root)
    g.scale = (U,) * 3


def lamp_ring(x, y, root, z=1.0, s=1.0):
    k.lathe([(0.1, 0), (0.17, 0), (0.17, 0.05), (0.13, 0.08), (0.1, 0.05)], k.plain(0x1B1B1D, 0.5), (x * U, y * U, z * U), up=root).scale = (U * s, U * s, U)


# Breakers of each box: middle x, width, width of the slot for the lever. stage.ts puts the levers there.
BREAKERS = {"one": [(0, 1.28, 0.62)], "pair": [(-0.72, 1.06, 0.62), (0.38, 1.06, 0.62)], "three": [(-0.17, 2.16, 1.6)]}


def supply_box(root, kind="one", amps="C16"):
    bw, bh = B["box"]["w"], B["box"]["h"]
    bx, by = B["box"]["at"]
    steel, ink = steel_(), ink_()
    case = k.box(bw * U, bh * U, 1.0 * U, shell_(), (bx * U, by * U, 0.5 * U), r=0.0032, up=root, steps=5)
    rows = BREAKERS[kind]
    x0, x1 = min(x - w / 2 for x, w, _ in rows) - 0.03, max(x + w / 2 for x, w, _ in rows) + 0.03
    k.holes(case, [k.box((x1 - x0) * U, 0.98 * U, 0.5 * U, None, ((x0 + x1) / 2 * U, by * U, 1.0 * U), r=0.0006, up=root)])
    grey = k.plain(0xD5D4CD, 0.38, coat=0.15, wear=0.15, scale=200)
    for i, (x, w, slot) in enumerate(rows):
        breaker = k.box(w * U, 0.93 * U, 0.4 * U, grey, (x * U, by * U, 0.86 * U), r=0.0008, up=root)
        k.holes(breaker, [k.box(slot * U, 0.44 * U, 0.3 * U, None, (x * U, (by - 0.02) * U, 1.02 * U), r=0.0004, up=root)])
        side = w / 2 - 0.26
        k.words(amps, 0.17 * U, ink, ((x - side) * U, (by + 0.33) * U, 1.0605 * U), up=root)
        if len(rows) > 1:
            k.words(str(i + 1), 0.24 * U, k.plain(0xA80F16, 0.5, wear=0), ((x + side) * U, (by + 0.32) * U, 1.0605 * U), up=root)
        else:
            k.words("415V~" if kind == "three" else "240V~", 0.1 * U, ink, ((x + side) * U, (by + 0.34) * U, 1.0605 * U), up=root)
    for x in (-1.24, 1.24) if kind == "one" else (-1.38, 1.38):
        for y in (-0.48,) if kind == "one" else (-0.62, 0.62):
            screw((bx + x) * U, (by + y) * U, 1.0 * U, (0.085 if kind == "one" else 0.06) * U, root, x, steel)
    if kind == "one":
        k.words("MAIN", 0.2 * U, ink, ((bx - 1.06) * U, (by + 0.1) * U, 1.0005 * U), up=root)
        lamp_ring(bx + 1.06, by + 0.12, root)
    elif kind == "pair":
        lamp_ring(1.2, by + 0.12, root)
    else:
        for y in (0.33, 0, -0.33):
            lamp_ring(1.2, by + y, root, s=0.8)


def batteries(root):
    """Two lorry batteries side by side, and the red key that joins them to the wires."""
    case, lid = k.plain(0x17181B, 0.42, coat=0.15, wear=0.25, bump=0.3, scale=200), k.plain(0x26282D, 0.45, coat=0.1, wear=0.2)
    lead = k.plain(0x8D8F92, 0.42, 0.9, wear=0.3, bump=0.3, scale=300)
    for i, (x, signs) in enumerate(((-0.775, "-+"), (0.775, "+-"))):
        k.box(1.44 * U, 1.12 * U, 1.0 * U, case, (x * U, 0.56 * U, 0.5 * U), r=0.0024, up=root)
        k.box(1.48 * U, 0.2 * U, 1.03 * U, lid, (x * U, 1.16 * U, 0.515 * U), r=0.002, up=root)
        for q in (-0.5, -0.25, 0, 0.25, 0.5):  # ribs
            k.box(0.05 * U, 0.86 * U, 0.03 * U, case, ((x + q) * U, 0.52 * U, 1.01 * U), r=0.0004, up=root)
        plate = k.box(1.04 * U, 0.5 * U, 0.02 * U, k.plain(0xD8B21C, 0.45, wear=0.2), (x * U, 0.55 * U, 1.035 * U), r=0.0004, up=root)
        k.words("12 V", 0.3 * U, ink_(), (x * U, 0.55 * U, 1.046 * U), up=root)
        for s, sign in zip((-0.42, 0.38), signs):
            px = x + s
            k.rod(0.17 * U, 0.2 * U, lead, (px * U, 1.33 * U, 0.34 * U), (math.pi / 2, 0, 0), up=root)
            clamp = k.box(0.46 * U, 0.14 * U, 0.42 * U, lead, (px * U, 1.37 * U, 0.36 * U), r=0.0012, up=root)
            screw((px + 0.17) * U, 1.37 * U, 0.56 * U, 0.07 * U, root, i + s, steel_())
            k.words(sign, 0.34 * U, k.plain(0xE2352C if sign == "+" else 0xEDEBE3, 0.5, wear=0), (px * U, 1.16 * U, 1.035 * U), up=root)
    # the key that cuts the batteries off
    k.box(0.98 * U, 1.12 * U, 0.4 * U, k.plain(0x2A2C31, 0.4, coat=0.2, wear=0.2), (-2.35 * U, 0.7 * U, 0.2 * U), r=0.0022, up=root)
    k.lathe([(0.0, 0.0), (0.36, 0.0), (0.36, 0.05), (0.3, 0.09), (0.0, 0.09)], steel_(), (-2.35 * U, 0.66 * U, 0.4 * U), up=root, n=64).scale = (U,) * 3
    for a, t in ((0.52, "0"), (-0.52, "1")):
        k.words(t, 0.17 * U, k.plain(0xEDEBE3, 0.5, wear=0), ((-2.35 - 0.36 * (a > 0) + 0.36 * (a < 0)) * U, 1.1 * U, 0.402 * U), up=root)
    # the short lead of the second minus goes up to its terminal
    wire = k.plain(PVC["N"], 0.36, coat=0.3, wear=0.12)
    k.tube([(x * U, y * U, z * U) for x, y, z in ((1.155, 1.38, 0.34), (1.4, 1.62, 0.3), (1.9, 1.75, 0.16), (2.86, 2.05, 0.15), (2.9, 2.9, 0.15), (2.62, 3.32, 0.2), (2.35, 3.05, 0.24))], 0.112 * U, wire, up=root)


def generator_box(root, at):
    x, y = at
    w, h = B["side"]["w"], B["side"]["h"]
    k.box(w * U, h * U, 0.8 * U, k.plain(0xC98A12, 0.42, coat=0.25, wear=0.25, bump=0.15, scale=200), (x * U, y * U, 0.4 * U), r=0.0028, up=root, steps=5)
    plate = k.box(1.0 * U, 0.42 * U, 0.02 * U, k.plain(0x22242A, 0.5, wear=0.1), (x * U, (y - 0.2) * U, 0.805 * U), r=0.0004, up=root)
    k.words("GEN", 0.27 * U, k.plain(0xF6F3EA, 0.5, wear=0), (x * U, (y - 0.2) * U, 0.816 * U), up=root)
    lamp_ring(x, y + 0.27, root, 0.8)
    grommet(x, y + h / 2, 0.34, root)


def plate_(root, kind, x, y):
    steel, ink = steel_(), ink_()
    size = (1.62 * U, 1.5 * U, 0.42 * U)
    at = (x * U, y * U, 0.21 * U)
    if kind == "rocker":
        plate = k.box(*size, shell_(), at, r=0.0024, up=root, steps=5)
        k.holes(plate, [k.box(0.74 * U, 1.02 * U, 0.4 * U, None, (x * U, y * U, 0.42 * U), r=0.0005, up=root)])
        for q in (0.62, -0.62):
            screw(x * U, (y + q) * U, 0.42 * U, 0.075 * U, root, q * 3, steel)
    elif kind == "stop":
        k.box(*size, k.plain(0xE2A70C, 0.4, coat=0.25, wear=0.2, bump=0.12, scale=240), at, r=0.003, up=root, steps=5)
        k.lathe([(0, 0), (0.56, 0), (0.56, 0.05), (0.5, 0.1), (0.3, 0.1), (0.3, 0.0)], k.plain(0x1B1B1D, 0.45, wear=0.2), (x * U, y * U, 0.42 * U), up=root, n=72).scale = (U,) * 3
        k.words("STOP", 0.2 * U, ink, (x * U, (y - 0.63) * U, 0.4205 * U), up=root)
        for q in (-0.68, 0.68):
            screw((x + q) * U, (y + 0.62) * U, 0.42 * U, 0.06 * U, root, q * 4, steel)
    elif kind == "guard":
        body = k.box(*size, k.plain(0xD5D4CD, 0.38, coat=0.15, wear=0.15, scale=200), at, r=0.0016, up=root, steps=4)
        k.holes(body, [k.box(0.56 * U, 0.62 * U, 0.3 * U, None, ((x - 0.4) * U, (y - 0.06) * U, 0.42 * U), r=0.0004, up=root), k.box(0.44 * U, 0.44 * U, 0.2 * U, None, ((x + 0.42) * U, (y - 0.06) * U, 0.42 * U), r=0.0008, up=root)])
        k.words("30 mA", 0.21 * U, ink, ((x - 0.4) * U, (y + 0.5) * U, 0.4205 * U), up=root)
        k.words("TEST", 0.2 * U, ink, ((x + 0.42) * U, (y + 0.5) * U, 0.4205 * U), up=root)
        for q, t in ((-0.4, "L"), (0.4, "N")):
            k.words(t, 0.17 * U, ink, ((x + q) * U, (y - 0.6) * U, 0.4205 * U), up=root)
    elif kind == "change":
        k.box(*size, k.plain(0x565B63, 0.42, coat=0.2, wear=0.2, bump=0.12, scale=240), at, r=0.0026, up=root, steps=5)
        white = k.plain(0xF6F3EA, 0.5, wear=0)
        k.lathe([(0, 0), (0.5, 0), (0.5, 0.03), (0.46, 0.06), (0, 0.06)], k.plain(0xB9B7B0, 0.38, 0.9, wear=0.2), (x * U, (y - 0.12) * U, 0.42 * U), up=root, n=72).scale = (U,) * 3
        for q, t in ((-0.56, "1"), (0.56, "2")):
            k.words(t, 0.3 * U, white, ((x + q) * U, (y + 0.5) * U, 0.4205 * U), up=root)
        k.words("0", 0.18 * U, white, (x * U, (y + 0.56) * U, 0.4205 * U), up=root)


def cable(root, ends, high=6.62):
    """The machine's cable: its wires come together out of the terminals and go over the top of the board."""
    n, mid, steel = len(ends), sum(e[1] for e in ends) / len(ends), steel_()
    r = {1: 0.15, 2: 0.2, 3: 0.235}.get(n, 0.27)
    sheath = k.plain(0x8E9094, 0.5, wear=0.2, bump=0.2, scale=300)
    k.tube([(mid * U, high * U, 0.3 * U), (mid * U, 6.85 * U, 0.33 * U), (mid * U, 7.08 * U, 0.2 * U), (mid * U, 7.1 * U, -0.5 * U), ((mid + 0.3) * U, 5 * U, -1.4 * U)], r * U, sheath, up=root)
    for i, (want, x, (_, y, z)) in enumerate(ends):
        q = (i - (n - 1) / 2) * 0.13
        k.tube([(x * U, (y - 0.15) * U, z * U), (x * U, (y + 0.12) * U, z * U), ((mid + q * 1.5 + (x - mid) * 0.35) * U, (y + 0.3) * U, 0.42 * U), ((mid + q) * U, 6.72 * U, 0.3 * U)], 0.1 * U, k.plain({**PVC, "X": 0x9A7C5A}[want], 0.36, coat=0.3, wear=0.12), up=root)
    s = k.box(0.86 * U, 0.2 * U, 0.03 * U, steel, (mid * U, 6.8 * U, 0.03 * U), r=0.0004, up=root)
    k.tube([((mid + a) * U, 6.8 * U, c * U) for a, c in ((-r - 0.03, 0.02), (-r - 0.03, 0.34), (0, 0.38 + r), (r + 0.03, 0.34), (r + 0.03, 0.02))], 0.05 * U, steel, up=root)


def tag(root, x, name):
    """An enamel plate with the picture of a machine, for people who do not read the watts."""
    k.box(1.02 * U, 0.86 * U, 0.05 * U, k.plain(0xF3EFE4, 0.25, coat=0.6, wear=0.12), (x * U, 6.6 * U, 0.46 * U), r=0.0012, up=root)
    ink = k.plain(0x1D3F8A, 0.35, coat=0.4, wear=0)
    P = lambda *q: k.box(q[2] * U, q[3] * U, 0.02 * U, ink, ((x + q[0]) * U, (6.6 + q[1]) * U, 0.49 * U), r=q[4] * U if len(q) > 4 else 0.0004, up=root)
    pale = k.plain(0xF3EFE4, 0.25, coat=0.6, wear=0.12)
    H = lambda *q: k.box(q[2] * U, q[3] * U, 0.02 * U, pale, ((x + q[0]) * U, (6.6 + q[1]) * U, 0.494 * U), r=0.0003, up=root)
    line = lambda pts, r=0.028: k.tube([((x + a) * U, (6.6 + b) * U, 0.495 * U) for a, b in pts], r * U, ink, up=root)
    if name == "kettle":
        k.lathe([(0.23, 0), (0.23, 0.02), (0, 0.02)], ink, (x * U, 6.52 * U, 0.485 * U), up=root).scale = (U,) * 3
        P(0, -0.2, 0.5, 0.05), P(0, 0.17, 0.1, 0.07)
        line([(-0.18, 0.02), (-0.36, 0.08), (-0.38, 0.14)], 0.04)
        line([(0.17, 0.05), (0.36, 0.02), (0.36, -0.14), (0.2, -0.16)])
    elif name == "oven":
        P(0, 0, 0.76, 0.52, 0.03), H(-0.08, 0, 0.46, 0.34), P(-0.08, -0.05, 0.3, 0.06)
        for q in (0.13, 0, -0.13):
            H(0.28, q, 0.08, 0.06)
    elif name == "mixer":
        P(0, -0.2, 0.42, 0.18, 0.02), P(0, 0.06, 0.3, 0.32, 0.01), P(0, 0.26, 0.36, 0.06), H(0, -0.2, 0.08, 0.08), H(0, 0.06, 0.2, 0.2)
        line([(0.14, 0.18), (0.28, 0.14), (0.28, 0.0), (0.14, -0.04)])
    elif name == "fridge":
        P(0, 0, 0.42, 0.7, 0.03), H(0, 0.13, 0.42, 0.025), H(-0.13, 0.22, 0.03, 0.1), H(-0.13, 0.0, 0.03, 0.14)


def baked(root, points, want, r=0.112):
    k.tube([(x * U, y * U, z * U) for x, y, z in points], r * U, k.plain(PVC[want], 0.36, coat=0.3, wear=0.12), up=root)


def full(root, name, lv):
    """The board of level 11 and up: every part where levels.ts puts it."""
    plank(root)
    if lv["box"] == "battery":
        batteries(root)
    else:
        supply_box(root, lv["box"], "C10" if lv["box"] == "pair" else "C16")
        for x in lv["up"] if lv["box"] != "one" else [-0.75, -0.25, 0.25, 0.75]:
            grommet(x, B["box"]["h"], 0.34, root)
    if lv.get("side"):
        generator_box(root, lv["side"])
    for p in lv["plates"]:
        plate_(root, p["kind"], *p["at"])
    ends = []
    for i, m in enumerate(lv["mouths"]):
        x, y = m["at"]
        if m["small"]:
            terminal(x, y, m["want"], root, 0.66, 0.62, 0.5, x, False)
        else:
            ends.append((m["want"], x, terminal(x, y, m["want"], root, turn=0.4 + i * 1.3, label=m.get("label"))))
    if name == "temple":
        cable(root, ends[:2]), cable(root, ends[2:])
    elif name == "tea":
        for (want, x, end), what in zip(ends, ("kettle", "oven", "mixer", "fridge")):
            baked(root, [(x - 0.1, end[1] - 0.15, 0.28), (x - 0.1, 6.5, 0.25), (x - 0.08, 7.1, 0.2), (x - 0.08, 7.1, -0.5)], "L", 0.1)
            baked(root, [(x + 0.12, end[1] - 0.15, 0.26), (x + 0.12, 6.5, 0.25), (x + 0.14, 7.1, 0.2), (x + 0.14, 7.1, -0.5)], "N", 0.1)
            tag(root, x, what)
    elif name == "farm":  # the pump has its own earth rod in the field
        ends.append(("E", 1.4, terminal(1.4, B["row"], "E", root, turn=2.2)))
        baked(root, [(1.4, 5.25, 0.44), (1.4, 4.8, 0.44), (1.42, 4.42, 0.34), (1.75, 4.12, 0.16), (2.5, 4.05, 0.13), (3.0, 4.1, 0.13), (3.25, 4.1, -0.1), (3.4, 3.4, -1.2)], "E")
        cable(root, ends)
    else:
        cable(root, ends)
    if name == "bath":  # the safety switch is fed from the box, on the left edge
        for q, (want, x) in enumerate((("L", -2.3), ("N", -1.5))):
            e = -2.96 + 0.24 * q
            z = 0.13
            baked(root, [(-1.4, 0.95 - 0.3 * q, 0.4), (-1.62, 0.95 - 0.3 * q, 0.32), (e + 0.3, 1.0 - 0.3 * q, z), (e, 1.6, z), (e, 3.9, z), (e + 0.02, 4.5 - 0.1 * q, z), (x - 0.35, 4.78 - 0.24 * q, 0.2), (x, 4.7 - 0.12 * q, 0.24), (x, 4.42, 0.24)], want, 0.1)


def build(root, level, order=0, high=True):
    """Everything that never moves. The loose wires, the lever and the rocker are drawn live by the game."""
    lv = LEVELS["levels"][level]
    if "mouths" in lv:
        return full(root, level, lv)
    steel = steel_()
    plank(root)
    supply_box(root)
    for x in [-0.75, -0.25, 0.25, 0.75]:
        grommet(x, B["box"]["h"], 0.34, root)
    if lv["switched"]:
        plate_(root, "rocker", *B["switch"]["at"])
        for (x, y) in (B["switch"]["in"], B["switch"]["out"]):
            terminal(x, y, "L", root, 0.66, 0.62, 0.5, x, False)

    # ---------- the machine's terminals and its cable ----------
    ends = [(want, terminal(x, B["row"], want, root, turn=0.4 + i * 1.3)) for i, (want, x) in enumerate(lv["orders"][order])]
    pairs = [ends[:3]] if len(ends) < 4 else [ends[:2]]
    if len(ends) > 3:  # the second pair is joined to the first, ready for the next machine
        for i, (want, (x, y, z)) in enumerate(ends[2:]):
            x0 = ends[i][1][0] if ends[i][0] == want else ends[1 - i][1][0]
            up_ = 0.34 + 0.2 * i
            k.tube([(a * U, b * U, c * U) for a, b, c in ((x0 + 0.2, y - 0.15, 0.36), (x0 + 0.2, y + 0.1, 0.36), (x0 + 0.42, y + up_, 0.5 + 0.12 * i), (x - 0.42, y + up_, 0.5 + 0.12 * i), (x - 0.2, y + 0.1, 0.36), (x - 0.2, y - 0.15, 0.36))], 0.1 * U, k.plain(PVC[want], 0.36, coat=0.3, wear=0.12), up=root)
    for p in pairs:
        mid = sum(e[1][0] for e in p) / len(p)
        sheath = k.plain(0x8E9094, 0.5, wear=0.2, bump=0.2, scale=300)
        r = 0.2 if len(p) < 3 else 0.235
        k.tube([(mid * U, 6.62 * U, 0.3 * U), (mid * U, 6.85 * U, 0.33 * U), (mid * U, 7.08 * U, 0.2 * U), (mid * U, 7.1 * U, -0.5 * U), ((mid + 0.3) * U, 5 * U, -1.4 * U)], r * U, sheath, up=root)
        for i, (want, (x, y, z)) in enumerate(p):
            off = (i - (len(p) - 1) / 2) * 0.13
            k.tube([(x * U, (y - 0.15) * U, z * U), (x * U, (y + 0.12) * U, z * U), ((mid + off * 1.5 + (x - mid) * 0.35) * U, (y + 0.3) * U, 0.42 * U), ((mid + off) * U, 6.72 * U, 0.3 * U)], 0.1 * U, k.plain(PVC[want], 0.36, coat=0.3, wear=0.12), up=root)
        # a steel saddle holds the cable
        s = k.box(0.86 * U, 0.2 * U, 0.03 * U, steel, (mid * U, 6.8 * U, 0.02 * U), r=0.0004, up=root)
        k.tube([((mid - r - 0.03) * U, 6.8 * U, 0.02 * U), ((mid - r - 0.03) * U, 6.8 * U, 0.34 * U), (mid * U, 6.8 * U, 0.58 * U), ((mid + r + 0.03) * U, 6.8 * U, 0.34 * U), ((mid + r + 0.03) * U, 6.8 * U, 0.02 * U)], 0.05 * U, steel, up=root)
        s.location.z = 0.03 * U
    for want, x, y in lv["high"]:  # wires that come over the top of the board are held by a clip
        k.box(0.5 * U, 0.2 * U, 0.03 * U, steel, (x * U, y * U, 0.02 * U), r=0.0004, up=root)
        k.tube([((x + a) * U, y * U, c * U) for a, c in ((-0.16, 0.02), (-0.16, 0.16), (0, 0.3), (0.16, 0.16), (0.16, 0.02))], 0.04 * U, steel, up=root)


def torch(root, power=1.0):
    """The electrician's torch, up on the left: the board can always be seen, power or not."""
    return k.lamp("AREA", (-7.5 * U, 13.5 * U, 14 * U), 1.05 * power, (1.0, 0.94, 0.84), 0.05, look=(0.2 * U, 3.4 * U, 0), up=root, spread=math.radians(95))


def table(root, eye, mat, w=1.5, d=0.62, tools=True, deep=None):
    """What the board stands on, with an electrician's things beside it."""
    z = (root.matrix_world @ Vector((0, -0.35 * U, 0))).z
    y = (root.matrix_world @ Vector((0, -0.35 * U, 0))).y
    if deep is not None:  # a small stool, so that we can look down past it
        d = 0.24 + deep
    k.box(w, d, 0.035, mat, (eye[0], y - 0.22 + d / 2 - 0.02 * (deep is not None), z - 0.0175), r=0.004)
    if tools:
        k.model("pliers", (eye[0] - 0.235, y + 0.06, z + 0.012), (math.pi / 2, 0, 0.5))
        k.model("screwdriver", (eye[0] + 0.24, y + 0.02, z + 0.016), (math.pi / 2, 0, -0.35))
        for i, c in enumerate((0xA80F16, 0x131316)):
            k.lathe([(0.021, 0), (0.034, 0), (0.034, 0.018), (0.021, 0.018), (0.021, 0)], k.plain(c, 0.35, coat=0.3), (eye[0] + 0.19 + i * 0.075, y + min(0.16, d - 0.29) + i * 0.03, z), n=56)
    return z


def spot(x, y, z=0.0):
    """Where a point of the board is in the tall picture, from 0 to 1 across and down."""
    p = Vector((x * U, y * U - AIM * U + FAR * math.sin(LEAN), z * U - FAR * math.cos(LEAN)))
    p = Matrix.Rotation(-LEAN, 3, "X") @ p
    return 0.5 + p.x / -p.z / HALF / 2 / (1000 / 1728), 0.5 - p.y / -p.z / HALF / 2
