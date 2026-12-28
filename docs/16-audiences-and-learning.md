# 16. Audiences, learning and factory wiring

GharSim serves homeowners, electrical engineers and workers, and students. This document explains how one app can do that without becoming three.

## One design, three ways to see it

Take one bedroom AC circuit:

| Mode | What the user sees |
|---|---|
| Homeowner | "This AC needs its own circuit. Here is what it adds to your cost." |
| Professional | Design current, cable, breaker, derating, voltage drop, metres to buy |
| Learning | The same figures, plus why each step exists and what happens if you get it wrong |

The mode changes what is displayed, never the result.

## Two halves: Play and Plan

- **Play** is a wiring game for students and anyone curious. See the [game design](18-game-design.md).
- **Plan** is the working tool, with homeowner and professional modes.

The learning column above appears in Plan as an "explain this number" option, so an EEE student can move from the game to real calculations. Teachers' assignments may follow later.

## Factory wiring

A factory is not a large house:

| Topic | House | Factory |
|---|---|---|
| Supply | Usually single phase, sometimes three phase | Three phase; larger sites have their own transformer |
| Main loads | Lights, fans, appliances | Motors, machines, welding, compressors |
| Control | Switches | Starters, contactors, overload relays, interlocks, emergency stops |
| Cable routes | Conduit in walls and slabs | Trays, ladders, trenches, armoured cable |
| Distribution | One board per floor | Main panel, sub-panels, motor control centre |
| Drawings | Floor plan | Single-line and control diagrams as well as layout |
| Extra studies | Few | Fault level, protection coordination, power-factor correction, harmonics |
| Special risks | Wet areas | Rotating machines, arc flash, flammable areas |

### Stage 1: play (World 6 of the game)

Reviewed jobs in a small workshop:

1. Three-phase supply and balancing.
2. Motor current: `I = P_shaft ÷ (√3 × V × PF × efficiency)`. For example, 5.5 kW at 415 V, PF 0.85 and 88% efficiency draws 10.2 A.
3. Direct-on-line starter: contactor, overload relay, start and stop buttons.
4. Star-delta starter: ideally reduces both line starting current and starting torque to one third of direct-on-line.
5. Reading a single-line diagram and a control diagram.
6. Power-factor correction: `kVAr = kW × (tan φ₁ − tan φ₂)`.
7. Emergency stop and isolation, as concepts.

These jobs do not produce a BOQ or recommend equipment for a real site.

### Stage 2: design and price (Phase 9)

New component library, panel and tray layouts, single-line diagrams, armoured cable and protection coordination. It needs an industrial electrical engineer, separate standards research, and its own validation rules.

### What the first version must do to keep this possible

- Keep voltage, phases and frequency per project, never fixed at 230 V.
- Treat cable and containment types as data: conduit today, tray later.
- Allow a tree of boards, not just one board.
- Keep a circuit's logical connections separate from its position on the plan, so a single-line diagram can be drawn from the same data.

## Safety in learning content

- Every world of the game states that it is a simulation and that real work needs a competent, authorised person.
- No level teaches working on live equipment.
- A working electrician or engineer approves each level before publication.
