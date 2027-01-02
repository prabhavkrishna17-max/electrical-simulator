"""Small pictures for the night game: five machines and six gifts on one strip: python town_things.py OUT [--samples 64]"""
import argparse
import json
import sys
from math import pi
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
import kit as k
import labs
import more
import numpy as np
import places
from PIL import Image

NAMES = ["tv", "mixer", "iron", "kettle", "cooler", "wires", "thick", "led", "battery", "breaker", "second"]
SIDE = 200


def coil(r, big, turns, color):
    """A roll of wire, lying towards the eye."""
    from math import cos, sin

    pts, rnd = [], np.random.default_rng(3)
    for i in range(turns * 28):
        a = i / 28 * 2 * pi
        layer = i / 28
        w = big + (layer % 3) * r * 1.9 + rnd.normal(0, r * 0.1)
        pts.append((w * cos(a), ((layer * 1.9) % 5 - 2.5) * r * 1.9, big + 3 * r + w * sin(a) * 0.98))
    k.tube(pts, r, k.plain(color, 0.35, coat=0.3, wear=0.08), n=8)
    a = pts[-1]
    k.tube([a, (a[0] + big * 0.35, a[1] - r * 3, a[2] * 0.55), (a[0] + big * 0.55, a[1] - big * 0.5, r * 1.2), (a[0] + big * 0.1, a[1] - big * 1.1, r)], r, k.plain(color, 0.35, coat=0.3, wear=0.08), n=10)
    for s in (0.6, 2.6):  # paper bands
        k.lathe([(big * 0.14, -0.02), (big * 0.145, -0.02), (big * 0.145, 0.02), (big * 0.14, 0.02)], k.plain(0xEDE6D2, 0.8), ((big + 2 * r) * cos(s), 0, big + 3 * r + (big + 2 * r) * sin(s)), (pi / 2, 0, 0), n=20) if big > 9 else None


def battery():
    """A home inverter with its battery, as it stands in many halls."""
    case, lid = k.plain(0x23262B, 0.45, coat=0.2), k.plain(0xC2261C, 0.4, coat=0.3)
    k.box(0.5, 0.22, 0.3, case, (0, 0, 0.15), r=0.012), k.box(0.5, 0.22, 0.035, lid, (0, 0, 0.318), r=0.01)
    for x in (-0.19, 0.19):
        k.rod(0.016, 0.035, k.plain(0xB9B9B4, 0.3, 1), (x, 0.02, 0.335))
    for x in np.linspace(-0.11, 0.11, 6):
        k.rod(0.017, 0.014, k.plain(0xE8E4D8, 0.4), (float(x), -0.02, 0.335))
    k.box(0.34, 0.25, 0.15, k.plain(0xE9E7E0, 0.35, coat=0.3), (0, 0.02, 0.44), r=0.018)
    k.box(0.19, 0.01, 0.06, k.plain(0x15171B, 0.2, coat=0.6), (0, -0.107, 0.45), r=0.004)
    for x, c in ((-0.05, (0.1, 1.0, 0.25)), (0.0, (0.1, 1.0, 0.25)), (0.05, (1.0, 0.5, 0.05))):
        k.rod(0.008, 0.006, k.glow(c, 9), (x, -0.113, 0.45), (pi / 2, 0, 0))


def breaker():
    """Two small breakers side by side, both switched on."""
    white, dark = k.plain(0xEFEDE6, 0.35, coat=0.3), k.plain(0x17191D, 0.35, coat=0.4)
    for x in (-0.095, 0.095):
        k.box(0.18, 0.24, 0.54, white, (x, 0.12, 0.3), r=0.01)
        k.box(0.18, 0.1, 0.27, white, (x, -0.03, 0.3), r=0.01)
        k.box(0.085, 0.07, 0.07, dark, (x, -0.1, 0.35), (-0.5, 0, 0), r=0.012)
        k.rod(0.02, 0.008, k.glow((0.1, 1.0, 0.25), 6), (x, -0.082, 0.22), (pi / 2, 0, 0))
        for z in (0.09, 0.51):
            k.rod(0.03, 0.012, k.plain(0x8F8C84, 0.3, 1), (x, 0.0, z), (pi / 2, 0, 0))


def transformer():
    """A pole transformer with its cooling tubes."""
    gray, clay, metal = k.plain(0x6E7F86, 0.5, wear=0.3), k.plain(0x6B2B18, 0.15, coat=0.8), k.plain(0xB7B7B2, 0.3, 1)
    k.box(0.62, 0.36, 0.56, gray, (0, 0, 0.4), r=0.02), k.box(0.7, 0.44, 0.04, gray, (0, 0, 0.7), r=0.008)
    for x in np.linspace(-0.26, 0.26, 9):
        for y in (-0.25,):
            k.tube([(float(x), -0.16, 0.62), (float(x), y, 0.58), (float(x), y, 0.22), (float(x), -0.16, 0.18)], 0.02, gray)
    for x in (-0.2, 0, 0.2):
        for i in range(4):
            k.lathe([(0, 0), (0.05 - i * 0.004, 0.0), (0.03, 0.035), (0, 0.035)], clay, (x, 0.05, 0.72 + i * 0.04), n=28)
        k.rod(0.012, 0.06, metal, (x, 0.05, 0.88))
    k.lathe([(0, 0), (0.07, 0), (0.07, 0.22), (0, 0.22)], gray, (-0.44, 0, 0.78), (0, pi / 2, 0), n=32)
    k.box(0.16, 0.006, 0.1, k.plain(0xF2C313, 0.5), (0, -0.276, 0.44), r=0.002)
    for x in (-0.28, 0.28):
        k.box(0.08, 0.4, 0.1, k.plain(0x45494C, 0.6), (x, 0, 0.06), r=0.008)


