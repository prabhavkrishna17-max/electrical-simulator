"""Drainage formulas and sizing: docs/07 section 7.5. Gravity only; nothing here is shared with pressure pipes."""
from decimal import Decimal

from .base import FAIL, NOT_EVALUATED, PASS, InputError, ceil, trace


def fall_mm(length_mm, one_in):
    """PLB-40: fall = length x slope, with the slope given as 1 in N. Rounded up to a whole millimetre."""
    if one_in <= 0:
        raise InputError("A drain slope must be 1 in a number above zero")
    return ceil(Decimal(length_mm) / one_in)


def invert_end(start_mm, fall):
    """PLB-41."""
    return start_mm - fall


def full_bore_velocity(bore_mm, one_in, n):
    """PLB-42 (Manning), full or half full: R = d / 4. In m/s."""
    if n <= 0 or one_in <= 0:
        raise InputError("Manning's n and the drain slope must be more than zero")
    radius = bore_mm / 1000 / 4
    return radius ** (Decimal(2) / 3) / one_in.sqrt() / n


def capacity_units(table, bore_mm):
    """IS 1742 Table 3: the row for the largest listed diameter not above the true bore. 0 if none fits."""
    rows = [(Decimal(d), Decimal(u)) for d, u in table.items() if Decimal(d) <= bore_mm]
    return max(rows)[1] if rows else Decimal(0)


def size_drains(pipes, sizes, data):
    """pipes: {ID: {"parent": the next pipe downstream, "kind": branch, stack or vent, "served": {fixture: (type, units)},
    "lengthMm", "level"}}, nearest the outlet first. sizes: {size: {"bore", "soil"}}. Adds sizeMm (None if no listed
    pipe is large enough), slope, fallMm, inverts below the floor, velocity, units, limit and checks."""
    for i in reversed(pipes):
        p = pipes[i]
        if p["kind"] == "vent":
            continue
        served = p["served"].values()
        soil = p["soil"] = any(kind == "wc" for kind, _ in served)
        p["units"] = sum((u for _, u in served), Decimal(0))
        bore = max(data["min_bore"][kind] for kind, _ in served)
        table = data["stack_units" if p["kind"] == "stack" else "branch_units"]
        least = max(p.get("least", 0), data["stack_min"]["soil" if soil else "waste"] if p["kind"] == "stack" else 0)
        fits = [s for s, k in sorted(sizes.items()) if s >= least and k["bore"] >= bore and (k["soil"] or not soil)
                and capacity_units(table, k["bore"]) >= p["units"]]
        p["sizeMm"] = fits[0] if fits and not p.get("blocked") else None
        p["limit"] = capacity_units(table, sizes[p["sizeMm"]]["bore"]) if fits and p["sizeMm"] else None
        if p["parent"]:
            down = pipes[p["parent"]]
            down["least"] = max(down.get("least", 0), p["sizeMm"] or 0)
            down["blocked"] = down.get("blocked") or p["sizeMm"] is None
        p["flat"] = p["kind"] == "branch" and p["level"]
        p["slope"] = data["slope"]["soil" if soil else "waste"] if p["flat"] else None
        p["fallMm"] = fall_mm(p["lengthMm"], p["slope"]) if p["flat"] else None
        crown = p.get("crown", 0)  # pipes join with their tops level (IS 1742, 4.9.1); 0 is the floor
        if p["flat"] and p["sizeMm"]:
            p["invertStartMm"] = crown - p["sizeMm"]
            p["invertEndMm"] = invert_end(p["invertStartMm"], p["fallMm"])
        if p["parent"] and p["kind"] == "branch":
            down["crown"] = min(down.get("crown", 0), crown - (p["fallMm"] or 0))
        p["velocity"] = full_bore_velocity(sizes[p["sizeMm"]]["bore"], p["slope"], data["n"]) if p["flat"] and p["sizeMm"] else None
    for p in pipes.values():  # the vent goes up without getting smaller (IS 5329, 6.6.2 and 6.7.2)
        if p["kind"] == "vent":
            p.update(units=Decimal(0), limit=None, flat=False, slope=None, fallMm=None, velocity=None, sizeMm=pipes[p["parent"]]["sizeMm"])
    for i, p in pipes.items():
        p["checks"] = _checks(p, pipes, sizes, data)


def _checks(p, pipes, sizes, data):
    """(name, status, value, limit) for one pipe."""
    size, out = p["sizeMm"], []
    if p["kind"] == "vent":
        return out
    if size is None:
        return [("drain-size", FAIL, p["units"], None)]
    out.append(("drain-size", PASS, p["units"], p["limit"]))
    if p["parent"]:
        down = pipes[p["parent"]]["sizeMm"]
        out.append(("drain-not-smaller", NOT_EVALUATED if down is None else PASS if down >= size else FAIL, size, down))
    if p["flat"]:
        steep, flat = data["steepest"], data["flattest"]
        out.append(("drain-slope", PASS if steep <= p["slope"] <= flat else FAIL, p["slope"], flat if p["slope"] > flat else steep))
        v, rule = p["velocity"], data["velocity"]
        if sizes[size]["bore"] < data["velocity_from"]:
            out.append(("drain-velocity", NOT_EVALUATED, v, None))
        else:
            limit = rule["maximum"] if v > rule["maximum"] else rule["absoluteMinimum"] if v < rule["absoluteMinimum"] else rule["minimum"]
            out.append(("drain-velocity", PASS if rule["minimum"] <= v <= rule["maximum"] else FAIL, v, limit))
        depth = -p["invertEndMm"]
        out.append(("drain-depth", PASS if depth <= data["depth"] else FAIL, depth, data["depth"]))
    return out


def drain_trace(i, p, spec, bore, data):
    kind = "stack" if p["kind"] == "stack" else "branch"
    out = [trace(f"units:{i}", p["units"], "fixture units", "DRAIN-UNITS", [(e, u) for e, (_, u) in p["served"].items()],
                 [("drain.fixture_units", "by fixture"), (f"drain.{kind}_max_units", p["limit"])])]
    if p["flat"]:
        slope = ("drain.slope_1_in", p["slope"])
        out += [trace(f"fall:{i}", p["fallMm"], "mm", "PLB-40", [("lengthMm", p["lengthMm"])], [slope]),
                trace(f"invert:{i}", p["invertEndMm"], "mm from floor", "PLB-41", [("invertStartMm", p["invertStartMm"]), ("fallMm", p["fallMm"])], [("drain.depth_mm", data["depth"])]),
                trace(f"velocity:{i}", p["velocity"], "m/s", "PLB-42", [(f"{spec} bore mm", bore)], [slope, ("drain.manning_n", data["n"])])]
    return out
