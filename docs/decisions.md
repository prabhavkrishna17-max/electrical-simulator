# Decision log

All entries are **proposed** until the founder accepts them. Do not rewrite an accepted entry; add a new one that replaces it.

## D1. One Python calculation library, run on the server

**Choice:** engines live in a pure Python package behind FastAPI.
**Why:** one implementation of every formula. It matches the brief's stack, has built-in decimal arithmetic and is easy for engineers to read.
**Rejected:** a TypeScript engine in the browser gives instant and offline results but departs from the requested backend. Two implementations would drift apart.
**Cost:** live results need a connection.
**Revisit if:** compute feels slow, or offline use becomes essential. A dependency-free Python package can also be tried in the browser through Pyodide.

## D2. Konva for the 2D editor

**Choice:** `react-konva`, with our own geometry code. Confirm in the Phase 0 trial.
**Why:** built for shape editing, dragging, layers and hit-testing, and works with React.
**Rejected:** React Flow is for node diagrams, not measured geometry. Fabric.js is capable but less natural with React. Plain SVG is simplest but may slow down with many elements. PixiJS is fast but needs more editing tools built by hand.

## D3. Designs as versioned documents

**Choice:** one JSON document per design version; tables for catalogue, prices and estimates.
**Why:** makes undo, copy, autosave and versioning simple. See [data model](04-data-model.md).
**Rejected:** a table for every wall and wire.
**Cost:** cross-project queries about design elements are harder. Links must be checked in code.

## D4. Modular monolith

**Choice:** one backend application with strict internal modules.
**Why:** the modules share data and change together. Separate services would add network, deployment and consistency work for no present benefit.

## D5. Integer millimetres and decimals

**Choice:** geometry in whole millimetres; quantities and money in decimals.
**Why:** exact comparison, reliable snapping and correct pack rounding.

## D6. Engineering values are data with a source and status

**Choice:** no threshold in code. Each has a source and verification status.
**Why:** standards change, as the reported replacement of NBC 2016 shows. Users deserve to know what is assumed.

## D7. Thin slice first

**Choice:** drawing to BOQ for one room before breadth. See [roadmap](12-roadmap.md).
**Why:** tests the riskiest assumption at the lowest cost.

## D8. Loop neutral and earth at the switchboard by default

**Choice:** as described in [geometry to quantities](05-geometry-to-quantity.md), with a setting for the alternative.
**Why:** joints stay accessible.
**Status:** needs confirmation from working electricians, because it changes wire quantity directly.

## D9. One app with three modes

**Choice:** homeowner, professional and learning modes over one design and one engine.
**Why:** the founder wants a multipurpose app. The three groups need the same correct answers at different levels of detail.
**Rejected:** separate apps, which would duplicate the engine and split the effort.
**Status:** audience set by the founder; the mode structure is proposed.

## D10. Factory wiring starts as lessons

**Choice:** teach factory wiring with fixed, reviewed examples. Leave design and estimating to Phase 9.
**Why:** students get value early. Real factory design needs different equipment, standards and reviewers, and mistakes have greater consequences.
**Cost now:** keep supply voltage, phases, cable types and protection types as data, so factory support can be added later without rewriting the engine.

## D11. The game's circuit solver runs in the browser

**Choice:** a small TypeScript solver works out voltages, currents and trips for Play mode. Cable sizing, quantities and cost stay in the Python library (D1).
**Why:** a game must react instantly and work on a weak connection.
**Not a duplicate:** the solver answers "what is flowing now?" The Python library answers "what should be installed, and what does it cost?" Where they overlap, such as load current, both must pass the same shared test cases.
**Rejected:** scripted level outcomes, which would mark valid but unexpected wiring as wrong.

## D12. Play and Plan, with the game first

