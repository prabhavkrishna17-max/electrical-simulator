# 5. From drawing to quantities

This is the link between the visual editor and the BOQ. If it is wrong, everything after it is wrong.

## 5.1 Setting the scale

- **Drawn plans:** the editor works directly in millimetres.
- **Imported images and PDFs:** the user marks two points and types the real distance.

`mm per pixel = real distance in mm ÷ pixel distance`

Ask for a second measurement in the other direction. If the two scales differ by more than 2% (planning default), warn that the scan may be stretched or skewed. Until the plan is calibrated, no length or cost is shown. An imported plan is only a background for tracing; it never creates measurements by itself.

## 5.2 Routes are 3D networks

The user draws in 2D, but wires and pipes also go up and down. Every route point has a height.

`segment length = √(Δx² + Δy² + Δz²)`

Rises and drops are added automatically from the component's mounting height and the route's level. For a ceiling route:

`drop = ceiling route height − component mounting height`

Default electrical runs go along the ceiling or slab, then vertically down walls, because that is common practice. Users may choose wall or floor routing. Default mounting heights are editable planning defaults.

A route is a graph: **nodes** (boxes, fittings, components, bends) joined by **segments** (straight pieces of conduit or pipe). Shared segments exist once, so conduit is not counted twice.

## 5.3 Electrical: count each conductor

A *net* is one electrical conductor path, such as "switched live from switchboard to light 1".

**ELEC-QTY-01:** `net length = sum of lengths of the segments that connect its terminals`

**ELEC-QTY-02:** `wire quantity for a size and colour = sum of its net lengths`

**ELEC-QTY-03:** `conductors in a segment = number of nets passing through it`

The third result gives conduit fill and cable grouping without extra work.

| Net | Connects |
|---|---|
| Incoming live, neutral, earth | Distribution board → switchboard |
| Switched live, one per switched point | Switch → its light or fan |
| Outgoing neutral, earth | Switchboard → all points it serves |
| Two strappers | Between a pair of two-way switches |
| Socket live, neutral, earth | Distribution board → socket or sockets on the circuit |

This assumes neutral and earth loop through the switchboard. The alternative, joining at ceiling boxes, uses less wire but leaves joints that are harder to reach. The method is a project setting, shown in the report. Confirm the default with working electricians.

If a route graph contains a loop, ask the user which path a circuit takes. Do not silently pick the shortest.

## 5.4 Conduit and accessories

| Item | Rule |
|---|---|
| Conduit | Sum of unique segment lengths, by diameter |
| Bends | Direction changes marked as fittings; site-bent conduit counts none |
| Boxes | One per junction node plus one per ceiling point |
| Couplers | For each straight segment: `ceiling(length ÷ stock length) − 1` |
| Saddles | Surface runs: `ceiling(length ÷ spacing) + 1`; concealed runs use a different fixing item. IS 732:1989 recommends 600 mm spacing for rigid non-metallic conduit; confirm in the 2019 edition |

## 5.5 Plumbing

| Item | Rule |
|---|---|
| Pipe | Sum of centreline lengths by system, material, diameter and pressure class |
| Elbow | Two pipes meeting at an angle |
| Tee | Three pipes meeting; reducing tee if a size differs |
| Reducer | Two pipes in line with different sizes |
| Coupler | As for conduit |
| Clamps | By spacing, from the pipe maker's table for that size and temperature |
| Solvent cement | By joint count and pipe size, from the maker's coverage table |

Centreline length slightly overstates pipe because fittings take up part of the run. Keep that simple rule and state it. Hot, cold and drainage never share a network.

## 5.6 Allowances and rounding

```mermaid
flowchart LR
  A["Theoretical<br/>from geometry"] --> B["Installation<br/>+ terminations"]
  B --> C["Required<br/>+ wastage"]
  C --> D["Purchase<br/>whole packs"]
```

| Step | Formula |
|---|---|
| QTY-10 Installation | `theoretical + (number of ends × tail length)` |
| QTY-11 Required | `installation × (1 + wastage)` |
| QTY-12 Packs | `ceiling(required ÷ pack size)` |
| QTY-13 Purchased | `packs × pack size` |
| QTY-14 Leftover | `purchased − required` |

Rules:

- Vertical drops are geometry, so they belong in *theoretical*. Do not add them again as an allowance.
- Wastage is applied once, to the project total of each product.
- Items counted in pieces have no percentage wastage unless the user adds spares.
- If a product is sold loose, purchased equals required, rounded to the shop's cutting step.
- Use decimals throughout. `ceiling()` on floating-point numbers buys extra packs by mistake.

**Later improvement:** the pack formula assumes offcuts can be joined. That is fair for coupled conduit. For wire, a coil end may be too short for the next run, and joints in the middle of a conduit run are not acceptable. A cutting plan that fits actual runs into coils and lengths would give a truer purchase figure.

## 5.7 Automatic routing

The MVP offers *suggested* routes: along walls and ceilings at right angles, avoiding doors and columns, and joining an existing run when possible. The user accepts or edits them. Quantities always come from the accepted route.
