# Current!

A very simple cartoon wiring game. Drag a plug to its hole, press the big yellow button, and one more place on the street gets its power back. Design: [docs/18-game-design.md](../../docs/18-game-design.md).

```bash
npm install
npm run dev      # play while editing
npm test         # every possible wiring of every level, checked against the circuit
npm run build    # dist/index.html, one self-contained file
npm run e2e      # plays the built game with real drags; needs Playwright with Chromium
```

| File | Holds |
|---|---|
| `src/circuit.ts` | The ten levels, and the judge that runs the shared solver in `packages/circuit` |
| `src/machines.json` | Wattages, chosen for the game |
| `src/stage.ts` | Street, wires, camera, sky, effects |
| `src/hero.ts`, `src/props.ts`, `src/kit.ts` | The electrician, the machines, and the shapes and ink lines they are made of |
| `src/words.ts` | Every word in Tamil, Hindi and English (first drafts) |
| `src/main.ts` | Screens, fingers, keyboard |

To add a level, add one `make(...)` line in `src/circuit.ts`, a machine in `src/props.ts`, its wattage and its words. The tests then prove that only the right wiring wins.
