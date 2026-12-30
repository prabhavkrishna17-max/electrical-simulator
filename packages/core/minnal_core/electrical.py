"""Electrical formulas, circuit grouping and wire sizing: docs/06.
Plain formulas take and return Decimals, so each can be checked by hand."""
from collections import Counter
from decimal import Decimal

from .base import FAIL, NOT_EVALUATED, PASS, InputError, ceil, dec, metres, trace

ONE, ZERO, ROOT3 = Decimal(1), Decimal(0), Decimal(3).sqrt()
LIGHTING_TYPES = ("light", "fan", "exhaust", "tv", "socket6")


# --- formulas ---------------------------------------------------------------

def current(watts, volts, pf, phases=1):
    """ELEC-03."""
    return watts / ((ROOT3 if phases == 3 else ONE) * volts * pf)


def apparent_power(loads):
    """docs/06 6.1: add real and reactive power, never currents. loads: [(watts, pf)]. Returns (P, S)."""
    p = sum((w for w, _ in loads), ZERO)
    q = sum((w * (1 - pf * pf).sqrt() / pf for w, pf in loads), ZERO)
    return p, (p * p + q * q).sqrt()


def ambient_factor(ambient, table_ambient, conductor_max):
    """ELEC-11."""
    if ambient >= conductor_max:
        raise InputError("The ambient temperature must be below the conductor's maximum temperature")
    return ((conductor_max - ambient) / (conductor_max - table_ambient)).sqrt()


def capacity(tabulated, ca, cg, ci=ONE):
    """ELEC-10: Iz = It x Ca x Cg x Ci."""
    return tabulated * ca * cg * ci


def hot_resistance(r20, alpha, theta):
    """ELEC-12: R20 x (1 + alpha x (theta - 20))."""
    return r20 * (1 + alpha * (theta - 20))


def voltage_drop(amps, length_mm, ohm_per_km, pf, phases=1):
    """ELEC-12, reactance ignored. length_mm is one way."""
    return (ROOT3 if phases == 3 else 2) * amps * metres(length_mm) / 1000 * ohm_per_km * pf


def withstand_i2t(size_mm2, k):
    """ELEC-13: (k x S)^2 in A2s."""
    return (k * size_mm2) ** 2


def max_electrode_resistance(touch_voltage, trip_amps):
    """ELEC-14 with a local electrode: RA x IdN <= 50 V."""
    return touch_voltage / trip_amps


def ways_needed(module_widths, spare_ratio):
    """docs/06 6.7. Returns (used, needed)."""
    used = sum(module_widths)
    return used, used + ceil(Decimal(used) * spare_ratio)


def fill_percent(cables, conduit_inner_mm):
    """docs/06 6.6: cables is [(outer diameter mm, count)]. Pi cancels out."""
    return sum(d * d * n for d, n in cables) / (conduit_inner_mm * conduit_inner_mm) * 100


def conduit_size(counts, table, offered, *, outer_mm=None, inner_mm=None, max_fill=None):
    """Smallest offered conduit for {wire size: count}. Returns a dict with status and the rule used.
    One wire size: the counting table. Mixed sizes: the fill rule if every diameter is known; otherwise
    the largest wire's row for the total count, and the check stays not_evaluated."""
    total, biggest = sum(counts.values()), max(counts, key=Decimal)
    offered = sorted(offered)
    if len(counts) > 1 and max_fill and all((outer_mm or {}).get(w) for w in counts) and all((inner_mm or {}).get(d) for d in offered):
        fills = {d: fill_percent([(outer_mm[w], n) for w, n in counts.items()], inner_mm[d]) for d in offered}
        fit = next((d for d in offered if fills[d] <= max_fill), None)
        size = fit or offered[-1]
        return {"sizeMm": size, "status": PASS if fit else FAIL, "rule": "fill", "value": fills[size], "limit": max_fill}
    row = table.get(biggest, {})
    fit = next((d for d in offered if total <= row.get(str(d), 0)), None)
    size = fit or offered[-1]
    status = NOT_EVALUATED if len(counts) > 1 or not row else PASS if fit else FAIL
    rule = "count" if len(counts) == 1 else "count_of_largest_wire_size"
    return {"sizeMm": size, "status": status, "rule": rule, "value": total, "limit": row.get(str(size)), "fits": bool(fit) if row else None}


