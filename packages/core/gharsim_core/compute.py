"""compute(): one design in, one JSON-ready result out. Pure: no clock, files, network or database."""
import json
from collections import Counter
from decimal import Decimal, localcontext

from . import cost, electrical as el
from .base import CONTEXT, NOT_EVALUATED, PASS, FAIL, InputError, Params, dec, json_safe, metres, non_negative, trace
from .design import read_design
from .geometry import couplers, take_off
from .quantities import boq_line
from .routing import suggest
from .validation import sanctioned_check, warnings

ENGINE_VERSION = "0.1.0"
SETTINGS = {"parameterOverrides", "demandFactor", "sanctionedLoadW", "asOf", "spares", "discount", "transport",
            "equipment", "contingencyRate", "labour"}
NOT_COVERED = ("incoming_supply_cable", "main_switch", "earth_electrode_and_main_earth", "bends", "saddles_and_fixings",
               "lights_fans_and_appliances", "backup_circuits", "wires_to_ceiling_fittings_and_hooks", "discrimination_between_breakers",
               "starting_current", "bathroom_distances")
CEILING_BOX_TYPES = ("light", "fan", "exhaust")


def compute(design, parameters, catalogue, settings=None, prices=None):
    """See packages/core/README.md for the interface. Raises InputError (a ValueError) for bad input."""
    with localcontext(CONTEXT):
        return json_safe(_compute(design, parameters, catalogue, settings or {}, prices or {}))


def compute_json(request):
    """JSON text in and out. Bad input gives {"error": {"type", "message", "elements"}}."""
    return run_json(compute, request)


def run_json(function, request, needs=("design", "parameters", "catalogue")):
    """Calls function with the values named in needs, settings and prices, or with the whole request when needs is empty."""
    try:
        r = json.loads(request, parse_float=Decimal)
        if not isinstance(r, dict):
            raise InputError("The request must be an object")
        absent = [k for k in needs if k not in r]
        if absent:
            raise InputError(f"The request needs: {', '.join(absent)}")
        result = function(*(r[k] for k in needs), r.get("settings"), r.get("prices")) if needs else function(r)
    except ValueError as e:
        result = {"error": {"type": "invalid_input", "message": str(e), "elements": getattr(e, "elements", [])}}
    return json.dumps(result, ensure_ascii=False, separators=(",", ":"))


class Catalogue:
    def __init__(self, raw):
        if not isinstance(raw, dict) or not all(isinstance(raw.get(k), dict) for k in ("specs", "accessories", "colours")):
            raise InputError("catalogue must have 'specs', 'accessories' and 'colours'")
        self.specs, self.accessories, self.colours = raw["specs"], raw["accessories"], raw["colours"]

    def find(self, category, field):
        """{field value: spec ID} for one category."""
        return {s[field]: i for i, s in self.specs.items() if s["category"] == category}

    def wire(self, size, group):
        return next((i for i, s in self.specs.items() if s["category"] == "wire" and s["sizeMm2"] == size and s["group"] == group), None)


def read_settings(settings, prices, allowed):
    """Checks the shape of settings and prices. Returns the parameter overrides."""
    for name, value in (("settings", settings), ("prices", prices)):
        if not isinstance(value, dict):
            raise InputError(f"{name} must be an object")
    if set(settings) - allowed:
        raise InputError(f"Unknown settings: {', '.join(sorted(set(settings) - allowed))}")
    overrides = settings.get("parameterOverrides") or {}
    if not isinstance(overrides, dict):
        raise InputError("settings.parameterOverrides must be an object")
    return overrides


def cost_totals(lines, points, settings, prices, not_sized):
    """Prices each line in place and returns the totals (docs/08)."""
    cost.price_lines(lines, prices)
    labour = cost.labour_per_point(points, settings.get("labour"))
    amount = lambda k: non_negative(settings[k], f"settings.{k}") if settings.get(k) is not None else Decimal(0)
    totals = cost.totals(lines, discount=amount("discount"), transport=amount("transport"), equipment=amount("equipment"),
                         labour=labour and labour["amount"], contingency_rate=cost.fraction(amount("contingencyRate"), "settings.contingencyRate"),
                         not_sized=not_sized)
    totals["labour"] = labour
    return totals


