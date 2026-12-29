# 11. User experience

> **Built so far:** the phone-first planner in `apps/play/src/plan`, described in [D17, D19 and D20](decisions.md). It has three views: plan, material, checks. It does not yet have the desktop workspace, modes, tracing or reports below.

## Workspace

```text
+--------------------------------------------------------------------------+
| GharSim  Anand House v   Ground | First    Undo Redo   Saved     Export  |
+-----------+----------------------------------------------+---------------+
| LIBRARY   |                                              | PROPERTIES    |
| Search    |                                              | Switchboard   |
| Lights    |                                              | Height 1200mm |
| Switches  |                FLOOR PLAN                    | Circuit C1    |
| Sockets   |                                              |               |
| Appliances|                                              | Advanced  >   |
| Pipes     |                                              |               |
| Fixtures  |   Layers: Plan / Power / Cold / Hot / Drain  | 2 warnings    |
+-----------+----------------------------------------------+---------------+
| Materials Rs --    Labour Rs --    Total Rs -- (incomplete)   Details ^  |
+--------------------------------------------------------------------------+
```

The canvas gets most of the space. Side panels collapse. The bottom bar is one line until opened.

On phones, show the plan, cost, warnings and report, with light edits. Do not squeeze the full drafting tool into a small screen. Tablets get the editor with one panel at a time. Electricians on site use phones, so the read-only view must load quickly on a slow connection.

## Play and Plan

The start screen offers two choices: **Play** opens the [wiring game](18-game-design.md) at once, with no account. **Plan** opens the design tool described in this document.

## Homeowner and professional modes

Both modes of Plan use the same design and engine. Only the detail changes. The user can switch at any time.

| Homeowner | Professional adds |
|---|---|
| "AC point, 1.5 ton" with a prompt for nameplate watts | Current, power factor, breaker curve |
| "Wire: thick enough" with a reason | Size, capacity, derating, voltage drop |
| "Water pressure in the top shower may be low" | Head, flow, friction loss |
| Total cost and main categories | Line-by-line BOQ, packs, rates, sources |

Critical warnings always appear in every mode.

## First five minutes

1. Offer three starts: sample 2BHK, draw rooms, or trace a plan.
2. The sample opens fully wired and costed, so value is visible immediately.
3. When drawing, the user types room sizes: "Bedroom, 12 ft × 11 ft". Accept feet and inches as well as metres, because Indian plans use both.
4. "Add typical points" proposes lights, fans and sockets for the room. The user edits; nothing is final until accepted.
5. The first cost appears after the first complete circuit.

## Interaction rules

- Snap priority: connection point, wall, alignment guide, grid. Holding a key turns snapping off.
- Moving an item brings its routes along. If a route becomes impossible, highlight it; never delete it silently.
- Undo covers every design action, including accepted suggestions.
- Clicking a BOQ line highlights its source on the plan. Clicking an item lists its materials. This two-way link is the signature interaction.
- After an edit, show the effect: "+ ₹— · +18 m wire · C4 now overloaded".
- Never use colour alone. Each system also has a line style and label.

| Layer | Colour idea | Line |
|---|---|---|
| Electrical | Amber | Solid, thin |
| Cold water | Blue | Solid, medium |
| Hot water | Red | Dashed |
| Soil drain | Brown | Thick |
| Waste drain | Grey-green | Thick, dashed |
| Vent | Purple | Dotted |

Test the final palette for contrast and colour-blindness.

## States to design, not just the happy path

Empty plan, uncalibrated image, calculating, offline with unsaved work, save conflict, missing price, incomplete total, unresolved critical warning, and check not performed.

## Report

- **Page 1 for the homeowner:** plan, total, main categories, top warnings, date, and what is not included.
- **Following pages for the trade:** BOQ, buying list by shop, circuit schedule, pipe schedule, assumptions, price sources, checks performed and not performed.

Every page carries: *"Preliminary planning estimate. Not an approved design or a safety certificate. To be verified by a licensed professional before installation."*

## Language and access

Plan for translation from the start, with text kept in resource files. English first, then Tamil and Hindi, tested with real electricians using the words they actually use. Support keyboard control and screen readers in panels, and provide a list view of canvas items. Use Indian number grouping: ₹1,25,000.
