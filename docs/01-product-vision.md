# 1. Product vision

## The problem

Before building a house in India, an owner usually gets a one-line electrical and plumbing quote: a rate per point, or a rate per square foot. They cannot tell what is included, whether it is adequate, or whether the material bill is reasonable. The electrician or plumber works from experience and a hand sketch, and the real routes are decided on site.

GharSim gives both sides one drawing. From it come the quantities, the cost and a list of things that need a professional's attention.

## Who it is for

| User | What they want to know | What they see by default |
|---|---|---|
| Homeowner | What do I need, how much, what will it cost? Is this quote fair? | Plain-language settings, total cost, important warnings |
| Electrician or plumber | A fast, credible quotation and a buying list | Point counts, coils and lengths, labour methods |
| Engineer or architect | Can I check this? | Circuit schedule, formulas, assumptions, sources |
| Small contractor | Several projects, revisions, procurement | Version comparison, brand comparison, exports |
| Student, or anyone curious | What happens if I connect this? | A wiring game: build it, switch it on, see what happens |

GharSim is one app for all of these people, not a homeowner app with extras. It has two halves: **Play**, a [wiring game](18-game-design.md), and **Plan**, the design and costing tool. See [audiences, learning and factory wiring](16-audiences-and-learning.md).

**First project type to get right:** a new independent house of one or two floors. A homeowner plans it and an electrician prices it. The game starts smaller still: one light and one switch. Apartments and renovation use the same engine but need extra data, such as existing wiring and building risers, so they follow.

## What makes it different

1. **Quantities come from routes, not floor area.** Every metre traces back to a line on the drawing.
2. **It shows what you must buy, not only what you need.** Wire comes in coils per colour and pipe in fixed lengths.
3. **Every price has a source and a date.** A missing price shows as missing.
4. **It explains itself.** Any number opens to show its formula, inputs and assumptions.
5. **It covers electrical and plumbing together**, so shared walls, chases and conflicts are visible.

A first market search found Indian Excel estimate templates, paid estimation services and tender-oriented BOQ apps. It did not find a residential, drawing-driven tool covering both systems. That was a brief search, not proof that none exists. Do a proper competitor review before spending on marketing.

## User workflow

| Step | User does | System does |
|---|---|---|
| 1. Create project | Name, building type, floors, area, PIN code, new or renovation | Picks a pricing market and default settings |
| 2. Floor plan | Draws rooms, or traces over a calibrated image | Builds walls, rooms and floor heights |
| 3. Choose systems | Electrical, plumbing or both | Shows the relevant layers and library |
| 4. Place and connect | Drags components, draws or accepts suggested routes | Snaps, assigns circuits and networks |
| 5. Review live results | Changes the design | Recalculates quantities, cost, loads and warnings |
| 6. Report | Picks brands, labour method, contingency | Freezes a dated estimate; exports PDF and Excel |

## Principles that settle arguments

When two goals conflict, the higher one wins.

1. **Correct** before attractive.
2. **Honest** before complete. "Price not available" beats a guess.
3. **Traceable** before clever.
4. **Simple by default**, with detail one click away.
5. **Planning, never certification.** Every output says that a licensed professional must verify it.

## Out of scope for the first release

Designing or estimating factory installations, 3D, supplier marketplace, payments, DXF import, automatic recognition of rooms from images, rainwater networks, fire-fighting, HVAC design, solar design, buildings taller than ground plus three floors, and any form of compliance certificate.

## How we will know it works

| Measure | Why it matters |
|---|---|
| Quantity error against as-built measurements, per material | The core claim. Report the measured error; set a target after the first houses |
| Share of BOQ value with a price newer than 90 days | Cost credibility |
| Share of BOQ lines traceable to drawing elements (must be 100%) | Trust |
| Share of new users who reach a first BOQ | Usability |
| Professionals who send a GharSim BOQ to a customer | Real-world value |

The first measure needs real houses. Finding three to five recently completed or in-progress homes whose electrician will share actual consumption is the most valuable non-coding task in the plan.
