"""compute_plumbing(): water, hot water, drains and the pump line for one home. Same shape and rules as compute()."""
from decimal import Decimal, localcontext

from . import drainage as dr, water as wa
from .base import CONTEXT, FAIL, NOT_EVALUATED, PASS, InputError, Params, dec, json_safe, metres, non_negative, trace, whole_mm
from .compute import ENGINE_VERSION, SETTINGS, cost_totals, count_checks, node_kinds, read_settings, run_json
from .design import height_z, place, read_floors
from .geometry import Graph, couplers, in_line
from .plumbing_rules import check_results, warnings
from .quantities import boq_line
from .routing import suggest

FIXTURES = ("wc", "basin", "shower", "kitchen_sink", "washing_machine", "tap")
TYPES = FIXTURES + ("geyser", "tank", "stack", "sump_pump")
NOT_COVERED = ("fixtures_and_taps", "pipe_clamps_and_fixings", "solvent_cement", "underground_drain_to_chamber", "pipe_from_the_street",
               "sump_construction", "pump_base_and_water_level_switch", "tank_overflow_and_cleaning_pipes", "rainwater", "floor_drains_without_a_shower", "geyser_internal_pressure_loss",
               "avoiding_doors_and_columns", "wall_chasing", "water_hammer", "water_quality")


def compute_plumbing(design, parameters, catalogue, settings=None, prices=None):
    """See packages/core/README.md for the interface. Raises InputError (a ValueError) for bad input."""
    with localcontext(CONTEXT):
        return json_safe(_compute(design, parameters, catalogue, settings or {}, prices or {}))


def compute_plumbing_json(request):
    """JSON text in and out. Bad input gives {"error": {"type", "message", "elements"}}."""
    return run_json(compute_plumbing, request)


def _compute(design, parameters, catalogue, settings, prices):
    params = Params(parameters, read_settings(settings, prices, SETTINGS - {"demandFactor", "sanctionedLoadW"} | {"simultaneity"}))
    if not isinstance(catalogue, dict) or not all(isinstance(catalogue.get(k), dict) for k in ("specs", "accessories")):
        raise InputError("catalogue must have 'specs' and 'accessories'")
    specs = catalogue["specs"]
    plan = _read(design, params, catalogue["accessories"])
    demand = _demand(plan, params, specs)
    net = _networks(plan, specs, settings, params)
    net["rise"], pump = _rising(plan, demand, specs, catalogue["accessories"], params)
    net["networks"]["rise"] = {"nodes": node_kinds(net["rise"].details, net["rise"].graph), "segments": net["rise"].rows}
    if plan["pump"] and not pump:
        net["notSized"].append("rise")
    lines = _boq(plan, net, demand, pump, specs, catalogue["accessories"], settings, params)
    points = len(plan["fixtures"]) + len(plan["geysers"]) + bool(plan["pump"])
    totals = cost_totals(lines, points, settings, prices, net["notSized"] + demand["notSized"])
    found = warnings(plan, net, demand, pump, lines, settings, params)
    metres_of = lambda name: metres(sum(s["lengthMm"] for s in net["networks"][name]["segments"]))
    return {
        "engineVersion": ENGINE_VERSION, "parameterSet": parameters.get("version"), "catalogueVersion": catalogue.get("version"),
        "summary": {"fixtures": len(plan["fixtures"]), "points": points, "coldMetres": metres_of("cold"), "hotMetres": metres_of("hot"), "drainMetres": metres_of("drain"), "riseMetres": metres_of("rise"),
                    "critical": sum(w["severity"] == "critical" for w in found), "warnings": sum(w["severity"] == "warning" for w in found)},
        "demand": demand, "networks": net["networks"], "fixtures": net["fixtures"], "geysers": net["geysers"], "pump": pump,
        "boq": lines, "totals": totals, "warnings": found, "checksSummary": count_checks(check_results(plan, net, demand, pump)),
        "notCovered": list(NOT_COVERED), "parametersUsed": params.report(),
    }


# --- reading the design ---

