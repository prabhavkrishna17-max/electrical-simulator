# 3. Technical architecture

Status: proposed. Decisions and rejected alternatives are in the [decision log](decisions.md).

## Overview

```mermaid
flowchart LR
  subgraph Browser["Browser: React + TypeScript"]
    UI["Panels and forms"]
    Canvas["2D editor (Konva)"]
    Doc["Design document + undo history"]
    UI --> Doc
    Canvas --> Doc
  end
  subgraph Server["Server: Python + FastAPI"]
    API["API layer"]
    Core["gharsim-core: pure calculation library"]
    Jobs["Report and file jobs"]
    API --> Core
    Jobs --> Core
  end
  DB[("PostgreSQL")]
  Files[("Object storage")]
  Doc -- "design + settings" --> API
  API -- "quantities, cost, warnings, traces" --> UI
  API --> DB
  Jobs --> DB
  Jobs --> Files
```

It is **one deployable backend with clear internal modules**, not a set of microservices. The brief's ten services become ten modules.

## The most important rule

`gharsim-core` is a plain Python library. It knows nothing about HTTP, databases, users or screens.

```python
result = compute(design, catalogue_snapshot, price_snapshot, parameters, settings)
```

The same inputs always give the same output. It never reads the clock, the network or a database. That is what makes the calculations testable and old estimates reproducible, and it means an imported plan and a hand-drawn plan use the same engine.

## Proposed repository layout

```text
apps/
  web/                    React, Vite, TypeScript, Tailwind, react-konva
  api/                    FastAPI, SQLAlchemy, Alembic
packages/
  core/                   gharsim-core
    geometry/             scale, lengths, route graph, 3D rises and drops
    electrical/           loads, circuits, cables, protection, DB schedule
    plumbing/             demand, storage, supply, drainage
    quantities/           take-off, allowances, wastage, packs
    pricing/              product choice, tax, transport, contingency
    labour/               the four labour methods
    validation/           rules and warnings
    trace/                formula and input records
  design-schema/          JSON Schema; generates TypeScript and Pydantic types
data/
  parameters/             versioned engineering parameters with sources
  catalogue/              specs and sample products
docs/
```

These folders do not exist yet; Phase 0 creates them.

## Mapping the brief's services

| Brief (§10) | Where it lives |
|---|---|
| project_service, floorplan_service, authentication_service | `apps/api` |
| electrical_engine, plumbing_engine | `core/electrical`, `core/plumbing` |
| material_estimator | `core/quantities` |
| pricing_engine, labour_estimator | `core/pricing`, `core/labour` |
| validation_engine | `core/validation` |
| report_generator | `apps/api` jobs, reading a saved estimate |

## How a live update works

1. The user drags a component. The browser moves it and stretches attached routes at once, and shows raw lengths locally.
2. On release, or after a short pause in typing, the browser sends the design to `POST /v1/compute`.
3. The server returns quantities, costs, loads, warnings and traces.
4. Each response carries the request's revision number. The browser ignores any older than the latest edit.
5. Until the answer arrives, affected figures appear dimmed. **The browser never invents engineering results.**

Targets to test in Phase 0, not promises: canvas at 60 frames per second with 500 elements; compute under 100 ms on the server for a two-floor house; visible update within 500 ms on a typical connection.

## API sketch

| Method and path | Purpose |
|---|---|
| `POST /v1/projects`, `GET /v1/projects/{id}` | Project details |
| `PUT /v1/projects/{id}/draft` | Autosave; rejects a stale revision with 409 |
| `POST /v1/projects/{id}/versions` | Save a named, immutable version |
| `POST /v1/compute` | Stateless calculation for live editing |
| `POST /v1/projects/{id}/estimates` | Freeze an estimate against a version and price date |
| `GET /v1/estimates/{id}/compare/{other}` | Explain what changed |
| `POST /v1/estimates/{id}/exports` | Create PDF or Excel |
| `GET /v1/catalogue/specs`, `/products`, `/prices` | Catalogue browsing |
| `POST /v1/admin/price-imports` | Checked CSV price upload |

## Traceability

Every calculated value carries a trace. It powers the "why this number?" panel, the detailed report and the tests.

```json
{
  "id": "qty:wire.cu.fr.1_5.black:theoretical",
  "value": "17.6",
  "unit": "m",
  "formula": "ELEC-QTY-01",
  "inputs": [
    {"element": "net:C1.N_in", "value": "9.0"},
    {"element": "net:C1.N_out", "value": "8.6"}
  ],
  "parameters": []
}
```

## Testing

| Level | What it proves |
|---|---|
| Unit | Each formula against a hand calculation |
| Golden | Complete sample houses against reviewed results; the first is the [worked example](15-worked-example.md) |
| Property | Rules that must always hold, listed below |
| Contract | Frontend and backend agree on the design schema |
| Browser | Draw a room, wire it, see a BOQ |
| Field | Estimates against actual consumption in real houses |

Property tests to include:

- Purchased quantity is never less than required quantity.
- The sum of a line's traced sources equals its theoretical quantity.
- Moving the whole house does not change any quantity.
- Splitting a straight route into two segments does not change its length or conductor totals.
- Changing a price never changes a quantity.
- An unpriced line always makes the total "incomplete".

## Security and privacy

- Check project ownership on every request, in one shared place.
- Treat uploaded plans as hostile: limit type and size, process in an isolated worker, serve through short-lived links.
- House plans, addresses and electrical layouts are sensitive. Collect a PIN code, not a full address. Support export and deletion, and review India's Digital Personal Data Protection Act before launch.
- Use an established authentication library or provider. Do not write password handling from scratch.
- Escape formula-like text (`=`, `+`, `-`, `@`) in Excel exports.
