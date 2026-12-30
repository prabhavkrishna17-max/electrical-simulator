# Current!

A very simple wiring game that looks like real life. Drag a wire to its terminal, switch the power on, and one more place in the village gets its power back. From the second night, boards arrive with a mistake to find. Design: [docs/18-game-design.md](../../docs/18-game-design.md).

```bash
npm install
npm run dev      # play while editing
npm test         # every possible wiring of every level: the circuit, the mistakes, and wires that touch
npm run build    # dist/index.html, one self-contained file that needs no network
npm run e2e      # plays the built game with real drags; needs Playwright with Chromium. One test: npm run e2e -- repairs
npm run check    # all three
npm run format   # Prettier
```

| File | Holds |
|---|---|
| `src/main.ts` | The flow of the game: screens, fingers, keyboard, back button |
| `src/screens.ts`, `src/style.css` | What each screen looks like |
| `src/progress.ts` | What the phone remembers: jobs done, stars, language, sound |
| `src/circuit.ts` | The ten levels, the positions on the board, the judge that runs the shared solver in `packages/circuit`, and the choice of repair jobs |
| `src/lay.ts` | How loose wires lie on the board and over each other. Pure geometry |
| `src/machines.json` | Wattages, chosen for the game |
| `src/photos/` | The pictures, and `info.json` with their measurements. Made by `render/`; do not edit by hand |
| `src/photo.ts` | Shows the pictures and moves what runs: fan, television, drum, water, giant wheel |
| `src/wires.ts`, `src/sparks.ts` | Live wires with copper ends, and the light that runs along them; sparks and smoke |
| `src/stage.ts` | Joins all of it: camera, light, lever, switch, accidents |
| `src/sound.ts` | Every sound, made in the browser |
| `src/words.ts` | Every word in Tamil, Hindi and English (first drafts) |
| `src/fonts/` | The letters the game uses, cut out of Baloo by `tools/fonts.py`; run it again after new words |

## Making the pictures

Needs Python 3.13 with `bpy` 5.3, `numpy` and `Pillow`, about 1 GB of downloads, and one to two hours on four processors.

```bash
node tools/levels.mjs > render/levels.json      # after any change to positions in circuit.ts
export SCENE_CACHE=/somewhere/outside/the/repo
python render/fetch.py $SCENE_CACHE             # free CC0 models, surfaces and skies from polyhaven.com
python render/cricket.py $SCENE_CACHE           # the match on the television
python render/overlap.py [place...]             # finds things standing inside each other; run it before taking pictures
python render/all.py /somewhere/raw [place...]  # takes the pictures; finished ones are skipped
python render/pack.py /somewhere/raw src/photos
```

`render/places.py` builds each place, `render/board.py` the wooden board, `render/shoot.py` takes one picture. `board.py` and `stage.ts` share the same four camera numbers: change both or neither. `overlap.py` still reports three touches in the fan, television and AC rooms (a bed 6 cm into a wall, a table and a plant pressed against their neighbours); they cannot be seen in the pictures.

To add a level, add one `make(...)` line in `src/circuit.ts`, a place in `render/places.py`, its wattage, its words, how it wakes up (`WAKE` in `stage.ts`) and its sound. The tests then prove that only the right wiring wins.
