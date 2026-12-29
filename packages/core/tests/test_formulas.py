"""Each formula against arithmetic done by hand in the comment."""
from decimal import Decimal as D

import pytest

from gharsim_core import InputError, cost, electrical as el
from gharsim_core.base import Params, dec, text
from gharsim_core.geometry import Graph, couplers, segment_length, take_off
from gharsim_core.quantities import allowances, boq_line, packs


# --- geometry ---

def test_segment_length():
    # 3-4-5 triangle scaled by 1000, then a box diagonal: 2^2 + 3^2 + 6^2 = 49 = 7^2
    assert segment_length((0, 0, 0), (3000, 4000, 0)) == 5000
    assert segment_length((0, 0, 0), (2000, 3000, 6000)) == 7000
    assert round(segment_length((0, 0, 0), (1000, 1000, 0)), 3) == D("1414.214")


def test_loop_is_not_guessed():
    # square route A-B-C-D: two ways from A to C
    g = Graph({"A": (0, 0, 0), "B": (1000, 0, 0), "C": (1000, 1000, 0), "D": (0, 1000, 0)},
              {"ab": ("A", "B"), "bc": ("B", "C"), "cd": ("C", "D"), "da": ("D", "A")})
    net = {"id": "x", "sizeMm2": "1.5", "terminals": ["A", "C"]}
    with pytest.raises(InputError, match="loop"):
        take_off(g, [dict(net)])
    chosen = dict(net, segments=["ab", "bc"])  # 1000 + 1000
    assert take_off(g, [chosen])["ab"]["1.5"] == 1 and chosen["lengthMm"] == 2000
    with pytest.raises(InputError, match="does not reach"):
        take_off(g, [dict(net, segments=["ab"])])


def test_couplers():
    # straight 7.0 m at 3 m stock: ceiling(2.333) - 1 = 2. The 3.0 m leg after the corner: ceiling(1) - 1 = 0
    g = Graph({"A": (0, 0, 0), "M": (4000, 0, 0), "B": (7000, 0, 0), "C": (7000, 3000, 0)},
              {"1": ("A", "M"), "2": ("M", "B"), "3": ("B", "C")})
    pipes = [{"id": s, "group": "g", "segment": s, "sizeMm": 20} for s in "123"]
    assert sum(n for _, n in couplers(g, pipes, set(), D(3))) == 2
    # a box at M makes two runs of 4 m and 3 m: 1 + 0
    assert sum(n for _, n in couplers(g, pipes, {("g", "M")}, D(3))) == 1


# --- quantities ---

def test_allowances_and_brief_examples():
    assert allowances(D(10), ends=4, tail=D("0.15"), wastage=D("0.10")) == (D("10.6"), D("11.66"))  # 10 + 0.6; x 1.1
    assert packs(allowances(D(100), wastage=D("0.10"))[1], D(1))[1] == 110  # the float trap in the brief: 111
    assert packs(D(83), D(3)) == (28, 84, 1)             # 83 / 3 = 27.67
    assert packs(D("87.15"), D(3))[0] == 30              # 83 x 1.05 = 87.15; / 3 = 29.05


def test_sold_loose_rounds_to_the_cutting_step():
    # 20.35 m cut in 0.5 m steps: 20.5 m, which is 20.5 / 90 of a coil for pricing
    count, bought, left = packs(D("20.35"), D(90), D("0.5"))
    assert (bought, left) == (D("20.5"), D("0.15")) and round(count, 6) == D("0.227778")


def test_spares_are_added_to_pieces():
    line = boq_line("s", {"packSize": "10", "unit": "piece", "category": "switch", "name": "s"}, [("a", D(8))], spares=3)
    assert (line["required"], line["packs"], line["leftover"]) == (11, 2, 9)


# --- load and current ---

def test_current():
    assert round(el.current(D(6094), D(230), D(1)), 1) == D("26.5")      # 6094 / 230
    assert round(el.current(D(6094), D(230), D("0.9")), 1) == D("29.4")  # 6094 / 207
    assert round(el.current(D(6250), D(415), D("0.85"), 3), 1) == D("10.2")  # 5500 W / 0.88; / (1.732 x 415 x 0.85)


def test_different_power_factors_add_as_vectors():
    # 800 W at 0.8 has Q = 800 x 0.6 / 0.8 = 600. With 0 W reactive from a 0 W load: S = 1000
    assert el.apparent_power([(D(800), D("0.8"))]) == (800, 1000)
    # plus 1000 W at 1.0: P = 1800, Q = 600, S = sqrt(3,600,000) = 1897.4 (adding currents would give 2000)
    p, s = el.apparent_power([(D(800), D("0.8")), (D(1000), D(1))])
    assert p == 1800 and round(s, 1) == D("1897.4")


