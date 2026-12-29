"""compute() on whole designs: the sample 2BHK, properties from docs/03, warnings and the JSON interface."""
import copy
import json
import random
from collections import Counter
from decimal import Decimal as D

import pytest

from gharsim_core import compute_json
from gharsim_core.geometry import Graph, conduit_length, couplers, take_off
from gharsim_core.routing import ceiling_tree

PRICE = {"price": "100", "per": "pack", "taxInclusive": False, "gstRate": "0.18", "source": "test", "date": "2026-12-01"}
QUANTITIES = ("specId", "theoretical", "installation", "required", "packs", "purchased", "leftover")


def quantities(result):
    return [tuple(l[k] for k in QUANTITIES) for l in result["boq"]]


def keys(result):
    return {w["key"] for w in result["warnings"]}


def part(design, id):
    return next(c for c in design["components"] if c["id"] == id)


# --- the sample house ---

def test_sample_is_a_sensible_house(house, run):
    rooms = {r["id"]: r for r in house["floors"][0]["rooms"]}
    for c in house["components"]:
        r = rooms[c["room"]]
        assert r["x"] <= c["x"] <= r["x"] + r["w"] and r["y"] <= c["y"] <= r["y"] + r["d"], c["id"]
        if c["type"] not in ("light", "fan"):
            assert c["x"] in (r["x"], r["x"] + r["w"]) or c["y"] in (r["y"], r["y"] + r["d"]), c["id"]
    result = run(house)
    assert not keys(result) & {"rooms_overlap", "outside_its_room", "room_without_light"}
    assert {w["key"] for w in result["warnings"] if w["severity"] != "information"} == {"price_missing"}
    assert result["load"]["connectedW"] == str(sum(D(w) for w in (
        14 * 12, 4 * 75, 3 * 40, 5 * 100, 1500, 250, 1200, 2000, 2000, 2 * 1500, 2 * 2000)))  # 14 lights ... 2 geysers


def test_every_circuit_and_wire_is_consistent(house, run):
    r = run(house)
    for c in r["circuits"]:
        assert D(c["designCurrentA"]) <= c["breakerA"] <= D(c["capacityA"])
        if c["kind"] == "lighting":
            assert len(c["points"]) <= 10 and D(c["connectedW"]) <= 800
    placed = Counter(p for c in r["circuits"] for p in c["points"])
    assert set(placed.values()) == {1} and len(placed) == r["summary"]["points"]
    # wire metres seen from the nets and from the pipes agree
    nets = sum(n["lengthMm"] for n in r["nets"])
    pipes = sum(s["lengthMm"] * k["conductors"] for s in r["routes"]["segments"] for k in s["conduits"])
    assert nets == pipes == D(r["summary"]["wireMetres"]) * 1000
    assert all(len(k["circuits"]) <= 2 for s in r["routes"]["segments"] for k in s["conduits"])
    assert all(s["conduits"] for s in r["routes"]["segments"])
    wires = Counter(n["group"] for n in r["nets"] if n["role"].endswith("_in"))
    assert wires == {"phase": 11, "neutral": 11, "earth": 11}


def test_accessories(house, run):
    n = {l["specId"]: l["theoretical"] for l in run(house)["boq"]}
    # 14 lights + 3 exhausts + 4 fans + 5 small sockets = 26 switched points; one light is two-way
    assert (n["switch.6a.1way"], n["switch.6a.2way"], n["socket.6a"], n["regulator.fan"]) == ("25", "2", "5", "4")
    assert n["switch.16a"] == n["socket.16a"] == "9"
    assert sum(int(v) for k, v in n.items() if k.startswith("mcb")) == 11
    assert sum(int(v) for k, v in n.items() if k.startswith("rccb")) == 1


# --- properties (docs/03) ---

