"""Plumbing: each formula against arithmetic done by hand in the comment, then compute_plumbing() on whole designs."""
import copy
import json
import random
from decimal import Decimal as D

import pytest

from conftest import LOADED
from gharsim_core import InputError, compute_plumbing_json, drainage as dr, water as wa

PRICE = {"price": "100", "per": "pack", "taxInclusive": False, "gstRate": "0.18", "source": "test", "date": "2026-12-01"}


PUMP = {"id": "pump", "type": "sump_pump", "floor": "g", "x": 9000, "y": 8400}


def keys(result):
    return {w["key"] for w in result["warnings"]}


def line(result, spec):
    return next(l for l in result["boq"] if l["specId"] == spec)


def item(design, id):
    return next(i for i in design["plumbing"]["items"] if i["id"] == id)


def small(*items, **more):
    """One 4 m by 4 m bathroom under a 3 m ceiling and a 150 mm slab."""
    room = {"id": "b", "use": "bath", "x": 0, "y": 0, "w": 4000, "d": 4000}
    placed = [{"id": t, "type": t, "floor": "g", "x": x, "y": y, **extra} for t, x, y, extra in items]
    return {"schemaVersion": 1, "floors": [{"id": "g", "ceilingMm": 3000, "slabMm": 150, "rooms": [room]}], "plumbing": {"items": placed, **more}}


# --- formulas: docs/07 ---

def test_demand_and_storage():
    # PLB-01: 5 x 150 = 750. PLB-02: 750 x (2 + 0.5) = 1875
    assert wa.daily_demand(D(5), D(150)) == 750
    assert wa.storage(D(750), D(2), D("0.5")) == D(1875)
    # PLB-03: 675 needs the 700; 5,500 needs two of the largest, 5,000
    assert wa.tank_choice(D(675), [500, 700, 1000]) == (700, 1)
    assert wa.tank_choice(D(700), [500, 700, 1000]) == (700, 1)
    assert wa.tank_choice(D(5500), [1000, 5000]) == (5000, 2)
    assert wa.tank_choice(D(0), [500]) == (None, 0)


def test_pump():
    # PLB-10: 1000 / (30 x 60) = 0.5556 L/s. PLB-12: 0.5556 x 17 x 9.81 / 0.40 = 231.6 W
    flow = wa.pump_flow(D(1000), D(30))
    assert round(flow, 3) == D("0.556")
    assert round(wa.pump_input_watts(flow, D(17), D("0.40"), D("9.81"))) == 232
    # what to ask for is never less than what is needed: 33.3 becomes 34, 10.71 becomes 10.8
    assert (wa.round_up(flow * 60, "1"), wa.round_up(D("10.71"), "0.1"), wa.round_up(D("10.7"), "0.1")) == (34, D("10.8"), D("10.7"))
    with pytest.raises(InputError):
        wa.pump_flow(D(1000), D(0))


@pytest.mark.parametrize("bore, speed, loss", [("12.5", "1.63", "2.61"), ("18.2", "0.77", "0.42"), ("23.6", "0.46", "0.12")])
def test_velocity_and_friction_table(bore, speed, loss):
    # PLB-30: 4 x 0.0002 / (pi x 0.0125^2) = 0.0008 / 0.00049087 = 1.63. PLB-31: the table of docs/07 7.4, 10 m at 0.2 L/s
    assert round(wa.velocity(D("0.2"), D(bore)), 2) == D(speed)
    assert round(wa.friction(D(10), D("0.2"), D(bore), D(150)), 2) == D(loss)


def test_probable_flow():
    # 5 appliances: root 2.24, so 3 run: 0.20 + 0.15 + 0.12 = 0.47. 4 appliances: exactly 2 run
    flows = [D("0.12"), D("0.20"), D("0.12"), D("0.15"), D("0.12")]
    assert wa.probable_flow(flows, "root") == D("0.47")
    assert wa.probable_flow(flows[:4], "root") == D("0.35")
    # half of the total 0.71 is 0.355. A tenth is 0.071, below the largest tap, so 0.20
    assert wa.probable_flow(flows, D("0.5")) == D("0.355") and wa.probable_flow(flows, D("0.1")) == D("0.20")
    assert wa.probable_flow([], "root") == 0