# --- cable ---

def test_ambient_factor():
    assert round(el.ambient_factor(D(45), D(40), D(70)), 3) == D("0.913")  # sqrt(25 / 30)
    with pytest.raises(InputError):
        el.ambient_factor(D(70), D(40), D(70))


def test_capacity_example_in_docs_06():
    ca = el.ambient_factor(D(45), D(40), D(70))
    assert round(el.capacity(D(19), ca, D(1)), 1) == D("17.3")          # 19 x 0.913
    assert round(el.capacity(D(19), ca, D("0.80")), 1) == D("13.9")     # x 0.80
    assert round(el.capacity(D(26), ca, D("0.80")), 1) == D("19.0")     # 26 x 0.913 x 0.80


def test_voltage_drop_example_in_docs_06():
    # 1500 W, PF 0.9: 7.246 A. 2 x 7.246 x 0.020 km x (7.41 x 1.1965) x 0.9 = 2.313 V = 1.01%; 4 mm2: 4.61 gives 0.63%
    amps = el.current(D(1500), D(230), D("0.9"))
    percent = lambda r: round(el.voltage_drop(amps, 20000, el.hot_resistance(D(r), D("0.00393"), D(70)), D("0.9")) / 230 * 100, 2)
    assert round(amps, 1) == D("7.2") and percent("7.41") == D("1.01") and percent("4.61") == D("0.63")
    # three phase: 1.7321 x 10 A x 0.1 km x 2 ohm/km x 1 = 3.464 V
    assert round(el.voltage_drop(D(10), 100000, D(2), D(1), 3), 3) == D("3.464")


def test_short_circuit_and_earth():
    assert el.withstand_i2t(D("2.5"), D(115)) == D("82656.25")          # 287.5^2
    assert int(el.max_electrode_resistance(D(50), D("0.03"))) == 1666   # 50 / 0.03 = 1666.67


def size(params, watts, kind, mm, together, pf="0.9", **overrides):
    p = Params(params, overrides)
    load = {"designCurrentA": el.current(D(watts), D(230), D(pf)), "powerFactor": D(pf)}
    return el.size_circuit(load, kind, mm, together, D(230), ["1.5", "2.5", "4", "6", "10"], [6, 10, 16, 20, 25, 32, 40], p)


def test_same_ac_needs_a_bigger_wire_when_grouped(params):
    # alone: 18 x 0.91 = 16.38 A >= 16. With another circuit: 18 x 0.91 x 0.8 = 13.104 A fails; 24 x 0.91 x 0.8 = 17.472 A
    alone, shared = size(params, 1500, "dedicated", 20000, 1), size(params, 1500, "dedicated", 20000, 2)
    assert (alone["breakerA"], alone["wireMm2"], alone["capacityA"], alone["decidingTest"]) == (16, "2.5", D("16.38"), "ELEC-10")
    assert (shared["wireMm2"], shared["capacityA"]) == ("4", D("17.472"))


def test_voltage_drop_can_decide(params):
    # 800 W: 3.865 A. 1.5 mm2 over 80 m: 0.6856% x 80 / 15.8 = 3.5% > 3. 2.5 mm2: 3.5 x 7.41 / 12.1 = 2.1%
    r = size(params, 800, "lighting", 80000, 1)
    assert (r["breakerA"], r["wireMm2"], r["decidingTest"]) == (6, "2.5", "ELEC-12") and round(r["voltageDropPercent"], 1) == D("2.1")


def test_nothing_fits(params):
    r = size(params, 10000, "dedicated", 5000, 1, pf="1")  # 43.5 A: above the largest breaker offered
    assert r["breakerA"] is None and not r["passed"] and r["checks"][0]["status"] == "fail"


def test_unknown_grouping_is_not_a_pass(params):
    r = size(params, 1500, "dedicated", 5000, 3)
    assert not r["passed"] and r["checks"][1]["status"] == "not_evaluated"


def test_other_ambient_uses_the_formula(params):
    # 50 degC: sqrt(20 / 30) = 0.8165; 18 x 0.8165 = 14.70 < 16; 24 x 0.8165 = 19.60
    r = size(params, 1500, "dedicated", 5000, 1, **{"cable.ambient_c": "50"})
    assert r["wireMm2"] == "4" and round(r["capacityA"], 1) == D("19.6")


