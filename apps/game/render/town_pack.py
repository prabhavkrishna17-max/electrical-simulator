"""Pack the pictures of town.py for the game: python town_pack.py RAW OUT

RAW holds light as square roots of numbers (see `save` in town.py). All house lights go into one picture, each cut to where its light is seen."""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent
DARK = 0.03  # of 1, in the file: less light than this is not worth a pixel
W = 3840 / 1728


def light(raw, g):
    a = Image.open(raw / f"light-{g}.webp").convert("RGB")
    l, t, r, b = json.loads((raw / f"light-{g}.json").read_text())
    m = np.asarray(a).max(2) > DARK * 255
    ys, xs = np.where(m.any(1))[0], np.where(m.any(0))[0]
    x0, x1, y0, y1 = xs[0], xs[-1] + 1, ys[0], ys[-1] + 1
    fx, fy = (r - l) / a.width, (b - t) / a.height
    # in photograph coordinates: left, bottom, right, top
    box = [((l + x0 * fx) * 2 - 1) * W, 1 - (t + y1 * fy) * 2, ((l + x1 * fx) * 2 - 1) * W, 1 - (t + y0 * fy) * 2]
    return a.crop((x0, y0, x1, y1)), [round(v, 5) for v in box]


def pack(raw, out):
    raw, out = Path(raw), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    names = sorted((p.stem[6:] for p in raw.glob("light-*.webp")), key=lambda g: (int(g.rstrip("w")), g))
    cut = {g: light(raw, g) for g in names}
    # rows of pictures of about the same height
    rows, x, wide = [[]], 0, max(2048, math.ceil(math.sqrt(sum(p.width * p.height for p, _ in cut.values()) * 1.15)))
    for g in sorted(names, key=lambda g: -cut[g][0].height):
        if x + cut[g][0].width + 8 > wide:
            rows.append([]), (x := 0)
        rows[-1].append((g, x))
        x += cut[g][0].width + 8
    high = sum(cut[r[0][0]][0].height + 8 for r in rows)
    sheet, y, cells = Image.new("RGB", (wide, high)), 0, {}
    for r in rows:
        for g, x in r:
            p = cut[g][0]
            sheet.paste(p, (x, y))
            cells[g] = [round(v, 6) for v in ((x + 1) / wide, 1 - (y + p.height - 1) / high, (x + p.width - 1) / wide, 1 - (y + 1) / high)]
        y += cut[r[0][0]][0].height + 8
    sheet.save(out / "town-lights.webp", quality=80, method=6)
    for a, b in (("base", "base"), ("wide", "wide"), ("dawn", "dawn"), ("dawnwide", "dawn-wide")):
        if (raw / f"{a}.webp").exists():
            Image.open(raw / f"{a}.webp").save(out / f"town-{b}.webp", quality=80, method=6)
    info = json.loads((raw / "info.json").read_text())
    info["lights"] = {g: {"box": cut[g][1], "cell": cells[g]} for g in names}
    (out / "town.json").write_text(json.dumps(info, separators=(",", ":")))
    print(sheet.size, sum(p.stat().st_size for p in out.glob("town*")) // 1024, "KB", len(names), "lights")


if __name__ == "__main__":
    pack(*sys.argv[1:3])
