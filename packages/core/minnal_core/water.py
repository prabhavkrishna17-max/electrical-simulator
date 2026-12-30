"""Water supply formulas: docs/07 sections 7.1 to 7.4 and 7.6. Decimals throughout; pressure pipes only."""
from decimal import ROUND_CEILING, Decimal
from math import isqrt

from .base import InputError, ceil, trace

PI = Decimal("3.141592653589793238462643383")
LITRES_PER_M3 = Decimal(1000)


# --- 7.1 demand and storage ---

def daily_demand(people, litres):
    """PLB-01."""
    return people * litres


def storage(daily, days_between, reserve_days):
    """PLB-02."""
    return daily * (days_between + reserve_days)


def tank_choice(needed, sizes):
    """PLB-03: the smallest listed tank that holds enough, or several of the largest. Returns (size, count)."""
    if needed <= 0 or not sizes:
        return None, 0
    one = next((s for s in sorted(sizes) if s >= needed), None)
    return (one, 1) if one else (max(sizes), ceil(needed / max(sizes)))


# --- 7.2 pump ---

def pump_flow(litres, minutes):
    """PLB-10, in L/s."""
    if minutes <= 0:
        raise InputError("The time to fill the tank must be more than zero")
    return litres / (minutes * 60)


def pump_input_watts(flow_lps, head_m, efficiency, kpa_per_m):
    """PLB-12: P = rho g Q H / efficiency. L/s times kPa is watts."""
    if not 0 < efficiency <= 1:
        raise InputError("The pump efficiency must be above 0 and at most 1")
    return flow_lps * head_m * kpa_per_m / efficiency


def round_up(value, step):
    """To a whole number of steps, so a pump is never asked for less than it must do."""
    return value.quantize(Decimal(step), rounding=ROUND_CEILING)


# --- 7.4 pipes ---

def velocity(flow_lps, bore_mm):
    """PLB-30, in m/s."""
    d = bore_mm / 1000
    return 4 * flow_lps / LITRES_PER_M3 / (PI * d * d)


def friction_gradient(flow_lps, bore_mm, c):
    """PLB-31 (Hazen-Williams) for one metre of pipe, in metres of head."""
    if not flow_lps:
        return Decimal(0)
    if c <= 0:
        raise InputError("The Hazen-Williams C must be more than zero")
    p = Decimal("1.852")
    return Decimal("10.67") * (flow_lps / LITRES_PER_M3) ** p / (c ** p * (bore_mm / 1000) ** Decimal("4.8704"))


def friction(length_m, flow_lps, bore_mm, c):
    """PLB-31, in metres of head."""
    return length_m * friction_gradient(flow_lps, bore_mm, c)


def probable_flow(flows, simultaneity):
    """7.4 step 2. "root": the square root of the number installed run together (IS 12183-1:1987, 4.4.4),
    rounded up, taking the largest flows. A number: that share of the total. Never below the largest flow."""
    if not flows:
        return Decimal(0)
    if simultaneity == "root":
        return sum(sorted(flows, reverse=True)[:isqrt(len(flows) - 1) + 1], Decimal(0))
    return max(max(flows), sum(flows, Decimal(0)) * simultaneity)


# --- 7.6 hot water ---

def heating_seconds(litres, rise_k, watts, efficiency, kg_per_litre, heat):
    """t = m x 4186 x dT / (P x efficiency)."""
    if watts <= 0 or not 0 < efficiency <= 1:
        raise InputError("A geyser needs watts above zero and an efficiency above 0 and at most 1")
    return litres * kg_per_litre * heat * rise_k / (watts * efficiency)


# --- sizing a tree of pipes from the tank ---

def size_supply(pipes, routes, data):
    """Smallest bores that keep PLB-30 below the limit, then larger ones on the paths that lack pressure.

    pipes: {ID: {"parent", "flows", "lengthM", "diameters", "bores": {size: bore}}}, parents first; adds
    sizeMm, flowLps, velocity, equivalentM and headLossM to each. routes: [{"path": [IDs], "staticM", "neededM"}].
    A pipe is never smaller than the ones it feeds."""
    order = list(pipes)
    gradients = {}

    def loss(p, size):
        bore = p["bores"][size]
        key = p["flowLps"], bore
        if key not in gradients:
            gradients[key] = friction_gradient(p["flowLps"], bore, data["c"])
        return (p["lengthM"] + p["diameters"] * bore / 1000) * gradients[key]

    def settle(i, size):
        p = pipes[i]
        p["sizeMm"], p["headLossM"] = size, loss(p, size)

    for i in reversed(order):  # children first, so a parent can match them
        p = pipes[i]
        p["flowLps"] = probable_flow(p["flows"], data["simultaneity"])
        sizes = sorted(p["bores"])
        least = max(p.get("least", 0), sizes[0])
        settle(i, next((s for s in sizes if s >= least and velocity(p["flowLps"], p["bores"][s]) <= data["limit"]), sizes[-1]))
        if p["parent"]:
            up = pipes[p["parent"]]
            if up["bores"] == p["bores"]:
                up["least"] = max(up.get("least", 0), p["sizeMm"])
    left = lambda r: r["staticM"] - r["neededM"] - sum(pipes[i]["headLossM"] for i in r["path"])
    best = lambda r: r["staticM"] - r["neededM"] - sum(loss(pipes[i], max(pipes[i]["bores"])) for i in r["path"])
    fixable = [r for r in routes if best(r) >= 0]
    while fixable:
        worst = min(fixable, key=left)
        if left(worst) >= 0:
            break
        i = max((i for i in worst["path"] if pipes[i]["sizeMm"] < max(pipes[i]["bores"])), key=lambda i: pipes[i]["headLossM"])
        size = min(s for s in pipes[i]["bores"] if s > pipes[i]["sizeMm"])
        while i and size in pipes[i]["bores"] and pipes[i]["sizeMm"] < size:
            settle(i, size)
            i = pipes[i]["parent"]
    for p in pipes.values():
        bore = p["bores"][p["sizeMm"]]
        p["velocity"], p["equivalentM"] = velocity(p["flowLps"], bore), p["diameters"] * bore / 1000


def supply_trace(i, p, spec, data):
    bore = p["bores"][p["sizeMm"]]
    return [
        trace(f"flow:{i}", p["flowLps"], "L/s", "SUPPLY-FLOW", [(e, f) for e, f in p["served"].items()], [("supply.simultaneity", data["simultaneity"])]),
        trace(f"velocity:{i}", p["velocity"], "m/s", "PLB-30", [("flowLps", p["flowLps"]), (f"{spec} bore mm", bore)], [("supply.max_velocity_ms", data["limit"])]),
        trace(f"loss:{i}", p["headLossM"], "m", "PLB-31", [("flowLps", p["flowLps"]), (f"{spec} bore mm", bore), ("lengthM", p["lengthM"]), ("fittings as metres of pipe (PLB-32)", p["equivalentM"])],
              [("supply.hazen_williams_c", data["c"]), ("supply.fitting_diameters", p["diameters"])])]