def led():
    k.lathe([(0, 0), (0.02, 0), (0.025, 0.012), (0.03, 0.02), (0.03, 0.06), (0.036, 0.07)], k.plain(0xB9B9B4, 0.3, 1), (0, 0, 0), n=48)
    k.lathe([(0.036, 0.07), (0.046, 0.1), (0.062, 0.14), (0.064, 0.15)], k.plain(0xF3F2EE, 0.3, coat=0.4), (0, 0, 0), n=48)
    k.lathe([(0.064, 0.15), (0.066, 0.175), (0.058, 0.21), (0.036, 0.235), (0, 0.243)], k.glow((1.0, 0.97, 0.9), 5), (0, 0, 0), n=48)


def put(name):
    if name == "tv":
        s = 0.7
        k.model("Television_01", (0, 0, 0), (0, 0, 0), s)
        q = s / 1.28
        k.sheet(places.SCREEN[2] * q, places.SCREEN[3] * q, places.picture(str(k.CACHE / "cricket-2.png"), 1.6), (places.SCREEN[0] * q, -0.01 + places.SCREEN[1] * q, places.SCREEN[4] * q), (pi / 2, 0, 0))
    elif name == "mixer":
        more.mixer((0, 0, 0), False, 0.25)
    elif name == "iron":
        labs.iron((0, 0, 0), True, 1.2)
    elif name == "kettle":
        k.model("vintage_electric_kettle", (0, 0, 0), (0, 0, 0.5), labs.KETTLE[0])
    elif name == "cooler":
        places.cooler_box() if hasattr(places, "cooler_box") else cooler()
    elif name == "wires":
        coil(0.011, 0.13, 13, 0xC8201A)
    elif name == "thick":
        coil(0.026, 0.15, 7, 0xC8201A)
    else:
        {"led": led, "battery": battery, "breaker": breaker, "second": transformer}[name]()


def cooler():
    """A desert cooler: a wet box with a fan."""
    body, dark = k.plain(0xE7E9EA, 0.4, coat=0.2), k.plain(0x2B4C7A, 0.45, coat=0.2)
    k.box(0.5, 0.4, 0.66, body, (0, 0, 0.45), r=0.03), k.box(0.52, 0.42, 0.14, dark, (0, 0, 0.09), r=0.02)
    k.box(0.42, 0.02, 0.4, k.plain(0x14181D, 0.5), (0, -0.2, 0.53), r=0.01)
    for i in range(9):
        k.box(0.42, 0.03, 0.006, dark, (0, -0.21, 0.35 + i * 0.045), (0.5, 0, 0), r=0.001)
    for x in (-0.14, 0, 0.14):
        k.box(0.006, 0.035, 0.4, dark, (x, -0.215, 0.53), r=0.001)
    for x in (-0.1, 0.1):
        k.rod(0.028, 0.02, dark, (x, -0.205, 0.25), (pi / 2, 0, 0))


def frame():
    """Move the camera so that the thing fills the picture."""
    from mathutils import Vector

    s, cam = bpy.context.scene, bpy.context.scene.camera
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted()
    pts = [inv @ (o.matrix_world @ Vector(c)) for o in s.objects if o.type in ("MESH", "CURVE", "FONT") and not o.hide_render for c in o.bound_box]
    xs, ys = [p.x for p in pts], [p.y for p in pts]
    cam.data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) * 1.06
    cam.location += cam.matrix_world.to_3x3() @ Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, 0))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("out"), p.add_argument("--samples", type=int, default=64), p.add_argument("--only", default="")
    o = p.parse_args()
    out = Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    for name in o.only.split(",") if o.only else NAMES:
        k.reset(o.samples)
        s = bpy.context.scene
        k.sky(color=(0.5, 0.52, 0.56), power=0.8)
        put(name)
        cam = bpy.data.objects.new("eye", bpy.data.cameras.new("eye"))
        cam.data.type = "ORTHO"
        cam.rotation_euler = (pi / 2 - 0.36, 0, 0.42)
        from mathutils import Euler, Vector

        cam.location = Euler(cam.rotation_euler).to_matrix() @ Vector((0, 0, 9))
        s.collection.objects.link(cam)
        s.camera = cam
        frame()
        k.lamp("AREA", (-2.2, -2.6, 3.2), 190, (1, 0.93, 0.82), 1.4, look=(0, 0, 0.3))
        k.lamp("AREA", (2.6, -0.6, 1.6), 60, (0.7, 0.82, 1), 1.2, look=(0, 0, 0.3))
        k.lamp("AREA", (0.5, 2.8, 2.6), 160, (1, 1, 1), 1.0, look=(0, 0, 0.3))
        s.render.resolution_x = s.render.resolution_y = SIDE
        s.render.resolution_percentage = 100
        s.render.film_transparent = True
        s.view_settings.view_transform = "AgX"
        s.view_settings.look = "AgX - Medium High Contrast"
        s.render.image_settings.file_format, s.render.image_settings.color_mode = "PNG", "RGBA"
        s.render.filepath = str(out / f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print("THING", name, flush=True)


def strip(folder, out):
    sheet = Image.new("RGBA", (SIDE * len(NAMES), SIDE))
    for i, n in enumerate(NAMES):
        sheet.paste(Image.open(Path(folder) / f"{n}.png"), (i * SIDE, 0))
    sheet.save(Path(out) / "town-things.webp", quality=84, method=6)
    (Path(out) / "town-things.json").write_text(json.dumps({"names": NAMES}))


if __name__ == "__main__":
    main()
    if set(NAMES) <= {f.stem for f in Path(sys.argv[1]).glob("*.png")}:
        strip(sys.argv[1], sys.argv[1])