**Choice:** two halves in one app. Build the first game world before the planner.
**Why:** the founder intends the simulator to be a game anyone can learn from. It is also the smaller first step and tests the shared canvas.
**Changes:** replaces the learning mode in D9; homeowner and professional modes remain within Plan. Factory lessons in D10 become World 6 of the game.
**Status:** the game is the founder's intent; building it first is proposed.

## D13. Play is a realistic 3D room

**Choice:** Three.js with a fixed camera that moves by itself, plain TypeScript, and HTML buttons placed over the 3D parts. Built as one self-contained file.
**Why:** the founder asked for full realism. A fixed camera means nobody has to learn to rotate a 3D view, and real buttons give large, dependable tap targets.
**Changes:** replaces Konva for Play only. D2 still stands for the planner, so Play no longer tests the planner's canvas.
**Limits:** needs WebGL. Test on low-cost phones before release.

## D14. Designed first for people who do not use computers much

**Choice:** no typing, no account, one action per screen, language chosen first in its own script, every instruction read aloud, and pictures or colour with every word.
**Why:** many people in the trade are not comfortable with apps. This applies to Plan as well.
**Status:** set by the founder. The Tamil and Hindi wording needs checking by native speakers in the trade.

## D15. Realism comes from calculated light and photographed surfaces

**Choice:** the room's light is worked out ahead of time by following light paths off the walls, floor and furniture, then stored. While playing, four stored lights (window, two lamps, work light) are mixed, so a bulb lights the whole room according to its real voltage. Brick, plaster, floor tiles, wood and cloth use photographs from [Poly Haven](https://polyhaven.com) (CC0, free for any use). Parts are modelled in code.
**Why:** the founder asked for the most realistic result possible. Calculating light on the phone would look worse and run slower.
**Cost:** the game file grows from about 0.7 MB to about 3 MB. The furniture cannot move without running `npm run bake` again (a few minutes).
**Slow phones:** the game draws fewer pixels when it stutters. Not yet tested on a real low-cost phone.
**Still simplified:** wires lie bare in the wall and are drawn thicker, so players can follow them. Real concealed wiring runs in conduit.

## D16. Workmanship is part of the circuit