def _compute(design, parameters, catalogue, settings, prices):
    params, cat = Params(parameters, read_settings(settings, prices, SETTINGS)), Catalogue(catalogue)
    plan = read_design(design, params)
    parts, db = plan["components"], plan["db"]
    points = [c for c in parts.values() if "watts" in c]
    circuits = el.group(points, parts, params)
    for c in circuits:
        c["load"] = el.design_current(c, plan["voltage"], params)
    load = _load(circuits, points, plan["voltage"], settings, params)

    nets, segments, nodes, lines, protection = [], [], [], [], {}
    if db and points:
        nets, segments, nodes, protection, lines = _wire(plan, points, circuits, load, settings, params, cat)
    totals = cost_totals(lines, len(points), settings, prices, protection.get("notSized", ()))
    circuits = [_circuit_out(c, plan, params) for c in circuits]
    found = warnings(plan, circuits, segments, load, protection, lines, settings, params)
    wire = [l for l in lines if l["category"] == "wire"]
    pipe = [l for l in lines if l["category"] == "conduit"]
    total = lambda ls, k: sum((l[k] for l in ls), Decimal(0))
    return {
        "engineVersion": ENGINE_VERSION, "parameterSet": parameters.get("version"), "catalogueVersion": catalogue.get("version"),
        "summary": {
            "points": len(points), "circuits": len(circuits), "switchboards": sum(c["type"] == "switchboard" for c in parts.values()),
            "wireMetres": total(wire, "theoretical"), "wireMetresRequired": total(wire, "required"),
            "conduitMetres": total(pipe, "theoretical"), "conduitMetresRequired": total(pipe, "required"),
            "critical": sum(w["severity"] == "critical" for w in found), "warnings": sum(w["severity"] == "warning" for w in found)},
        "load": load, "circuits": circuits, "routes": {"suggested": True, "nodes": nodes, "segments": segments},
        "nets": [{k: n[k] for k in ("id", "circuit", "role", "group", "colour", "sizeMm2", "lengthMm", "ends", "elements", "segments", "trace")} for n in nets],
        "protection": protection or None, "boq": lines, "totals": totals, "warnings": found,
        "checksSummary": _checks_summary(circuits, segments, load, protection),
        "notCovered": list(NOT_COVERED), "parametersUsed": params.report(),
    }


def _load(circuits, points, volts, settings, params):
    """ELEC-01 to ELEC-03 for the house. demandFactor: one number, or {circuit kind: number}."""
    given = settings.get("demandFactor")
    default = params.num("load.demand_factor.default")
    kinds, scaled, inputs = {}, [], []
    for c in circuits:
        value = given.get(c["kind"]) if isinstance(given, dict) else given
        f = kinds[c["kind"]] = default if value is None else dec(value, "settings.demandFactor")
        if not 0 < f <= 1:
            raise InputError("settings.demandFactor must be above 0 and at most 1")
        scaled += [(p["watts"] * f, p["pf"]) for p in c["members"]]
        inputs.append((c["id"], c["load"]["connectedW"]))
    connected = sum((p["watts"] for p in points), Decimal(0))
    demand, va = el.apparent_power(scaled)
    return {
        "connectedW": connected, "demandW": demand, "demandVA": va, "currentA": va / volts,
        "demandFactors": kinds, "demandFactorGiven": given not in (None, {}), "sanctionedCheck": sanctioned_check(demand, settings),
        "trace": [trace("load:connected", connected, "W", "ELEC-01", inputs),
                  trace("load:demand", demand, "W", "ELEC-02", inputs + [(f"factor {k}", f) for k, f in kinds.items()],
                        [] if given else [("load.demand_factor.default", default)]),
                  trace("load:current", va / volts, "A", "ELEC-03", [("voltAmperes", va), ("volts", volts)])]}


