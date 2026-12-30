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


def terminal(x, y, want, up, w=0.95, h=1.0, d=0.62, turn=0.5, tall=True):
    """Coloured body with a brass tunnel. Its mouth is at (x, y) and faces down the board."""
    body = k.box(w * U, h * U, d * U, k.plain({"L": 0xB3121A, "N": 0x18181B, "E": 0x0C7A3A}[want], 0.34, coat=0.4, wear=0.22, scale=90), (x * U, (y + h / 2) * U, d / 2 * U), r=0.0022, up=up)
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
        k.words({"L": "L", "N": "N", "E": "E"}[want], 0.34 * U, k.plain(0xF6F3EA, 0.5, wear=0.05), (x * U, (y + h + 0.165) * U, (d + 0.002) * U), up=up)
        h += tall
    # The machine's own wire goes in from the other side.
    return (x, y + h, d * 0.45)


def build(root, level, order=0, high=True):
    """Everything that never moves. The loose wires, the lever and the rocker are drawn live by the game."""
    lv = LEVELS["levels"][level]
    wood = k.photo("plywood", 0.42, tint=0xF2DDBB, rough=0.8, bump=0.5, coat=0.04, dark=1.5)
    top, low, half = 7.0, -0.35, 3.08
    k.box(half * 2 * U, (top - low) * U, 0.012, wood, (0, (top + low) / 2 * U, -0.006), r=0.0012, up=root)
    steel = k.plain(0xB9B7B0, 0.35, 1.0, wear=0.3)
    for x in (-half + 0.3, half - 0.3):
        for y, t in ((low + 0.3, 0.4), (top - 0.32, 1.9)):
            screw(x * U, y * U, 0, 0.12 * U, root, t + x, steel)

    # ---------- the supply box ----------
    bw, bh = B["box"]["w"], B["box"]["h"]
    bx, by = B["box"]["at"]
    shell = k.plain(0xE9E6DC, 0.42, coat=0.2, wear=0.2, bump=0.12, scale=260, thin=0.05)
    case = k.box(bw * U, bh * U, 1.0 * U, shell, (bx * U, by * U, 0.5 * U), r=0.0032, up=root, steps=5)
    k.holes(case, [k.box(1.34 * U, 0.98 * U, 0.5 * U, None, (bx * U, by * U, 1.0 * U), r=0.0006, up=root)])
    grey = k.plain(0xD5D4CD, 0.38, coat=0.15, wear=0.15, scale=200)
    breaker = k.box(1.28 * U, 0.93 * U, 0.4 * U, grey, (bx * U, by * U, 0.86 * U), r=0.0008, up=root)
    k.holes(breaker, [k.box(0.62 * U, 0.44 * U, 0.3 * U, None, (bx * U, (by - 0.02) * U, 1.02 * U), r=0.0004, up=root)])
    ink = k.plain(0x23242A, 0.6, wear=0)
    k.words("C16", 0.17 * U, ink, ((bx - 0.38) * U, (by + 0.33) * U, 1.0605 * U), up=root)
    k.words("240V~", 0.1 * U, ink, ((bx + 0.4) * U, (by + 0.34) * U, 1.0605 * U), up=root)
    for x in (-1.24, 1.24):
        screw((bx + x) * U, (by - 0.48) * U, 1.0 * U, 0.085 * U, root, x, steel)
    k.words("MAIN", 0.2 * U, ink, ((bx - 1.06) * U, (by + 0.1) * U, 1.0005 * U), up=root)
    dark = k.plain(0x1B1B1D, 0.5)
    k.lathe([(0.1, 0), (0.17, 0), (0.17, 0.05), (0.13, 0.08), (0.1, 0.05)], dark, ((bx + 1.06) * U, (by + 0.12) * U, 1.0 * U), up=root).scale = (U,) * 3
    for x in [-0.75, -0.25, 0.25, 0.75]:
        g = k.lathe([(0.15, -0.05), (0.21, -0.05), (0.21, 0.07), (0.17, 0.12), (0.15, 0.07)], dark, ((bx + x) * U, (by + bh / 2) * U, 0.34 * U), (-math.pi / 2, 0, 0), up=root)
        g.scale = (U,) * 3

    # ---------- the wall switch ----------
    if lv["switched"]:
        sx, sy = B["switch"]["at"]
        plate = k.box(1.62 * U, 1.5 * U, 0.42 * U, shell, (sx * U, sy * U, 0.21 * U), r=0.0024, up=root, steps=5)
        k.holes(plate, [k.box(0.74 * U, 1.02 * U, 0.4 * U, None, (sx * U, sy * U, 0.42 * U), r=0.0005, up=root)])
        for y in (0.62, -0.62):
            screw(sx * U, (sy + y) * U, 0.42 * U, 0.075 * U, root, y * 3, steel)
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
