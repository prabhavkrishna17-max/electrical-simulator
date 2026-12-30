"""Reads and checks the design document. Broken structure raises InputError; anything a user could
cause while editing (a light with no switch, an item outside its room) becomes a warning later."""
from .base import InputError, dec, non_negative, whole_mm

TYPES = ("db", "switchboard", "light", "fan", "exhaust", "tv", "socket6", "socket16", "ac", "geyser", "fridge",
         "washing_machine", "microwave", "oven", "induction", "pump")
BOARD_TYPES = ("light", "fan", "exhaust", "tv", "socket6")
ROOM_USES = ("bedroom", "hall", "kitchen", "bath", "passage", "other")


def _object(x, what):
    if not isinstance(x, dict):
        raise InputError(f"{what} must be an object")
    return x


def _list(x, what):
    if not isinstance(x, list):
        raise InputError(f"{what} must be a list")
    return x


def _need(obj, key, what):
    if obj.get(key) is None:
        raise InputError(f"{what} needs '{key}'", [obj["id"]] if isinstance(obj.get("id"), str) else [])
    return obj[key]


def _id(obj, what, seen):
    i = _need(obj, "id", what)
    if not isinstance(i, str) or not i:
        raise InputError(f"{what} needs an 'id' that is text")
    if i in seen:
        raise InputError(f"Two items share the id '{i}'", [i])
    seen.add(i)
    return i


def read_floors(design, params, seen, notes):
    """({floor ID: floor}, {room ID: room}). Adds IDs to seen and overlaps to notes."""
    floors, rooms, base = {}, {}, 0
    for f in _list(_need(design, "floors", "The design"), "floors"):
        fid = _id(_object(f, "A floor"), "A floor", seen)
        height = whole_mm(_need(f, "ceilingMm", f"Floor '{fid}'"), f"ceilingMm of '{fid}'")
        slab = whole_mm(f["slabMm"] if f.get("slabMm") is not None else params.value("floor.slab_mm"), f"slabMm of '{fid}'")
        if height <= 0 or slab < 0:
            raise InputError(f"Floor '{fid}' needs a ceiling height above zero", [fid])
        floors[fid] = {"id": fid, "name": f.get("name") or fid, "baseZ": base, "ceilingZ": base + height, "ceilingMm": height, "slabMm": slab}
        base += height + slab
        for r in _list(f.get("rooms", []), f"rooms of '{fid}'"):
            rid = _id(_object(r, "A room"), "A room", seen)
            box = {k: whole_mm(_need(r, k, f"Room '{rid}'"), f"{k} of room '{rid}'") for k in "xywd"}
            if box["w"] <= 0 or box["d"] <= 0:
                raise InputError(f"Room '{rid}' must have a width and depth above zero", [rid])
            if r.get("use") not in ROOM_USES:
                raise InputError(f"Room '{rid}' has an unknown use {r.get('use')!r}. Use one of: {', '.join(ROOM_USES)}", [rid])
            for other in rooms.values():
                if other["floor"] == fid and min(box["x"] + box["w"], other["x"] + other["w"]) > max(box["x"], other["x"]) \
                        and min(box["y"] + box["d"], other["y"] + other["d"]) > max(box["y"], other["y"]):
                    notes.append(("rooms_overlap", {"a": r.get("name") or rid, "b": other["name"]}, [rid, other["id"]]))
            rooms[rid] = {"id": rid, "name": r.get("name") or rid, "use": r["use"], "floor": fid, **box}
    if not floors:
        raise InputError("The design needs at least one floor")
    return floors, rooms


def read_design(design, params):
    """Returns {"voltage", "supply", "floors", "rooms", "components", "db", "twoWay", "notes"}.
    notes are (key, params, element IDs) for the validation step."""
    _object(design, "design")
    if design.get("schemaVersion") != 1:
        raise InputError(f"schemaVersion must be 1, not {design.get('schemaVersion')!r}")
    supply = _object(_need(design, "supply", "The design"), "supply")
    volts = non_negative(_need(supply, "voltage", "supply"), "supply.voltage")
    if not volts:
        raise InputError("supply.voltage must be more than zero")
    if supply.get("phases", 1) != 1:
        raise InputError("Only single-phase homes can be calculated so far (supply.phases must be 1)")
    seen, notes = set(), []
    floors, rooms = read_floors(design, params, seen, notes)
    components = {}
    for c in _list(design.get("components", []), "components"):
        c = _component(_object(c, "A component"), seen, floors, rooms, params, notes)
        components[c["id"]] = c
    for c in components.values():
        board = c["board"]
        if c["type"] not in BOARD_TYPES or board is None:
            c["board"] = None
        elif not isinstance(board, str) or components.get(board, {}).get("type") != "switchboard":
            c["board"] = None
            notes.append(("board_missing", {"point": c["id"], "board": str(board)}, [c["id"]]))
        elif c["board"] and components[board]["floor"] != c["floor"]:
            notes.append(("board_other_floor", {"point": c["id"], "board": board}, [c["id"], board]))
    dbs = [c for c in components.values() if c["type"] == "db"]
    if len(dbs) > 1:
        raise InputError("The design may have only one distribution board (type 'db')", [c["id"] for c in dbs])
    return {"voltage": volts, "supply": supply, "floors": floors, "rooms": rooms, "components": components,
            "db": dbs[0] if dbs else None, "twoWay": _two_way(design, components), "notes": notes}


