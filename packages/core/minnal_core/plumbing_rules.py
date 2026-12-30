"""Plumbing warnings: docs/09, plumbing rules. IDs beginning PLAN- are planner checks that docs/09 does not list yet."""
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal

from .base import FAIL, NOT_EVALUATED, PASS
from .validation import CRITICAL, INFO, MESSAGES, ORDER, WARNING, price_warnings, warn

PLUMBING = {
    "no_fixtures": ("P-CON-01", INFO, "There are no taps, basins or toilets yet."),
    "no_tank": ("P-CON-01", CRITICAL, "There is no overhead tank, so nothing has water. Add one."),
    "no_stack": ("P-DRN-06", CRITICAL, "There is no drain pipe going down, so {count} items have no drain. Add one."),
    "low_pressure": ("P-SUP-01", WARNING, "Water will be weak at {item}: {kpa} kPa, but it needs {needed} kPa. Raise the tank or ask about a pressure pump."),
    "high_velocity": ("P-SUP-02", WARNING, "Water moves at {speed} m/s in pipe {segment}. The limit is {limit} m/s."),
    "hot_pipe_not_rated": ("P-SUP-03", CRITICAL, "{material} pipe is not made for hot water. Choose a hot water pipe."),
    "geyser_no_relief": ("P-HTR-01", CRITICAL, "No pressure-relief valve is recorded for {item}. Without one, a geyser can burst."),
    "drain_slope": ("P-DRN-01", WARNING, "Drain slope is 1 in {slope}. It should be between 1 in {steepest} and 1 in {flattest}."),
    "drain_velocity": ("P-DRN-01", WARNING, "Waste moves at {speed} m/s in drain {segment}. The limit is {limit} m/s."),
    "drain_shrinks": ("P-DRN-02", CRITICAL, "Drain {segment} gets smaller on its way down."),
    "drain_too_deep": ("P-DRN-03", CRITICAL, "The drain to {stack} needs {depth} mm below the floor. Only {limit} mm is allowed. Move the drain pipe closer."),
    "trap_missing": ("P-DRN-04", WARNING, "{item} has no trap, so bad smell can come up."),
    "vent_needed": ("P-DRN-04", WARNING, "{item} is {length} mm from the drain pipe. Beyond {limit} mm it needs an air pipe, or a closer drain."),
    "tank_small": ("P-TNK-01", WARNING, "The tank holds {litres} litres. This home needs {needed} litres."),
    "tank_weight": ("P-TNK-02", INFO, "The water in the tank weighs {kg} kg. Ask a structural engineer to check the roof."),
    "drain_not_sized": ("PLAN-DRN-01", WARNING, "No listed drain pipe is large enough for drain {segment}."),
    "pump_no_tank": ("PLAN-PMP-01", CRITICAL, "There is a pump but no overhead tank for it to fill. Add one."),
    "pump_to_choose": ("PLAN-PMP-02", INFO, "The pump must give {flow} litres a minute at a height of {head} m. Match both numbers with the maker's chart."),
    "min_pressure_assumed": ("X-STD-01", INFO, "The water pressure each tap needs was assumed for {count} items. Check the maker's paper."),
    **{k: MESSAGES[k] for k in ("rooms_overlap", "outside_its_room", "outside_rooms", "unverified_parameters")},
}


def _near(value, limit, places):
    """Rounded away from the limit, so a message never shows a failed value equal to it."""
    return value.quantize(Decimal(places), rounding=ROUND_CEILING if value > limit else ROUND_FLOOR)


