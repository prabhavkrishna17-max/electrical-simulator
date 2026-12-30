"""One bill for the house, against arithmetic done by hand in the comments."""
import copy
import json
from decimal import Decimal as D

import pytest

from conftest import LOADED
from gharsim_core import InputError, compute_house, compute_house_json
from gharsim_core.house import house_bill


def price(amount, inclusive=False):
    return {"price": amount, "per": "pack", "taxInclusive": inclusive, "gstRate": "0.18"}


def request(wet_house, wiring=None, water=None):
    """wiring and water: (settings, prices)."""
    part = lambda params, catalogue, more: {"design": wet_house, "parameters": LOADED[params], "catalogue": LOADED[catalogue], "settings": (more or ({}, {}))[0], "prices": (more or ({}, {}))[1]}
    return {"wiring": part("params", "catalogue", wiring), "water": part("water_params", "water_catalogue", water)}


def line(spec, amount=None):
    return {"specId": spec, "amount": amount}


def trade(specs, material, labour, why=()):
    return {"boq": [line(s) for s in specs], "totals": {"materialExTax": material, "gstTotal": material and "0", "materialTotal": material, "labourAmount": labour, "equipment": "0",
            "contingency": material and "0", "projectIncomplete": bool(why), "projectIncompleteReasons": list(why), "missingPrices": []}}


def test_two_trades_added():
    # COST-08: 1180 + 500 = 1680; 354.50 + 250 = 604.50; house 2284.50
    b = house_bill({"wiring": trade(["a"], "1180", "500"), "water": trade(["b"], "354.50", "250")})
    assert (b["trades"]["wiring"]["total"], b["trades"]["water"]["total"], b["total"]) == (1680, D("604.50"), D("2284.50"))
    assert (b["materialTotal"], b["labourAmount"], b["incomplete"]) == (D("1534.50"), 750, False)
    assert next(t for t in b["trace"] if t["id"] == "cost:house:total")["formula"] == "COST-08"


def test_unknown_stays_unknown():
    b = house_bill({"wiring": trade(["a"], None, "500", ["missing_prices"]), "water": trade([], None, None, ["no_quantities", "labour_rate_missing"])})
    assert b["total"] == 500 and b["materialTotal"] is None and b["trades"]["water"]["total"] is None  # never zero
    assert b["incomplete"] and b["incompleteReasons"] == ["wiring:missing_prices", "water:no_quantities", "water:labour_rate_missing"]


def test_a_product_may_not_be_in_both_lists():
    with pytest.raises(InputError):
        house_bill({"wiring": trade(["a", "b"], "1", "1"), "water": trade(["b"], "1", "1")})
    assert not set(LOADED["catalogue"]["specs"]) & set(LOADED["water_catalogue"]["specs"])


def test_whole_sample_house(wet_house, run, plumb):
    parts = {"wiring": run(wet_house), "water": plumb(wet_house)}
    full = {k: ({"labour": {"ratePerPoint": rate}}, {l["specId"]: price("118", True) for l in r["boq"]}) for (k, r), rate in zip(parts.items(), ("300", "500"))}
    r = compute_house(request(wet_house, **full))
    packs = {k: sum(D(l["packs"]) for l in v["boq"]) for k, v in parts.items()}
    # every pack costs 118 with tax, which is 100 + 18
    assert D(r["bill"]["materialTotal"]) == sum(packs.values()) * 118 and D(r["bill"]["gstTotal"]) == sum(packs.values()) * 18
    points = {k: r[k]["totals"]["labour"]["points"] for k in parts}
    assert D(r["bill"]["total"]) == sum(packs.values()) * 118 + points["wiring"] * 300 + points["water"] * 500
    assert not r["bill"]["incomplete"] and not r["bill"]["missingPrices"]
    assert r["wiring"] == run(wet_house, *full["wiring"]) and r["water"] == plumb(wet_house, *full["water"])
    # one price less: still a sum, but named as missing
    less = copy.deepcopy(full)
    gone = less["water"][1].popitem()[0]
    b = compute_house(request(wet_house, **less))["bill"]
    assert b["incomplete"] and b["missingPrices"] == [{"trade": "water", "specId": gone}] and D(b["total"]) < D(r["bill"]["total"])


def test_json_interface(wet_house):
    asked = request(wet_house)
    assert json.loads(compute_house_json(json.dumps(asked))) == json.loads(json.dumps(compute_house(asked)))
    for bad in ("{", "[]", "{}", json.dumps({"wiring": asked["wiring"]}), json.dumps({**asked, "water": {**asked["water"], "design": {}}}), json.dumps({**asked, "water": {}})):
        assert json.loads(compute_house_json(bad))["error"]["type"] == "invalid_input"