# --- circuits ---------------------------------------------------------------

def is_dedicated(c, params):
    return c["type"] in params.value("circuit.dedicated_types")


def circuit_kind(points, params):
    if all(p["type"] in LIGHTING_TYPES for p in points):
        return "lighting"
    return "dedicated" if len(points) == 1 and is_dedicated(points[0], params) else "power"


def limits(kind, params):
    """(max points, max watts) for a shared circuit."""
    if kind == "lighting":
        return "circuit.lighting.max_points", "circuit.lighting.max_watts"
    return "circuit.power.max_outlets", "circuit.power.max_watts"


def group(points, boards, params):
    """docs/06 6.3. Circuits set by the user are kept. The rest: large appliances alone; lights, fans and
    6 A sockets by board or room, joined to the nearest circuit with space; 16 A sockets with the nearest one. Never across floors."""
    fixed = {}
    for p in points:
        chosen = p["circuit"] or (boards[p["board"]]["circuit"] if p["board"] else None)
        if chosen:
            fixed.setdefault(chosen, []).append(p)

    def fits(kind, members, extra):
        n, w = (params.num(k) for k in limits(kind, params))
        both = members + extra
        return len(both) <= n and sum(p["watts"] for p in both) <= w

    taken = {p["id"] for members in fixed.values() for p in members}
    free = [p for p in points if p["id"] not in taken]
    gap = lambda some, more: min(abs(p["x"] - q["x"]) + abs(p["y"] - q["y"]) for p in some for q in more)
    lighting = [p for p in free if p["type"] in LIGHTING_TYPES]
    board_in = {boards[p["board"]]["room"]: p["board"] for p in reversed(lighting) if p["board"]}
    units = {}
    for p in sorted(lighting, key=lambda p: p["board"] is None):
        board = p["board"] or board_in.get(p["room"])  # a loose socket joins its room's switchboard circuit
        units.setdefault((p["floor"], board or p["room"], bool(board)), []).append(p)
    light = []
    for (floor, _, _), unit in units.items():
        same = [m for m in light if m[0]["floor"] == floor and fits("lighting", m, unit)]
        if same:
            min(same, key=lambda m: gap(unit, m)).extend(unit)
            continue
        members = []
        light.append(members)
        for p in unit:
            if members and not fits("lighting", members, [p]):
                members = []
                light.append(members)
            members.append(p)
    power, alone = [], []
    for p in free:
        if p["type"] in LIGHTING_TYPES:
            continue
        if is_dedicated(p, params):
            alone.append([p])
            continue
        near = [m for m in power if m[0]["floor"] == p["floor"] and fits("power", m, [p])]
        if near:
            min(near, key=lambda m: gap([p], m)).append(p)
        else:
            power.append([p])
    auto = light + power + alone
    names = (f"C{i}" for i in range(1, len(points) + len(fixed) + 1) if f"C{i}" not in fixed)
    circuits = [(cid, "user", m) for cid, m in fixed.items()] + [(cid, "auto", m) for cid, m in zip(names, auto)]
    return [{"id": cid, "grouping": how, "kind": circuit_kind(m, params), "members": m} for cid, how, m in circuits]


def design_current(circuit, volts, params):
    """ELEC-03. A shared circuit is designed for at least its planning limit (docs/15 step 6), because
    anything may be plugged in or added later; an appliance on its own circuit uses its own watts."""
    cid = circuit["id"]
    watts, va = apparent_power([(p["watts"], p["pf"]) for p in circuit["members"]])
    amps, pf, used = (va / volts, watts / va, []) if va else (ZERO, ONE, [])
    design = watts
    if circuit["kind"] != "dedicated":
        key = limits(circuit["kind"], params)[1]
        limit, limit_pf = params.num(key), params.num("load.power_factor.default")
        if current(limit, volts, limit_pf) >= amps:
            design, pf, amps = limit, limit_pf, current(limit, volts, limit_pf)
            used = [(key, limit), ("load.power_factor.default", limit_pf)]
    return {"connectedW": watts, "designW": design, "powerFactor": pf, "designCurrentA": amps, "traces": [
        trace(f"load:{cid}:connected", watts, "W", "ELEC-01", [(p["id"], p["watts"]) for p in circuit["members"]]),
        trace(f"load:{cid}:designCurrent", amps, "A", "ELEC-03", [("watts", design), ("volts", volts), ("powerFactor", pf)], used)]}


