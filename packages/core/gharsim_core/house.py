"""compute_house(): both trades of one home and one bill for them. docs/08, COST-08."""
from decimal import Decimal, localcontext

from .base import CONTEXT, InputError, dec, json_safe, trace
from .compute import ENGINE_VERSION, compute, run_json
from .plumbing import compute_plumbing

TRADES = {"wiring": compute, "water": compute_plumbing}
PARTS = ("materialExTax", "gstTotal", "materialTotal", "labourAmount", "equipment", "contingency")


def compute_house(request):
    """request: {"wiring": {"design", "parameters", "catalogue", "settings", "prices"}, "water": the same}.
    Returns {"wiring": compute()'s result, "water": compute_plumbing()'s result, "bill"}. Raises InputError for bad input."""
    results = {}
    for name, function in TRADES.items():
        r = request.get(name)
        if not isinstance(r, dict):
            raise InputError(f"The request needs '{name}', with its design, parameters and catalogue")
        results[name] = function(r.get("design"), r.get("parameters"), r.get("catalogue"), r.get("settings"), r.get("prices"))
    with localcontext(CONTEXT):
        return {"engineVersion": ENGINE_VERSION, **results, "bill": json_safe(house_bill(results))}


def compute_house_json(request):
    """JSON text in and out. Bad input gives {"error": {"type", "message", "elements"}}."""
    return run_json(compute_house, request, ())


def house_bill(results):
    """COST-08: adds what each trade's own bill already says, so the house total is always the sum of the parts shown.
    Quantities, wastage, packs and tax are not worked out again. What is not known stays None and is named."""
    twice = set.intersection(*({l["specId"] for l in r["boq"]} for r in results.values()))
    if twice:  # each trade has rounded its own packs, so a shared product would be rounded twice
        raise InputError(f"'{min(twice)}' is in both material lists. A product may belong to only one trade", sorted(twice))
    trades, reasons, missing = {}, [], []
    for name, r in results.items():
        t = r["totals"]
        part = {k: None if t[k] is None else dec(t[k]) for k in PARTS}
        part["total"] = _sum([part[k] for k in ("materialTotal", "labourAmount", "equipment", "contingency")]) if part["materialTotal"] is not None else part["labourAmount"]
        part.update(incomplete=t["projectIncomplete"], incompleteReasons=t["projectIncompleteReasons"], missingPrices=t["missingPrices"])
        trades[name] = part
        reasons += [f"{name}:{why}" for why in t["projectIncompleteReasons"]]
        missing += [{"trade": name, "specId": s} for s in t["missingPrices"]]
    sums = {k: _sum([t[k] for t in trades.values()]) for k in (*PARTS, "total")}
    return {**sums, "incomplete": bool(reasons), "incompleteReasons": reasons, "missingPrices": missing, "trades": trades,
            "trace": [trace(f"cost:house:{k}", v, "INR", "COST-08", [(name, t[k]) for name, t in trades.items()]) for k, v in sums.items()]}


def _sum(values):
    """The sum of what is known, or None when nothing is."""
    known = [v for v in values if v is not None]
    return sum(known, Decimal(0)) if known else None