def _read(design, params, accessories):
    if not isinstance(design, dict):
        raise InputError("design must be an object")
    if design.get("schemaVersion") != 1:
        raise InputError(f"schemaVersion must be 1, not {design.get('schemaVersion')!r}")
    given = design.get("plumbing")
    given = {} if given is None else given
    components = design.get("components")
    components = [] if components is None else components
    if not isinstance(given, dict) or not isinstance(components, list):
        raise InputError("design.plumbing must be an object and design.components a list")
    raw = given.get("items")
    raw = [] if raw is None else raw
    if not isinstance(raw, list) or not all(isinstance(c, dict) for c in raw + components):
        raise InputError("Every item in design.plumbing.items and design.components must be an object")
    seen, notes = set(), []
    floors, rooms = read_floors(design, params, seen, notes)
    taken = {c["id"] for c in components if isinstance(c.get("id"), str)}
    clash = [c["id"] for c in raw if isinstance(c.get("id"), str) and c["id"] in taken]
    if clash:
        raise InputError(f"Two items share the id '{clash[0]}'", clash[:1])
    items = {}
    for c in raw:
        item = _item(c, TYPES, seen, floors, rooms, params, accessories, notes)
        items[item["id"]] = item
    has_geyser = {i["room"] for i in items.values() if i["type"] == "geyser" and i["room"]}
    for c in components:  # a geyser drawn in the electrical plan is the same geyser
        if c.get("type") == "geyser":
            item = _item(c, ("geyser",), seen, floors, rooms, params, accessories, notes)
            if item["room"] not in has_geyser:
                items[item["id"]] = item
    of = lambda *types: {i: c for i, c in items.items() if c["type"] in types}
    for kind, name in (("tank", "overhead tank"), ("sump_pump", "sump pump")):
        if len(of(kind)) > 1:
            raise InputError(f"The design may have only one {name} (type '{kind}')", list(of(kind)))
    people = {}
    for key, parameter in (("people", "demand.people"), ("litresPerPerson", "demand.litres_per_person"), ("daysBetweenSupply", "demand.days_between_supply"),
                           ("reserveDays", "demand.reserve_days"), ("tankDays", "storage.tank_days")):
        people[key] = non_negative(given[key], f"plumbing.{key}") if given.get(key) is not None else params.num(parameter)
    return {"floors": floors, "rooms": rooms, "items": items, "fixtures": of(*FIXTURES), "geysers": of("geyser"), "stacks": of("stack"),
            "tank": next(iter(of("tank").values()), None), "pump": next(iter(of("sump_pump").values()), None),
            "demand": people, "tankDaysGiven": given.get("tankDays") is not None, "notes": notes}


def _item(c, types, seen, floors, rooms, params, accessories, notes):
    own = []
    item = place(c, types, seen, floors, rooms, own)
    kind, cid, floor = item["type"], item["id"], floors[item["floor"]]
    if kind in FIXTURES + ("geyser",):
        notes += own
        item["z"] = height_z(c, item, floor, params)
        accessory = accessories.get(kind)
        if not isinstance(accessory, dict):
            raise InputError(f"The catalogue has no accessories for '{kind}'")
        item["minAssumed"] = c.get("minKPa") is None
        item["minKPa"] = params.num(f"fixture.min_kpa.{kind}") if item["minAssumed"] else non_negative(c["minKPa"], f"minKPa of '{cid}'")
        if kind == "geyser":
            item["relief"] = c.get("reliefValve") is True
            for key, parameter in (("litres", "geyser.litres"), ("watts", "load.watts.geyser")):
                item[key] = non_negative(c[key], f"{key} of '{cid}'") if c.get(key) is not None else params.num(parameter)
        else:
            item["flow"] = non_negative(c["flowLps"], f"flowLps of '{cid}'") if c.get("flowLps") is not None else params.num(f"fixture.flow_lps.{kind}")
            item["drained"] = bool(accessory["drain"])
            item["trap"] = accessory.get("trap") if c.get("trap") is not False else None
    elif kind == "tank":
        height = whole_mm(c["heightMm"] if c.get("heightMm") is not None else params.value("mounting.height.tank"), f"heightMm of '{cid}'")
        if height < 0:
            raise InputError(f"The tank '{cid}' must not be below the slab", [cid])
        item["z"] = floor["ceilingZ"] + floor["slabMm"] + height
        item["litres"] = non_negative(c["litres"], f"litres of '{cid}'") if c.get("litres") is not None else None
    elif kind == "sump_pump":
        item["z"] = height_z(c, item, floor, params)
    return item


# --- demand, storage and pump ---