def check(id, formula, status, value=None, limit=None, unit=None, inputs=(), parameters=(), reason=None):
    return {"id": id, "status": status, "value": value, "limit": limit, "unit": unit, "reason": reason,
            "trace": trace(f"check:{id}", value, unit, formula, inputs, parameters)}


def published_capacity(size, params):
    """The most cautious published value for a size: (parameter ID, amps) or None."""
    found = [(k, dec(params.table(k)[size])) for k in ("cable.capacity.is3961", "cable.capacity.makers") if size in params.table(k)]
    return min(found, key=lambda f: f[1]) if found else None


def correction_factors(circuits_together, params):
    """[(parameter ID, factor)] for Ca, Cg and Ci. Cg is None when no value is published."""
    ambient = params.num("cable.ambient_c")
    listed = params.table("cable.ambient_factor").get(format(ambient.normalize(), "f"))
    ca = ("cable.ambient_factor", dec(listed)) if listed else (
        "cable.ambient_c", ambient_factor(ambient, params.num("cable.table_ambient_c"), params.num("cable.conductor_max_c")))
    cg = params.table("cable.grouping_factor").get(str(circuits_together))
    return [ca, ("cable.grouping_factor", dec(cg) if cg else None), ("cable.insulation_factor", params.num("cable.insulation_factor"))]


def size_circuit(load, kind, length_mm, circuits_together, volts, sizes, breakers, params):
    """6.4: smallest wire that passes every test that can run, for the smallest breaker that suits the load.
    load is design_current()'s result. Returns breakerA, wireMm2, decidingTest, voltage drop and checks."""
    ib, pf = load["designCurrentA"], load["powerFactor"]
    least = (f"breaker.minimum.{kind}", params.num(f"breaker.minimum.{kind}"))
    breaker = next((b for b in sorted(breakers) if b >= ib and b >= least[1]), None)
    factors = correction_factors(circuits_together, params)
    limit = f"voltage_drop.max_percent.{'lighting' if kind == 'lighting' else 'other'}"
    limit = (limit, params.num(limit))
    alpha, theta = params.num("cable.temperature_coefficient"), params.num("cable.conductor_max_c")

    def test(size):
        cap, r20 = published_capacity(size, params), params.table("cable.resistance_20c").get(size)
        iz = capacity(cap[1], *(f for _, f in factors)) if cap and all(f is not None for _, f in factors) else None
        overload = check("ELEC-10", "ELEC-10", NOT_EVALUATED if iz is None else PASS if breaker and breaker <= iz else FAIL,
                         breaker, iz, "A", [("Ib", ib), ("In", breaker), ("wireMm2", size), ("circuitsTogether", circuits_together)],
                         ([cap] if cap else []) + factors, None if iz is not None else "no_published_capacity_or_grouping_factor")
        if r20 is None:
            return overload, check("ELEC-12", "ELEC-12", NOT_EVALUATED, reason="no_resistance_data"), None
        hot = hot_resistance(dec(r20), alpha, theta)
        volts_lost = voltage_drop(ib, length_mm, hot, pf)
        percent = volts_lost / volts * 100
        return overload, check("ELEC-12", "ELEC-12", PASS if percent <= limit[1] else FAIL, percent, limit[1], "%",
                               [("Ib", ib), ("oneWayMm", length_mm), ("ohmPerKmHot", hot), ("powerFactor", pf), ("volts", volts)],
                               [("cable.resistance_20c", dec(r20)), ("cable.temperature_coefficient", alpha), limit]), volts_lost

    deciding = "smallest_wire_offered"
    for size in sorted(sizes, key=Decimal):
        overload, drop, volts_lost = test(size)
        failed = [c["id"] for c in (overload, drop) if c["status"] != PASS]
        if not failed:
            break
        deciding = " and ".join(failed)
    return {
        "breakerA": breaker, "wireMm2": size, "passed": not failed,
        "decidingTest": deciding if not failed else None,
        "capacityA": overload["limit"], "voltageDropV": volts_lost, "voltageDropPercent": drop["value"],
        "checks": [
            check("ELEC-10-breaker", "ELEC-10", PASS if breaker else FAIL, ib, breaker, "A", [("Ib", ib), ("In", breaker)], [least]),
            overload, drop],
    }


