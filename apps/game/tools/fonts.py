"""Cut the two free Baloo fonts down to the letters this game uses: python tools/fonts.py FOLDER

FOLDER holds the unpacked npm packages @fontsource-variable/baloo-2 and @fontsource-variable/baloo-thambi-2.
Needs `fonttools` and `brotli`. Run it again whenever words.ts gets a new letter; a test reports missing ones.
"""
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

here = Path(__file__).resolve().parent.parent
text = {c for f in ("src/words.ts", "src/screens.ts") for c in (here / f).read_text(encoding="utf8")} | {chr(c) for c in range(32, 127)} | set("\u200c\u200d\u25cc")
GROUPS = {"latin": ("baloo-2-latin-", lambda c: ord(c) < 0x900 or 0x200E <= ord(c) < 0x2300), "devanagari": ("baloo-2-devanagari-", lambda c: 0x900 <= ord(c) < 0x980 or c in "\u200c\u200d\u25cc"), "tamil": ("baloo-thambi-2-tamil-", lambda c: 0xB80 <= ord(c) < 0xC00 or c in "\u200c\u200d\u25cc")}
out = here / "src/fonts"
used = {}
for name, (start, mine) in GROUPS.items():
    src = next(f for f in Path(sys.argv[1]).rglob(f"{start}wght-normal.woff2"))
    font = TTFont(src)
    o = subset.Options()
    o.flavor, o.layout_features, o.hinting = "woff2", ["*"], False
    s = subset.Subsetter(o)
    have = font.getBestCmap()
    used[name] = sorted(c for c in text if mine(c) and ord(c) in have)
    s.populate(text="".join(used[name]))
    s.subset(font)
    font = instancer.instantiateVariableFont(font, {"wght": (600, 800)})
    subset.save_font(font, out / f"{name}.woff2", o)
    print(name, len(used[name]), "letters", (out / f"{name}.woff2").stat().st_size, "bytes")
(out / "letters.txt").write_text("".join(c for g in used.values() for c in g if c > " "), encoding="utf8")