def random_house(seed):
    rnd = random.Random(seed)
    floors = [{"id": f"f{i}", "ceilingMm": 3000, "rooms": [{"id": f"r{i}", "use": "hall", "x": 0, "y": 0, "w": 9000, "d": 9000}]} for i in range(rnd.randint(1, 3))]
    spot = lambda: {"floor": rnd.choice(floors)["id"], "x": rnd.randrange(0, 9001, 300), "y": rnd.randrange(0, 9001, 300)}
    parts = [{"id": "db", "type": "db", **spot()}] + [{"id": f"b{i}", "type": "switchboard", **spot()} for i in range(4)]
    for i in range(rnd.randint(1, 30)):
        kind = rnd.choice(["light", "fan", "exhaust", "tv", "socket6", "socket16", "ac", "geyser", "fridge", "pump"])
        parts.append({"id": f"p{i}", "type": kind, **spot(), **({"board": f"b{rnd.randrange(4)}"} if kind in ("light", "fan", "exhaust") else {})})
    lights = [p["id"] for p in parts if p["type"] == "light"]
    return {"schemaVersion": 1, "supply": {"voltage": 230}, "floors": floors, "components": parts,
            "twoWay": [{"point": lights[0], "boardA": "b0", "boardB": "b1"}] if lights else []}


@pytest.mark.parametrize("seed", range(25))
def test_properties_hold_for_random_houses(seed, run):
    design = random_house(seed)
    r = run(design)
    for l in r["boq"]:
        assert D(l["purchased"]) >= D(l["required"]) >= D(l["theoretical"])
        assert sum(D(s["quantity"]) for s in l["sources"]) == D(l["theoretical"])
    assert len({l["specId"] for l in r["boq"]}) == len(r["boq"])  # packs rounded once per product
    moved = copy.deepcopy(design)
    for item in moved["components"] + [q for f in moved["floors"] for q in f["rooms"]]:
        item["x"] += 7777
        item["y"] -= 12345
    assert quantities(run(moved)) == quantities(r)
    nodes = {n["id"]: (n["x"], n["y"], n["z"]) for n in r["routes"]["nodes"]}
    covered = set()
    for s in r["routes"]["segments"]:  # right-angled, and no two segments share a stretch
        a, b = nodes[s["from"]], nodes[s["to"]]
        axis = [i for i in range(3) if a[i] != b[i]]
        assert len(axis) == 1
        lo, hi = sorted((a[axis[0]], b[axis[0]]))
        bits = {(axis[0], *a[:axis[0]], v, *a[axis[0] + 1:]) for v in range(lo, hi, 50)}
        assert not bits & covered
        covered |= bits


def test_ceiling_tree_has_no_loops():
    for seed in range(50):
        rnd = random.Random(seed)
        spots = [(rnd.randrange(20), rnd.randrange(20), rnd.randrange(3)) for _ in range(30)]
        legs = ceiling_tree((10, 10), spots)
        nodes = {p for leg in legs for p in leg}
        assert len(nodes) == len(legs) + 1 and {(x, y) for x, y, _ in spots} <= nodes | {(10, 10)}


def test_splitting_a_segment_changes_nothing():
    nodes = {"A": (0, 0, 0), "B": (7000, 0, 0), "C": (7000, 3000, 0)}
    whole = Graph(nodes, {"1": ("A", "B"), "2": ("B", "C")})
    split = Graph({**nodes, "M": (2500, 0, 0)}, {"1a": ("A", "M"), "1b": ("M", "B"), "2": ("B", "C")})
    seen = []
    for g in (whole, split):
        net = {"id": "n", "sizeMm2": "1.5", "terminals": ["A", "C"]}
        wires = take_off(g, [net])
        pipes = [{"id": s, "group": "g", "segment": s, "sizeMm": 20} for s in g.segments]
        seen.append((net["lengthMm"], net["ends"], conduit_length(g), {c["1.5"] for c in wires.values()}, sum(n for _, n in couplers(g, pipes, set(), D(3)))))
    assert seen[0] == seen[1] == (10000, 2, 10000, {1}, 2)


