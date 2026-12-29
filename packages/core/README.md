# gharsim-core

Plan's calculation library: wire, conduit, protection, material and cost for a single-phase home. Pure Python 3.12+, standard library only, so it also runs in the browser through Pyodide. It never reads a clock, file, network or database.

Results are planning estimates. A licensed electrical professional must verify them.

## Run the tests

```bash
cd packages/core
python -m pytest
```

## Use it

```python
from gharsim_core import compute, compute_json

result = compute(design, parameters, catalogue, settings, prices)  # dicts in, JSON-ready dict out
text = compute_json('{"design": ..., "parameters": ..., "catalogue": ..., "settings": {}, "prices": {}}')
```

- `parameters` and `catalogue` are `data/parameters/electrical-v1.json` and `data/catalogue/electrical-v1.json`. A sample design is `data/samples/2bhk.json`.
- Bad input raises `InputError` (a `ValueError`). `compute_json` returns `{"error": {"type", "message", "elements"}}` instead.
- Decimals are strings. Lengths ending in `Mm` are whole millimetres; other lengths are metres.
- `prices`: `{specId: {"price", "per": "pack", "taxInclusive", "gstRate": "0.18", "source", "date"}}`.
- `settings`, all optional:

| Key | Meaning |
|---|---|
| `parameterOverrides` | `{parameterId: value}`: wastage, wire tail, ambient temperature, default watts and so on |
| `demandFactor` | One number, or `{"lighting", "power", "dedicated"}` |
| `sanctionedLoadW` | From the electricity bill |
| `labour` | `{"ratePerPoint", "scope"}` |
| `discount`, `transport`, `equipment`, `contingencyRate` | Amounts ex tax, and a fraction |
| `spares` | `{specId: pieces}` |
| `asOf` | Today's date, to flag old prices |

- `design.supply.letThroughA2s` enables the short-circuit check. `component.pf` and `floor.slabMm` are optional.

## Modules

| File | Work |
|---|---|
| `design.py` | Reads and checks the design |
| `geometry.py`, `routing.py` | Route graph and take-off; suggested routes |
| `electrical.py` | Load, circuits, wire size, protection, conduit |
| `quantities.py`, `cost.py` | Wastage and packs; tax and totals |
| `validation.py` | Warnings, by key so the UI can translate them |
| `compute.py` | Joins the steps |

For your own routes, use `Graph`, `take_off`, `couplers` and `boq_line` directly, as `tests/test_golden.py` does.

## Choices to know about

- One conduit normally holds one circuit. Two share only where neither wire has to grow and every shared piece fits. More than two never share, because no grouping factor is on record for them.
- Shared circuits are designed for at least their planning limit (800 W or 3,000 W), as in the worked example. An appliance alone uses its own watts.
- Warnings whose ID starts with `PLAN-` are not in `docs/09-validation-rules.md` yet.

## Not covered

Three phase, plumbing, the incoming cable, main switch, earth electrode, bends, fixings, fittings and appliances, backup circuits, several RCCBs, avoiding doors and columns, distances from water, starting current and breaker coordination. The result lists these in `notCovered` and `checksSummary`.
