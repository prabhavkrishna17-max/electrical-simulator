# GharSim: the work app

For homeowners and people in the trade: the house planner (`src/plan`), and realistic wiring practice. The simple game for everyone is a separate app, [apps/game](../game/README.md) ([D26](../../docs/decisions.md)). In the practice part, you connect wires in a 3D room, turn on the power and see what happens. Game design: [docs/18-game-design.md](../../docs/18-game-design.md).

```bash
npm install
npm run dev      # play while editing
npm test         # physics, protection, levels and translations
npm run build    # dist/index.html, plus the Python runtime in dist/py for the planner
npm run bake     # recalculate the room's light after changing src/scene/room.ts (minutes)
npm run photos   # fetch the surface photos again (Poly Haven, CC0)
npm run e2e      # plays the built game through its buttons; needs Playwright with Chromium
```

| Folder | Holds |
|---|---|
| `src/sim` | Circuit solver, breaker behaviour, and `parameters.json` with a source for every value |
| `src/game` | Levels as data, circuit building, checks, hints |
| `src/scene` | The 3D room. Knows nothing about rules. `room.ts` is the still furniture, `parts.ts` the electrical parts, `surfaces.ts` the materials and stored light |
| `src/plan` | The planner. `doc.ts` is the drawing as data, `calc.ts` runs the Python library from `packages/core`, `plan.ts` is the screen |
| `src/ui` | Words in Tamil, Hindi and English, sound, styles |

To add a job, add an entry to `src/game/levels.ts` and its words to `src/ui/text.ts`. The tests check that it can be solved. Any wiring that truly works is accepted; `guide` is used only for hints and the wire target.

**Needs review:** the Tamil and Hindi are first drafts. Values marked `planning_default` in `parameters.json` are game assumptions.

Without `dist/py` beside it, the page loads the same Python version from jsDelivr. The game itself needs neither.

Add `?sharp` to the address to keep full sharpness on a slow computer, for taking pictures.
