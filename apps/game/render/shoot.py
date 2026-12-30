"""Take one picture: python shoot.py PLACE on|off PART OUT.webp [--order 0|1] [--step 0] [--small 0.4] [--samples 64]

PART is center (tall), wide, row (only the terminals, for the second order), env (what the board sees round it), or a moving part from MOVES."""
import argparse
import math
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
import numpy as np
from mathutils import Matrix
from PIL import Image, ImageFilter

import board
import kit as k
import places
import labs

SIZES = {"center": (1000, 1728), "wide": (1600, 720)}
ENV_TOP = 8.0  # light above this is cut off in the env picture; stage.ts knows it
# Moving parts, as left, top, right, bottom in the tall picture (0 to 1), and how many steps they have.
MOVES = {
    "fan": {"box": (0.1, 0.02, 0.9, 0.3), "steps": 8}, "blur": {"box": (0.1, 0.02, 0.9, 0.3), "steps": 4},
    "tv": {"box": (0.24, 0.15, 0.64, 0.35), "steps": 8}, "wash": {"box": (0.32, 0.19, 0.68, 0.365), "steps": 12},
    "pump": {"box": (0.74, 0.1, 0.94, 0.365), "steps": 8}, "cooler": {"box": (0.24, 0.24, 0.5, 0.345), "steps": 8},
    "farm": {"box": (0.38, 0.13, 0.9, 0.365), "steps": 8}, "weak": {"box": (0, 0, 1, 0.365), "steps": 1},
    "bath": {"box": (0.7, 0.08, 0.96, 0.365), "steps": 4}, "factory": {"box": (0, 0.2, 1, 0.33), "steps": places.more.BELT},
    "mill": {"box": (0, 0.08, 1, 0.42), "steps": places.more.WHEEL_STEPS},
    "front": {"box": (0.28, 0.19, 0.72, 0.36), "steps": 1},
}


def bloom(a, h0=None):
    """Bright lamps spill a little light over the picture, as in a camera. `h0`: height of the whole picture."""
    h, w = a.shape[:2]
    h0 = h0 or h
    hot = np.maximum(a - 1.6, 0)
    hot = hot / (1 + hot.max(2, keepdims=True) / 40)
    fy, fx = np.fft.fftfreq(h * 2)[:, None], np.fft.rfftfreq(w * 2)[None]
    f = np.fft.rfft2(hot, s=(h * 2, w * 2), axes=(0, 1))
    out = a.copy()
    for size, share in ((0.0025, 0.05), (0.012, 0.03), (0.05, 0.022), (0.16, 0.012)):
        g = np.exp(-2 * (np.pi * size * h0) ** 2 * (fx**2 + fy**2))
        out += share * np.fft.irfft2(f * g[..., None], s=(h * 2, w * 2), axes=(0, 1))[:h, :w]
    return np.maximum(out, 0)


def develop(a, to, scene, quality=80, alpha=None, crop=None, after=None):
    """From light to a picture, with Blender's AgX film look."""
    h, w = a.shape[:2]
    im = bpy.data.images.new("film", w, h, float_buffer=True, alpha=False)
    im.colorspace_settings.name = "Linear Rec.709"
    im.pixels.foreach_set(np.dstack([a, np.ones((h, w))])[::-1].astype(np.float32).ravel())
    tmp = str(to) + ".png"
    s = scene.render.image_settings
    s.file_format, s.color_mode, s.color_depth = "PNG", "RGB", "8"
    im.save_render(tmp, scene=scene)
    p = Image.open(tmp).convert("RGB")
    if alpha is not None:
        # The mask lies below the colours as a grey picture: pictures with real transparency lose the glow round the lamps.
        m = np.clip(alpha, 0, 1)
        m = np.where(m < 0.0031308, m * 12.92, 1.055 * m ** (1 / 2.4) - 0.055)
        mask = Image.fromarray((m * 255 + 0.5).astype("uint8")).convert("RGB")
    if after:
        p = after(p)
    if crop:
        p = p.crop(crop)
    if alpha is not None:
        mask = mask.crop(crop) if crop else mask
        both = Image.new("RGB", (p.width, p.height * 2))
        both.paste(p, (0, 0))
        both.paste(mask, (0, p.height))
        p = both
    p.save(to, quality=quality, method=6)
    os.remove(tmp)