def warnings(plan, net, demand, pump, lines, settings, params):
    """Every rule runs on the finished results. Returns the list, most serious first."""
    say = lambda key, elements=(), **values: out.append(warn(key, elements, PLUMBING, **values))
    out = []
    items = plan["items"]
    for key, values, elements in plan["notes"]:
        say(key, elements, **values)
    if not plan["fixtures"]:
        say("no_fixtures")
    elif not plan["tank"]:
        say("no_tank", list(plan["fixtures"]))
    drained = [i for i, f in plan["fixtures"].items() if f["drained"]]
    if drained and not plan["stacks"]:
        say("no_stack", drained, count=len(drained))
    for f in net["fixtures"] + net["geysers"]:
        if f["status"] == FAIL:
            say("low_pressure", [f["id"]], item=f["id"], kpa=_near(f["kPa"], f["neededKPa"], "0.1"), needed=f["neededKPa"])
    fastest = params.num("supply.max_velocity_ms")
    for i, p in net["supply"].items():
        if p["sizeMm"] and p["velocity"] > fastest:
            say("high_velocity", [i, *p["direct"]], segment=i, speed=_near(p["velocity"], fastest, "0.01"), limit=fastest)
    if net["hotRejected"]:
        say("hot_pipe_not_rated", net["hotRejected"], material=net["hotMaterial"])
    for g in plan["geysers"].values():
        if not g["relief"]:
            say("geyser_no_relief", [g["id"]], item=g["id"])
    drains = net["drains"]
    sloped = {}
    for i, p in drains.items():
        for name, status, value, limit in p["checks"]:
            if status != FAIL:
                continue
            if name == "drain-slope":
                sloped.setdefault(value, []).append(i)
            elif name == "drain-velocity":
                say("drain_velocity", [i, *p["served"]], segment=i, speed=_near(value, limit, "0.01"), limit=limit)
            elif name == "drain-not-smaller":
                say("drain_shrinks", [i], segment=i)
            elif name == "drain-size":
                say("drain_not_sized", [i, *p["served"]], segment=i)
    for slope, ids in sloped.items():
        say("drain_slope", ids, slope=slope, steepest=params.num("drain.slope_1_in_steepest"), flattest=params.num("drain.slope_1_in_flattest"))
    for s in plan["stacks"]:  # one message per stack, for its deepest pipe
        deep = [(v, i, limit) for i, p in drains.items() if p["stack"] == s for name, status, v, limit in p["checks"] if name == "drain-depth" and status == FAIL]
        if deep:
            v, i, limit = max(deep, key=lambda d: d[0])
            say("drain_too_deep", [s, i, *drains[i]["served"]], stack=s, depth=v, limit=limit)
    for i in drained:
        if not plan["fixtures"][i]["trap"]:
            say("trap_missing", [i], item=i)
    for i, length, limit, status in net["vents"]:
        if status == FAIL:
            say("vent_needed", [i], item=i, length=length, limit=limit)
    if demand["tankCheck"] == FAIL:
        say("tank_small", [plan["tank"]["id"]], litres=demand["tankLitres"], needed=demand["tankNeededLitres"])
    if plan["tank"] and demand["tankWaterKg"]:
        say("tank_weight", [plan["tank"]["id"]], kg=demand["tankWaterKg"])
    if plan["pump"] and not plan["tank"]:
        say("pump_no_tank", [plan["pump"]["id"]])
    if pump:
        say("pump_to_choose", [pump["id"]], flow=pump["ask"]["litresPerMinute"], head=pump["ask"]["headM"])
        if pump["velocity"] > fastest:
            say("high_velocity", [*net["rise"].pipes, pump["id"]], segment=pump["id"], speed=_near(pump["velocity"], fastest, "0.01"), limit=fastest)
    assumed = [i for i, f in items.items() if f.get("minAssumed")]
    if assumed:
        say("min_pressure_assumed", assumed, count=len(assumed))
    out += price_warnings(lines, settings, params)
    say("unverified_parameters", count=sum(p["verification"] != "user_input" for p in params.report()))
    return sorted(out, key=lambda w: ORDER[w["severity"]])


def check_results(plan, net, demand, pump):
    """(check, status) for every check, including those that could not run."""
    drained = [f for f in plan["fixtures"].values() if f["drained"]]
    out = [("pressure", f["status"]) for f in net["fixtures"] + net["geysers"]]
    out += [("velocity", PASS if p["velocity"] <= net["velocityLimit"] else FAIL) for p in net["supply"].values() if p["sizeMm"]]
    out += [("hot-pipe-rating", FAIL if i in net["hotRejected"] else PASS) for i, p in net["supply"].items() if p["hot"]]
    out += [("geyser-relief", PASS if g["relief"] else FAIL) for g in plan["geysers"].values()]
    out += [(name, status) for p in net["drains"].values() for name, status, _, _ in p["checks"]]
    out += [("drain-end", PASS if plan["stacks"] else FAIL) for _ in drained]
    out += [("trap", PASS if f["trap"] else FAIL) for f in drained]
    out += [("vent", status) for *_, status in net["vents"]]
    out.append(("tank-size", demand["tankCheck"]))
    if pump:
        out += [("velocity", PASS if pump["velocity"] <= net["velocityLimit"] else FAIL), ("pump-choice", pump["status"])]
    return out + [(name, NOT_EVALUATED) for name in ("tank-structure", "clearance-from-wiring")]