def _wire(plan, points, circuits, load, settings, params, cat):
    """Route, size, take off and list the material."""
    parts, db, two_way = plan["components"], plan["db"], plan["twoWay"]
    boards = {p["board"] for p in points if p["board"]} | set(two_way.values())
    used = [c for c in parts.values() if c is db or "watts" in c or c["id"] in boards]
    graph, at, details = suggest(plan["floors"], used, db)
    home = at[db["id"]]
    sizes = list(cat.find("wire", "sizeMm2"))
    breakers = cat.find("mcb", "ratingA")
    pipes = cat.find("conduit", "sizeMm")
    if not (sizes and breakers and pipes):
        raise InputError("The catalogue needs wire, mcb and conduit specs")

    wires = {}
    for c in circuits:
        c["nets"] = el.build_nets(c, two_way, at, home, cat.colours)
        for n in c["nets"]:
            n["segments"] = graph.joining(n["terminals"])
        wires[c["id"]] = el.conductor_counts(c["nets"])
        c["lengthMm"], c["farthest"] = el.longest_run(c, two_way, at, home, graph)
        args = c["load"], c["kind"], c["lengthMm"]
        c["sized"] = el.size_circuit(*args, 1, plan["voltage"], sizes, breakers, params)
        c["sizedPair"] = el.size_circuit(*args, 2, plan["voltage"], sizes, breakers, params)
    groups = el.share_conduits(circuits, wires, graph, params, list(pipes))
    members = Counter(groups.values())
    nets = []
    for c in circuits:
        c["conduitGroup"] = groups[c["id"]]
        c["together"] = members[c["conduitGroup"]]
        if c["together"] == 2:
            c["sized"] = c["sizedPair"]
        for n in c["nets"]:
            n["sizeMm2"] = c["sized"]["wireMm2"]
        nets += c["nets"]
    take_off(graph, nets)
    for n in nets:
        n["trace"] = trace(f"net:{n['id']}", n["lengthMm"], "mm", "ELEC-QTY-01", [(s, graph.length[s]) for s in n["segments"]])
    segments = _segments(graph, nets, groups, params, cat, pipes)
    protection = _protection(circuits, points, load, plan["voltage"], params, cat)
    lines = _boq(plan, graph, at, points, circuits, nets, segments, protection, settings, params, cat)
    return nets, segments, node_kinds(details, graph), protection, lines


def _segments(graph, nets, groups, params, cat, pipes):
    """Each segment holds one conduit per conduit group; each conduit is counted once (docs/05 5.2)."""
    held = {s: {} for s in graph.segments}
    for n in nets:
        for s in n["segments"]:
            held[s].setdefault(groups[n["circuit"]], []).append(n)
    table = params.table("conduit.max_wires")
    data = {"max_fill": params.num("conduit.max_fill_percent"),
            "outer_mm": {s["sizeMm2"]: dec(s["outerDiameterMm"]) for s in cat.specs.values() if s["category"] == "wire" and s.get("outerDiameterMm")},
            "inner_mm": {s["sizeMm"]: dec(s["innerDiameterMm"]) for s in cat.specs.values() if s["category"] == "conduit" and s.get("innerDiameterMm")}}
    out = []
    for s, by_group in held.items():
        a, b = graph.segments[s]
        conduits = []
        for i, (g, inside) in enumerate(by_group.items(), 1):
            counts = Counter(n["sizeMm2"] for n in inside)
            pick = el.conduit_size(counts, table, pipes, **data)
            kid = f"{s}.{i}"
            conduits.append({
                "id": kid, "segment": s, "group": g, "circuits": list(dict.fromkeys(n["circuit"] for n in inside)),
                "conductors": len(inside), "conductorsBySize": dict(counts), "sizeMm": pick["sizeMm"], "status": pick["status"],
                "limit": pick["limit"], "fits": pick.get("fits", pick["status"] == PASS),
                "trace": trace(f"conduit:{kid}", pick["sizeMm"], "mm", f"ELEC-CONDUIT-{pick['rule']}",
                               [("conductors (ELEC-QTY-03)", len(inside)), (pick["rule"], pick["value"])],
                               [("conduit.max_fill_percent" if pick["rule"] == "fill" else "conduit.max_wires", pick["limit"])])})
        out.append({"id": s, "from": a, "to": b, "lengthMm": graph.length[s],
                    "circuits": [c for k in conduits for c in k["circuits"]],
                    "conductorsBySize": dict(sum((Counter(k["conductorsBySize"]) for k in conduits), Counter())), "conduits": conduits})
    return out


def node_kinds(details, graph):
    """Adds what each route node is: component, junction, bend or straight."""
    out = []
    for i, n in details.items():
        near = [graph.nodes[m] for m, _ in graph.near[i]]
        kind = "component" if n["components"] else "junction" if len(near) > 2 else "bend"
        if kind == "bend" and len(near) == 2 and sum(near[0][k] == near[1][k] for k in range(3)) == 2:
            kind = "straight"
        out.append({**n, "kind": kind})
    return out


