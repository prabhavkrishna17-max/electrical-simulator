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

## Learning mode

### 1. Guided lessons

Each lesson opens a real, editable design with a goal, and the engine checks the result.

| Level | Lessons |
|---|---|
| Basics | Phase, neutral and earth; one switch and one light; socket; two-way switching |
| House | Distribution board; why circuits are split; MCB and RCCB; cable size; earthing |
| Calculation | Load, current, voltage drop, derating, conduit capacity, material take-off |
| Plumbing | Head and pressure; pipe size; drain slope; traps and vents |
| Factory | See below |

### 2. Switch and fault simulator

The user operates switches and sees which conductors are live and what each load draws. They can then introduce a fault:

| Fault | What the simulation shows |
|---|---|
| Overload | Current above the breaker rating; delayed trip |
| Short circuit | Very high current; fast MCB trip |
| Earth leakage | Phase and neutral current no longer match; RCCB trips although the MCB does not |
| Missing earth | A metal body stays live without being noticed |
| Broken neutral | Loads stop working while parts of the circuit remain live |

It is a teaching model, not a precise prediction. Trip times are shown as "fast" or "delayed" until maker curves are available.

It can reuse the electrical nets that the material calculation already needs ([geometry to quantities](05-geometry-to-quantity.md)). It adds switch positions and a simple steady-state solver.

### 3. "Explain this number"

Every calculated value already carries its formula and inputs. Learning mode adds a short explanation of the formula and a worked substitution.

### 4. For teachers, later

Share an assignment design, collect answers, and compare each student's quantities with the engine's.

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

### Stage 1: learn (after Phase 2)

Fixed, reviewed examples of a small workshop:

1. Three-phase supply and balancing.
2. Motor current: `I = P_shaft ÷ (√3 × V × PF × efficiency)`. For example, 5.5 kW at 415 V, PF 0.85 and 88% efficiency draws 10.2 A.
3. Direct-on-line starter: contactor, overload relay, start and stop buttons.
4. Star-delta starter: ideally reduces both line starting current and starting torque to one third of direct-on-line.
5. Reading a single-line diagram and a control diagram.
6. Power-factor correction: `kVAr = kW × (tan φ₁ − tan φ₂)`.
7. Emergency stop and isolation, as concepts.

These lessons do not produce a BOQ or recommend equipment for a real site.

### Stage 2: design and price (Phase 9)

New component library, panel and tray layouts, single-line diagrams, armoured cable and protection coordination. It needs an industrial electrical engineer, separate standards research, and its own validation rules.

### What the first version must do to keep this possible

- Keep voltage, phases and frequency per project, never fixed at 230 V.
- Treat cable and containment types as data: conduit today, tray later.
- Allow a tree of boards, not just one board.
- Keep a circuit's logical connections separate from its position on the plan, so a single-line diagram can be drawn from the same data.

## Safety in learning content

- Every lesson states that it is a simulation and that real work needs a competent, authorised person.
- No lesson teaches working on live equipment.
- A working electrician or engineer approves each lesson before publication.
