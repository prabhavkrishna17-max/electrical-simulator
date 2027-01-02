# Current!

A very simple wiring game that looks like real life. **Play** starts Power cut!: a street at night without power, lines laid with a swipe, wires that get hot, a little harder every night. **Levels** holds ten ideas with four steps each: try it out in an experiment, use it to bring the power back to a place in the village, guess what a wiring will do, find a mistake. Beside the path there is an own practice board to play with. Design: [docs/18-game-design.md](../../docs/18-game-design.md).

```bash
npm install
npm run dev      # play while editing
npm test         # every possible wiring of every level: the circuit, the mistakes, and wires that touch
npm run build    # dist/index.html, one self-contained file that needs no network
npm run e2e      # plays the built game with real drags; needs Playwright with Chromium. Some tests: npm run e2e -- repairs bench. JOBS=4 runs four at a time
npm run check    # all three
npm run format   # Prettier
```

| File | Holds |
|---|---|
| `src/main.ts` | The flow of the game: screens, fingers, keyboard, back button |
| `src/screens.ts`, `src/style.css` | What each screen looks like |
| `src/shell.ts` | The page: buttons, voice, one clock, the helping hand |
| `src/night.ts`, `src/town.json` | Power cut!: the street as a real circuit, and the rules of a night. No pictures |
| `src/blackout.ts` | Power cut! as it is played: the finger, the sounds, the short sentences, the hand that shows the first line |
| `src/town.ts` | The street as it is seen: one dark picture, one light for each house, glowing wires, rain, sparks, fireworks |
| `src/hud.ts` | What lies on top of the street: points, hearts, machines, gifts, the end |
| `src/path.ts` | The forty steps and their order |
| `src/progress.ts` | What the phone remembers: steps done, stars, discoveries, language, sound. Reads what earlier versions saved |
| `src/levels.ts` | The twenty jobs: what is on each board, and where |
| `src/labs.ts` | The experiments without pictures: parts, tasks, and what the circuit makes of them |
| `src/bench.json` | Where things stand on the practice board, for the game and for the pictures |
| `src/experiment.ts` | One visit to an experiment: words, buttons, fingers |
| `src/bench.ts`, `src/route.ts` | The practice board: drawing wires, and the way a wire takes round the parts |
| `src/toys.ts`, `src/toy.ts` | The seven experiments with a gesture of their own, and what each of them must be able to do |
| `src/guess.ts` | Rounds of guessing: three boards, three cards |
| `src/circuit.ts` | What happens when the power goes on, step by step, from the shared solver in `packages/circuit`. Also the right wirings, and the nearest one for the helping hand |
| `src/jobs.ts` | Levels and repair calls: which place calls, and which mistake was made there |
| `src/lay.ts` | How loose wires lie on the board and over each other. Pure geometry |
| `src/machines.json` | Wattages, chosen for the game |
| `src/photos/` | The pictures, and `info.json` with their measurements. Made by `render/`; do not edit by hand |
| `src/photo.ts` | Shows the pictures and moves what runs: fan, television, drum, water, giant wheel |
| `src/wires.ts`, `src/sparks.ts` | Live wires with copper ends, and the light that runs along them; sparks and smoke |
| `src/gear.ts` | The parts of the board that move or light up: levers, switches, red buttons, changeover handle, battery key, lamps |
| `src/layer.ts` | Loose things that are photographs too: birds, spoon, magnet, wheel |
| `src/stage.ts` | Joins all of it: camera, light, accidents |
| `src/sound.ts` | Every sound, made in the browser |
| `src/words.ts` | Every word in Tamil, Hindi and English (first drafts) |
| `src/fonts/` | The letters the game uses, cut out of Baloo by `tools/fonts.py`; run it again after new words |

## Making the pictures

Needs Python 3.13 with `bpy` 5.3, `numpy` and `Pillow`, about 1 GB of downloads, and four to five hours on four processors.

```bash
node tools/levels.mjs > render/levels.json      # after any change to positions in levels.ts
export SCENE_CACHE=/somewhere/outside/the/repo
python render/fetch.py $SCENE_CACHE             # free CC0 models, surfaces and skies from polyhaven.com
python render/cricket.py $SCENE_CACHE           # the match on the television
python render/overlap.py [place...]             # finds things standing inside each other; run it before taking pictures
python render/all.py /somewhere/raw [place...]  # takes the pictures; finished ones are skipped
python render/pack.py /somewhere/raw src/photos
```

The street of Power cut! is made on its own, in about an hour:

```bash
python render/town.py /somewhere/town            # the dark street, sunrise, and the light of each house by itself
python render/town_pack.py /somewhere/town src/photos
python render/town_things.py /somewhere/things   # machines and gifts; copy town-things.* to src/photos
```

`town.json` in `src` says where the poles stand, for the game and for the pictures. `town.py` and `town.ts` share the camera through `src/photos/town.json`.

`render/places.py` builds the first ten places, `render/more.py` the next ten, `render/labs.py` the experiments and all loose things, `render/board.py` the wooden board, `render/shoot.py` takes one picture. `board.py` and `stage.ts` share the same four camera numbers: change both or neither. `overlap.py` still reports three touches in the fan, television and AC rooms (a bed 6 cm into a wall, a table and a plant pressed against their neighbours); they cannot be seen in the pictures.

To add an experiment, write its circuit and its steps in `src/labs.ts`, its picture in `render/labs.py`, its gesture in `src/toys.ts` (or only a task for the practice board), its words, and its place on the path.

To add a job, describe its board in `src/levels.ts`, build its place in `render/more.py`, and add its wattage, its words, how it wakes up (`WAKE` in `stage.ts`) and its sound. The tests then prove that only the right wiring wins.