def _protection(circuits, points, load, volts, params, cat):
    """docs/06 6.5 and 6.7: one MCB per circuit, one 30 mA RCCB, distribution board ways with spares."""
    mcbs, rccbs, boards = cat.find("mcb", "ratingA"), cat.find("rccb", "ratingA"), cat.find("db", "ways")
    most = params.num("protection.rcd_max_ma")
    rating = next((a for a in sorted(rccbs) if a >= load["currentA"] and cat.specs[rccbs[a]]["sensitivityMa"] <= most), None)
    widths = [cat.specs[mcbs[c["sized"]["breakerA"]]]["ways"] if c["sized"]["breakerA"] else 1 for c in circuits]
    widths.append(cat.specs[rccbs[rating] if rating else next(iter(rccbs.values()))]["ways"])
    spare = params.num("db.spare_ratio")
    used, needed = el.ways_needed(widths, spare)
    size = next((w for w in sorted(boards) if w >= needed), None)
    over = []
    for p in points:
        acc = cat.accessories[p["type"]]
        ratings = [cat.specs[s]["ratingA"] for s in acc["atBoard"] + acc["atPoint"] if cat.specs[s].get("ratingA")]
        amps = el.current(p["watts"], volts, p["pf"])
        if ratings and amps > min(ratings):
            over.append((p["id"], amps, min(ratings)))
    return {
        "rccb": {"ratingA": rating, "sensitivityMa": int(most), "status": PASS if rating else NOT_EVALUATED,
                 "trace": trace("rccb:rating", rating, "A", "ELEC-RCCB", [("demandCurrentA", load["currentA"])], [("protection.rcd_max_ma", most)])},
        "db": {"usedWays": used, "neededWays": needed, "sizeWays": size,
               "trace": trace("db:ways", needed, "ways", "ELEC-DB-WAYS", [("deviceWays", used)], [("db.spare_ratio", spare)])},
        "overloadedAccessories": over,
        "notSized": [c["id"] for c in circuits if not c["sized"]["breakerA"]] + (["rccb"] if not rating else []) + (["db"] if not size else [])}


def _boq(plan, graph, at, points, circuits, nets, segments, protection, settings, params, cat):
    """One line per product for the whole project, so packs are rounded once."""
    specs, spares, lines = cat.specs, settings.get("spares") or {}, []
    if not isinstance(spares, dict):
        raise InputError("settings.spares must be an object of {spec ID: pieces}")
    found = {}  # spec ID -> [(element, quantity)]

    def add(spec, element, quantity=1):
        if spec not in specs:
            raise InputError(f"The catalogue has no spec '{spec}'")
        found.setdefault(spec, []).append((element, Decimal(quantity)))

    def line(spec, **more):
        extra = non_negative(spares.get(spec, 0), f"settings.spares of {spec}")
        lines.append(boq_line(spec, specs[spec], found[spec], spares=extra, **more))

    ends = Counter()
    for n in nets:
        spec = cat.wire(n["sizeMm2"], n["group"])
        add(spec, n["id"], metres(n["lengthMm"]))
        ends[spec] += n["ends"]
    tail, waste = (("quantity." + k, params.num("quantity." + k)) for k in ("wire_tail_m", "wire_wastage"))
    order = list(specs)
    for spec in sorted(found, key=order.index):
        line(spec, ends=ends[spec], tail=tail, wastage=waste, formula="ELEC-QTY-02")

    found.clear()
    pipe, coupler = cat.find("conduit", "sizeMm"), cat.find("coupler", "sizeMm")
    conduits = {k["id"]: k for s in segments for k in s["conduits"]}
    for k in conduits.values():
        add(pipe[k["sizeMm"]], k["id"], metres(graph.length[k["segment"]]))
    waste = ("quantity.conduit_wastage", params.num("quantity.conduit_wastage"))
    for spec in sorted(found, key=order.index):
        line(spec, wastage=waste, formula="CONDUIT-LENGTH")

    found.clear()
    group_of = {c: k["group"] for k in conduits.values() for c in k["circuits"]}
    stops = {(group_of[n["circuit"]], t) for n in nets for t in n["terminals"]}
    for kid, count in couplers(graph, list(conduits.values()), stops, specs[pipe[min(pipe)]]["packSize"]):
        add(coupler[conduits[kid]["sizeMm"]], kid, count)
    joined = Counter((k["group"], n) for k in conduits.values() for n in graph.segments[k["segment"]])
    for (g, n), degree in joined.items():
        if degree > 2 and (g, n) not in stops:
            add("box.junction", f"{n}:{g}")

    boxes = {}  # node ID -> [(spec, element)]: items at one spot share a switch box
    two_way = plan["twoWay"]
    for p in points:
        acc, here = cat.accessories[p["type"]], at[p["id"]]
        if p["type"] in CEILING_BOX_TYPES:
            add("box.junction", p["id"])
        for spec in acc["atBoard"]:
            if p["board"] and p["id"] in two_way and spec == "switch.6a.1way":
                for board in (p["board"], two_way[p["id"]]):
                    boxes.setdefault(at[board], []).append(("switch.6a.2way", p["id"]))
            elif p["board"]:
                boxes.setdefault(at[p["board"]], []).append((spec, p["id"]))
            elif acc["atPoint"]:  # a socket with its own switch beside it
                boxes.setdefault(here, []).append((spec, p["id"]))
        for spec in acc["atPoint"]:
            boxes.setdefault(here, []).append((spec, p["id"]))
    box, plate = cat.find("box", "modules"), cat.find("plate", "modules")
    by_board_last = sorted(at, key=lambda c: plan["components"][c]["type"] == "switchboard")
    owner = {at[c]: c for c in by_board_last}  # a shared box is credited to its switchboard
    for n, inside in boxes.items():
        modules = 0
        for spec, element in inside:
            add(spec, element)
            modules += specs[spec]["modules"]
        while modules > 0:
            size = next((m for m in sorted(box) if m >= modules), max(box))
            add(box[size], owner[n])
            add(plate[size], owner[n])
            modules -= size

    mcbs, rccbs, boards = cat.find("mcb", "ratingA"), cat.find("rccb", "ratingA"), cat.find("db", "ways")
    for c in circuits:
        if c["sized"]["breakerA"]:
            add(mcbs[c["sized"]["breakerA"]], c["id"])
    if protection["rccb"]["ratingA"]:
        add(rccbs[protection["rccb"]["ratingA"]], plan["db"]["id"])
    if protection["db"]["sizeWays"]:
        add(boards[protection["db"]["sizeWays"]], plan["db"]["id"])
    for spec in sorted(found, key=order.index):
        line(spec)
    return lines