def _demand(plan, params, specs):
    """PLB-01 to PLB-03. Without a sump and pump, the overhead tank holds everything. With them, the sump holds the
    rest, and never less than its share of the overhead tank."""
    d, tank = plan["demand"], plan["tank"]
    daily = wa.daily_demand(d["people"], d["litresPerPerson"])
    total = wa.storage(daily, d["daysBetweenSupply"], d["reserveDays"])
    split = bool(plan["pump"]) or plan["tankDaysGiven"]
    needed = min(daily * d["tankDays"], total) if split else total
    own = tank["litres"] if tank else None
    size, count = wa.tank_choice(needed, [s["litres"] for s in specs.values() if s["category"] == "tank"])
    litres = own if own is not None else Decimal(size * count) if size else None
    share = params.num("storage.sump_share_of_tank")
    sump = max(total - (litres or 0), share * (litres or 0)) if split else Decimal(0)
    kg = litres * params.num("water.kg_per_litre") if litres is not None else None
    days = [("daily", daily), ("daysBetweenSupply", d["daysBetweenSupply"]), ("reserveDays", d["reserveDays"])]
    return {
        "litresPerPerson": d["litresPerPerson"], "dailyLitres": daily, "storageLitres": total, "tankNeededLitres": needed, "tankLitres": litres, "tankCount": 1 if own is not None else count, "sumpLitres": sump,
        "tankWaterKg": kg, "tankCheck": NOT_EVALUATED if not tank or litres is None else PASS if litres >= needed else FAIL,
        "tankSize": None if own is not None else size, "notSized": ["tank"] if tank and litres is None and needed else [],
        "trace": [trace("water:daily", daily, "L", "PLB-01", [("people", d["people"]), ("litresPerPerson", d["litresPerPerson"])]),
                  trace("water:storage", total, "L", "PLB-02", days),
                  trace("water:tank", litres, "L", "PLB-03", [("needed", needed), ("tankDays", d["tankDays"] if split else "all storage in the tank")]),
                  trace("water:sump", sump, "L", "PLB-03", [("storage", total), ("tank", litres)], [("storage.sump_share_of_tank", share)]),
                  trace("water:weight", kg, "kg", "PLB-03", [("tank", litres)], [("water.kg_per_litre", params.num("water.kg_per_litre"))])]}


# --- networks ---

class Network:
    """One or more trees of pipe. pipes: {segment ID: {"parent": the pipe nearer the root, "up", "down": nodes, "lengthMm",
    "direct": item IDs beyond it}}, nearest the root first."""

    def __init__(self, name):
        self.name, self.nodes, self.segments, self.details, self.at, self.pipes, self.roots = name, {}, {}, {}, {}, {}, {}
        self.rows, self.breaks = [], set()  # breaks: nodes where a machine sits in the line, with its own parts list

    def add(self, root, route):
        """route: what routing.suggest returns. Its IDs restart at 1 for each tree, so they are renamed."""
        graph, at, details = route
        names = {n: f"{self.name}-n{len(self.nodes) + k}" for k, n in enumerate(graph.nodes, 1)}
        ids = {s: f"{self.name}-s{len(self.segments) + k}" for k, s in enumerate(graph.segments, 1)}
        self.nodes.update({names[n]: p for n, p in graph.nodes.items()})
        self.segments.update({ids[s]: (names[a], names[b]) for s, (a, b) in graph.segments.items()})
        self.details.update({names[n]: {**d, "id": names[n]} for n, d in details.items()})
        self.at.update({c: names[n] for c, n in at.items() if c != root})
        self.roots[root] = names[at[root]]
        order, todo = [], [(at[root], None)]
        while todo:
            n, via = todo.pop()
            for m, s in graph.near[n]:
                if s != via:
                    self.pipes[ids[s]] = {"parent": ids.get(via), "up": names[n], "down": names[m], "lengthMm": graph.length[s], "root": root,
                                          "direct": [c for c in details[m]["components"] if c != root]}
                    order.append(ids[s])
                    todo.append((m, s))
        for i in reversed(order):
            p = self.pipes[i]
            if p["parent"]:
                self.pipes[p["parent"]]["direct"] += p["direct"]

    def finish(self):
        self.graph = Graph(self.nodes, self.segments)
        self.entry = {p["down"]: i for i, p in self.pipes.items()}

    def path(self, item):
        """Segment IDs from an item back to its root."""
        i, out = self.entry.get(self.at[item]), []
        while i:
            out.append(i)
            i = self.pipes[i]["parent"]
        return out

    def arms(self, node):
        return len(self.graph.near[node]) + len(self.details[node]["components"])

    def turns(self, node):
        near = [self.nodes[m] for m, _ in self.graph.near[node]]
        return len(near) == 2 and not in_line(near[0], self.nodes[node], near[1])


def _bores(specs, category, material=None):
    return {s["sizeMm"]: {"bore": dec(s["innerDiameterMm"]), "spec": i, "soil": s.get("soil", False), "hot": s.get("hotRated", False)}
            for i, s in specs.items() if s["category"] == category and (material is None or s.get("material") == material)}


def _nearest(item, others):
    """The other item on the same floor (or any, if there is none) that needs the least pipe. The first one wins a tie."""
    return min(others, key=lambda o: (o["floor"] != item["floor"], abs(o["x"] - item["x"]) + abs(o["y"] - item["y"])), default=None)


def _levels(plan, level):
    return {i: {**f, "ceilingZ": level(f)} for i, f in plan["floors"].items()}


