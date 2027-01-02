# 12. Implementation plan

## Three ways to build this

| | A. Follow the brief's phases in order | B. Calculator first | C. Thin slice, then widen |
|---|---|---|---|
| Approach | Finish the editor, then electrical, then cost | Build engines with forms, add drawing later | One room from drawing to priced BOQ, then add breadth |
| Strength | Simple to explain | Proves the maths early | Tests the riskiest links early; always demonstrable |
| Weakness | First BOQ arrives in Phase 3; late surprises | Loses the visual difference; form inputs don't match drawing data | Needs discipline to keep the slice thin |

**Recommendation: C.** The largest risk is not the editor or the maths alone. It is whether a drawing can produce quantities that electricians agree with. Option C answers that first. The brief's eight phases are kept, with an added Phase 0 and safety checks moved earlier.

Sizes below are relative (S, M, L, XL). No dates are given because team size and availability are unknown.

## Two tracks

> **Update:** these are now two apps ([D26](decisions.md)). The simple game, `apps/game`, is **built: the fast night game Power cut!, a path of forty steps with experiments, twenty jobs, guessing and repairs, and an own practice board** ([D33 to D36](decisions.md)). It needs play tests to see whether people really want to play again, on real phones, and checks by an electrician and by Tamil and Hindi speakers. The G steps below are the realistic practice inside the work app, `apps/pro`.

The app has a game (**Play**) and a design tool (**Plan**). Each is useful alone, so they are separate tracks that share component names, checks and sourced engineering data.

**Recommendation: build the first playable game before the planner.** It is much smaller, and needs no prices, accounts or floor plans. It also gives people something to try while the planner is reviewed.

| Game step | Contents | Starts |
|---|---|---|
| G1 (M) | World 1 and free practice. **Built; needs play tests** with real people and phones ([what remains](18-game-design.md)) | First |
| G2 (M) | Worlds 2 and 3: room, board, MCB, RCCB | After G1 play tests |
| G3 (L) | Worlds 4 and 5; "Try it" on planned houses | After Phase 2 |
| G4 (L) | World 6: workshop and motors | After G3, with an industrial reviewer |

The numbered phases below are the Plan track. With one developer, do G1, then Phase 0, then alternate. If G1 is not fun, fix or drop it before G2.

## Phase 0: Foundation and thin slice (L)

**Built,** except the shared schema and automatic test runs. It uses SVG and runs Python on the phone ([D19, D20](decisions.md)). It also already has a sample 2BHK, circuits, wire sizing, checks and user-entered prices. The decision gate below has **not** been passed.

| Work | Done when |
|---|---|
| Repository, formatting, tests and CI | A failing test blocks a merge |
| Design schema v1 with generated types | Browser and server reject the same bad document |
| Canvas trial in Konva | 500 elements stay smooth on a mid-range laptop; snapping feels right |
| Core library: geometry, nets, quantities, packs | [Worked example](15-worked-example.md) passes exactly |
| Decimal and trace support | Brief's own examples pass, including 100 m + 10% = 110 m |
| One screen: draw a room, place board, switchboard and light, see BOQ | Moving the light changes the metres |

**Decision gate:** show the slice to at least three working electricians. If they reject the wiring method or quantities, fix the model before adding features.

## Phase 1: Projects and floor plans (L)

Accounts, project creation, room and wall editing, doors and windows, several floors, image/PDF tracing with calibration, autosave, versions, undo.

**Done when:** a new user can redraw a real two-floor house, close the browser, return and find it unchanged; a stale save is refused, not overwritten; and calibrated distances match known dimensions.

## Phase 2: Electrical planning (XL)

Component library, circuits, route drawing and suggestions, two-way switching, load, cable sizing, voltage drop, RCD and earthing, distribution board schedule, and rules `E-*`.

**Done when:** a licensed engineer has reviewed the formulas and one full house; every result shows its trace; and anything not evaluated says so.

## Phase 3: Electrical estimate (L)

Catalogue, price import with checks, wastage and packs, material BOQ, first PDF and Excel export.

**Done when:** every line has a source, unit, price date and traced elements; missing prices make the total incomplete; and quantities have been compared with at least one real house.

> **First public release.** A useful electrical planner and material estimator for one city.

## Phase 4: Plumbing (XL)