def test_heating_time():
    # 15 kg x 4186 x 35 / 2000 W = 2,197,650 / 2000 = 1098.8 s
    assert wa.heating_seconds(D(15), D(35), D(2000), D(1), D(1), D(4186)) == D("1098.825")


def test_fall_and_invert():
    # PLB-40: 3000 / 40 = 75; 3000 / 57 = 52.6, up to 53. PLB-41: -110 - 75 = -185
    assert (dr.fall_mm(3000, D(40)), dr.fall_mm(3000, D(57)), dr.fall_mm(3000, D(100))) == (75, 53, 30)
    assert dr.invert_end(-110, 75) == -185
    with pytest.raises(InputError):
        dr.fall_mm(3000, D(0))


@pytest.mark.parametrize("slope, rough, smooth", [(40, "0.90", "1.23"), (57, "0.75", "1.03"), (100, "0.57", "0.78")])
def test_manning_table(slope, rough, smooth):
    # PLB-42 for 100 mm: R = 0.025, R^(2/3) = 0.0855; at 1 in 40, 0.0855 x 0.1581 / 0.015 = 0.90
    assert round(dr.full_bore_velocity(D(100), D(slope), D("0.015")), 2) == D(rough)
    assert round(dr.full_bore_velocity(D(100), D(slope), D("0.011")), 2) == D(smooth)


def test_capacity_uses_the_true_bore():
    table = {"65": "12", "75": "20"}  # a 75 mm drain pipe has a 67.4 mm bore, so it counts as 65
    assert (dr.capacity_units(table, D("67.4")), dr.capacity_units(table, D(75)), dr.capacity_units(table, D(50))) == (12, 20, 0)


def test_docs_shower_example_and_take_off(plumb):
    """docs/07 7.3: 3.00 + 0.15 + 1.50 - 2.10 = 2.55 m = 25 kPa before losses."""
    r = plumb(small(("tank", 0, 0, {}), ("shower", 3000, 0, {}), ("stack", 4000, 0, {})))
    shower = r["fixtures"][0]
    assert shower["trace"][0]["inputs"][0]["value"] == "2.55" and round(D("2.55") * D("9.81")) == 25
    # cold: 1650 down from the tank, 3000 along the ceiling, 900 down = 5.55 m, 15 mm pipe of 11.5 mm bore
    assert [s["lengthMm"] for s in r["networks"]["cold"]["segments"]] == [1650, 3000, 900] and r["summary"]["coldMetres"] == "5.55"
    # fittings in diameters: two valves of 8 (tank, room) and two elbows of 30 = 76 x 0.0115 = 0.874 m
    loss = wa.friction(D("5.55") + D("0.874"), D("0.12"), D("11.5"), D(150))
    assert abs(D(shower["headM"]) - (D("2.55") - loss)) < D("0.00001")
    assert abs(D(shower["kPa"]) - D(shower["headM"]) * D("9.81")) < D("0.00001")
    # wastage once: 5.55 x 1.05 = 5.8275 m, two 3 m lengths. Couplers: the 3 m run needs none
    pipe = line(r, "pipe.cpvc.15")
    assert (pipe["theoretical"], pipe["required"], pipe["packs"], pipe["purchased"]) == ("5.55", "5.8275", "2", "6")
    assert line(r, "elbow.cpvc.15")["packs"] == "2" and line(r, "valve.ball.cpvc.15")["packs"] == "2"
    # drain: 300 down, 1000 along at 1 in 40 = 25 mm, then 450 of stack and 300 + 3150 + 1500 = 4950 of vent
    drain = {s["kind"]: s for s in r["networks"]["drain"]["segments"] if s["kind"] != "branch" or s["slope"]}
    assert (drain["branch"]["fallMm"], drain["branch"]["invertStartMm"], drain["branch"]["invertEndMm"]) == (25, -75, -100)
    assert (drain["stack"]["lengthMm"], drain["vent"]["lengthMm"]) == (450, 4950)
    assert r["summary"]["drainMetres"] == "6.7"
    assert line(r, "trap.floor.75")["packs"] == "1"