def _supply(plan, params):
    """Cold and hot trees, and {fixture ID: geyser ID}."""
    cold, hot = Network("cold"), Network("hot")
    tank, geysers, fixtures = plan["tank"], plan["geysers"], plan["fixtures"]
    ranked = lambda items: [{**i, "rank": 0} for i in items]
    if tank and (fixtures or geysers):
        cold.add(tank["id"], suggest(_levels(plan, lambda f: f["ceilingZ"]), ranked([tank, *fixtures.values(), *geysers.values()]), {**tank, "rank": 0}))
    types, source = params.value("hot.fixture_types"), {}
    for f in fixtures.values():
        if f["type"] in types and geysers:
            here = [g for g in geysers.values() if f["room"] and g["room"] == f["room"]]
            source[f["id"]] = _nearest(f, here or geysers.values())["id"]
    low = whole_mm(params.value("route.hot_height_mm"), "route.hot_height_mm")
    for g in geysers.values():
        served = [fixtures[f] for f, s in source.items() if s == g["id"]]
        if served:
            own = g["room"] and all(f["room"] == g["room"] for f in served)
            level = (lambda f: f["baseZ"] + min(low, f["ceilingMm"])) if own else (lambda f: f["ceilingZ"])
            hot.add(g["id"], suggest(_levels(plan, level), ranked([g, *served]), {**g, "rank": 0}))
    cold.finish()
    hot.finish()
    return cold, hot, source


def _valves(net, items):
    """One valve where each room's own pipes begin (P-SUP-04), and one at the tank (IS 2065, 11.5). Hot pipe needs
    one only where it goes to another room than the geyser's. {segment ID: count}."""
    zone = lambda c: items[c]["room"] or c
    rooms = {i: {zone(c) for c in p["direct"]} for i, p in net.pipes.items()}
    out = {}
    for i, p in net.pipes.items():
        begins = len(rooms[i]) == 1 and (not p["parent"] or len(rooms[p["parent"]]) > 1)
        at_tank = net.name == "cold" and not p["parent"]
        count = (begins and (net.name == "cold" or rooms[i] != {zone(p["root"])})) + at_tank
        if count:
            out[i] = count
    return out


def _networks(plan, specs, settings, params):
    fixtures, geysers, tank = plan["fixtures"], plan["geysers"], plan["tank"]
    cold, hot, source = _supply(plan, params)
    simultaneity = settings["simultaneity"] if settings.get("simultaneity") is not None else params.value("supply.simultaneity")
    if simultaneity != "root":
        simultaneity = dec(simultaneity, "simultaneity")
        if not 0 < simultaneity <= 1:
            raise InputError('simultaneity must be "root", or above 0 and at most 1')
    data = {"simultaneity": simultaneity, "limit": params.num("supply.max_velocity_ms"), "c": params.num("supply.hazen_williams_c")}
    fit = {k: dec(v) for k, v in params.table("supply.fitting_diameters").items()}
    valves = {**_valves(cold, plan["items"]), **_valves(hot, plan["items"])}
    pipes, bores = {}, {}
    materials = {n.name: params.value(f"supply.material.{n.name}") for n in (cold, hot)}
    for n in (cold, hot):
        b = bores[n.name] = _bores(specs, "supply_pipe", materials[n.name])
        if not b:
            raise InputError(f"The catalogue has no {materials[n.name]!r} supply pipe")
        for i, p in n.pipes.items():
            served = {}
            for c in p["direct"]:  # water for a geyser is the water of the taps it feeds, counted once
                for f in [f for f, g in source.items() if g == c] if c in geysers else [c]:
                    served[f] = fixtures[f]["flow"]
            node = p["up"]
            extra = fit["tee"] if n.arms(node) > 2 else fit["elbow"] if n.turns(node) else Decimal(0)
            p.update(served=served, flows=list(served.values()), lengthM=metres(p["lengthMm"]), hot=n is hot,
                     diameters=extra + fit["valve"] * valves.get(i, 0), bores={s: k["bore"] for s, k in b.items()})
            pipes[i] = p
    kpa, routes = params.num("water.kpa_per_metre"), []
    if tank:
        for i, f in {**fixtures, **geysers}.items():
            feeds = [("cold", cold.path(i))] + ([("hot", hot.path(i) + cold.path(source[i]))] if i in source else [])
            for name, path in feeds:
                routes.append({"item": i, "feed": name, "path": path, "staticM": metres(tank["z"] - f["z"]), "neededM": f["minKPa"] / kpa})
    if pipes:
        wa.size_supply(pipes, routes, data)
    rejected = [i for i in hot.pipes if not bores["hot"][pipes[i]["sizeMm"]]["hot"]]
    pressures = _pressures(plan, routes, pipes, kpa)
    drain, vents = _drains(plan, specs, params)
    out = {}
    for n in (cold, hot):
        rows = []
        for i, p in n.pipes.items():
            spec = bores[n.name][p["sizeMm"]]["spec"]
            p["specId"] = None if i in rejected else spec
            rows.append({"id": i, "from": p["up"], "to": p["down"], "lengthMm": p["lengthMm"], "specId": p["specId"], "sizeMm": p["sizeMm"], "flowLps": p["flowLps"],
                         "velocity": p["velocity"], "headLossM": p["headLossM"], "fixtures": p["direct"], "trace": wa.supply_trace(i, p, spec, data)})
        out[n.name] = {"nodes": node_kinds(n.details, n.graph), "segments": rows}
    out["drain"] = {"nodes": node_kinds(drain.details, drain.graph), "segments": drain.rows}
    not_sized = rejected + [i for i, p in drain.pipes.items() if not p["sizeMm"]]
    if (fixtures or geysers) and not tank:
        not_sized.append("cold")
    if any(f["drained"] for f in fixtures.values()) and not plan["stacks"]:
        not_sized.append("drain")
    return {"networks": out, "cold": cold, "hot": hot, "drain": drain, "supply": pipes, "drains": drain.pipes, "valves": valves, "materials": materials,
            "fixtures": [pressures[i] for i in fixtures], "geysers": [{**pressures[i], **_heating(g, [f for f, s in source.items() if s == i], params)} for i, g in geysers.items()],
            "vents": vents, "hotRejected": rejected, "hotMaterial": materials["hot"], "velocityLimit": data["limit"], "notSized": not_sized}


