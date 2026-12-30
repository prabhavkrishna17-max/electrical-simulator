# gharsim-core

Plan's calculation library: wire, conduit, protection, water, drains, material and cost for a single-phase home. Pure Python 3.12+, standard library only, so it also runs in the browser through Pyodide. It never reads a clock, file, network or database.

Results are planning estimates. A licensed electrical professional and a plumbing professional must verify them.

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

## Plumbing

```python
from gharsim_core import compute_plumbing, compute_plumbing_json  # same request, errors and number formats as compute
```

- Data: `data/parameters/plumbing-v1.json` and `data/catalogue/plumbing-v1.json`. `data/samples/2bhk-plumbing.json` is a `plumbing` object for the sample house.
- `design.plumbing`: `{"items": [{"id", "type", "floor", "room", "x", "y", "heightMm"}], "people", "litresPerPerson", "daysBetweenSupply", "reserveDays", "tankDays"}`. Only `items` matters; the rest falls back to parameters.
- Item types: `wc`, `basin`, `shower`, `kitchen_sink`, `washing_machine`, `tap`, `geyser`, `tank` (at most one), `stack` (any number; each fixture uses the nearest), `sump_pump` (at most one). IDs must differ from those in `design.components`.
- Optional on an item: `flowLps`, `minKPa`, `trap: false`; on a geyser `reliefValve: true`, `litres`, `watts`; on the tank `litres`. The tank's `heightMm` is its outlet above the slab.
- A geyser in `design.components` counts too, unless `plumbing.items` has one in that room.
- `settings` are those of `compute` without `demandFactor` and `sanctionedLoadW`, plus `simultaneity`: `"root"` or a share above 0 and up to 1.
- The result has `summary`, `demand`, `networks` (`cold`, `hot`, `drain`, `rise`), `fixtures`, `geysers`, `pump`, `boq`, `totals`, `warnings`, `checksSummary`, `notCovered` and `parametersUsed`. Every `trace` in `demand`, segments, fixtures and pump is a list.
- Supply segments run from the tank or geyser to the fixture; drain segments run from the fixture to the outlet. Drain nodes are drawn level, and the true fall is in `fallMm`, `invertStartMm` and `invertEndMm` (below the floor).

## Both trades in one bill

```python
from gharsim_core import compute_house, compute_house_json

result = compute_house({"wiring": {"design", "parameters", "catalogue", "settings", "prices"}, "water": {...}})
result["bill"]["total"]  # also result["wiring"] and result["water"], as compute and compute_plumbing return them
```

`bill` has `materialTotal`, `gstTotal`, `labourAmount`, `total` and others, the same for each trade in `trades`, and `incomplete`, `incompleteReasons`, `missingPrices` and `trace`. An amount nobody knows is `null`, never zero. A product that is in both catalogues is an error.

## Modules

| File | Work |
|---|---|
| `design.py` | Reads and checks the design |
| `geometry.py`, `routing.py` | Route graph and take-off; suggested routes |
| `electrical.py` | Load, circuits, wire size, protection, conduit |
| `quantities.py`, `cost.py` | Wastage and packs; tax and totals |
| `validation.py` | Warnings, by key so the UI can translate them |
| `compute.py` | Joins the steps |
| `water.py`, `drainage.py` | Plumbing formulas and pipe sizes: pressure pipes; gravity pipes |
| `plumbing.py`, `plumbing_rules.py` | `compute_plumbing`: networks and material; warnings |
| `house.py` | `compute_house`: both trades and one bill |

For your own routes, use `Graph`, `take_off`, `couplers` and `boq_line` directly, as `tests/test_golden.py` does.

## Choices to know about

- One conduit normally holds one circuit. Two share only where neither wire has to grow and every shared piece fits. More than two never share, because no grouping factor is on record for them.
- Shared circuits are designed for at least their planning limit (800 W or 3,000 W), as in the worked example. An appliance alone uses its own watts.
- Warnings whose ID starts with `PLAN-` are not in `docs/09-validation-rules.md` yet.

- **Water flow:** the number of taps running together is the square root of the number installed, rounded up, taking the largest flows (IS 12183 Part 1:1987, 4.4.4).
- **Pipe size:** each supply pipe starts at the smallest size under the velocity limit, then grows where a fixture lacks pressure. If no size can help, it stays small and the warning asks for a higher tank.
- **Drain load:** fixture units come from IS 1742:1983. The table row used is the largest one not above the true bore.
- **Hot water:** fixtures use the geyser in their own room, or else the nearest. Hot pipe stays low inside one room, and runs at the ceiling when it leaves.
- **Tank:** without a sump pump the overhead tank holds all storage. With one, it holds `tankDays` and the sump holds the rest, and at least half as much as the tank.
- **Pump:** `pump.ask` is what to look for in the maker's chart, rounded up. The library never picks a pump. The parts at the pump come from `accessories.sump_pump`, where `{size}` and `{material}` are filled in.
- **Tees:** a tee has one size, with a reducer on each smaller arm, instead of a reducing tee.

## Not covered

Three phase, the incoming cable, main switch, earth electrode, bends, fixings, fittings and appliances, backup circuits, several RCCBs, avoiding doors and columns, distances from water, starting current and breaker coordination. For plumbing: fixtures and taps, clamps, solvent cement, the drain from the stack to the chamber, the pipe from the street, the sump, the pump's base and level switch, and rainwater. The result lists these in `notCovered` and `checksSummary`.
