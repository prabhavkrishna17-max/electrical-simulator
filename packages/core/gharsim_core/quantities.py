"""Allowances, wastage and packs: docs/05 section 5.6."""
from decimal import Decimal

from .base import InputError, ceil, trace


def allowances(theoretical, *, ends=0, tail=Decimal(0), wastage=Decimal(0), spares=0):
    """QTY-10 and QTY-11. Returns (installation, required)."""
    installation = theoretical + ends * tail
    return installation, installation * (1 + wastage) + spares


def packs(required, pack_size, cutting_step=None):
    """QTY-12 to QTY-14. Returns (packs, purchased, leftover). Sold loose if a cutting step is given."""
    size = pack_size if cutting_step is None else cutting_step
    if size <= 0:
        raise InputError("Pack size and cutting step must be more than zero")
    count = ceil(required / size)
    purchased = count * size
    return (purchased / pack_size if cutting_step is not None else Decimal(count)), purchased, purchased - required


def boq_line(spec_id, spec, sources, *, ends=0, tail=None, wastage=None, spares=0, formula="COUNT"):
    """One product for the whole project. sources: [(element ID, quantity)]; they sum to theoretical.
    tail and wastage are (parameter ID, value) pairs or None."""
    pack = Decimal(spec["packSize"])
    step = Decimal(spec["cuttingStep"]) if spec.get("cuttingStep") else None
    theoretical = sum((q for _, q in sources), Decimal(0))
    installation, required = allowances(theoretical, ends=ends, tail=tail[1] if tail else Decimal(0),
                                        wastage=wastage[1] if wastage else Decimal(0), spares=spares)
    count, purchased, leftover = packs(required, pack, step)
    unit, q = spec["unit"], f"qty:{spec_id}:"
    return {
        "specId": spec_id, "category": spec["category"], "name": spec["name"], "unit": unit,
        "theoretical": theoretical, "ends": ends, "installation": installation, "required": required,
        "packSize": pack, "packs": count, "purchased": purchased, "leftover": leftover,
        "price": None, "amount": None,
        "sources": [{"element": e, "quantity": v} for e, v in sources],
        "trace": [
            # The inputs of the first step are the line's own `sources`, not repeated here.
            trace(q + "theoretical", theoretical, unit, formula, [("sources", theoretical)]),
            trace(q + "installation", installation, unit, "QTY-10", [("theoretical", theoretical), ("ends", ends)], [tail] if tail else []),
            trace(q + "required", required, unit, "QTY-11", [("installation", installation), ("spares", spares)], [wastage] if wastage else []),
            trace(q + "packs", count, "pack", "QTY-12", [("required", required), ("packSize", pack)]),
            trace(q + "purchased", purchased, unit, "QTY-13", [("packs", count), ("packSize", pack)]),
            trace(q + "leftover", leftover, unit, "QTY-14", [("purchased", purchased), ("required", required)]),
        ],
    }
