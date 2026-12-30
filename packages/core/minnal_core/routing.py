"""Suggested routes: docs/05 section 5.7. Up to the ceiling, right-angled along it, then down.

Each floor gets one rectilinear tree. The nearest item not yet joined is connected to the nearest
point of the tree: switchboards first, then the points they switch (so a light joins its own
switchboard's run, not a passing appliance run), then the rest. Because the join is always the nearest point, a new run can
touch the tree only where it joins, so no conduit is drawn twice and there are no loops."""
from .geometry import Graph


def _nearest(point, leg):
    """(right-angled distance, point) from a point to a horizontal or vertical leg."""
    (ax, ay), (bx, by) = leg
    x = min(max(point[0], min(ax, bx)), max(ax, bx))
    y = min(max(point[1], min(ay, by)), max(ay, by))
    return abs(x - point[0]) + abs(y - point[1]), (x, y)


def ceiling_tree(root, targets):
    """targets: [(x, y, rank)]; lower ranks join first. Returns the legs [((x, y), (x, y))]."""
    nodes, legs = {root}, []
    waiting = {}
    for x, y, rank in targets:
        if (x, y) != root:
            waiting[x, y] = min(rank, waiting.get((x, y), rank))
    best = {t: _nearest(t, (root, root)) for t in waiting}
    while waiting:
        t = min(waiting, key=lambda q: (waiting[q], best[q][0]))
        del waiting[t]
        _, join = best.pop(t)
        if join not in nodes:  # split the leg it lands on
            i = next(i for i, leg in enumerate(legs) if _nearest(join, leg)[0] == 0)
            a, b = legs[i]
            legs[i:i + 1] = [(a, join), (join, b)]
            nodes.add(join)
        choice = None
        for corner in dict.fromkeys([(t[0], join[1]), (join[0], t[1])]):
            new = [leg for leg in ((join, corner), (corner, t)) if leg[0] != leg[1]]
            closer = {}
            for q, old in best.items():
                for leg in new:
                    found = _nearest(q, leg)
                    if found[0] < closer.get(q, old)[0]:
                        closer[q] = found
            saving = sum(best[q][0] - found[0] for q, found in closer.items())
            if choice is None or saving > choice[0]:  # turn the corner that helps the remaining items most
                choice = saving, new, closer
        _, new, closer = choice
        legs += new
        nodes.update(p for leg in new for p in leg)
        best.update(closer)
    return legs


def suggest(floors, components, db):
    """floors: {id: {"ceilingZ": z}}, the level of the run. components: normalised, with x, y, z and, for
    pipes, a rank (lower joins first).
    Returns (Graph, {component ID: node ID}, node details)."""
    ids, info, segments = {}, [], {}

    def node(x, y, z, floor):
        if (x, y, z) not in ids:
            ids[x, y, z] = f"n{len(ids) + 1}"
            info.append({"id": ids[x, y, z], "x": x, "y": y, "z": z, "floor": floor, "components": []})
        return ids[x, y, z]

    def link(points):
        for a, b in zip(points, points[1:]):
            segments[f"s{len(segments) + 1}"] = (node(*a), node(*b))

    root = db["x"], db["y"]
    root_column = {(db["z"], db["floor"])}
    todo = []
    for fid, floor in floors.items():
        here = [c for c in components if c["floor"] == fid]
        if not here or here == [db]:
            continue
        top = floor["ceilingZ"]
        columns = {}
        for c in here:
            columns.setdefault((c["x"], c["y"]), set()).add((c["z"], fid))
        root_column |= {(top, fid)} | columns.pop(root, set())
        targets = [(c["x"], c["y"], c["rank"] if "rank" in c else 0 if c["type"] == "switchboard" else 1 if c["board"] else 2) for c in here]
        todo.append((fid, top, ceiling_tree(root, targets), columns))
    link([(*root, z, f) for z, f in sorted(root_column, key=lambda q: q[0])])  # board riser through all floors
    for fid, top, legs, columns in todo:
        for a, b in legs:
            link([(*a, top, fid), (*b, top, fid)])
        for (x, y), heights in columns.items():
            link([(x, y, z, fid) for z, _ in sorted(heights | {(top, fid)}, key=lambda q: -q[0])])
    at = {}
    for c in components:
        at[c["id"]] = node(c["x"], c["y"], c["z"], c["floor"])
    details = {n["id"]: n for n in info}
    for cid, nid in at.items():
        details[nid]["components"].append(cid)
    return Graph({n["id"]: (n["x"], n["y"], n["z"]) for n in info}, segments), at, details