Fixtures, cold, hot and drain networks, tanks, sump and pump, pipe sizing, fittings, slab-depth check, and rules `P-*`.

**Done when:** a plumbing professional has reviewed the formulas and one full house, and SP 7:2026 values are verified.

## Phase 5: Complete cost (L)

Labour methods, GST modes, transport, contingency, brand comparison, more cities, version comparison.

**Done when:** an accountant has reviewed the tax handling, and changing one setting explains exactly why the total changed.

## Phase 6: Deeper validation (M)

Cross-system conflicts, bathroom zones, protection coordination with maker data, slab-casting checklist, professional review and sign-off record.

## Phase 7: 3D (L)

Generate 3D from the same design document; heights already exist from Phase 0. Start with view-only and floor cutaways.

## Phase 8: Commercial features (XL)

Professional accounts, branded quotations, supplier pricing, contractor connections. Begin only when users return without being prompted.

## Phase 9: Factory design and estimating (XL, separate decision)

Three-phase motor circuits, starters, panels, cable trays and armoured cable. This needs an industrial electrical engineer as reviewer and its own standards research. See [the scope](16-audiences-and-learning.md).

**Do not start until** the residential engine is reviewed and in use.

## Dependencies

```mermaid
flowchart LR
  P0["0 Slice"] --> P1["1 Plans"]
  P1 --> P2["2 Electrical"]
  P2 --> P3["3 Electrical cost"]
  P1 --> P4["4 Plumbing"]
  P3 --> P5["5 Full cost"]
  P4 --> P5
  P5 --> P6["6 Validation"]
  P1 --> P7["7 3D"]
  P5 --> P8["8 Commercial"]
  G1["G1 First game"] --> P0
  G1 --> G2["G2 Room and board"]
  G2 --> G3["G3 House and faults"]
  P2 --> G3
  G3 --> G4["G4 Workshop"]
  P6 --> P9["9 Factory design"]
```

Phases 2 and 4 can run in parallel with two developers. With one, finish electrical first.

## Work that does not need code, start now

| Task | Needed by |
|---|---|
| Get the [field review sheet](17-field-review-sheet.md) answered by the founder's uncle and his son | Phase 0 gate |
| Find one more electrician, and houses with real consumption figures | Phase 0 gate |
| Buy or access IS 732, SP 30, IS 3043 and SP 7:2026 | Phase 2 |
| Agree terms with an electrical engineer reviewer | Phase 2 |
| Collect prices from 3–5 shops in the pilot city | Phase 3 |
| Agree terms with a plumbing reviewer | Phase 4 |
| Get accountant and legal advice | First public release |

## Next game tickets

1. Play tests with the founder's uncle, his son and people who do not use apps much.
2. Test speed on low-cost Android phones.
3. Native speakers from the trade correct the Tamil and Hindi.
4. Run the tests automatically on every push.
5. World 2: fan with regulator and staircase two-way switch (**built**), more rooms.

Service calls (World 5) are built.

## Next planner tickets

1. Show the sample house to electricians: pipe sharing (D21), loops in the drop, usual fittings, wastage.
2. Doors, windows and L-shaped rooms; upper floors.
3. Two-way switches and circuits on screen. The engine already handles both.
4. Sanctioned load, appliance watts and wastage as settings.
5. PDF and image export for WhatsApp.
6. Plumbing engine (**first version built**, [D24, D25](decisions.md)). The pump line and one bill for both trades are built ([D29, D30](decisions.md)). Next: a plumber's review.

## First ten planner tickets (1, 3 to 7 and 10 done; 2, 8 and 9 replaced by D19 and D20)

1. Repository structure, linting, tests, CI.
2. Design schema v1 and reference checker.
3. Core: units, decimals and trace type.
4. Core: 3D route graph and lengths.
5. Core: nets and conductor counts.
6. Core: allowances, wastage and packs, with property tests.
7. Golden test from the worked example.
8. `POST /v1/compute`.
9. Konva trial: walls, snapping, pan and zoom.
10. Thin slice screen joining 8 and 9.

## Definition of done for any calculation

- It has an ID, formula, units and a written source.
- It has a hand-worked test and an edge-case test.
- Its trace is visible in the interface.
- Its thresholds are in parameter data with a verification status.
- Someone other than the author has checked it.