def _pressures(plan, routes, pipes, kpa):
    """PLB-20 at every item, on its worst feed."""
    out = {}
    for i, f in {**plan["fixtures"], **plan["geysers"]}.items():
        feeds = [(r["staticM"] - sum(pipes[s]["headLossM"] for s in r["path"]), r) for r in routes if r["item"] == i]
        head, worst = min(feeds, key=lambda x: x[0]) if feeds else (None, None)
        row = {"id": i, "type": f["type"], "room": f["room"], "headM": head, "kPa": None if head is None else head * kpa, "neededKPa": f["minKPa"],
               "status": NOT_EVALUATED if head is None else PASS if head * kpa >= f["minKPa"] else FAIL, "feed": worst and worst["feed"]}
        row["trace"] = [] if head is None else [
            trace(f"head:{i}", head, "m", "PLB-20", [("tank outlet above fixture m", worst["staticM"])] + [(s, pipes[s]["headLossM"]) for s in worst["path"]]),
            trace(f"pressure:{i}", row["kPa"], "kPa", "PLB-20", [("headM", head)], [("water.kpa_per_metre", kpa), (f"fixture.min_kpa.{f['type']}", f["minKPa"])])]
        out[i] = row
    return out


def _heating(g, served, params):
    n = params.num
    rise, efficiency = n("geyser.temperature_rise_k"), n("geyser.efficiency")
    minutes = wa.heating_seconds(g["litres"], rise, g["watts"], efficiency, n("water.kg_per_litre"), n("water.heat_j_per_kg_k")) / 60 if g["watts"] else None
    return {"serves": served, "litres": g["litres"], "watts": g["watts"], "reliefRecorded": g["relief"], "heatingMinutes": minutes,
            "heatingTrace": trace(f"heating:{g['id']}", minutes, "min", "HEATING-TIME", [("litres", g["litres"]), ("watts", g["watts"])],
                                  [("geyser.temperature_rise_k", rise), ("geyser.efficiency", efficiency)])}