def test_prices_never_change_quantities(house, run):
    bare = run(house)
    prices = {l["specId"]: dict(PRICE) for l in bare["boq"]}
    full = run(house, {"asOf": "2026-12-28", "labour": {"ratePerPoint": "50"}}, prices)
    assert quantities(bare) == quantities(full)
    assert bare["totals"]["incomplete"] and bare["totals"]["materialExTax"] is None and not full["totals"]["incomplete"]
    assert not full["totals"]["projectIncomplete"] and full["totals"]["labour"]["amount"] == "1750"
    assert D(full["totals"]["materialExTax"]) == 100 * sum(D(l["packs"]) for l in full["boq"])
    prices.pop("db.16way")
    partial = run(house, None, prices)
    assert partial["totals"]["incomplete"] and partial["totals"]["missingPrices"] == ["db.16way"]


# --- grouping and layout ---

def small(*extra, **top):
    base = [{"id": "db", "type": "db", "floor": "g", "x": 0, "y": 0}, {"id": "sb", "type": "switchboard", "floor": "g", "x": 3000, "y": 0},
            {"id": "l1", "type": "light", "floor": "g", "x": 3000, "y": 2000, "board": "sb"}]
    return {"schemaVersion": 1, "supply": {"voltage": 230, "phases": 1},
            "floors": [{"id": "g", "ceilingMm": 3000, "rooms": [{"id": "r", "use": "hall", "name": "Hall", "x": 0, "y": 0, "w": 6000, "d": 4000}]}],
            "components": base + [{"floor": "g", "x": 6000, "y": 0, **e} for e in extra], **top}


def test_grouping_limits(run):
    many = [{"id": f"x{i}", "type": "light", "x": 500 * i, "y": 1000, "board": "sb"} for i in range(11)]
    sockets = [{"id": "a", "type": "socket16"}, {"id": "b", "type": "socket16"}, {"id": "c", "type": "socket16"}, {"id": "ac", "type": "ac"}]
    c = run(small(*many, *sockets))["circuits"]
    assert sorted((k["kind"], len(k["points"])) for k in c) == [("dedicated", 1), ("lighting", 2), ("lighting", 10), ("power", 1), ("power", 2)]


def test_user_circuit_is_kept_and_checked(run):
    r = run(small({"id": "ac", "type": "ac", "circuit": "Mine"}, {"id": "g1", "type": "geyser", "circuit": "Mine"}))
    mine = next(c for c in r["circuits"] if c["id"] == "Mine")
    assert mine["grouping"] == "user" and mine["points"] == ["ac", "g1"] and mine["breakerA"] == 16  # 3500 W: 15.6 A
    assert {"shared_large_appliance", "circuit_too_many_watts"} <= keys(r)


def test_two_way_light_has_two_strappers(run):
    d = small({"id": "sb2", "type": "switchboard"}, twoWay=[{"point": "l1", "boardA": "sb", "boardB": "sb2"}])
    r = run(d)
    roles = Counter(n["role"] for n in r["nets"])
    # each strapper: down 1800, across 3000, down 1800; switched live from the second board: 1800 + 3000 + 2000
    assert roles["strapper"] == 2 and [n["lengthMm"] for n in r["nets"] if n["role"] == "strapper"] == [6600, 6600]
    assert next(n["lengthMm"] for n in r["nets"] if n["role"] == "switched_live") == 6800


def test_upper_floor_is_reached_by_a_riser_at_the_board(run):
    d = small()
    d["floors"].append({"id": "u", "ceilingMm": 3000, "rooms": []})
    d["components"] += [{"id": "sbu", "type": "switchboard", "floor": "u", "x": 1000, "y": 0}, {"id": "lu", "type": "light", "floor": "u", "x": 1000, "y": 0, "board": "sbu"}]
    r = run(d)
    live = next(n for n in r["nets"] if n["elements"] == ["db", "sbu"] and n["role"] == "live_in")
    # board 1800 -> upper ceiling 3000 + 150 + 3000 = 6150: 4350 up, 1000 across, 1800 down
    assert live["lengthMm"] == 7150