def render(scene, to):
    s = scene.render.image_settings
    s.file_format, s.color_mode, s.color_depth = "OPEN_EXR", "RGBA", "16"
    scene.render.filepath = str(to) + ".exr"
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(to) + ".exr")
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    os.remove(str(to) + ".exr")
    return a.reshape(h, w, 4)[::-1].astype(np.float64)


def frame(scene, size, small=1.0, box=None):
    r = scene.render
    r.resolution_percentage = 100
    r.resolution_x, r.resolution_y = [round(v * small) for v in size]
    r.use_border = r.use_crop_to_border = bool(box)
    if box:
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = box[0], box[2], 1 - box[3], 1 - box[1]


def row_box():
    (a, b), (c, d) = board.spot(-3.02, 7.2, 0.3), board.spot(3.02, 4.45)
    return max(0, a), b, min(1, c), d


def middle_away(p):
    """The tall picture covers the middle of the wide one, so nothing sharp is needed there."""
    w, h = p.size
    half = h * SIZES["center"][0] / SIZES["center"][1] / 2 * 0.86
    soft = p.resize((w // 40, h // 40)).filter(ImageFilter.GaussianBlur(2)).resize((w, h), Image.BICUBIC)
    m = Image.new("L", (w, h), 0)
    m.paste(255, (int(w / 2 - half), 0, int(w / 2 + half), h))
    p.paste(soft, mask=m.filter(ImageFilter.GaussianBlur(h * 0.008)))
    return p


def shoot(place, state, part, out, order=0, step=0, small=1.0, samples=64, parts=()):
    scene = k.reset(samples)
    on = state == "on"
    places.PHASE[0], places.BLUR[0] = (step * math.pi / (6 if part == "blur" else 12), part == "blur")
    places.TURN[0] = step * 2 * math.pi / 12
    places.FLOW[0] = places.more.STEP[0] = step
    places.more.WEAK[0] = part == "weak"
    places.WHEEL_SHOW[0] = {"front": ("front",)}.get(part, ("legs", "plate"))
    if place == "piece":
        return piece(scene, part, out)
    if part in ("wheel", "cars"):
        return sprite(scene, on, part, out, samples)
    if place == "thing":
        return thing(scene, part, out)
    if place == "lab":
        labs.lab(on, parts)
    else:
        {**places.PLACES, **labs.LABS}[place](on)
    root = places.ROOT[0]
    if part == "patch":  # only the board of the science room, with some parts on it
        frame(scene, SIZES["center"], small, patch_box())
        a = render(scene, out)
        return develop(bloom(a[..., :3], SIZES["center"][1] * small), out, scene, 92)
    if root and part not in ("env", "front") and place not in labs.LABS:
        board.build(root, place, order)
    if part == "env":
        c = scene.camera
        c.data.type, c.data.panorama_type = "PANO", "EQUIRECTANGULAR"
        c.matrix_world = root.matrix_world @ Matrix.Translation((0, 3.5 * board.U, 3.5 * board.U))
        if place not in labs.LABS:
            board.build(root, place, order)
        c.data.dof.use_dof = False
        frame(scene, (128, 64))
        a = np.roll(render(scene, out)[..., :3], -32, axis=1)  # three.js counts the angle from another side
        Image.fromarray((np.sqrt(np.clip(a / ENV_TOP, 0, 1)) * 255 + 0.5).astype("uint8")).save(out, quality=92, method=6)
        return
    if part in SIZES:
        frame(scene, SIZES[part], small)
        a = render(scene, out)[..., :3]
        return develop(bloom(a), out, scene, 80, after=middle_away if part == "wide" and root else None)
    box = row_box() if part == "row" else MOVES[part]["box"]
    frame(scene, SIZES["center"], small, box)
    scene.render.film_transparent = part == "front"
    if part == "front" and on:  # the wheel is not in this picture, so its light has to be added
        x, y, z, r = places.WHEEL
        k.lamp("AREA", (x, y - 14, z), 1500, (1.0, 0.78, 0.55), 6, look=(x, y, z))
    a = render(scene, out)
    develop(bloom(a[..., :3], SIZES["center"][1] * small), out, scene, 80, a[..., 3] if part == "front" else None)


def patch_box():
    """The part of the tall picture where parts can stand on the practice board."""
    (a, b), (c, d) = board.spot(-3.08, 6.9), board.spot(3.08, 1.9)
    return max(0, a), b, min(1, c), d


def thing(scene, name, out):
    """Something the player moves over the board: alone, with its shadow, seen from where the board is seen."""
    root = places.start((0, 0, 1.5), -12)
    k.sky(color=(0.42, 0.42, 0.4))
    w, h = labs.THINGS[name]
    g = labs.lying(name)
    g.parent, g.location, g.scale = root, (0, 3.0 * board.U, 0), (board.U,) * 3
    floor = k.sheet(0.5, 0.5, k.plain(0xB08A5A, 0.8), (0, 3.0 * board.U, 0), up=root)
    floor.is_shadow_catcher = True
    up = 1.35 if name.startswith("probe") else 0
    (a, b), (c, d) = board.spot(-w / 2, 3.0 + up + h / 2), board.spot(w / 2, 3.0 + up - h / 2)
    frame(scene, tuple(v * 2 for v in SIZES["center"]) if name == "tape" else SIZES["center"], 1.4, (a, b, c, d))
    scene.render.film_transparent = True
    scene.camera.data.dof.use_dof = False
    a = render(scene, out)
    develop(a[..., :3], out, scene, 90, a[..., 3])


def piece(scene, name, out):
    """Something the game moves in a place without a board: alone, from the front."""
    half, up = labs.piece(name)
    c = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(c)
    scene.camera = c
    c.location, c.rotation_euler = (0, -4, up), (math.pi / 2, 0, 0)
    c.data.sensor_width = 24
    c.data.lens = 12 / (half / 4)
    c.data.clip_end = 500
    scene.render.film_transparent = True
    size = {"wheel": 620}.get(name, 320)
    frame(scene, (size, size))
    a = render(scene, out)
    develop(a[..., :3], out, scene, 90, a[..., 3])


def sprite(scene, on, part, out, samples):
    """The turning wheel, or one cabin of each colour, on nothing."""
    x, y, z, r = places.WHEEL
    far = math.hypot(y, z - 1.3)
    k.sky("solitude_night", 0.35, turn=2.2, tint=(0.62, 0.72, 1.35))
    c = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(c)
    scene.camera = c
    c.rotation_euler = (math.pi / 2, 0, 0)
    c.data.sensor_width = 24
    if part == "wheel":
        places.giant_wheel((0, far, 0), r, on, show=("wheel",))
        half, size = r * 1.1, (900, 900)
    else:
        half, size = 0.9 * 5, (900, 180)
        c.location.z = -0.7
        for i in range(5):
            places.gondola(((i - 2) * 1.8, far, 0), i)
    if on:
        k.lamp("AREA", (0, far - 14, 4), 900, (1.0, 0.75, 0.5), 5, look=(0, far, 0))
    k.lamp("AREA", (-10, far - 20, 10), 900, (0.4, 0.55, 1.0), 6, look=(0, far, 0))
    c.data.lens = 12 / (half / (far - 0.6))
    c.data.clip_end = 500
    scene.render.film_transparent = True
    frame(scene, size)
    a = render(scene, out)
    develop(bloom(a[..., :3], 1728) if part == "wheel" else a[..., :3], out, scene, 86, a[..., 3])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("place"), p.add_argument("state"), p.add_argument("part"), p.add_argument("out")
    p.add_argument("--order", type=int, default=0), p.add_argument("--step", type=int, default=0)
    p.add_argument("--small", type=float, default=1), p.add_argument("--samples", type=int, default=64)
    p.add_argument("--parts", default="", help="for the practice board: bulb:on@a,button:up@b")
    o = p.parse_args()
    t = time.time()
    parts = [((q.split(":")[0], q.split(":")[1].split("@")[0]), q.split("@")[1]) for q in o.parts.split(",") if q]
    shoot(o.place, o.state, o.part, o.out, o.order, o.step, o.small, o.samples, parts)
    print("SHOT", o.out, round(time.time() - t), "s")