def _drains(plan, specs, params):
    """One tree per stack, each fixture going to its nearest stack; a toilet's pipe is laid first."""
    net, floors, num = Network("drain"), plan["floors"], params.num
    wet = {i: f for i, f in plan["fixtures"].items() if f["drained"]}
    depth = whole_mm(params.value("drain.depth_mm"), "drain.depth_mm")
    drop = whole_mm(params.value("drain.stack_drop_mm"), "drain.stack_drop_mm")
    lowest, top = (pick(floors.values(), key=lambda f: f["baseZ"]) for pick in (min, max))
    groups = {}
    if plan["stacks"]:
        for f in wet.values():
            groups.setdefault(_nearest(f, plan["stacks"].values())["id"], []).append(f)
    vent_top = top["ceilingZ"] + top["slabMm"] + whole_mm(params.value("drain.vent_above_roof_mm"), "drain.vent_above_roof_mm")
    for s, members in groups.items():
        stack = plan["stacks"][s]
        outlet = {**stack, "floor": lowest["id"], "z": lowest["baseZ"] - depth - drop, "rank": 0}
        vent = {**stack, "id": f"{s}:vent", "floor": top["id"], "z": vent_top, "rank": 0}
        ends = [{**f, "z": floors[f["floor"]]["baseZ"] + whole_mm(params.value(f"drain.outlet_height_mm.{f['type']}"), "drain.outlet_height_mm"),
                 "rank": 0 if f["type"] == "wc" else 1} for f in members]
        net.add(s, suggest(_levels(plan, lambda f: f["baseZ"] - depth), [outlet, vent, *ends], vent))
    net.finish()
    table = lambda key: {k: dec(v) for k, v in params.table(key).items()}
    sizes = _bores(specs, "drain_pipe")
    units, stack_min = table("drain.fixture_units"), table("drain.stack_min_size_mm")
    data = {"min_bore": table("drain.min_bore_mm"), "branch_units": params.table("drain.branch_max_units"), "stack_units": params.table("drain.stack_max_units"),
            "stack_min": stack_min, "slope": table("drain.slope_1_in"), "n": num("drain.manning_n"), "steepest": num("drain.slope_1_in_steepest"),
            "flattest": num("drain.slope_1_in_flattest"), "velocity": table("drain.velocity_ms"), "velocity_from": num("drain.velocity_from_bore_mm"), "depth": Decimal(depth)}
    for p in net.pipes.values():
        a, b, stack = net.nodes[p["up"]], net.nodes[p["down"]], plan["stacks"][p["root"]]
        p["stack"], p["level"] = p["root"], a[2] == b[2]
        p["served"] = {c: (wet[c]["type"], units[wet[c]["type"]]) for c in p["direct"] if c in wet}
        p["direct"] = list(p["served"])
        column = a[:2] == b[:2] == (stack["x"], stack["y"])
        p["kind"] = ("stack" if column else "branch") if p["served"] else "vent"
    dr.size_drains(net.pipes, sizes, data)
    for i, p in net.pipes.items():
        k = sizes.get(p["sizeMm"])
        p["specId"] = k and k["spec"]
        net.rows.append({"id": i, "from": p["down"], "to": p["up"], "lengthMm": p["lengthMm"], "specId": p["specId"], "sizeMm": p["sizeMm"], "kind": p["kind"],
                         "slope": p["slope"], "fallMm": p["fallMm"], "invertStartMm": p.get("invertStartMm"), "invertEndMm": p.get("invertEndMm"), "velocity": p["velocity"],
                         "units": p["units"], "fixtures": p["direct"], "trace": dr.drain_trace(i, p, p["specId"], k and k["bore"], data) if p["kind"] != "vent" else []})
    return net, _vents(plan, net, params)


def _vents(plan, net, params):
    """IS 5329: how far a toilet or basin may be from the stack, or from a larger pipe for a basin. (ID, mm, limit, status)."""
    out, limits = [], params.table("drain.max_unvented_mm")
    for i, f in plan["fixtures"].items():
        if i not in net.at or f["type"] not in limits:
            continue
        run, limit = 0, whole_mm(limits[f["type"]], "drain.max_unvented_mm")
        path = net.path(i)
        for s in path:
            p = net.pipes[s]
            if p["kind"] == "stack" or f["type"] != "wc" and p["sizeMm"] != net.pipes[path[0]]["sizeMm"]:
                break
            run += p["lengthMm"] if p["level"] else 0
        out.append((i, run, limit, PASS if run <= limit else FAIL))
    return out


