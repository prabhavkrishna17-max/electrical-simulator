"""Warnings: docs/09. IDs beginning PLAN- are planner checks that docs/09 does not list yet."""
from datetime import timedelta

from .base import FAIL, NOT_EVALUATED, PASS, iso_date, non_negative, text

INFO, WARNING, CRITICAL = "information", "warning", "critical"

# key: (rule ID, severity, short English). The UI translates by key and params.
MESSAGES = {
    "no_db": ("E-CON-01", CRITICAL, "There is no main board (DB). Add one to get wires and material."),
    "no_points": ("E-CON-02", INFO, "There are no lights, fans or sockets yet."),
    "no_switch": ("E-CON-02", WARNING, "{point} has no switch. Choose a switchboard for it."),
    "board_missing": ("E-CON-02", WARNING, "{point} points to switchboard {board}, which is not in the plan."),
    "board_unused": ("E-CON-02", WARNING, "Switchboard {board} controls nothing."),
    "board_other_floor": ("PLAN-GEO-03", INFO, "{point} is switched from another floor. Check that this is what you want."),
    "board_in_bathroom": ("E-LOC-01", CRITICAL, "{item} is inside {room}. Move it out of the bathroom."),
    "socket_in_bathroom": ("E-LOC-01", CRITICAL, "{item} is a socket inside {room}. Move it out, or ask an electrician where it may go."),
    "shared_large_appliance": ("E-CIR-02", WARNING, "{item} shares circuit {circuit}. It should have its own circuit."),
    "circuit_too_many_points": ("E-CIR-01", WARNING, "Circuit {circuit} has {points} points. The planning limit is {limit}."),
    "circuit_too_many_watts": ("E-CIR-01", WARNING, "Circuit {circuit} carries {watts} W. The planning limit is {limit} W."),
    "wire_too_small": ("E-CAB-01", CRITICAL, "No listed wire suits circuit {circuit} with its breaker. The wire could overheat."),
    "breaker_too_small": ("E-CAB-01", CRITICAL, "Circuit {circuit} needs {amps} A, more than any listed breaker."),
    "voltage_drop": ("E-CAB-02", WARNING, "Circuit {circuit} loses {percent}% of its voltage. The limit is {limit}%. The run is too long."),
    "short_circuit": ("E-CAB-03", CRITICAL, "The wire of circuit {circuit} may not survive a short circuit."),
    "fault_level_unknown": ("E-CAB-04", INFO, "Short circuit was not checked, because the supply fault level is not known."),
    "earth_not_measured": ("E-EAR-02", INFO, "Earthing was not checked. It must be measured at the house."),
    "conduit_full": ("E-CND-01", WARNING, "{wires} wires do not fit in one {size} mm pipe ({limit} allowed). Add a second pipe."),
    "conduit_not_checked": ("E-CND-01", INFO, "Pipe filling was not fully checked where wire sizes are mixed or no table value exists."),
    "rccb_not_sized": ("PLAN-RCD-01", WARNING, "The total is {amps} A, more than any listed RCCB. An electrician must choose it or split the load."),
    "one_rccb": ("PLAN-RCD-02", INFO, "One RCCB protects the whole house, so one fault turns everything off. Consider two or more."),
    "db_not_sized": ("PLAN-DB-01", WARNING, "The main board needs {ways} ways, more than any listed board."),
    "accessory_overloaded": ("PLAN-ACC-01", CRITICAL, "{item} draws {amps} A, more than its {rating} A socket or switch."),
    "sanctioned_load_unknown": ("E-SUP-01", INFO, "Tell us the sanctioned load on your electricity bill. It was not checked."),
    "sanctioned_load_exceeded": ("E-SUP-01", WARNING, "The house may need {demand} W, but the sanctioned load is {limit} W."),
    "demand_factor_default": ("X-STD-01", INFO, "All items are counted as running together, because no use factor was given."),
    "watts_assumed": ("X-STD-01", INFO, "Watts were assumed for {count} items. Check the label on each appliance."),
    "unverified_parameters": ("X-STD-01", INFO, "{count} engineering values are not yet verified by an engineer."),
    "room_without_light": ("PLAN-ROOM-01", WARNING, "{room} has no light."),
    "rooms_overlap": ("PLAN-GEO-01", WARNING, "{a} and {b} overlap."),
    "outside_its_room": ("PLAN-GEO-02", WARNING, "{item} is outside {room}."),
    "outside_rooms": ("PLAN-GEO-02", WARNING, "{item} is not in any room."),
    "price_missing": ("X-PRI-01", WARNING, "{count} prices are missing, so the total is incomplete."),
    "price_old": ("X-PRI-02", WARNING, "The price of {item} is older than {days} days."),
    "price_age_unknown": ("X-PRI-02", INFO, "Price age was not checked for {count} prices."),
}
ORDER = {CRITICAL: 0, WARNING: 1, INFO: 2}


def warn(key, elements=(), messages=MESSAGES, **values):
    rule, severity, message = messages[key]
    values = {k: v if isinstance(v, (int, str)) else text(v) for k, v in values.items()}
    return {"id": rule, "severity": severity, "key": key, "params": values,
            "message": message.format(**values), "elements": list(elements)}


