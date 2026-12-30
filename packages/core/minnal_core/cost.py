"""Prices, tax and totals: docs/08. A missing price stays missing."""
from decimal import Decimal

from .base import InputError, dec, iso_date, money, non_negative, trace

ZERO = Decimal(0)


def ex_tax(price, tax_inclusive, gst):
    """COST-01."""
    return price / (1 + gst) if tax_inclusive else price


def fraction(value, what):
    d = non_negative(value, what)
    if d >= 1:
        raise InputError(f"{what} must be a fraction such as 0.18, not {value}")
    return d


def read_price(spec_id, p):
    if not isinstance(p, dict):
        raise InputError(f"The price of {spec_id} must be an object", [spec_id])
    if p.get("price") is None:
        return None
    amount = dec(p["price"], f"The price of {spec_id}")
    if amount <= 0:
        raise InputError(f"The price of {spec_id} must be more than zero. Leave it out if you do not know it", [spec_id])
    if p.get("per", "pack") != "pack":
        raise InputError(f"The price of {spec_id} must be per pack", [spec_id])
    if not isinstance(p.get("taxInclusive"), bool):
        raise InputError(f"Say whether the price of {spec_id} includes tax (taxInclusive true or false)", [spec_id])
    if p.get("gstRate") is None:
        raise InputError(f"The price of {spec_id} needs a gstRate, such as 0.18", [spec_id])
    if p.get("date") is not None:
        iso_date(p["date"], f"The price date of {spec_id}")
    gst = fraction(p["gstRate"], f"The GST rate of {spec_id}")
    return {"price": amount, "per": "pack", "taxInclusive": p["taxInclusive"], "gstRate": gst,
            "exTax": ex_tax(amount, p["taxInclusive"], gst), "source": p.get("source"), "date": p.get("date")}


def price_lines(lines, prices):
    """COST-02 on each line, in place. Quantities are never touched."""
    for line in lines:
        price = read_price(line["specId"], prices[line["specId"]]) if line["specId"] in prices else None
        if price:
            line["price"] = price
            line["amount"] = money(line["packs"] * price["exTax"])
            line["trace"].append(trace(f"cost:{line['specId']}", line["amount"], "INR", "COST-02",
                                       [("packs", line["packs"]), ("priceExTax (COST-01)", price["exTax"])]))


def totals(lines, *, discount=ZERO, transport=ZERO, labour=None, equipment=ZERO, contingency_rate=ZERO, not_sized=()):
    """COST-03 to COST-07. labour is an amount or None (no rate given).
    not_sized: items that could not be chosen, so have no line and no price."""
    missing = [l["specId"] for l in lines if l["price"] is None]
    priced = [l for l in lines if l["price"] is not None]
    reasons = (["no_quantities"] if not lines else []) + (["missing_prices"] if missing else []) \
        + (["items_not_sized"] if not_sized else [])
    exact = [(l["price"]["gstRate"], l["packs"] * l["price"]["exTax"]) for l in priced]
    gross = sum((v for _, v in exact), ZERO)
    if discount > gross:
        raise InputError("The discount is more than the priced materials")
    result = {"incomplete": bool(reasons), "incompleteReasons": reasons, "missingPrices": missing}
    by_rate = {}
    for rate, value in exact:  # each line carries its share of the discount
        by_rate[rate] = by_rate.get(rate, ZERO) + value - (discount * value / gross if gross else ZERO)
    gst = [{"rate": r, "taxable": money(v), "gst": money(v * r)} for r, v in sorted(by_rate.items())]
    material_ex = sum((l["amount"] for l in priced), ZERO) if priced else None
    gst_total = sum((g["gst"] for g in gst), ZERO) if priced else None
    material = money(material_ex - discount + gst_total + transport) if priced else None
    project_reasons = reasons + (["labour_rate_missing"] if labour is None else [])
    contingency = project = None
    if priced:
        base = material + (labour or ZERO) + equipment
        contingency = money(base * contingency_rate)
        project = money(base + contingency)
    result.update({
        "materialExTax": material_ex, "discount": money(discount), "gst": gst, "gstTotal": gst_total,
        "transport": money(transport), "materialTotal": material, "labourAmount": labour,
        "equipment": money(equipment), "contingency": contingency, "projectTotal": project,
        "projectIncomplete": bool(project_reasons), "projectIncompleteReasons": project_reasons,
        "trace": [
            trace("cost:materialExTax", material_ex, "INR", "COST-02", [(l["specId"], l["amount"]) for l in priced]),
            trace("cost:gst", gst_total, "INR", "COST-04", [(f"taxable at {g['rate']} (COST-03)", g["taxable"]) for g in gst]),
            trace("cost:materialTotal", material, "INR", "COST-05", [("materialExTax", material_ex), ("discount", discount), ("gst", gst_total), ("transport", transport)]),
            trace("cost:contingency", contingency, "INR", "COST-06", [("rate", contingency_rate), ("base", "materials, GST, transport, labour and equipment")]),
            trace("cost:projectTotal", project, "INR", "COST-07", [("materialTotal", material), ("labour", labour), ("equipment", equipment), ("contingency", contingency)]),
        ],
    })
    return result


def labour_per_point(points, spec):
    """docs/08 8.4 method A. spec: {"ratePerPoint", "scope"}."""
    if not isinstance(spec, dict) or spec.get("ratePerPoint") is None:
        return None
    rate = non_negative(spec["ratePerPoint"], "The labour rate per point")
    amount = money(points * rate)
    return {"method": "per_point", "points": points, "rate": rate, "amount": amount, "scope": spec.get("scope"),
            "trace": trace("cost:labour", amount, "INR", "LABOUR-A", [("points", points), ("rate", rate)])}