def _rising(plan, demand, specs, accessories, params):
    """PLB-10 to PLB-12, for a pump beside the sump and a right-angled pipe from the lowest water to the tank's inlet.
    Returns (Network, the pump's result or None). The pipe is the cold water product."""
    net, pump, tank = Network("rise"), plan["pump"], plan["tank"]
    if not pump or not tank or not demand["tankLitres"]:
        net.finish()
        return net, None
    n, deck = params.num, plan["floors"][tank["floor"]]
    flow, material = wa.pump_flow(demand["tankLitres"], n("pump.fill_minutes")), params.value("supply.material.cold")
    water = min(f["baseZ"] for f in plan["floors"].values()) - whole_mm(params.value("pump.sump_depth_mm"), "pump.sump_depth_mm")
    inlet = tank["z"] + whole_mm(params.value("pump.tank_inlet_above_outlet_mm"), "pump.tank_inlet_above_outlet_mm")
    roof, foot = deck["ceilingZ"] + deck["slabMm"], f"{pump['id']}:foot"
    (px, py), (tx, ty) = (pump["x"], pump["y"]), (tank["x"], tank["y"])
    corners = list(dict.fromkeys([(px, py, water), (px, py, pump["z"]), (px, py, roof), (tx, py, roof), (tx, ty, roof), (tx, ty, inlet)]))
    ids = {p: f"n{k}" for k, p in enumerate(corners, 1)}
    at = {foot: ids[corners[0]], pump["id"]: ids[px, py, pump["z"]], tank["id"]: ids[corners[-1]]}
    details = {i: {"id": i, "x": p[0], "y": p[1], "z": p[2], "floor": pump["floor"] if p[2] < roof else tank["floor"],
                   "components": [c for c, m in at.items() if m == i and c != foot]} for p, i in ids.items()}
    links = {f"s{k}": (ids[a], ids[b]) for k, (a, b) in enumerate(zip(corners, corners[1:]), 1)}
    net.add(foot, (Graph({i: p for p, i in ids.items()}, links), at, details))
    net.breaks.add(net.at[pump["id"]])
    net.finish()

    bores, limit, c, kpa = _bores(specs, "supply_pipe", material), n("supply.max_velocity_ms"), n("supply.hazen_williams_c"), n("water.kpa_per_metre")
    if not bores:
        raise InputError(f"The catalogue has no {material!r} supply pipe")
    enough = lambda b: b >= n("pump.min_bore_mm") and wa.velocity(flow, b) <= limit
    size = next((s for s in sorted(bores) if enough(bores[s]["bore"])), max(bores))
    bore, spec = bores[size]["bore"], bores[size]["spec"]
    speed, slope = wa.velocity(flow, bore), wa.friction_gradient(flow, bore, c)
    parts = [p.format(material=material, size=size) for p in accessories["sump_pump"]["line"]]
    fit, turns = params.table("supply.fitting_diameters"), sum(net.turns(i) for i in net.nodes)
    kinds = [("elbow", "elbow."), ("valve", "valve.ball."), ("check_valve", "valve.check."), ("foot_valve", "valve.foot.")]
    diameters = turns * dec(fit["elbow"]) + sum(dec(fit[k]) for k, start in kinds for p in parts if p.startswith(start))
    pipe = metres(sum(p["lengthMm"] for p in net.pipes.values()))
    loss = (pipe + diameters * bore / 1000) * slope
    lift = metres(inlet - water)
    head = lift + loss + n("pump.outlet_kpa") / kpa
    watts = wa.pump_input_watts(flow, head, n("pump.efficiency"), kpa)
    ask = {"litresPerMinute": wa.round_up(flow * 60, "1"), "headM": wa.round_up(head, "0.1")}
    for i, p in net.pipes.items():
        p.update(sizeMm=size, specId=spec, level=False)
        net.rows.append({"id": i, "from": p["up"], "to": p["down"], "lengthMm": p["lengthMm"], "specId": spec, "sizeMm": size, "flowLps": flow, "velocity": speed,
                         "headLossM": metres(p["lengthMm"]) * slope, "fixtures": p["direct"],
                         "trace": [trace(f"velocity:{i}", speed, "m/s", "PLB-30", [("flowLps", flow), ("boreMm", bore)], [("supply.max_velocity_ms", limit)])]})
    return net, {
        "id": pump["id"], "flowLps": flow, "liftM": lift, "headM": head, "inputW": watts, "pipeSizeMm": size, "pipeM": pipe, "velocity": speed, "ask": ask, "parts": parts,
        "status": NOT_EVALUATED, "reason": "choose_from_the_makers_curve",
        "trace": [trace("pump:flow", flow, "L/s", "PLB-10", [("litres", demand["tankLitres"])], [("pump.fill_minutes", n("pump.fill_minutes"))]),
                  trace("pump:friction", loss, "m", "PLB-31", [("pipeM", pipe), ("fittings, pipe diameters (PLB-32)", diameters), ("boreMm", bore), ("flowLps", flow)], [("supply.hazen_williams_c", c)]),
                  trace("pump:head", head, "m", "PLB-11", [("liftM", lift), ("frictionM", loss)], [("pump.outlet_kpa", n("pump.outlet_kpa")), ("water.kpa_per_metre", kpa)]),
                  trace("pump:input", watts, "W", "PLB-12", [("flowLps", flow), ("headM", head)], [("pump.efficiency", n("pump.efficiency"))])]}


# --- material ---

