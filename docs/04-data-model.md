# 4. Data model

The complete proposed schema is in [schema.sql](schema.sql). It loads without errors on PostgreSQL 16. It is a design reference, not a migration.

## Main idea: designs are documents, money is rows

- A **design** is edited, undone, copied and versioned as a whole. It is stored as one structured JSON document per version.
- **Catalogue, prices and estimates** are searched, compared and audited. They are ordinary tables.

Normalising every wall and wire into tables would turn each undo and each version copy into hundreds of row changes. The cost of the document approach is that the database cannot enforce links inside a design, so a versioned JSON Schema plus a reference check does that on every save.

## Relationships

```mermaid
erDiagram
  users ||--o{ projects : owns
  projects ||--o{ design_versions : has
  projects ||--o| design_drafts : "is editing"
  design_versions ||--o{ estimates : "is priced as"
  estimates ||--o{ estimate_line_items : contains
  estimate_line_items ||--o{ estimate_line_sources : "comes from"
  estimates ||--o{ engineering_warnings : raises
  material_specs ||--o{ products : "is sold as"
  brands ||--o{ products : makes
  products ||--o{ price_records : "is priced by"
  markets ||--o{ price_records : in
  price_records ||--o{ estimate_line_items : used_by
```

## Where each of the brief's 22 entities lives (§11)

| Entity | Location |
|---|---|
| Users, projects | `users`, `projects` |
| Buildings, floors, rooms, walls, openings | Design document |
| Electrical components, circuits, cable routes | Design document |
| Plumbing fixtures, networks, pipe routes | Design document |
| Material catalogue | `material_specs`, `products` |
| Material brands, suppliers | `brands`, `suppliers` |
| Price records, labour rate records | `price_records`, `labour_rate_records` |
| Estimates, estimate line items | `estimates`, `estimate_line_items` |
| Engineering warnings | `engineering_warnings` |
| Design versions | `design_versions` |

Four additions: `estimate_line_sources` (traceability), `markets` (location prices), and `standards` with `engineering_parameters` (sourced thresholds).

## Design document

All lengths are integer millimetres and every element has a permanent ID. Abridged example:

```json
{
  "schemaVersion": 1,
  "electricalDefaults": {"voltage": 230, "frequencyHz": 50, "phases": 1},
  "floors": [{
    "id": "fl_g", "name": "Ground", "floorToCeilingMm": 3000, "slabMm": 150,
    "vertices": [{"id": "v1", "x": 0, "y": 0}, {"id": "v2", "x": 4000, "y": 0}],
    "walls": [{"id": "w1", "from": "v1", "to": "v2", "thicknessMm": 230}],
    "openings": [{"id": "o1", "wall": "w1", "kind": "door", "offsetMm": 600, "widthMm": 900, "sillMm": 0, "heightMm": 2100}],
    "rooms": [{"id": "r1", "name": "Bedroom", "use": "bedroom"}]
  }],
  "electrical": {
    "components": [{"id": "sb1", "type": "switchboard", "floor": "fl_g", "wall": "w1", "offsetMm": 1700, "heightMm": 1200, "circuit": "c1"}],
    "circuits": [{"id": "c1", "name": "Bedroom lights", "kind": "lighting", "phase": "R", "backup": false}],
    "routeNodes": [], "routeSegments": []
  },
  "plumbing": {"fixtures": [], "networks": [], "routeNodes": [], "routeSegments": []}
}
```

- Walls share vertices, so moving a corner moves both walls. Rooms are the closed loops the walls form, so a room cannot disagree with its walls.
- Wall-mounted items store a wall and an offset, not free coordinates, so they move with the wall.
- Results are never stored in the design document. They are always calculated.

## Design choices worth knowing

| Choice | Reason |
|---|---|
| Spec and product are separate | "2.5 mm² FR wire, green" is a need; "Brand X, 90 m coil" is a purchase. Brands are never merged |
| Price is per **pack**, with an explicit `tax_inclusive` flag and no default | Prevents wrong units and double GST |
| Prices are appended, not edited | Old estimates stay explainable |
| An estimate stores engine version, parameter set, price date and copied values | Reopening it years later shows the same numbers |
| A missing price is `NULL`, never `0` | A zero would silently understate the total |
| A parameter can be marked "verified" only with a standard, clause and reviewer | The database enforces honesty about sources |

Immutability of versions and price records is not enforced by the schema alone. Revoke update and delete rights on those tables from the application's database user.