def place(c, types, seen, floors, rooms, notes):
    """The part every placed item shares: {"id", "type", "floor", "room", "x", "y"}."""
    cid = _id(c, "A component", seen)
    kind = _need(c, "type", f"Component '{cid}'")
    if kind not in types:
        raise InputError(f"Component '{cid}' has an unknown type {kind!r}. Use one of: {', '.join(types)}", [cid])
    fid = _need(c, "floor", f"Component '{cid}'")
    if not isinstance(fid, str) or fid not in floors:
        raise InputError(f"Component '{cid}' is on floor {fid!r}, which does not exist", [cid])
    x, y = (whole_mm(_need(c, k, f"Component '{cid}'"), f"{k} of '{cid}'") for k in "xy")
    inside = lambda r: r["x"] <= x <= r["x"] + r["w"] and r["y"] <= y <= r["y"] + r["d"]
    rid = c.get("room")
    if rid is None:
        rid = next((r["id"] for r in rooms.values() if r["floor"] == fid and inside(r)), None)
        if rid is None:
            notes.append(("outside_rooms", {"item": cid}, [cid]))
    elif not isinstance(rid, str) or rid not in rooms or rooms[rid]["floor"] != fid:
        raise InputError(f"Component '{cid}' is in room {rid!r}, which is not on floor '{fid}'", [cid])
    elif not inside(rooms[rid]):
        notes.append(("outside_its_room", {"item": cid, "room": rooms[rid]["name"]}, [cid, rid]))
    return {"id": cid, "type": kind, "floor": fid, "room": rid, "x": x, "y": y}


def height_z(c, item, floor, params):
    """The z of an item from its heightMm, or from the usual height for its type."""
    cid = item["id"]
    height = c.get("heightMm")
    if height is None:
        height = params.value(f"mounting.height.{item['type']}")
    height = floor["ceilingMm"] if height == "ceiling" else whole_mm(height, f"heightMm of '{cid}'")
    if not 0 <= height <= floor["ceilingMm"]:
        raise InputError(f"Component '{cid}' must be between the floor and the ceiling ({floor['ceilingMm']} mm)", [cid])
    return floor["baseZ"] + height


def _component(c, seen, floors, rooms, params, notes):
    item = place(c, TYPES, seen, floors, rooms, notes)
    cid, kind = item["id"], item["type"]
    out = {**item, "z": height_z(c, item, floors[item["floor"]], params),
           "board": c.get("board"), "circuit": c.get("circuit") or None}
    if out["circuit"] is not None and not isinstance(out["circuit"], str):
        raise InputError(f"The circuit of '{cid}' must be text", [cid])
    if kind not in ("db", "switchboard"):
        given = c.get("watts") is not None
        out["watts"] = non_negative(c["watts"], f"watts of '{cid}'") if given else params.num(f"load.watts.{kind}")
        out["wattsAssumed"] = not given
        pf_key = f"load.power_factor.{kind}"
        out["pf"] = dec(c["pf"], f"pf of '{cid}'") if c.get("pf") is not None else params.num(
            pf_key if params.has(pf_key) else "load.power_factor.default")
        if not 0 < out["pf"] <= 1:
            raise InputError(f"The power factor of '{cid}' must be above 0 and at most 1", [cid])
    return out


def _two_way(design, components):
    """{point ID: second board ID}. The first board feeds the circuit and becomes the point's board."""
    result = {}
    for t in _list(design.get("twoWay") or [], "twoWay"):
        p, a, b = (_need(_object(t, "A twoWay entry"), k, "A twoWay entry") for k in ("point", "boardA", "boardB"))
        for name, wanted in ((p, BOARD_TYPES), (a, ("switchboard",)), (b, ("switchboard",))):
            if not isinstance(name, str) or components.get(name, {}).get("type") not in wanted:
                raise InputError(f"twoWay uses '{name}', which is not a {' or '.join(wanted)}", [str(name)])
        if a == b or p in result:
            raise InputError(f"'{p}' needs two different switchboards, listed once", [p])
        components[p]["board"] = a
        result[p] = b
    return result