def _boq(plan, net, demand, pump, specs, accessories, settings, params):
    """One line per product for the whole project, so wastage and packs are applied once."""
    spares = settings.get("spares") or {}
    if not isinstance(spares, dict):
        raise InputError("settings.spares must be an object of {spec ID: pieces}")
    found = {}  # spec ID -> [(element, quantity)]

    def add(spec, element, quantity=1):
        if spec not in specs:
            raise InputError(f"The catalogue has no spec '{spec}'")
        found.setdefault(spec, []).append((element, Decimal(quantity)))

    drain = net["drain"]
    for n, material in ((net["cold"], net["materials"]["cold"]), (net["hot"], net["materials"]["hot"]), (drain, "swr"), (net["rise"], net["materials"]["cold"])):
        pipes = {i: p for i, p in n.pipes.items() if p["specId"]}
        for i, p in pipes.items():
            add(p["specId"], i, metres(p["lengthMm"]))
        _fittings(n, pipes, material, add)
        stops = {(n.name, node) for node, d in n.details.items() if d["components"]}
        stock = {p["specId"]: specs[p["specId"]]["packSize"] for p in pipes.values()}
        runs = [{"id": i, "group": n.name, "segment": i, "sizeMm": p["sizeMm"]} for i, p in pipes.items()]
        for i, count in couplers(n.graph, runs, stops, min(stock.values(), key=dec)) if runs else ():
            add(f"coupler.{material}.{pipes[i]['sizeMm']}", i, count)
    supply = {i: p for i, p in net["supply"].items() if p["specId"]}
    for i, count in net["valves"].items():
        if i in supply:
            add(f"valve.ball.{net['materials']['hot' if supply[i]['hot'] else 'cold']}.{supply[i]['sizeMm']}", i, count)
    for n in (net["cold"], net["hot"]):  # each water connection of each item
        material = net["materials"][n.name]
        for i, node in n.at.items():
            s = n.entry.get(node)
            if s in supply:
                _connect(material, supply[s]["sizeMm"], supply[s]["bores"], i, add)
                for spec in accessories[plan["items"][i]["type"]]["supply"]:
                    add(spec, i)
        for root in n.roots:
            first = [i for i, p in n.pipes.items() if p["root"] == root and not p["parent"] and i in supply]
            if first and n is net["cold"]:
                add(f"connection.tank.{material}.{max(supply[i]['sizeMm'] for i in first)}", root)
            elif first:
                size = max(supply[i]["sizeMm"] for i in first)
                _connect(material, size, supply[first[0]]["bores"], root, add)
                for spec in accessories["geyser"]["supply"]:
                    add(spec, root)
    for g in plan["geysers"].values():
        if g["relief"]:
            add(accessories["geyser"]["relief"], g["id"])
    for i, f in plan["fixtures"].items():
        if f["drained"] and (f["trap"] or accessories[f["type"]]["trap"] == "built_in"):
            for spec in accessories[f["type"]]["drain"]:
                add(spec, i)
    for s in drain.roots:  # an opening for cleaning at the foot of each stack, and a cowl on its vent
        sizes = [p["sizeMm"] for p in drain.pipes.values() if p["root"] == s and p["kind"] == "stack" and p["sizeMm"]]
        if sizes:
            add(f"access.swr.{max(sizes)}", s)
            add(f"vent.cowl.{max(sizes)}", s)
    if plan["tank"] and demand["tankSize"]:
        add(next(i for i, s in specs.items() if s["category"] == "tank" and s["litres"] == demand["tankSize"]), plan["tank"]["id"], demand["tankCount"])
    if pump:
        for spec in pump["parts"]:
            add(spec, pump["id"])
    waste = {c: (k, params.num(k)) for c, k in (("supply_pipe", "quantity.supply_pipe_wastage"), ("drain_pipe", "quantity.drain_pipe_wastage"))}
    order = {spec: k for k, spec in enumerate(specs)}
    return [boq_line(spec, specs[spec], found[spec], spares=non_negative(spares.get(spec, 0), f"settings.spares of {spec}"),
                     wastage=waste.get(specs[spec]["category"]), formula="PIPE-LENGTH" if specs[spec]["category"] in waste else "COUNT")
            for spec in sorted(found, key=order.get)]


def _connect(material, size, bores, item, add):
    """The threaded elbow at an item, with a reducer when the pipe is larger."""
    least = min(bores)
    if size > least:
        add(f"reducer.{material}.{size}x{least}", item)
    add(f"connection.{material}.{least}", item)


def _fittings(n, pipes, material, add):
    """docs/05 5.5: elbows, tees and reducers from how the pipes meet. A tee has one size; smaller arms get a reducer."""
    for node in n.nodes:
        here = [s for _, s in n.graph.near[node] if s in pipes]
        if not here or node in n.breaks:
            continue
        sizes = {s: pipes[s]["sizeMm"] for s in here}
        big, arms = max(sizes.values()), n.arms(node)
        last = min(here, key=lambda s: sizes[s])
        if arms > 2:
            add(f"tee.{material}.{big}", last, arms - 2)
        elif n.turns(node):
            door = material == "swr" and big >= 75 and all(pipes[s]["level"] for s in here)  # a way in at each turn (P-DRN-05)
            add(f"elbow.door.swr.{big}" if door else f"elbow.{material}.{big}", last)
        for s, size in sizes.items():
            if size < big:
                add(f"reducer.{material}.{big}x{size}", s)
