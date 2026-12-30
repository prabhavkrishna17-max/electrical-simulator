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
import all as all_
import labs
from all import NEW, PLACES, STEPS

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
QUALITY = {"center": 78, "wide": 66, "row": 78}
info = {"moves": {}, "row": [round(v, 4) for v in shoot.row_box()], "fill": {}, "envTop": shoot.ENV_TOP}
light = lambda p: (np.asarray(p.convert("RGB"), float) / 255) ** 2.2


def no_name(p, name=(641, 285, 730, 309), end=746, soft=1.2):
    """The free television carries a maker's name. The plain end of its dark strip covers it. `name`: where it stands; `end`: where the strip ends."""
    p = p.convert("RGB")
    a = np.asarray(p).copy()
    x0, y0, x1, y1 = name
    a[y0:y1, x0:x1] = a[y0:y1, x1:end].mean(1, keepdims=True)
    q = Image.fromarray(a)
    m = Image.new("L", p.size, 0)
    m.paste(255, (x0 + 2, y0 + 2, x1 - 2, y1 - 2) if soft > 1 else name)
    p.paste(q, mask=m.filter(ImageFilter.GaussianBlur(soft)))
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


# ---------- the experiments ----------
G = labs.G
B = G["patch"]
LAB_ORDER = ["glow", "through", "bell", "birds", "danger", "two", "fuse", "hungry", "break", "dynamo", "magnet", "hands", "winch"]  # as in src/labs.ts


def patch_place(slot):
    """The part of the tall picture round one place of the practice board: left, top, right, bottom, 0 to 1."""
    x, y = G["slots"][slot]
    (a, b), (c, d) = board.spot(x - B["w"] / 2, y + B["up"] + B["h"] / 2), board.spot(x + B["w"] / 2, y + B["up"] - B["h"] / 2)
    return a, b, c, d


def crop_box(p, box, whole=(0, 0, 1, 1)):
    w, h = p.size
    f = lambda v, i: (v - whole[i]) / (whole[i + 2] - whole[i])
    return p.crop((round(f(box[0], 0) * w), round(f(box[1], 1) * h), round(f(box[2], 0) * w), round(f(box[3], 1) * h)))


SMALL, COLS = (372, 306), 8
cells = {}
for i, parts in enumerate(all_.sheets()):
    f = raw / f"patch-{i:02d}.webp"
    if f.exists():
        p = Image.open(f).convert("RGB")
        for part in parts.split(","):
            cells[part] = crop_box(p, patch_place(part[-1]), shoot.patch_box()).resize(SMALL, Image.LANCZOS)
for name in all_.LABS:
    for state in ("off", "on"):
        for part in ("center", "wide", "env"):
            f = raw / f"{name}-{state}-{part}.webp"
            if f.exists():
                p = Image.open(f)
                p.load()
                if name == "meter" and part in ("center", "wide"):
                    p = no_name(p, *(((360, 1044, 408, 1054), 412) if part == "center" else ((742, 434, 759, 439), 762)), 0.4)
                if (name, state) == ("crank", "off"):  # only an oil lamp burns there; on a phone in daylight nothing would be seen
                    p = p.convert("RGB").point([min(255, round(v * 1.6)) if v < 100 else round(160 + (v - 100) * 95 / 155) for v in range(256)] * 3)
                save(p, f"{name}-{state}-{part}", QUALITY.get(part, 84))