# --- the sample house ---

def test_sample_works(wet_house, plumb):
    rooms = {r["id"]: r for r in wet_house["floors"][0]["rooms"]}
    for i in wet_house["plumbing"]["items"]:
        r = rooms[i["room"]]
        assert r["x"] <= i["x"] <= r["x"] + r["w"] and r["y"] <= i["y"] <= r["y"] + r["d"], i["id"]
    r = plumb(wet_house)
    assert {w["key"] for w in r["warnings"] if w["severity"] != "information"} == {"price_missing"}
    assert r["summary"]["fixtures"] == 9 and r["summary"]["critical"] == 0
    assert (r["demand"]["dailyLitres"], r["demand"]["storageLitres"], r["demand"]["tankLitres"], r["demand"]["tankWaterKg"]) == ("750", "1125", "1500", "1500")
    assert {f["status"] for f in r["fixtures"] + r["geysers"]} == {"pass"}
    assert [g["serves"] for g in r["geysers"]] == [["basin1", "shower1"], ["basin2", "shower2", "sink"]]
    assert r["pump"] is None and r["totals"]["incomplete"]


@pytest.mark.parametrize("pump", [False, True])
def test_networks_and_quantities_agree(wet_house, plumb, pump):
    if pump:
        wet_house["plumbing"]["items"].append(PUMP)
    r = plumb(wet_house)
    ids = {i["id"] for i in wet_house["plumbing"]["items"]}
    segments = {s["id"]: s for n in r["networks"].values() for s in n["segments"]}
    assert len(segments) == sum(len(n["segments"]) for n in r["networks"].values())
    for l in r["boq"]:
        assert {s["element"] for s in l["sources"]} <= ids | set(segments), l["specId"]
    for category, names in (("supply_pipe", ("cold", "hot", "rise")), ("drain_pipe", ("drain",))):
        bought = [l for l in r["boq"] if l["category"] == category]
        drawn = sum(D(s["lengthMm"]) for n in names for s in r["networks"][n]["segments"]) / 1000
        assert sum(D(l["theoretical"]) for l in bought) == drawn
        assert all(D(l["required"]) == D(l["theoretical"]) * D("1.05") for l in bought)  # wastage once
    assert all(l["required"] == l["theoretical"] for l in r["boq"] if not l["category"].endswith("_pipe"))  # none on pieces
    assert len({l["specId"] for l in r["boq"]}) == len(r["boq"])  # packs rounded once per product


def test_hot_pipe_is_rated_for_hot(wet_house, plumb):
    specs = LOADED["water_catalogue"]["specs"]
    r = plumb(wet_house, {"parameterOverrides": {"supply.material.cold": "upvc"}})
    assert all(specs[s["specId"]]["hotRated"] for s in r["networks"]["hot"]["segments"])
    assert {specs[s["specId"]]["material"] for s in r["networks"]["cold"]["segments"]} == {"upvc"}
    bad = plumb(wet_house, {"parameterOverrides": {"supply.material.hot": "upvc"}}, {s: PRICE for s in specs})
    assert "hot_pipe_not_rated" in keys(bad) and bad["totals"]["incompleteReasons"] == ["items_not_sized"]
    assert {s["specId"] for s in bad["networks"]["hot"]["segments"]} == {None}


# --- rules ---

