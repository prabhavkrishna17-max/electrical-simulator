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


LABS = ["lab", "through", "broken", "birds", "meter", "crank", "yard", "danger"]  # the experiments
ONCE = ["lab", "yard"]  # these look the same all the time
THINGS = ["spoon", "key", "bangle", "glass", "pin", "comb", "stick", "eraser", "probe", "probelit", "tape", "pulley", "bucket"]
PIECES = ["crow-sit", "crow-peck", "crow-up", "crow-down", "bat-hang", "bat-up", "bat-down", "stork-sit", "stork-up", "stork-down", "wheel", "magnet", "gear", "nut", "can", "spanner", "copper", "tap", "bottle"]
STATES = ["bulb:off", "bulb:on", "bulb:out", "button:up", "button:down", "switch:open", "switch:closed", "bell:still", "motor:still", "fuse:ok", "fuse:blown", "led:off", "led:on"]
MIDDLE = ["bulb:off", "bulb:on", "bulb:out", "motor:still"]  # these can also stand alone in the middle


def sheets():
    """Pictures of the practice board that show every part once in every place."""
    n = len(STATES)
    for i in range(n):
        yield ",".join(f"{STATES[(i + j * 3) % n]}@{'abcd'[j]}" for j in range(4))
    for p in MIDDLE:
        yield f"{p}@m"


def jobs(place):
    if place == "patch":
        for i, parts in enumerate(sheets()):
            yield "lab", "off", "patch", parts, i, 40
        return
    if place in ("thing", "piece"):
        for name in THINGS if place == "thing" else PIECES:
            yield place, "off", name, 0, 0, 48
        return
    if place in LABS:
        for state in ("off", "on") if place not in ONCE else ("off",):
            yield place, state, "center", 0, 0, 26
            yield place, state, "wide", 0, 0, 18
        if place == "lab":
            yield place, "off", "env", 0, 0, 64
        return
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
    parts = order if part == "patch" else ""
    order = 0 if parts else order
    name = out / (f"patch-{step:02d}.webp" if parts else f"{part}.webp" if place in ("thing", "piece") else f"{place}-{part}-{step:02d}.webp" if part in STEPS.get(place, {}) else f"{place}-{state}-{part}.webp")
    if name.exists():
        return
    tmp = name.with_name("half-" + name.name)
    r = subprocess.run([sys.executable, here / "shoot.py", place, state, part, tmp, "--order", str(order), "--step", str(step), "--samples", str(samples), "--parts", parts], capture_output=True, text=True)
    if tmp.exists():
        os.replace(tmp, name)
    print((r.stdout.strip().split("\n")[-1] if r.returncode == 0 else f"FAILED {name.name} {r.stderr[-300:]}"), flush=True)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    todo = [j for p in (sys.argv[2:] or PLACES + NEW + LABS + ["patch", "thing", "piece"]) for j in jobs(p)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda j: take(j, out), todo))
