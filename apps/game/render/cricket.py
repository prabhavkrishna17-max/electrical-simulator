"""The match on the television: a photographed ground (Poly Haven, CC0) with our own small players on it."""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

cache = Path(sys.argv[1])
im = bpy.data.images.load(str((cache / "skies" / "stadium_01.hdr").resolve()))
w, h = im.size
a = np.empty(w * h * 4, np.float32)
im.pixels.foreach_get(a)
a = a.reshape(h, w, 4)[::-1, :, :3]
x, y, cw, ch = int(w * 0.075), int(h * 0.36), 1040, 800
a = a[y:y + ch, x:x + cw]
a = a / np.percentile(a, 72) * 0.42
grey = a.mean(2, keepdims=True)
a = grey + (a - grey) * 0.8
a = np.clip(a / (1 + a * 0.45), 0, 1) ** (1 / 2.2)
p = Image.fromarray((a * 255).astype("uint8")).resize((1040, 800))

def man(d, x, y, s, shirt, bat=None, arm=0):
    """Small figure standing at (x, y); s is his height in pixels; `bat` is the angle of his bat."""
    trousers, skin = shirt, (96, 62, 42, 255)
    d.ellipse([x - s * 0.24, y - s * 0.03, x + s * 0.34, y + s * 0.05], fill=(20, 50, 10, 90))
    for k_ in (-1, 1):
        d.line([(x + k_ * s * 0.03, y - s * 0.48), (x + k_ * s * 0.1, y)], fill=trousers, width=max(2, int(s * 0.1)))
    d.rounded_rectangle([x - s * 0.13, y - s * 0.83, x + s * 0.13, y - s * 0.44], s * 0.05, fill=shirt)
    d.line([(x + s * 0.1, y - s * 0.78), (x + s * (0.26 if not arm else 0.2), y - s * (0.55 if not arm else 1.12))], fill=skin, width=max(2, int(s * 0.065)))
    d.line([(x - s * 0.1, y - s * 0.78), (x - s * 0.22, y - s * 0.52)], fill=skin, width=max(2, int(s * 0.065)))
    d.ellipse([x - s * 0.075, y - s * 1.0, x + s * 0.075, y - s * 0.83], fill=skin)
    d.pieslice([x - s * 0.09, y - s * 1.03, x + s * 0.09, y - s * 0.84], 180, 360, fill=(28, 44, 120, 255))
    if bat is not None:
        a, b = x + s * 0.24, y - s * 0.56
        d.line([(a, b), (a + s * 0.52 * math.sin(bat), b + s * 0.52 * math.cos(bat))], fill=(214, 178, 118, 255), width=max(2, int(s * 0.085)))


blue, white = (32, 88, 196, 255), (236, 238, 240, 255)
# eight moments: the ball comes, he hits it, it flies away
BALL = [(486, 316, 5), (512, 380, 6), (560, 500, 9), (612, 668, 13), (690, 520, 10), (770, 380, 7), (836, 270, 5), (880, 190, 4)]
BAT = [0.5, 0.5, 0.1, 0.9, 1.9, 2.4, 1.6, 0.8]
clean = p
for shot, (bx, by, br) in enumerate(BALL):
    p = clean.copy()
    d = ImageDraw.Draw(p, "RGBA")
    d.polygon([(476, 372), (548, 372), (650, 800), (370, 800)], fill=(196, 168, 120, 235))  # the pitch, coming towards us
    for k_, yy, s in ((0, 392, 0.42), (1, 742, 1.5)):  # creases and stumps
        d.line([(512 - 95 * s, yy + 12 * s), (512 + 95 * s, yy + 12 * s)], fill=(250, 250, 250, 220), width=max(1, int(3 * s)))
        for j in (-1, 0, 1):
            d.line([(512 + j * 7 * s, yy + 6 * s), (512 + j * 7 * s, yy - 52 * s)], fill=(240, 214, 150, 255), width=max(1, int(4 * s)))
    man(d, 556, 396, 74, white)
    man(d, 472 + shot * 2, 392 + shot * 2, 72, blue, arm=int(shot < 2))
    for i, (x, y, s) in enumerate(((150, 372, 58), (300, 356, 48), (760, 368, 56), (905, 392, 70), (660, 350, 45), (210, 470, 100), (890, 540, 130))):
        man(d, x + (shot * 5 if i in (2, 3) and shot > 3 else 0), y, s, white)
    man(d, 560, 742, 185, blue, bat=BAT[shot])
    d.ellipse([bx - br, by - br, bx + br, by + br], fill=(250, 246, 240, 255))
    p.filter(ImageFilter.GaussianBlur(1.6)).save(cache / f"cricket-{shot}.png")
print("8 pictures")