@pytest.mark.parametrize("seed", range(30))
def test_properties_hold_for_random_homes(seed, plumb):
    rnd = random.Random(seed)
    floors = [{"id": f"f{i}", "ceilingMm": 3000, "rooms": [{"id": f"r{i}{j}", "use": "bath", "x": j * 3000, "y": 0, "w": 3000, "d": 6000} for j in range(3)]} for i in range(rnd.randint(1, 2))]
    kinds = ["wc", "basin", "shower", "kitchen_sink", "washing_machine", "tap", "geyser", "stack"]
    spot = lambda: {"floor": rnd.choice(floors)["id"], "x": rnd.randrange(0, 9001, 300), "y": rnd.randrange(0, 6001, 300)}
    items = [{"id": f"i{k}", "type": rnd.choice(kinds), **spot()} for k in range(rnd.randint(1, 25))]
    items += [{"id": "tank", "type": "tank", **spot(), "floor": floors[-1]["id"]}, {"id": "stack", "type": "stack", **spot()}]
    items += [{"id": "pump", "type": "sump_pump", **spot(), "floor": floors[0]["id"]}] * (seed % 2)
    r = plumb({"schemaVersion": 1, "floors": floors, "plumbing": {"items": items}})
    kind = {i["id"]: i["type"] for i in items}
    specs = LOADED["water_catalogue"]["specs"]
    if seed % 2:
        rise, tank, pump = r["networks"]["rise"]["segments"], items[-3], items[-1]
        assert len({s["sizeMm"] for s in rise}) == 1 and D(r["pump"]["headM"]) > D(r["pump"]["liftM"])
        assert sum(D(s["lengthMm"]) for s in rise) / 1000 == D(r["pump"]["liftM"]) + D(abs(tank["x"] - pump["x"]) + abs(tank["y"] - pump["y"])) / 1000
    for name in ("cold", "hot"):
        feeds = {s["to"]: s for s in r["networks"][name]["segments"]}
        for s in feeds.values():
            assert s["from"] not in feeds or feeds[s["from"]]["sizeMm"] >= s["sizeMm"]
    drains = r["networks"]["drain"]["segments"]
    below = {s["from"]: s for s in drains}
    for s in drains:
        assert s["sizeMm"]
        if s["to"] in below:  # never smaller downstream
            assert below[s["to"]]["sizeMm"] >= s["sizeMm"]
        if any(kind[f] == "wc" for f in s["fixtures"]):
            assert specs[s["specId"]]["soil"] and s["sizeMm"] >= 110
        if s["slope"]:
            assert s["invertEndMm"] < s["invertStartMm"]
    carried = {f for s in drains for f in s["fixtures"]}
    assert carried == {i for i, t in kind.items() if t in ("wc", "basin", "shower", "kitchen_sink", "washing_machine")}
    traps = sum(D(l["packs"]) for l in r["boq"] if l["category"] == "trap") + sum(D(l["packs"]) for l in r["boq"] if l["specId"] == "connection.wc.110")
    assert traps == len(carried)
    for l in r["boq"]:
        assert D(l["purchased"]) >= D(l["required"]) >= D(l["theoretical"])


def test_geyser_without_relief(wet_house, plumb):
    del item(wet_house, "geyser1")["reliefValve"]
    w = next(w for w in plumb(wet_house)["warnings"] if w["key"] == "geyser_no_relief")
    assert (w["id"], w["severity"], w["elements"]) == ("P-HTR-01", "critical", ["geyser1"])


def test_geyser_from_the_electrical_plan(wet_house, plumb):
    p = wet_house["plumbing"]
    p["items"] = [i for i in p["items"] if i["id"] != "geyser1"]
    assert {g["id"] for g in plumb(wet_house)["geysers"]} == {"geyser2", "geyser_bath1"}  # bath 2 has its own already


def test_low_pressure(wet_house, plumb):
    item(wet_house, "tank")["heightMm"] = 0
    found = [w for w in plumb(wet_house)["warnings"] if w["id"] == "P-SUP-01"]
    assert {"shower1", "shower2"} <= {w["params"]["item"] for w in found}
    assert all(D(w["params"]["kpa"]) < D(w["params"]["needed"]) for w in found)


def test_pipes_grow_to_save_pressure(plumb):
    parts = ("tank", 0, 0, {}), ("shower", 4000, 4000, {}), ("stack", 4000, 0, {})
    r = plumb(small(*parts))
    need = D(r["fixtures"][0]["kPa"]) + 2
    more = plumb(small(parts[0], ("shower", 4000, 4000, {"minKPa": str(need)}), parts[2]))
    assert more["fixtures"][0]["status"] == "pass"
    assert max(s["sizeMm"] for s in more["networks"]["cold"]["segments"]) > max(s["sizeMm"] for s in r["networks"]["cold"]["segments"])