def short_circuit_check(size, supply, params):
    """ELEC-13. Needs the breaker's let-through energy at the supply's fault level."""
    limit = withstand_i2t(dec(size), params.num("cable.short_circuit_k"))
    through = supply.get("letThroughA2s")
    used = [("cable.short_circuit_k", params.num("cable.short_circuit_k"))]
    if through is None:
        return check("ELEC-13", "ELEC-13", NOT_EVALUATED, None, limit, "A2s", [("wireMm2", size)], used, "fault_level_unknown")
    through = dec(through, "supply.letThroughA2s")
    return check("ELEC-13", "ELEC-13", PASS if through <= limit else FAIL, through, limit, "A2s", [("wireMm2", size)], used)


# --- nets -------------------------------------------------------------------

def build_nets(circuit, two_way, at, db_node, colours):
    """docs/05 5.3 with neutral and earth looped at the switchboard (D8). at: {component ID: node ID}."""
    cid, members, nets = circuit["id"], circuit["members"], []

    def net(name, role, group, ends):
        nodes = [db_node if e == "db" else at[e] for e in ends]
        nets.append({"id": f"{cid}.{name}", "circuit": cid, "role": role, "group": group, "colour": colours[group],
                     "terminals": nodes, "elements": ends, "ends": len(ends)})

    by_board = {}
    for p in members:
        if p["board"]:
            by_board.setdefault(p["board"], []).append(p["id"])
    fed = ["db", *by_board, *(p["id"] for p in members if not p["board"])]
    net("L_in", "live_in", "phase", fed)
    net("N_in", "neutral_in", "neutral", fed)
    net("E_in", "earth_in", "earth", fed)
    for board, points in by_board.items():
        net(f"N_out.{board}", "neutral_out", "neutral", [board, *points])
        net(f"E_out.{board}", "earth_out", "earth", [board, *points])
        for p in points:
            last = board
            if p in two_way:
                last = two_way[p]
                net(f"T1.{p}", "strapper", "phase", [board, last])
                net(f"T2.{p}", "strapper", "phase", [board, last])
            net(f"SL.{p}", "switched_live", "phase", [last, p])
    return nets


def longest_run(circuit, two_way, at, db_node, graph):
    """One-way length used for voltage drop: (mm, component ID) of the farthest point along its live wire."""
    def stops(p):
        via = [at[p["board"]]] if p["board"] else []
        if p["id"] in two_way:
            via.append(at[two_way[p["id"]]])
        return db_node, *via, at[p["id"]]
    return max(((graph.path_length(*stops(p)), p["id"]) for p in circuit["members"]), key=lambda r: r[0])


def share_conduits(circuits, wires, graph, params, offered):
    """Which circuits run in one conduit. Pairs, longest shared run first, but only where neither wire has to
    grow and every shared piece still fits. wires: {circuit ID: {segment: conductors}}; each circuit has
    'sized' (alone) and 'sizedPair'. At most two together, because no grouping factor is published in the
    docs for three. Returns {circuit ID: conduit group name}."""
    group = {c["id"]: c["id"] for c in circuits}
    if params.num("conduit.max_circuits") < 2:
        return group
    table, largest = params.table("conduit.max_wires"), str(max(offered))
    ok = [c for c in circuits if c["sized"]["passed"] and c["sizedPair"]["passed"]
          and c["sized"]["wireMm2"] == c["sizedPair"]["wireMm2"]]
    pairs = []
    for i, a in enumerate(ok):
        for b in ok[i + 1:]:
            size = a["sized"]["wireMm2"]
            shared = wires[a["id"]].keys() & wires[b["id"]].keys()
            room = table.get(size, {}).get(largest, 0)
            if shared and size == b["sized"]["wireMm2"] and all(wires[a["id"]][s] + wires[b["id"]][s] <= room for s in shared):
                pairs.append((-sum(graph.length[s] for s in shared), a["id"], b["id"]))
    pairs.sort(key=lambda p: p[0])
    for _, a, b in pairs:
        if group[a] == a and group[b] == b:
            group[a] = group[b] = f"{a}+{b}"
    return group


def conductor_counts(nets):
    """{segment: number of conductors} for nets that already have segments."""
    return Counter(s for n in nets for s in n["segments"])