def _circuit_out(c, plan, params):
    """The schedule row of docs/06 6.7, with every check and the ones that could not run."""
    ids, sized = [p["id"] for p in c["members"]], c.get("sized")
    row = {
        "id": c["id"], "kind": c["kind"], "grouping": c["grouping"], "points": ids,
        "rooms": list(dict.fromkeys(p["room"] for p in c["members"] if p["room"])),
        "boards": list(dict.fromkeys(p["board"] for p in c["members"] if p["board"])),
        **{k: c["load"][k] for k in ("connectedW", "designW", "powerFactor", "designCurrentA")},
        "breakerA": None, "wireMm2": None, "decidingTest": None, "capacityA": None, "voltageDropV": None, "voltageDropPercent": None,
        "lengthMm": c.get("lengthMm"), "farthestPoint": c.get("farthest"), "conduitGroup": c.get("conduitGroup"), "circuitsTogether": c.get("together"),
    }
    checks = []
    if sized:
        row.update({k: sized[k] for k in ("breakerA", "wireMm2", "decidingTest", "capacityA", "voltageDropV", "voltageDropPercent")})
        checks += sized["checks"]
    if c["kind"] != "dedicated":
        for name, key, value, unit in zip(("circuit-points", "circuit-watts"), el.limits(c["kind"], params), (len(ids), row["connectedW"]), ("points", "W")):
            limit = params.num(key)
            checks.append(el.check(name, "docs/06 6.3", PASS if value <= limit else FAIL, value, limit, unit, [("circuit", c["id"])], [(key, limit)]))
    if sized:
        checks.append(el.short_circuit_check(sized["wireMm2"], plan["supply"], params))
        checks.append(el.check("ELEC-14", "ELEC-14", NOT_EVALUATED, reason="earth_resistance_must_be_measured"))
        if any(p["type"] in ("ac", "pump", "fridge") for p in c["members"]):
            checks.append(el.check("starting-current", "docs/06 6.1", NOT_EVALUATED, reason="starting_current_unknown"))
    row["checks"], row["trace"] = checks, c["load"]["traces"]
    return row


def _checks_summary(circuits, segments, load, protection):
    results = [(k["id"], k["status"]) for c in circuits for k in c["checks"]]
    results += [("conduit-fill", k["status"]) for s in segments for k in s["conduits"]]
    results.append(("sanctioned-load", load["sanctionedCheck"]["status"]))
    if protection:
        results.append(("rccb-rating", protection["rccb"]["status"]))
    return count_checks(results)


def count_checks(results):
    """How often each check passed, failed or could not run, for the report. results: (name, status) pairs."""
    seen = {}
    for name, status in results:
        seen.setdefault(name, {PASS: 0, FAIL: 0, NOT_EVALUATED: 0})[status] += 1
    return [{"check": k, **v} for k, v in seen.items()]