def test_velocity_limit(plumb):
    r = plumb(small(("tank", 0, 0, {}), ("tap", 3000, 0, {"flowLps": "5"})))  # 5 L/s in 43 mm is 3.4 m/s
    assert "high_velocity" in keys(r)


def test_drain_rules(plumb):
    toilet = lambda x, **o: plumb(small(("tank", 0, 0, {}), ("wc", x, 0, {}), ("stack", 4000, 0, {})), {"parameterOverrides": o})
    assert not keys(toilet(2500)) & {"vent_needed", "drain_too_deep"}  # exactly 1500 mm away
    assert "vent_needed" in keys(toilet(2499))
    assert "drain_too_deep" in keys(toilet(2500, **{"drain.depth_mm": 147}))  # 110 + 1500/40 = 147.5, so 148 mm
    assert "drain_too_deep" not in keys(toilet(2500, **{"drain.depth_mm": 148}))
    flat = toilet(2500, **{"drain.slope_1_in": {"soil": "100", "waste": "40"}})  # 0.58 m/s
    assert {"drain_slope", "drain_velocity"} <= keys(flat)
    small_drain = next(c for c in plumb(small(("basin", 3000, 0, {}), ("stack", 4000, 0, {})))["checksSummary"] if c["check"] == "drain-velocity")
    assert (small_drain["pass"], small_drain["not_evaluated"]) == (0, 1)  # no sourced velocity for small branches
    assert "trap_missing" in keys(plumb(small(("basin", 3000, 0, {"trap": False}), ("stack", 4000, 0, {}))))


def test_tank_and_pump(wet_house, plumb):
    """The pump stands 4.2 m from the tank along one wall."""
    p = wet_house["plumbing"]
    without = plumb(wet_house)
    p["daysBetweenSupply"] = 2
    p["items"].append(PUMP)
    r = plumb(wet_house)
    # 1875 in all; one day (750) in the tank, so the 1,000; the sump holds 875
    assert (r["demand"]["storageLitres"], r["demand"]["tankLitres"], r["demand"]["sumpLitres"]) == ("1875", "1000", "875")
    pump = r["pump"]
    # lift = 3.0 + 0.15 + 1.5 to the outlet, 1.2 to the inlet, 2.0 of sump = 7.85 m. Pipe = 7.85 + 4.2 = 12.05 m
    assert (pump["liftM"], pump["pipeM"], r["summary"]["riseMetres"]) == ("7.85", "12.05", "12.05")
    assert [s["lengthMm"] for s in r["networks"]["rise"]["segments"]] == [2300, 2850, 4200, 2700]
    # flow = 1000 / 1800 s = 0.5556 L/s. In 17.2 mm that is 2.39 m/s, too fast. In 22.4 mm it is 1.41 m/s
    assert (pump["flowLps"], pump["pipeSizeMm"]) == ("0.555556", 25) and round(D(pump["velocity"]), 2) == D("1.41")
    # fittings: 2 elbows on the way, 2 at the pump and tank, ball, non-return and foot valve: 4 x 30 + 8 + 100 + 75 = 303 diameters = 6.787 m
    # friction = 0.10098 m a metre x (12.05 + 6.787) = 1.902 m. Head = 7.85 + 1.902 + 10 / 9.81 = 10.77 m. Input = 0.5556 x 10.77 x 9.81 / 0.4 = 146.8 W
    assert round(D(pump["headM"]), 2) == D("10.77") and round(D(pump["inputW"]), 1) == D("146.8")
    assert pump["ask"] == {"litresPerMinute": "34", "headM": "10.8"} and pump["status"] == "not_evaluated"
    assert next(w for w in r["warnings"] if w["key"] == "pump_to_choose")["params"] == {"flow": "34", "head": "10.8"}
    # material: the 4.2 m run needs one joint, the others none; 4 elbows; 5 threaded adapters; the plumber counts one more point
    more = lambda spec: D(line(r, spec)["theoretical"]) - sum(D(l["theoretical"]) for l in without["boq"] if l["specId"] == spec)
    assert {s: more(s) for s in ("pump.house", "valve.foot.25", "valve.check.25", "union.cpvc.25", "connection.male.cpvc.25", "coupler.cpvc.25", "elbow.cpvc.25", "valve.ball.cpvc.25", "pipe.cpvc.25")} \
        == {"pump.house": 1, "valve.foot.25": 1, "valve.check.25": 1, "union.cpvc.25": 2, "connection.male.cpvc.25": 5, "coupler.cpvc.25": 1, "elbow.cpvc.25": 4, "valve.ball.cpvc.25": 1, "pipe.cpvc.25": D("12.05")}
    assert r["summary"]["points"] == without["summary"]["points"] + 1 == 12
    item(wet_house, "tank")["litres"] = 500
    r = plumb(wet_house)
    assert "tank_small" in keys(r) and not any(l["category"] == "tank" for l in r["boq"])