if cells:
    names = sorted(cells)
    sheet = Image.new("RGB", (COLS * SMALL[0], -(-len(names) // COLS) * SMALL[1]))
    for i, n in enumerate(names):
        sheet.paste(cells[n], (i % COLS * SMALL[0], i // COLS * SMALL[1]))
    save(sheet, "patches", 74)
    info["patches"] = {"cols": COLS, "rows": -(-len(names) // COLS), "names": names, "boxes": {q: [round(v, 5) for v in patch_place(q)] for q in G["slots"]}}


def half_size(name):
    """Half the width and height of a loose thing, in the measure of the tall picture, and where its middle is in it."""
    w, h = labs.THINGS[name]
    up = 1.35 if name.startswith("probe") else 0
    (a, b), (c, d) = board.spot(-w / 2, 3.0 + up + h / 2), board.spot(w / 2, 3.0 + up - h / 2)
    tall = shoot.SIZES["center"][0] / shoot.SIZES["center"][1]
    z = {"pulley": 1.06, "probe": 0.55, "probelit": 0.55}.get(name, 0.12)
    x, y = board.spot(0, 3.0, z)
    return {"half": [round((c - a) * tall, 4), round(d - b, 4)], "hub": [round((x - (a + c) / 2) * 2 * tall, 4), round(((b + d) / 2 - y) * 2, 4)]}


def no_edge(p, k=0.05):
    """Colours above, mask below: both fade out at the border, so that a long shadow does not end in a straight line."""
    w, h = p.size
    x, y = np.minimum(np.arange(w), np.arange(w)[::-1]) / w, np.minimum(np.arange(h // 2), np.arange(h // 2)[::-1]) / (h // 2)
    m = np.clip(np.minimum.outer(y, x) / k, 0, 1)[..., None]
    a = np.asarray(p, float)
    return Image.fromarray((np.vstack([a[: h // 2] * m, a[h // 2:] * m])).astype("uint8"))


info["things"] = {}
for name in all_.THINGS + all_.PIECES:
    f = raw / f"{name}.webp"
    if f.exists():
        p = Image.open(f).convert("RGB")
        if name in ("bucket", "pulley", "tape", "probe", "probelit"):
            p = no_edge(p, 0.16 if name == "bucket" else 0.05)
        save(p, f"it-{name}", 82)
        if name in all_.THINGS:
            info["things"][name] = half_size(name)
        else:
            kind, _, pose = name.partition("-")
            info["things"][name] = {"metres": labs.HALF_SIZE(name)}

views = {name: (labs.VIEW[name][0], labs.VIEW[name][1]) for name in labs.VIEW}
at = lambda view, p: seen_at(*p, *views[view])
b, m, c, y = (labs.SPOTS[q] for q in ("birds", "meter", "crank", "yard"))
bx, by, bw, bh = y["bin"]
info["birds"] = {"wires": [[at("birds", p) for p in w] for w in b["wires"]], "pole": [at("birds", p) for p in b["pole"]], "metre": at("birds", b["scale"])[2]}
info["meter"] = {"machines": {n: at("meter", p)[:2] for n, p in m["machines"].items()}, "dial": at("meter", m["dial"]), "spout": at("meter", m["spout"])[:2]}
info["crank"] = {"lamps": [at("crank", p)[:2] for p in c["lamps"]], "hub": at("crank", c["hub"]), "way": c["way"]}
info["yard"] = {"floor": at("yard", y["floor"]), "bin": [at("yard", (bx + sx * bw / 2, by - 0.21, labs.FLOOR + sz * bh))[:2] for sx, sz in ((-1, 1), (1, 0))]}
info["danger"] = labs.BOXES["danger"]


def compose(parts, base="lab-off-center"):
    p = Image.open(out / f"{base}.webp").convert("RGB")
    for part in parts:
        a, b_, c_, d = patch_place(part[-1])
        w, h = p.size
        q = cells[part].resize((round((c_ - a) * w), round((d - b_) * h)), Image.LANCZOS)
        soft = Image.new("L", q.size, 0)
        soft.paste(255, (8, 8, q.size[0] - 8, q.size[1] - 8))
        p.paste(q, (round(a * w), round(b_ * h)), soft.filter(ImageFilter.GaussianBlur(3)))
    return p


def stick(p, name, x, y_, half, size=None):
    """Put a loose thing into a picture; x and y_ from the middle, 1 is half the height."""
    q = Image.open(out / f"it-{name}.webp").convert("RGB")
    w, h = p.size
    qw, qh = q.size
    s = (max(1, round(half[0] * h)), max(1, round(half[1] * h)))
    where = (round(w / 2 + x * h / 2 - s[0] / 2), round(h / 2 - y_ * h / 2 - s[1] / 2))
    c_, k_ = q.crop((0, 0, qw, qh // 2)).resize(s, Image.LANCZOS), q.crop((0, qh // 2, qw, qh)).convert("L").resize(s, Image.LANCZOS)
    a = np.asarray(c_, float) + np.asarray(p.crop((*where, where[0] + s[0], where[1] + s[1])), float) * (1 - np.asarray(k_, float)[..., None] / 255)
    p.paste(Image.fromarray(a.clip(0, 255).astype("uint8")), where)
    return p


def preview(lab, on):
    """The little picture of an experiment: which picture, what stands in it, and the part of it that is shown (middle x and y, width)."""
    s = "on" if on else "off"
    load = lambda n: Image.open(out / f"{n}-center.webp").convert("RGB")
    spot = lambda x, y_: board.spot(x, y_)
    k_ = info["things"]
    if lab == "glow":
        return compose([f"bulb:{s}@m"]), (*spot(0, 5.7), 0.5)
    if lab == "through":
        return load(f"through-{s}"), (0.5, 0.52, 0.9)
    if lab == "bell":
        return compose(["bell:still@a", "button:down@b" if on else "button:up@b"]), (*spot(-0.7, 5.6), 0.66)
    if lab == "two":
        return compose([f"bulb:{s}@a", f"bulb:{s}@b"]), (*spot(0, 5.6), 0.86)
    if lab == "fuse":
        return compose([f"fuse:{'ok' if on else 'blown'}@a"]), (*spot(-1.5, 5.6), 0.42)
    if lab == "hands":
        v = "down" if on else "up"
        return compose([f"button:{v}@c", f"button:{v}@d"]), (*spot(0, 3.2), 0.86)
    if lab == "winch":
        p = compose(["motor:still@m"])
        x, y_ = spot(0, 5.74)
        t = k_["pulley"]
        return stick(p, "pulley", (x - 0.5) * 2 * p.size[0] / p.size[1] - t["hub"][0], (0.5 - y_) * 2 - t["hub"][1], t["half"]), (*spot(0, 5.6), 0.5)
    if lab == "break":
        return load(f"broken-{s}"), (0.5, 0.47, 0.86)
    if lab == "birds":
        p, (x0, y0, _), k1 = load(f"birds-{s}"), info["birds"]["wires"][1][0], info["birds"]["metre"]
        x1, y1, _ = info["birds"]["wires"][1][1]
        for name, u in (("crow-sit", 0.5),):
            h_ = k_[name]["metres"]
            stick(p, name, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + h_[1] * k1 * 1.5, [h_[0] * k1 * 1.5] * 2)
        return p, (0.5, 0.3, 0.76)
    if lab == "danger":
        return load(f"danger-{s}"), (0.5, 0.26, 0.86)
    if lab == "hungry":
        return load(f"meter-{s}"), (0.5, 0.33, 0.86)
    if lab == "dynamo":
        p, (hx, hy, hk) = load(f"crank-{s}"), info["crank"]["hub"]
        return stick(p, "wheel", hx, hy, [k_["wheel"]["metres"][0] * hk] * 2), (0.5, 0.66, 0.82)
    p, (fx, fy, fk) = load("yard-off"), info["yard"]["floor"]
    for name, x, up in (("nut", -0.3, 0), ("gear", -0.02, 0)):
        h_ = k_[name]["metres"]
        stick(p, name, x, fy + h_[1] * fk + up, [h_[0] * fk] * 2)
    h_ = k_["magnet"]["metres"]
    return stick(p, "magnet", -0.13, fy + 0.4, [h_[0] * fk] * 2), (0.5, 0.6, 0.86)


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
if (out / "yard-off-center.webp").exists():
    for state in ("off", "on"):
        sheet = Image.new("RGB", (W * 5, H * 3))
        for i, lab in enumerate(LAB_ORDER):
            p, (cx, cy, wide) = preview(lab, state == "on")
            w, h = p.size
            ww, hh = wide * w, wide * w * H / W
            sheet.paste(p.crop((round(cx * w - ww / 2), round(cy * h - hh / 2), round(cx * w + ww / 2), round(cy * h + hh / 2))).resize((W, H), Image.LANCZOS), (i % 5 * W, i // 5 * H))
        save(sheet, f"small-labs-{state}", 72)
(out / "info.json").write_text(json.dumps(info, separators=(",", ":")) + "\n")
print(sum(f.stat().st_size for f in out.iterdir()) // 1024, "KB", len(list(out.iterdir())), "files")
