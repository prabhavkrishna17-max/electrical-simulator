"""Find things that stand inside each other: python overlap.py [place...]

Every scanned object is compared with everything else in its place. Prints how deep it goes in, in centimetres.
"""
import sys

import bpy
from mathutils.bvhtree import BVHTree

import kit as k
import places

LIMIT = 0.012  # deeper than this is a mistake, not a foot pressed on the floor


def solid(o, deps):
    m = o.evaluated_get(deps)
    me = m.to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]
    fs = [tuple(p.vertices) for p in me.polygons]
    m.to_mesh_clear()
    return vs, (BVHTree.FromPolygons(vs, fs) if fs else None)


def deep(vs, tree):
    """How far the deepest corner lies under the surface."""
    far = 0.0
    for v in vs[:: max(1, len(vs) // 3000)]:
        p, n, _, d = tree.find_nearest(v, 0.6)
        if p is not None and (v - p).dot(n) < 0 and d > far:
            # really inside: a line straight up must cross the surface an odd number of times
            hits, at = 0, v
            while hits < 40:
                q, _, _, _ = tree.ray_cast(at, (0.013, 0.021, 1.0))
                if q is None:
                    break
                hits, at = hits + 1, q + (q - v).normalized() * 1e-4
            if hits % 2:
                far = d
    return far


def check(place):
    k.reset(1)
    made, real = [], k.model

    def model(name, *a, **b):
        before = set(bpy.context.scene.objects)
        out = real(name, *a, **b)
        made.append((name, [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH" and not o.hide_render]))
        return out

    k.model = model
    try:
        places.PLACES[place](True)
    finally:
        k.model = real
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    owner = {o: i for i, (_, xs) in enumerate(made) for o in xs}
    every = {o: solid(o, deps) for o in bpy.context.scene.objects if o.type == "MESH" and not o.hide_render}
    bad = []
    for i, (name, xs) in enumerate(made):
        for a in xs:
            va, ta = every[a]
            if not ta:
                continue
            for b, (vb, tb) in every.items():
                if owner.get(b) == i or not tb or (b in owner and owner[b] < i) or not ta.overlap(tb):
                    continue
                d = max(deep(va, tb), deep(vb, ta))
                if d > LIMIT:
                    c = [round(sum(v[j] for v in vb) / len(vb), 2) for j in range(3)]
                    bad.append((round(d * 100, 1), name, a.name, made[owner[b]][0] if b in owner else b.name, c))
    for x in sorted(bad, reverse=True)[:25]:
        print("INSIDE", place, *x)
    print("LOOKED", place, len(made), "objects,", len(bad), "too deep")


if __name__ == "__main__":
    for p in sys.argv[1:] or places.PLACES:
        check(p)