def test_sump_is_never_a_leftover(wet_house, plumb):
    # water every day: 750 x 1.5 = 1125 in all. The roof holds 1,000, which leaves 125. IS 12183 asks for half the roof tank: 500
    wet_house["plumbing"]["items"].append(PUMP)
    assert plumb(wet_house)["demand"]["sumpLitres"] == "500"


def test_pump_limits(wet_house, plumb):
    items = wet_house["plumbing"]["items"]
    assert plumb(wet_house)["networks"]["rise"] == {"nodes": [], "segments": []}
    items.append(PUMP)
    assert {s["sizeMm"] for s in plumb(wet_house, {"parameterOverrides": {"supply.material.cold": "upvc"}})["networks"]["rise"]["segments"]} == {32}  # 25 mm uPVC has an 18.2 mm bore
    item(wet_house, "tank")["litres"] = 9000  # 5 L/s in 43 mm is 3.4 m/s
    assert "high_velocity" in keys(plumb(wet_house))
    wet_house["plumbing"]["items"] = [i for i in items if i["type"] != "tank"]
    r = plumb(wet_house)
    assert "pump_no_tank" in keys(r) and r["pump"] is None and not any(l["category"] == "pump" for l in r["boq"])
    assert "items_not_sized" in plumb(wet_house, prices={l["specId"]: PRICE for l in r["boq"]})["totals"]["incompleteReasons"]


def test_parts_that_are_absent(wet_house, plumb):
    for gone, key, name in (("tank", "no_tank", "cold"), ("stack", "no_stack", "drain")):
        d = copy.deepcopy(wet_house)
        d["plumbing"]["items"] = [i for i in d["plumbing"]["items"] if i["type"] != gone]
        r = plumb(d, prices={s: PRICE for s in LOADED["water_catalogue"]["specs"]})
        assert key in keys(r) and not r["networks"][name]["segments"]
        assert "items_not_sized" in r["totals"]["incompleteReasons"]
        if gone == "tank":
            assert {f["status"] for f in r["fixtures"]} == {"not_evaluated"}


@pytest.mark.parametrize("plumbing", [None, {}, {"items": []}, {"items": [{"id": "a", "type": "tank", "floor": "g", "x": 0, "y": 0}]},
                                      {"items": [{"id": "a", "type": "stack", "floor": "g", "x": 0, "y": 0}]}, {"items": [{"id": "a", "type": "wc", "floor": "g", "x": 0, "y": 0}]},
                                      {"items": [{"id": t, "type": t, "floor": "g", "x": 0, "y": 0} for t in ("tank", "stack", "basin", "geyser", "sump_pump")]}])
def test_partial_designs(house, plumb, plumbing):
    house["components"] = []
    r = plumb({**house, "plumbing": plumbing})
    assert r["summary"]["fixtures"] == sum(i["type"] in ("wc", "basin") for i in (plumbing or {}).get("items", []))