def test_conduit_size(params):
    table = params["parameters"]["conduit.max_wires"]["value"]
    pick = lambda counts, **k: el.conduit_size(counts, table, [20, 25, 32], **k)
    assert [(pick({"1.5": n})["sizeMm"], pick({"1.5": n})["status"]) for n in (6, 7, 14, 15)] == [(20, "pass"), (25, "pass"), (32, "pass"), (32, "fail")]
    mixed = pick({"1.5": 3, "4": 3})  # six wires on the 4 mm2 row: 3 in 20 mm, 6 in 25 mm
    assert (mixed["sizeMm"], mixed["status"]) == (25, "not_evaluated")
    assert pick({"10": 3})["status"] == "not_evaluated"
    # with test diameters 3 and 4 mm: 3 x 9 + 3 x 16 = 75; / 16^2 = 29.3% of a 16 mm bore, under 40%
    known = pick({"1.5": 3, "4": 3}, outer_mm={"1.5": D(3), "4": D(4)}, inner_mm={20: D(16), 25: D(21), 32: D(28)}, max_fill=D(40))
    assert (known["sizeMm"], known["status"], round(known["value"], 1)) == (20, "pass", D("29.3"))


def test_ways():
    assert el.ways_needed([1] * 11 + [2], D("0.20")) == (13, 16)  # 13 + ceiling(2.6)
    assert el.ways_needed([1] * 8 + [2], D("0.20")) == (10, 12)   # exactly 2, no float surprise


# --- cost ---

def priced(amount, gst="0.18", inclusive=False, packs=1):
    line = {"specId": "x", "packs": D(packs), "price": None, "amount": None, "trace": []}
    cost.price_lines([line], {"x": {"price": amount, "per": "pack", "taxInclusive": inclusive, "gstRate": gst}})
    return line


def test_docs_08_total():
    t = cost.totals([priced("13785"), priced("11930")], transport=D(1000), labour=D(10286), contingency_rate=D("0.10"))
    got = [t[k] for k in ("materialExTax", "gstTotal", "materialTotal", "contingency", "projectTotal")]
    # 25715 x 0.18 = 4628.70; + 1000 = 31343.70; + 10286 = 41629.70; x 0.1 = 4162.97
    assert got == [D("25715.00"), D("4628.70"), D("31343.70"), D("4162.97"), D("45792.67")]
    assert not t["incomplete"] and not t["projectIncomplete"]


def test_tax_inclusive_prices_keep_the_buyers_cost():
    t = cost.totals([priced("25715", inclusive=True)])
    assert t["materialTotal"] == D("25715.00") and t["materialExTax"] == D("21792.37")  # 25715 / 1.18


def test_discount_is_shared_before_tax():
    # 1000 at 18% and 1000 at 5%, discount 200: 900 x 0.18 + 900 x 0.05 = 162 + 45; 1800 + 207 = 2007
    t = cost.totals([priced("500", packs=2), priced("1000", gst="0.05")], discount=D(200))
    assert [(g["taxable"], g["gst"]) for g in t["gst"]] == [(900, 45), (900, 162)] and t["materialTotal"] == 2007


def test_missing_price_is_not_zero():
    blank = {"specId": "y", "packs": D(1), "price": None, "amount": None, "trace": []}
    t = cost.totals([priced("10"), blank])
    assert t["incomplete"] and t["missingPrices"] == ["y"] and t["materialExTax"] == 10
    assert cost.totals([blank])["materialTotal"] is None


@pytest.mark.parametrize("bad", [
    {"price": 0, "taxInclusive": True, "gstRate": "0.18"}, {"price": 5, "gstRate": "0.18"}, {"price": 5, "taxInclusive": True},
    {"price": 5, "taxInclusive": True, "gstRate": 18}, {"price": "x", "taxInclusive": True, "gstRate": "0.18"},
    {"price": 5, "per": "metre", "taxInclusive": True, "gstRate": "0.18"}])
def test_unclear_prices_are_refused(bad):
    with pytest.raises(InputError):
        cost.read_price("x", bad)


def test_labour_per_point():
    assert cost.labour_per_point(35, {"ratePerPoint": "10.50"})["amount"] == D("367.50")
    assert cost.labour_per_point(35, {}) is None


def test_numbers():
    assert text(D("17.60")) == "17.6" and text(D("100")) == "100" and text(D(0)) == "0"
    for bad in (True, "NaN", float("inf"), None, "ten"):
        with pytest.raises(InputError):
            dec(bad)
