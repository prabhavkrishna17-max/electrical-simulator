"""Take every picture of the game: python all.py OUTDIR [place...]. Takes a couple of hours on four processors. Finished pictures are skipped."""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).parent
PLACES = ["bulb", "fan", "tv", "street", "wash", "lights", "sound", "pump", "cooler", "wheel", "home"]
NEW = ["temple", "farm", "stairs", "tea", "lorry", "bath", "clinic", "factory", "mill", "stadium"]  # levels 11 to 20 have one order of terminals
STEPS = {"fan": {"fan": 8, "blur": 4}, "tv": {"tv": 8}, "wash": {"wash": 12}, "pump": {"pump": 8}, "cooler": {"cooler": 8}, "farm": {"farm": 8, "weak": 1}, "bath": {"bath": 4}, "factory": {"factory": 10}, "mill": {"mill": 8}}


def jobs(place):
    for state in ("off", "on"):
        yield place, state, "center", 0, 0, 26
        yield place, state, "wide", 0, 0, 18
        if place != "home":
            yield place, state, "env", 0, 0, 64
            if place not in NEW:
                yield place, state, "row", 1, 0, 30
        if place == "wheel":
            for part in ("wheel", "cars", "front"):
                yield place, state, part, 0, 0, 48
    for part, n in STEPS.get(place, {}).items():
        for i in range(n):
            yield place, "on", part, 0, i, 30


def take(job, out):
    place, state, part, order, step, samples = job
    name = out / (f"{place}-{part}-{step:02d}.webp" if part in STEPS.get(place, {}) else f"{place}-{state}-{part}.webp")
    if name.exists():
        return
    tmp = name.with_name("half-" + name.name)
    r = subprocess.run([sys.executable, here / "shoot.py", place, state, part, tmp, "--order", str(order), "--step", str(step), "--samples", str(samples)], capture_output=True, text=True)
    if tmp.exists():
        os.replace(tmp, name)
    print((r.stdout.strip().split("\n")[-1] if r.returncode == 0 else f"FAILED {name.name} {r.stderr[-300:]}"), flush=True)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    todo = [j for p in (sys.argv[2:] or PLACES + NEW) for j in jobs(p)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda j: take(j, out), todo))