def test_two_light_circuits_share_a_pipe_only_when_wires_stay_small(run):
    # A and B each need 6 A on 1.5 mm2: 13 x 0.91 x 0.8 = 9.46 A, still enough together. The 16 A circuits would
    # need 4 mm2 together (18 x 0.91 x 0.8 = 13.1 A), so each keeps its own pipe.
    d = small({"id": "l2", "type": "light", "x": 5000, "board": "sb", "circuit": "B"}, {"id": "ac", "type": "ac"}, {"id": "g1", "type": "geyser"})
    part(d, "l1")["circuit"] = "A"
    r = run(d)
    assert {c["id"]: (c["circuitsTogether"], c["wireMm2"], c["capacityA"]) for c in r["circuits"]} == {
        "A": (2, "1.5", "9.464"), "B": (2, "1.5", "9.464"), "C1": (1, "2.5", "16.38"), "C2": (1, "2.5", "16.38")}
    separate = run(d, {"parameterOverrides": {"conduit.max_circuits": "1"}})
    assert all(c["circuitsTogether"] == 1 for c in separate["circuits"])


# --- warnings: fails, passes, cannot be evaluated ---

def test_no_board_still_shows_load_and_circuits(house, run):
    house["components"] = [c for c in house["components"] if c["type"] != "db"]
    r = run(house)
    assert "no_db" in keys(r) and len(r["circuits"]) == 11 and r["boq"] == [] and r["totals"]["incomplete"]
    assert r["circuits"][0]["wireMm2"] is None and r["summary"]["critical"] == 1


def test_empty_plan(run):
    r = run({"schemaVersion": 1, "supply": {"voltage": 230}, "floors": [{"id": "g", "ceilingMm": 3000, "rooms": []}], "components": []})
    assert {"no_db", "no_points"} <= keys(r) and r["totals"]["materialTotal"] is None


@pytest.mark.parametrize("change, key", [
    (lambda d: part(d, "fan_bed1").pop("board"), "no_switch"),
    (lambda d: part(d, "fan_bed1").update(board="gone"), "board_missing"),
    (lambda d: part(d, "sb_kitchen").update(room="bath1", x=8100, y=1000), "board_in_bathroom"),
    (lambda d: part(d, "db").update(room="bath1", x=8100, y=1000), "board_in_bathroom"),
    (lambda d: part(d, "socket_bed1").update(room="bath1", x=8100, y=1000), "socket_in_bathroom"),
    (lambda d: [part(d, i).update(circuit="K") for i in ("geyser_bath1", "ac_bed1")], "shared_large_appliance"),
    (lambda d: part(d, "light_kitchen_1").update(watts=900), "circuit_too_many_watts"),
    (lambda d: [c.update(circuit="K") for c in d["components"] if c["type"] == "light"], "circuit_too_many_points"),
    (lambda d: part(d, "ac_bed1").update(watts=20000), "breaker_too_small"),
    (lambda d: part(d, "ac_bed1").update(watts=4000), "accessory_overloaded"),
    (lambda d: part(d, "ac_bed1").update(x=900000), "voltage_drop"),
    (lambda d: part(d, "ac_bed1").update(x=300000), "outside_its_room"),
    (lambda d: d["floors"][0]["rooms"][0].update(w=5000), "rooms_overlap"),
    (lambda d: d["components"].remove(part(d, "light_bath2")), "room_without_light"),
    (lambda d: d["supply"].update(letThroughA2s=90000), "short_circuit"),
    (lambda d: [d["components"].append({"id": f"e{i}", "type": "light", "floor": "g", "x": 6000 + 10 * i, "y": 4200, "board": "sb_bed1", "circuit": "K"}) for i in range(12)], "conduit_full"),
])
def test_warning_appears_only_when_it_should(change, key, house, run):
    assert key not in keys(run(house))
    change(house)
    r = run(house)
    assert key in keys(r)
    w = next(w for w in r["warnings"] if w["key"] == key)
    assert w["message"] and "{" not in w["message"] and w["severity"] in ("critical", "warning")


def test_sanctioned_load(house, run):
    assert "sanctioned_load_unknown" in keys(run(house))
    assert "sanctioned_load_exceeded" in keys(run(house, {"sanctionedLoadW": 5000}))
    ok = run(house, {"sanctionedLoadW": 20000})
    assert not keys(ok) & {"sanctioned_load_unknown", "sanctioned_load_exceeded"} and ok["load"]["sanctionedCheck"]["status"] == "pass"


