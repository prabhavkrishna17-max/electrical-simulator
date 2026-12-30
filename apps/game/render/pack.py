"""Turn the finished pictures into what the game loads: python pack.py RAWDIR ../src/photos"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

import board
import places
import shoot
from all import NEW, PLACES, STEPS

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
QUALITY = {"center": 78, "wide": 66, "row": 78}
info = {"moves": {}, "row": [round(v, 4) for v in shoot.row_box()], "fill": {}, "envTop": shoot.ENV_TOP}
light = lambda p: (np.asarray(p.convert("RGB"), float) / 255) ** 2.2


def no_name(p):
    """The free television carries a maker's name, invented or not. The plain end of its dark strip covers it."""
    p = p.convert("RGB")
    a = np.asarray(p).copy()
    a[285:309, 641:730] = a[285:309, 730:746].mean(1, keepdims=True)
    q = Image.fromarray(a)
    m = Image.new("L", p.size, 0)
    m.paste(255, (643, 287, 728, 307))
    p.paste(q, mask=m.filter(ImageFilter.GaussianBlur(1.2)))
    return p


def save(p, name, quality):
    p.save(out / f"{name}.webp", quality=quality, method=6)


for place in PLACES + NEW:
    seen = []
    for state in ("off", "on"):
        for part in ("center", "wide", "row", "env", "wheel", "cars", "front"):
            f = raw / f"{place}-{state}-{part}.webp"
            if not f.exists():
                continue
            p = Image.open(f)
            p.load()
            if part == "center":
                a = light(p)
                # bare wood: how much light the room adds
                (x0, y0), (x1, y1) = (board.spot(-0.5, 3.2), board.spot(0.5, 2.2)) if place in NEW else (board.spot(1.9, 3.6), board.spot(2.8, 2.6))
                h, w = a.shape[:2]
                seen.append(a[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)].mean((0, 1)))
            if (place, part) == ("tv", "center"):
                p = no_name(p)
            save(p, f"{place}-{state}-{part}", QUALITY.get(part, 84))
    if len(seen) == 2 and place != "home":
        info["fill"][place] = [round(float(max(0, v)), 3) for v in seen[1] / seen[0] - 1]
    for part, n in STEPS.get(place, {}).items():
        fs = [raw / f"{place}-{part}-{i:02d}.webp" for i in range(n)]
        if not all(f.exists() for f in fs):
            continue
        ps = [Image.open(f).convert("RGB") for f in fs]
        w, h = ps[0].size
        cols = max(1, round(math.sqrt(n * h / w)))
        rows = math.ceil(n / cols)
        sheet = Image.new("RGB", (cols * w, rows * h))
        for i, p in enumerate(ps):
            sheet.paste(p, (i % cols * w, i // cols * h))
        save(sheet, f"{place}-{part}", 68)
        info["moves"][part] = {"box": list(shoot.MOVES[part]["box"]), "n": n, "cols": cols, "rows": rows}
info["moves"]["front"] = {"box": list(shoot.MOVES["front"]["box"])}


def seen_at(x, y, z, eye, pitch):
    """Where a point of the world is in the tall picture, measured from the middle; 1 is half its height."""
    p = math.radians(pitch)
    d, u = y - eye[1], z - eye[2]
    far, up = d * math.cos(p) + u * math.sin(p), u * math.cos(p) - d * math.sin(p)
    return [round(x / far / board.HALF, 4), round(up / far / board.HALF, 4), round(1 / far / board.HALF, 5)]


info["bulbs"] = [seen_at(x, y, z - 0.03, (0, 0, 1.45), 1.5)[:2] for x, y, z in places.STRING]
info["wheel"] = {"hub": seen_at(*places.WHEEL[:3], (0, 0, 1.3), -7), "r": places.WHEEL[3], "spokes": places.SPOKES, "span": places.WHEEL[3] * 1.1}
info["cones"] = []
for x, y, z, turn in places.SPEAKERS:
    for q, up in ((0.205, 0.29), (0.118, 0.71)):
        a, b, k = seen_at(x + 0.2 * math.sin(turn), y - 0.2 * math.cos(turn), z + up, (0, 0, 1.2), 5)
        info["cones"].append([a, b, round(q * 0.95 * k, 4)])


def wheel_on(p, state):
    """The giant wheel is a picture of its own; put it into the scene for the small preview."""
    hx, hy, k = info["wheel"]["hub"]
    w, h = p.size
    put = lambda name, cx, cy, half, cut: paste(p, Image.open(out / f"wheel-{state}-{name}.webp").convert("RGB"), (w / 2 + cx * h / 2, h / 2 - cy * h / 2), half * h / 2, cut)
    put("wheel", hx, hy, info["wheel"]["span"] * k, (0, 1))
    for i in range(places.SPOKES):
        a = i / places.SPOKES * math.tau
        put("cars", hx + places.WHEEL[3] * k * math.cos(a), hy + (places.WHEEL[3] * math.sin(a) * 1.03 - 0.7) * k, 0.9 * k, (i % 5 / 5, (i % 5 + 1) / 5))
    return p


def paste(p, sprite, mid, half, cut):
    w, h = sprite.size
    box = (int(cut[0] * w), 0, int(cut[1] * w), h // 2)
    size = (max(1, round(half * 2)),) * 2
    colour, mask = sprite.crop(box).resize(size), sprite.crop((box[0], h // 2, box[2], h)).convert("L").resize(size)
    p.paste(colour, (round(mid[0] - half), round(mid[1] - half)), mask)


# Small previews of all places, five in a row, for the screen where the player chooses one.
ALL = [p for p in PLACES + NEW if p != "home"]
W, H = 320, 200
for state in ("off", "on"):
    sheet = Image.new("RGB", (W * 5, H * 4))
    for i, place in enumerate(ALL):
        f = out / f"{place}-{state}-center.webp"
        if not f.exists():
            continue
        p = Image.open(f).convert("RGB")
        if place == "wheel":
            p = wheel_on(p, state)
        w, h = p.size
        top = round(h * 0.055)
        sheet.paste(p.crop((round(w * 0.12), top, round(w * 0.88), top + round(w * 0.76 * H / W))).resize((W, H), Image.LANCZOS), (i % 5 * W, i // 5 * H))
    save(sheet, f"small-{state}", 72)
(out / "info.json").write_text(json.dumps(info, separators=(",", ":")) + "\n")
print(sum(f.stat().st_size for f in out.iterdir()) // 1024, "KB", len(list(out.iterdir())), "files")