def warnings(plan, circuits, segments, load, protection, lines, settings, params):
    """Every rule runs on the finished results. Returns the list, most serious first."""
    out = [warn(key, elements, **values) for key, values, elements in plan["notes"]]
    parts, rooms = plan["components"].values(), plan["rooms"]
    points = [c for c in parts if "watts" in c]
    if not plan["db"]:
        out.append(warn("no_db"))
    if not points:
        out.append(warn("no_points"))
    missing_board = {e for w in out if w["key"] == "board_missing" for e in w["elements"]}
    used_boards = {c["board"] for c in points} | set(plan["twoWay"].values())
    for c in parts:
        room = rooms.get(c["room"])
        if c["type"] in ("light", "fan", "exhaust") and not c["board"] and c["id"] not in missing_board:
            out.append(warn("no_switch", [c["id"]], point=c["id"]))
        if c["type"] == "switchboard" and c["id"] not in used_boards:
            out.append(warn("board_unused", [c["id"]], board=c["id"]))
        if room and room["use"] == "bath":
            if c["type"] in ("db", "switchboard"):
                out.append(warn("board_in_bathroom", [c["id"], room["id"]], item=c["id"], room=room["name"]))
            elif c["type"] in ("tv", "socket6", "socket16"):
                out.append(warn("socket_in_bathroom", [c["id"], room["id"]], item=c["id"], room=room["name"]))
    lit = {c["room"] for c in parts if c["type"] == "light"}
    out += [warn("room_without_light", [r["id"]], room=r["name"]) for r in rooms.values() if r["id"] not in lit]

    dedicated = params.value("circuit.dedicated_types")
    for c in circuits:
        cid, where = c["id"], [c["id"], *c["points"]]
        if len(c["points"]) > 1:
            out += [warn("shared_large_appliance", [p, cid], item=p, circuit=cid) for p in c["points"] if plan["components"][p]["type"] in dedicated]
        for k in c["checks"]:
            if k["status"] != FAIL:
                continue
            v, limit = k["value"], k["limit"]
            if k["id"] == "circuit-points":
                out.append(warn("circuit_too_many_points", where, circuit=cid, points=v, limit=limit))
            elif k["id"] == "circuit-watts":
                out.append(warn("circuit_too_many_watts", where, circuit=cid, watts=v, limit=limit))
            elif k["id"] == "ELEC-10-breaker":
                out.append(warn("breaker_too_small", where, circuit=cid, amps=round(v, 1)))
            elif k["id"] == "ELEC-10" and c["breakerA"]:
                out.append(warn("wire_too_small", where, circuit=cid))
            elif k["id"] == "ELEC-12":
                out.append(warn("voltage_drop", where, circuit=cid, percent=round(v, 2), limit=limit))
            elif k["id"] == "ELEC-13":
                out.append(warn("short_circuit", where, circuit=cid))
    if any(k["id"] == "ELEC-13" and k["status"] == NOT_EVALUATED for c in circuits for k in c["checks"]):
        out.append(warn("fault_level_unknown"))
    if circuits:
        out.append(warn("earth_not_measured"))
    pipes = [k for s in segments for k in s["conduits"]]
    for k in pipes:
        if k["status"] == FAIL or k["fits"] is False:
            out.append(warn("conduit_full", [k["segment"], *k["circuits"]], wires=k["conductors"], size=k["sizeMm"],
                            limit=k["limit"]))
    unchecked = [k["segment"] for k in pipes if k["status"] == NOT_EVALUATED]
    if unchecked:
        out.append(warn("conduit_not_checked", unchecked))
    for p, amps, rating in protection.get("overloadedAccessories", ()):
        out.append(warn("accessory_overloaded", [p], item=p, amps=round(amps, 1), rating=rating))
    if protection.get("rccb"):
        out.append(warn("one_rccb") if protection["rccb"]["ratingA"] else warn("rccb_not_sized", amps=round(load["currentA"], 1)))
        if protection["db"]["sizeWays"] is None:
            out.append(warn("db_not_sized", ways=protection["db"]["neededWays"]))
    if load["sanctionedCheck"]["status"] == FAIL:
        out.append(warn("sanctioned_load_exceeded", demand=load["demandW"], limit=load["sanctionedCheck"]["limit"]))
    elif load["sanctionedCheck"]["status"] == NOT_EVALUATED:
        out.append(warn("sanctioned_load_unknown"))
    if not load["demandFactorGiven"] and points:
        out.append(warn("demand_factor_default"))
    assumed = [c["id"] for c in points if c["wattsAssumed"]]
    if assumed:
        out.append(warn("watts_assumed", assumed, count=len(assumed)))
    out += price_warnings(lines, settings, params)
    unverified = sum(p["verification"] != "user_input" for p in params.report())
    out.append(warn("unverified_parameters", count=unverified))
    return sorted(out, key=lambda w: ORDER[w["severity"]])


def price_warnings(lines, settings, params):
    out = []
    missing = [l["specId"] for l in lines if l["price"] is None]
    if missing:
        out.append(warn("price_missing", missing, count=len(missing)))
    today = iso_date(settings["asOf"], "settings.asOf") if settings.get("asOf") else None
    unknown = []
    for l in lines:
        if l["price"] is None:
            continue
        if not today or not l["price"]["date"]:
            unknown.append(l["specId"])
            continue
        key = "price.max_age_days.wire" if l["category"] == "wire" else "price.max_age_days"
        days = int(params.num(key))
        if today - iso_date(l["price"]["date"], "price date") > timedelta(days=days):
            out.append(warn("price_old", [l["specId"]], item=l["name"], days=days))
    if unknown:
        out.append(warn("price_age_unknown", unknown, count=len(unknown)))
    return out


def sanctioned_check(demand, settings):
    limit = settings.get("sanctionedLoadW")
    if limit is None:
        return {"status": NOT_EVALUATED, "limit": None, "reason": "sanctioned_load_unknown"}
    limit = non_negative(limit, "settings.sanctionedLoadW")
    return {"status": PASS if demand <= limit else FAIL, "limit": limit, "reason": None}