def test_demand_factor(house, run):
    r = run(house, {"demandFactor": "0.5"})
    assert D(r["load"]["demandW"]) * 2 == D(r["load"]["connectedW"]) and "demand_factor_default" not in keys(r)


def test_unsized_rccb_makes_the_total_incomplete(house, run):
    prices = {i: PRICE for i in [l["specId"] for l in run(house)["boq"]]}
    for i in ("ac_bed1", "ac_bed2", "geyser_bath1"):
        part(house, i)["watts"] = 6000
    r = run(house, None, prices)
    assert "rccb_not_sized" in keys(r) and r["protection"]["rccb"]["status"] == "not_evaluated"
    assert "items_not_sized" in r["totals"]["incompleteReasons"]


def test_price_age(house, run):
    prices = {l["specId"]: dict(PRICE) for l in run(house)["boq"]}
    assert "price_age_unknown" in keys(run(house, None, prices))
    assert not keys(run(house, {"asOf": "2026-12-28"}, prices)) & {"price_old", "price_age_unknown"}
    old = [w["elements"][0] for w in run(house, {"asOf": "2027-01-15"}, prices)["warnings"] if w["key"] == "price_old"]
    assert old and all(i.startswith("wire") for i in old)  # 45 days: past 30 for copper wire, not past 90


def test_user_override_is_recorded(house, run):
    r = run(house, {"parameterOverrides": {"quantity.wire_wastage": "0"}})
    assert r["boq"][0]["installation"] == r["boq"][0]["required"]
    assert next(p for p in r["parametersUsed"] if p["id"] == "quantity.wire_wastage")["verification"] == "user_input"


# --- interface ---

def test_json_interface(house, params, catalogue, run):
    request = {"design": house, "parameters": params, "catalogue": catalogue}
    before = json.dumps(request)
    r = json.loads(compute_json(before))
    assert r == run(house) and json.dumps(request) == before
    assert not [w for w in ("certified", "compliant") if w in json.dumps(r)]

    def no_floats(x):
        assert not isinstance(x, float)
        for v in x.values() if isinstance(x, dict) else x if isinstance(x, list) else ():
            no_floats(v)
    no_floats(r)


@pytest.mark.parametrize("change, words", [
    (lambda r: r.pop("design"), "needs: design"), (lambda r: r["design"].update(schemaVersion=2), "schemaVersion"),
    (lambda r: r["design"]["supply"].update(phases=3), "single-phase"), (lambda r: r["design"].update(floors="x"), "floors must be a list"),
    (lambda r: part(r["design"], "fridge").pop("x"), "'fridge' needs 'x'"), (lambda r: part(r["design"], "fridge").update(x=1.5), "whole number"),
    (lambda r: part(r["design"], "fridge").update(type="spa"), "unknown type"), (lambda r: part(r["design"], "fridge").update(id="db"), "share the id"),
    (lambda r: part(r["design"], "fridge").update(type="db"), "only one distribution board"), (lambda r: part(r["design"], "fridge").update(watts=-1), "negative"),
    (lambda r: part(r["design"], "fridge").update(heightMm=4000), "between the floor and the ceiling"), (lambda r: part(r["design"], "fridge").update(room="attic"), "attic"),
    (lambda r: r.update(settings={"wastage": 1}), "Unknown settings"), (lambda r: r.update(settings={"parameterOverrides": {"x": 1}}), "Unknown parameter"),
    (lambda r: r["parameters"]["parameters"].pop("cable.ambient_c"), "cable.ambient_c"),
])
def test_bad_input_is_explained(change, words, house, params, catalogue):
    request = {"design": house, "parameters": params, "catalogue": catalogue}
    change(request)
    error = json.loads(compute_json(json.dumps(request)))["error"]
    assert error["type"] == "invalid_input" and words in error["message"]


def test_not_json():
    assert "error" in json.loads(compute_json("{"))


def test_data_files_say_where_values_come_from(params, catalogue):
    for name, p in params["parameters"].items():
        assert p["source"] and p["unit"] and p["verification"] in ("planning_default", "secondary_source", "text_read"), name
    for name, s in catalogue["specs"].items():
        assert s["source"] and not any("price" in k.lower() for k in s), name
