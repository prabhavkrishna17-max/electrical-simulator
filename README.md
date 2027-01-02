# Minnal

Two apps, built for India:

- **Current!** ([apps/game](apps/game/README.md)): a very simple game that looks like real life. The power is gone: swipe wires through a dark street, light the houses, and do not let the wires burn. For anyone.
- **Minnal** ([apps/pro](apps/pro/README.md)): for homeowners, electrical engineers and workers. Draw a home's wiring and plumbing, then see the material it needs and what it will cost. It also has realistic wiring practice.

**Status:** the simple game is complete and needs real players: the fast night game Power cut!, and ten ideas in forty steps with experiments, twenty jobs in twenty places, guessing, repairs, and an own practice board, all in one file that works without a network. The work app has nine practice jobs and endless service calls. The first planner works for wiring and water: draw a home once, get both material lists, with the pump and its pipe up to the roof tank, add your own prices, and see one bill for the whole house. Both apps share one circuit solver, [packages/circuit](packages/circuit). See also [packages/core](packages/core/README.md). Upper floors, export and real prices are designed but not built, and no engineer has checked the values.

> Minnal produces preliminary planning estimates. It does not certify an installation. A licensed professional must verify every design.

## Start here

| If you want to know | Read |
|---|---|
| Continue the work app in a new chat | [Minnal: start here](docs/20-work-app-handover.md) |
| What we are building, and for whom | [Product vision](docs/01-product-vision.md) |
| What was corrected or missing in the original idea | [Brief review](docs/02-brief-review.md) |
| What to build first | [Implementation plan](docs/12-roadmap.md) |
| What still needs a decision | [Risks and open questions](docs/13-risks-and-open-questions.md) |

## All documents

**Product**

- [Original brief](docs/00-original-brief.md)
- [Product vision](docs/01-product-vision.md)
- [Brief review](docs/02-brief-review.md)
- [Game design](docs/18-game-design.md)
- [Game vision: where it goes next](docs/19-game-vision.md)
- [Audiences, learning and factory wiring](docs/16-audiences-and-learning.md)
- [User experience](docs/11-ux-design.md)
- [Idea bank](docs/14-idea-bank.md)

**Engineering**

- [From drawing to quantities](docs/05-geometry-to-quantity.md)
- [Electrical engine](docs/06-electrical-engine.md)
- [Plumbing engine](docs/07-plumbing-engine.md)
- [Cost engine](docs/08-cost-engine.md)
- [Validation rules](docs/09-validation-rules.md)
- [Standards register](docs/10-standards-register.md)
- [Worked example](docs/15-worked-example.md)

**Technical**

- [Architecture](docs/03-architecture.md)
- [Data model](docs/04-data-model.md) and [schema](docs/schema.sql)
- [Decision log](docs/decisions.md)

**Delivery**

- [Implementation plan](docs/12-roadmap.md)
- [Field review sheet](docs/17-field-review-sheet.md)
- [Risks and open questions](docs/13-risks-and-open-questions.md)

## The brief's ten pre-coding steps

| Step (§15) | Where |
|---|---|
| 1. Understand the product | [Vision](docs/01-product-vision.md) |
| 2. Missing engineering requirements | [Brief review](docs/02-brief-review.md) |
| 3. Modular architecture | [Architecture](docs/03-architecture.md) |
| 4. Database schema | [Data model](docs/04-data-model.md) |
| 5. Calculation formulas | [Electrical](docs/06-electrical-engine.md), [plumbing](docs/07-plumbing-engine.md), [cost](docs/08-cost-engine.md) |
| 6. Standards and applicability | [Standards register](docs/10-standards-register.md) |
| 7. Geometry to quantities | [From drawing to quantities](docs/05-geometry-to-quantity.md) |
| 8. Pricing and pack sizes | [Cost engine](docs/08-cost-engine.md) |
| 9. Incremental plan | [Implementation plan](docs/12-roadmap.md) |
| 10. Risks and dependencies | [Risks](docs/13-risks-and-open-questions.md) |