**Choice:** the player tightens every screw by holding a button. A loose screw adds resistance to the solved circuit, so it makes heat (current squared times resistance), flickers, smokes and finally burns. A job is not finished while a screw is loose. A sixth job, "Burning smell", starts with a fault to find.
**Why:** this is what separates a diagram from the real trade. A loose joint carries normal current, so an MCB or RCCB does not react to it.
**Sources:** 70 degC continuous limit from IS 694:2010; 160 degC short-circuit limit from IS 1554 (Part 1):1988, text read. A [UL report](https://www.mikeholt.com/htmlnews/afci/ULreportonterminals.pdf) describes loose joints that glow with only a few amps.
**Assumptions to check:** joint resistance, heating per watt, warm-up time and flicker are game assumptions, marked `planning_default` in `parameters.json`.
**For everyone:** short taps add up, so nobody has to be able to hold. With reduced motion on, there is no flicker.

## D17. Controls look like the fittings they stand for

**Choice:** one visual idea for the whole app. Languages are a three-rocker switch plate, the job list is a distribution board fed by a busbar, the main switch is a breaker lever, and warnings are the enamel danger board. All other words are plain lettering. Colours come from the room: teal wall, red oxide, white plastic, phase red, lamp light. The typeface is Anek, drawn for Tamil, Devanagari and Latin together.
**Why:** the first design used identical rounded cards, stars and numbered circles, which the founder rightly called generic. People in the trade already know how a switch and a breaker work.
**Rules:** no stacks of equal rounded cards, no numbered badges, no decoration without a job. Drawing symbols are the same on the plan and on the buttons, so no legend is needed.
**Tool:** Anthropic's `frontend-design` skill is saved in `.claude/skills/`.

## D18. Service calls are generated, then proved

**Choice:** a fault is placed in a healthy circuit. The solver then decides what the customer would notice, and that picks the complaint. A call is offered only if following the hints repairs it. Call numbers are repeatable.
**Why:** complaints written by hand could disagree with the circuit. Tests check 200 calls.
**Scoring:** one mark for the repair, one for changing only the bad part, so finding the fault beats rewiring everything.

## D19. The Python library runs on the phone, through Pyodide

**Choice:** no server yet. The page loads the same `packages/core` that the tests check. This takes up the option left open in D1.
**Why:** one implementation, no accounts, no hosting cost, and house plans never leave the phone.
**Cost:** about 6 MB on first use. Drawing works while it loads; quantities do not appear until it is ready.
**Revisit if:** the download is too heavy on real phones, or plans must be shared between devices. FastAPI and PostgreSQL remain the design for that.

## D20. The first planner uses SVG and rectangular rooms

**Choice:** SVG instead of Konva (D2), and rooms as rectangles instead of shared walls (D3's document in `docs/04-data-model.md`).
**Why:** a home has about a hundred items, which SVG handles, and a rectangle can be drawn with one thumb and no typing.
**Cost:** no L-shaped rooms, doors or windows yet. Routes may cross doors, and nothing warns about it.
**Revisit when:** plans are traced from images, or have several hundred items.

## D21. One pipe holds at most two circuits

**Choice:** the engine draws parallel pipes from the board. Two circuits share one only where neither wire has to grow and the wires fit.
**Why:** the grouping factors on record stop at two circuits, and one shared pipe would carry 33 wires at the board in the sample house.
**Status:** needs confirmation from working electricians, because it raises the pipe quantity.

## D22. A regulator is a plain resistance in the game

**Choice:** the fan regulator is a resistance in series, five steps from 900 ohm to zero, and the fan is a 75 W resistance whose speed follows its share of the voltage.
**Why:** the solver works with resistive loads. The lesson stays true: the regulator sits in the fan's own path, and skipping it removes the speed control.
**Not true to life:** most step regulators use capacitors, and a real motor does not slow in proportion. "How real is this?" says so.
**Checks:** the fan must reach full speed, slow down, be dead when switched off, and trip the RCCB if its insulation fails.

## D23. Two-way switching is judged by behaviour

**Choice:** any wiring passes if pressing either switch always changes the light, and the holder is dead whenever the light is off.
**Why:** both straight and crossed joining wires are correct. The old shortcut, with phase and neutral at both switches, fails only the second test, which is the reason not to use it. It is also a service call.

## D24. One drawing carries both trades

**Choice:** wiring and water share one house drawing. A switch at the top chooses which trade is shown, listed and checked; the other trade's items stay faintly visible. A geyser and a washing machine belong to both.
**Why:** a moved wall or geyser must change both lists. Two drawings would drift apart.
**Cost:** each trade has its own bill and its own labour rate. The full bill adds them (D30). Nothing checks the distance between pipes and wires, which the Checks page says.

## D25. Plumbing is planned from the roof tank by gravity

**Choice:** cold water comes down from one roof tank, hot from each geyser, and waste goes to the nearest drain pipe. Routes are suggestions along walls.
**Demand:** flows and the square-root rule for simultaneous use come from IS 12183 (Part 1):1987. They are visible parameters, to be confirmed against SP 7:2026. The minimum pressure at each tap has no source yet.
**The only questions asked:** how many people, and how often water comes. The tank size follows from them.
**Geyser:** a missing pressure-relief valve is a critical problem with a one-tap answer.
**Not covered:** pressure pumps, underground drains, upper floors. The pump and its pipe up to the tank were added in D29.

## D26. Two apps: a simple game, and a work app

**Choice:** `apps/game` is Current!, a small cartoon game for anyone. `apps/pro` is GharSim for homeowners and the trade: the planner first, then the realistic wiring practice.
**Why:** the founder said the game had become too complicated and proposed two apps. A child and a contractor want different things from the first screen.
**Shared:** both use the same circuit solver, `packages/circuit`. Calculations stay in `packages/core`.
**Changes:** replaces "one app" in D9 and D12. The reason given there, a duplicated engine, does not apply because the engines are shared.
**Cost:** two builds and two links to keep up to date.

## D27. The simple game keeps the real circuit and hides everything else

**Choice:** wires are already fixed at one end; the player only places the loose plugs. The power button appears when every hole is filled.
**Kept from the realistic game:** the solver decides every outcome, and the power is off whenever a wire can be moved.
**Left out:** screws, testers, wire routes, slow breaker trips and prices.
**Simplified, and worth knowing:** wattages are typical sizes chosen for the game. Thin wire "burns" above 6 A, a game assumption and not a rating. Large machines are assumed to have a breaker big enough for them.
**Status:** set by the founder. Needs play tests, and a native check of the Tamil and Hindi.

## D28. The planner starts at 150 litres a person a day

**Choice:** 150 L instead of 135 L. The founder agreed to this.
**Why:** IS 1172:1993 gives 150 to 200 L for homes with full flushing, and allows 135 L only for lower-income housing. Starting at 135 L could leave the tank too small.
**Shown:** the screen says how many litres are counted for each person.
**Status:** the edition is old. Confirm against SP 7:2026.

## D29. The pump line is planned, but the pump is not chosen

**Choice:** one water pump, shared by both trades like a geyser. The water plan draws its pipe up to the roof tank and lists the parts. The wiring plan gives it a circuit. The screen shows two numbers to ask for: litres a minute, and height in metres.
**Why not pick a pump:** the right one depends on the maker's chart, and horsepower alone misleads.
**Sump:** at least half of the roof tank (IS 12183 Part 1:1987, clause 8.4). Without this rule, a home with water every day got a sump of only 125 L.
**One tap:** "Add a pump and a tank in the ground" places the pump on the outside wall nearest to the roof tank. The user can drag it.
**Weakest parts, for a plumber to check:** the parts list at the pump, 2 m from the ground floor down to the lowest water, 30 minutes to fill the tank, and 40% pump efficiency.
**The two sides are not linked yet:** wiring still uses 750 W for the pump, whatever the water side works out.

## D30. The full bill adds two finished bills

**Choice:** a third button beside Wiring and Water shows one bill, with one block for each trade: material, charge, and what to fix first. The core calculates both trades in one call and adds them (COST-08).
**Why:** a homeowner asks what the whole job costs. Adding finished bills keeps every figure equal to the one on its own page.
**Limits:** no discount, transport or contingency on the screen yet. A 2-bedroom house needs about 90 prices, which is too many to type. Saved shop rates, or reading a photo of a bill, should come next.

## D31. The work app is called Minnal

**Choice:** Minnal (மின்னல், Tamil for lightning) replaces GharSim, as the name of the work app and of the whole project. The simple game is still called Current!.
**Why:** the founder asked for a cooler name. It is one short word, easy to say, and works in Tamil, Hindi and English lettering.
**Not chosen:** Mestri or Mistri, because apps with nearly the same names already serve building work in India.
**Unchanged:** the original brief and older decisions still say GharSim. Plans and prices saved under the old name still open.
**Not checked:** trademark register, domains and app stores. Do this before printing or advertising the name.

## D32. The simple game looks like real life

**Choice:** the cartoon street, the dancing electrician and the thick ink lines are gone. Each place is now a picture that looks like a photograph, and only the lettering stays bold and slanted.
**Why:** the founder asked for Fortnite-like lettering only. We had wrongly given the whole game that look.
**How:** the pictures are made in advance with Blender, using free scanned objects and surfaces from Poly Haven (CC0). A phone could not draw this live. The loose wires, lever, switch, sparks and smoke are drawn live, by a camera in exactly the same position. The recipe is in `apps/game/render`.
**Cost:** the game is one file of several megabytes. A new place needs a new scene and about half an hour of computer time.
**Not changed:** the levels, the rules and the circuit solver.
**Look out for:** no real brand names or certification marks in a picture. Nothing may stand inside something else: the founder spotted a chair with a pillar through it on the first screen, so `render/overlap.py` now checks every place. Pictures must not show wiring that a professional would call wrong; no electrician has checked them yet.

## D33. The simple game becomes a complete product

**Asked:** the founder wants a finished, professional game with no glitches such as wires passing through each other, but still very simple.
**Wires:** they were drawn on one level, so crossing wires melted together. `src/lay.ts` now lays them down one after another, and each rests on the ones below it. A test checks all 2,188 wirings of every board.
**Repair jobs:** from the second night, a board arrives with a mistake inside. We chose this over new parts because it needs nothing new to learn, and finding faults is a large part of the real work. The faults are not written by hand: the solver tries every wiring and names the result.
**A result that surprised us:** a washing machine without its green wire still works, so the solver gives no complaint for it and the game never offers it as a repair job. The lesson about the green wire is told in words instead.
**Stars and levels:** this changes part of D27, which had none. At first they were behind a small button without a word on it, and levels had no number. The founder could not find them. Now the first screen has a Levels button with its name, and every level shows its number. Lesson: a picture alone is not enough for an important button.
**Works without network:** the letters are now inside the file, cut down to the characters the game uses. After new words, run `tools/fonts.py`; a test fails if a letter is missing.
**Kind to the phone:** nothing is drawn while nothing moves, the sound stops in the background, and the game recovers when the phone takes the graphics away.
**Not included:** accounts, advertisements, statistics about players, and store packaging.
**Still open:** play tests on real low-cost phones, a check by an electrician, and a check of the Tamil and Hindi by people who speak them.

## D34. Twenty levels in twenty places, and repair calls on the side

**Asked:** the founder found that the levels repeat and teach too little, and wants it more interesting but not more complicated.
**The reason it felt repeated:** after level 10 the same ten places came back every night as repair jobs, and four of the ten taught nothing new.
**Choice:** ten new places, each with one real idea of the trade: series, voltage drop, two-way switches, overload, batteries, safety switch, changeover, stop buttons, three phase, and 230 against 400 volts. The player still does only one thing: drag a wire. Four of the new boards ask to press or turn a part afterwards, because that is how an electrician checks the job.
**Repair calls** are now a button of their own, open after level 3. This replaces the "second night" of D33. They come only from finished places, in changing order, with changing mistakes.
**Learning without lessons:** after a win the idea has a name in the player's language, one sentence, and the sum V × A = W with the real numbers. No quiz, no page to read.
**Still the real circuit:** no result is written by hand. For the presses, the solver runs again after each one. Three phase is solved as two ordinary circuits, one for each half of the wave, and put together. The turning direction follows from the order of the voltages at the motor.
**Kept:** progress saved by the earlier version. Later nights turn into answered calls, and no star is lost.
**Cost:** the file grows with every place, by roughly 0.4 MB.
**Still open:** an electrician must look at the new boards, above all the changeover without a switched black wire, and the 10 mm² wire of the farm. Tamil and Hindi are first drafts.

## D35. Learning by trying: experiments, guessing and an own bench

**Asked:** the founder wants the whole game more creative and more educational, not only new backgrounds or lights.
**The reason:** twenty places looked different but were all played the same way: drag a wire, press the button. One can finish that by matching colours and learn little.
**Choice:** the game changes how one plays. There are thirteen experiments with their own gestures, five rounds of guessing before the power comes on, and an own practice board without a task. The twenty jobs stay, but now each one comes after the experiment that explains it. The path has ten ideas with four steps each, and the same kind of play never comes twice in a row.
**Still simple:** there is still one Play button, and it always knows what comes next. No quiz with text, no points to manage. A guess is three cards with signs.
**Tried by hand before it is explained:** the sentence with the idea comes at the end, together with the place where one meets it in real life.
**Is this not work on live wiring?** On the practice board the player draws wires while the battery is connected. That is allowed, because it is six volts from four cells, as in school experiments. Everything with mains voltage keeps the old rule: wires can be moved only while the power is off, and the danger room is only looked at. The game still never rewards working on live wiring.
**Still the real circuit:** the practice board, the tester, the dynamo, the birds and the guesses are all solved, not scripted. The values are game assumptions in `packages/circuit/parameters.json`.
**This replaces:** the two parts of the levels page and the order of the levels in D34. A lamp on the first screen now stands for a finished idea, not for a finished place.
**Kept:** progress saved by both earlier versions. Finished places stay finished and open, with their stars; the experiments between them are new.
**Cost:** eight more pictures of places and about ninety small ones: 2.4 MB more, so the whole game is now one file of 13.7 MB.
**Still open:** play tests with children and with people who rarely use apps, above all whether they find out by themselves that one draws wires from post to post. An electrician and a physics teacher should look at the experiments. Tamil and Hindi are first drafts.

## D36. One fast game at the centre: Power cut!

**Asked:** the founder finds the whole game boring and wants something that makes learning fun and hard to put down.
**The reason it was boring:** in all forty steps nothing could be lost, nothing was urgent, and nothing was different the second time. The player solved a small task, read a sentence and pressed Next. There was no reason to play again.
**Choice:** the big Play button now starts one game that is played again and again. A street at night, seen from above. The power goes. Swipe a line from the transformer through the dark houses and let go: the lights run along and people cheer. Then they switch on their machines, the wires get hot, and a wire with too much on it burns through. Every night brings more houses and one new thing. In the morning one picks one of two gifts. Three hearts; then one tap starts again. A whole game takes one to four minutes.
**What it teaches, without a lesson:** current has to come from somewhere; many houses behind one wire add up; a second way shares the load; a ring keeps the light on when one wire fails; a thicker wire carries more; LED lamps take less; a breaker switches off before the wire burns. The player needs each of these to get further, so nobody has to explain them. After a loss one sentence says what happened, with the real watts.
**Fun from skill and surprise, not from tricks:** no advertising, no money, no boxes with random prizes, no lost streak, no message that calls people back, no waiting. One can stop at any time and loses nothing. This stays so. A game for children and for people new to phones must not hold them against their will.
**Still the real circuit:** the street is solved anew at every step. Weak light, warm wires and shared load come from the solver. What a street wire carries, how fast it warms up and when it burns are game assumptions in `packages/circuit/parameters.json`. Points, hearts, patience and the order of the nights are rules of the game and stand in `src/night.ts`.
**Is this not work on live wiring?** The line is laid dead. Its far switch closes only after the finger has let go, and a tap that takes a wire away stands for opening its switch from afar, not for a hand on the wire. There is no reward for touching anything live, and the first screen still says: only a game, never touch real wires.
**Tuned with robot players:** four robots play forty games each: a beginner, a careless one, a tidy one and a clever one. Half of the beginners get to night 4 or further, half of the clever ones to night 12. So skill counts, and the first minute is not too hard. Tests keep it so.
**Kept:** the forty steps, the repair calls and the own bench, behind the Levels button, with all saved progress. They are the place to understand; the night is the place to play.
**This replaces:** "no coins, timers or tools" in the design of the simple game, and the lamps in front of the house on the first screen as the main picture of progress. The house is still shown each time an idea is finished.
**Cost:** one street in five pictures and sixteen lights, half a megabyte more.
**Not proven:** whether people like it. Robots can show that a game is fair, not that it is fun. It needs real players, among them people who rarely use apps, before anything is added. Also open: an electrician's view of the street, sound and speed on real phones, and the Tamil and Hindi words, which are first drafts.