def test_prices(wet_house, plumb):
    r = plumb(wet_house, {"contingencyRate": "0.1", "labour": {"ratePerPoint": "50"}}, {"pipe.cpvc.15": PRICE})
    assert "pipe.cpvc.20" in r["totals"]["missingPrices"] and line(r, "pipe.cpvc.20")["amount"] is None
    assert r["totals"]["incomplete"] and "price_missing" in keys(r)
    full = plumb(wet_house, {"asOf": "2026-12-30", "labour": {"ratePerPoint": "50"}}, {l["specId"]: PRICE for l in r["boq"]})
    assert not full["totals"]["incomplete"] and "price_missing" not in keys(full)
    assert D(full["totals"]["materialExTax"]) == sum(D(l["packs"]) for l in full["boq"]) * 100
    assert full["totals"]["labourAmount"] == "550"  # 9 fixtures and 2 geysers at 50


def test_settings(wet_house, plumb):
    size = lambda s: max(x["sizeMm"] for x in plumb(wet_house, s)["networks"]["cold"]["segments"])
    assert size({"simultaneity": 1}) > size({})
    assert plumb(wet_house, {"simultaneity": "0.5"})["networks"] == plumb(wet_house, {"parameterOverrides": {"supply.simultaneity": "0.5"}})["networks"]


def test_same_input_same_output(wet_house, plumb):
    before = copy.deepcopy(wet_house)
    assert json.dumps(plumb(wet_house)) == json.dumps(plumb(wet_house)) and wet_house == before


@pytest.mark.parametrize("change", [
    lambda d: d.update(schemaVersion=2), lambda d: d.update(plumbing=[]), lambda d: d["plumbing"].update(items={}), lambda d: d["plumbing"].update(people=-1),
    lambda d: d["plumbing"].update(people="many"), lambda d: d["plumbing"]["items"].append(5), lambda d: item(d, "wc1").update(type="bidet"),
    lambda d: item(d, "wc1").update(x=1.5), lambda d: item(d, "wc1").update(floor="attic"), lambda d: item(d, "wc1").update(room="attic"),
    lambda d: item(d, "wc1").update(id="basin1"), lambda d: item(d, "wc1").update(id="db"), lambda d: item(d, "wc1").update(heightMm=9000),
    lambda d: d["plumbing"]["items"].append({"id": "t2", "type": "tank", "floor": "g", "x": 0, "y": 0})])
def test_bad_designs(wet_house, plumb, change):
    change(wet_house)
    with pytest.raises(InputError):
        plumb(wet_house)


@pytest.mark.parametrize("settings", [{"simultaneity": 0}, {"simultaneity": 2}, {"simultaneity": "some"}, {"demandFactor": 1}, {"parameterOverrides": {"nope": 1}},
                                      {"parameterOverrides": {"supply.material.cold": "gold"}}, {"spares": ["x"]}])
def test_bad_settings(wet_house, plumb, settings):
    with pytest.raises(InputError):
        plumb(wet_house, settings)


def test_json_interface(wet_house, plumb):
    request = {"design": wet_house, "parameters": LOADED["water_params"], "catalogue": LOADED["water_catalogue"]}
    assert json.loads(compute_plumbing_json(json.dumps(request))) == json.loads(json.dumps(plumb(wet_house)))
    for bad in ("{", "[]", "{}", json.dumps({**request, "design": {}})):
        assert json.loads(compute_plumbing_json(bad))["error"]["type"] == "invalid_input"


def test_electrical_result_ignores_plumbing(house, wet_house, run):
    assert run(wet_house) == run(house)


def test_data_and_words(wet_house, plumb):
    for table in (LOADED["water_params"]["parameters"], LOADED["water_catalogue"]["specs"]):
        for k, v in table.items():
            assert v["source"] and v["verification"] in ("text_read", "secondary_source", "planning_default"), k
    del item(wet_house, "geyser1")["reliefValve"]
    r = plumb(wet_house)
    words = " ".join([w["message"] for w in r["warnings"]] + [l["name"] for l in r["boq"]]).lower()
    assert not any(w in words for w in ("safe", "certified", "compliant"))
