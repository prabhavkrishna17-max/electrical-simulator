"""Download free CC0 models, surfaces and skies from Poly Haven into a cache folder.

    python fetch.py CACHE            everything the scenes use (assets.json)
    python fetch.py CACHE model NAME 1k
"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
AGENT = {"User-Agent": "scene-builder/1.0"}


def get(url: str) -> bytes:
    for go in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as r:
                return r.read()
        except Exception:
            if go == 3:
                raise
    raise RuntimeError(url)


def save(url: str, to: Path) -> None:
    if to.exists() and to.stat().st_size:
        return
    to.parent.mkdir(parents=True, exist_ok=True)
    part = to.with_suffix(to.suffix + ".part")
    part.write_bytes(get(url))
    os.replace(part, to)


def files(name: str, cache: Path) -> dict:
    to = cache / "lists" / f"{name}.json"
    save(f"https://api.polyhaven.com/files/{name}", to)
    return json.loads(to.read_text())


def model(name: str, res: str, cache: Path) -> None:
    f = files(name, cache)["gltf"][res]["gltf"]
    home = (cache / "models" / name).resolve()
    save(f["url"], home / f"{name}.gltf")
    for path, x in f["include"].items():
        to = (home / path).resolve()
        if home not in to.parents:
            raise ValueError(path)
        save(x["url"], to)


def surface(name: str, res: str, cache: Path) -> None:
    f = files(name, cache)
    for ours, theirs in {"color": ("Diffuse", "diff", "Color"), "rough": ("Rough",), "normal": ("nor_gl",), "bump": ("Displacement",)}.items():
        key = next((k for k in theirs if k in f), None)
        if key:
            save(f[key][res]["jpg"]["url"], cache / "surfaces" / name / f"{ours}.jpg")


def sky(name: str, res: str, cache: Path) -> None:
    save(files(name, cache)["hdri"][res]["hdr"]["url"], cache / "skies" / f"{name}.hdr")


KINDS = {"model": model, "surface": surface, "sky": sky}

if __name__ == "__main__":
    cache = Path(sys.argv[1])
    jobs = [tuple(sys.argv[2:5])] if len(sys.argv) > 2 else [(k, n, r) for k, xs in json.loads((HERE / "assets.json").read_text()).items() for n, r in xs.items()]

    def run(job):
        try:
            KINDS[job[0]](job[1], job[2], cache)
        except Exception as e:
            return f"{job}: {e}"

    with ThreadPoolExecutor(8) as pool:
        bad = [x for x in pool.map(run, jobs) if x]
    print("\n".join(bad) or f"{len(jobs)} ready")
    sys.exit(bool(bad))
