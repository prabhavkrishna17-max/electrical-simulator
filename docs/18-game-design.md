# 18. Game design

## The simple game: Current!

The founder found the realistic practice too complicated and asked for a game that is "so so so so simple", with lettering like Fortnite's and everything else "real as hell, like a real life" ([D26, D27, D32](decisions.md)). It is a separate app in [`apps/game`](../apps/game/README.md).

It has two halves behind one first screen:

- **Play** starts [Power cut!](#power-cut), one fast game that is played again and again ([D36](decisions.md)).
- **Levels** holds the [forty steps](#the-forty-steps), the repair calls and the own bench: the place to understand things slowly.

### Power cut!

- **Story:** night, an Indian street from above, and the power goes. Bring the light back, house by house.
- **One move:** swipe from the transformer, or from any house that has light, through the dark houses. Let go, and the lights run along. That is all a beginner has to know. Two more moves come later: a tap takes a wire away, and a tap on a breaker that has switched off puts it back.
- **Why it is exciting:** people who sit in the dark lose patience; the ring around their candle shows how much is left. People who have light switch on machines. A wire that carries too much turns amber, then red, then burns through, and everybody behind it is in the dark again.
- **What to do about it:** lay a second way. The current divides, and the wire cools down. Or close a ring, so that one burnt wire does not matter.
- **Every night is a little harder:** more houses, less patience, more machines, and at first one new thing per night: the cricket match, when every TV goes on at once; rain and a falling branch; a hot night with coolers; a wedding with a thousand lamps. From the seventh night on they come by chance and together.
- **In the morning** one of two gifts: two more wires, thick wire, LED lamps, house batteries (more patience), breakers, or a second transformer at the other end of the street.
- **Three hearts.** A family that waits too long costs one. At three the game is over: points, best score, one sentence about what went wrong with the real watts, and one big button to play again.
- **Points:** for each house that gets light, more for a long line in one swipe; for every happy second, more while nobody is in the dark; and for saving a wire that was already red.
- **Nobody is punished for being good:** when everybody has light and no wire is hot, the night goes by faster.
- **The first time** a hand shows the first line, and time stands still until it is laid. Each further rule gets one short sentence, spoken, at the moment it matters.
- **It can be played with the keyboard,** calmly if the phone asks for less movement, and with the sound off. Colour is never the only sign: a hot wire also smokes and can be heard.

| Needed in the game | Which is true outside it |
|---|---|
| The line must reach the transformer | Current needs a source |
| Few houses behind one wire | The currents of all machines add up in the wire they share |
| A second way | Two ways in parallel share the current |
| A ring | One fault does not darken everybody |
| Short ways | Long thin wires lose voltage, and the lamps at the end are weak |
| LED lamps, thick wire | Less current, or more copper |
| Breaker | It switches off before the wire burns; the cause must go first |

**Simplified, and worth knowing:**

- The street is drawn as one live wire and one way back, with 230 volts everywhere. A real street has three phases, and a real transformer high voltage on its other side.
- What a street wire carries, how fast it warms up and when it burns are game assumptions, marked as such in `packages/circuit/parameters.json`. Real wires warm up in minutes, not in seconds.
- Real lines are laid by trained people, switched off, tested and earthed. The game only shows that a line is dead while it is laid: its switch closes after the finger has let go.
- A tap on a wire stands for opening its switch and taking it down. In the game both happen at once.

**How we know that it is fair:** four robots play it in the tests: a beginner, a careless one, a tidy one and a clever one. Over forty games each, half of the beginners get at least to night 4 and half of the clever ones to night 12. Doing nothing loses in the first night. Whether it is fun, only people can tell.

**What it will never do:** advertise, sell, hide prizes in boxes, count days in a row, call people back, or make them wait.

### The forty steps

- **Story:** each job brings one place of the village back to life. No place comes twice: there are twenty jobs in twenty places.
- **Ten ideas, four steps each** ([D35](decisions.md)): the player first tries an idea out by hand, then needs it for a real job, twice. Between the jobs come experiments, rounds of guessing and repairs, so the same kind of play never comes twice in a row ([the path](#the-path)). The yellow button on the Levels page always knows what comes next.
- **On a job, one action:** drag a wire to its terminal. Then press the one big yellow button, or the breaker's own lever.
- **Nothing else to learn:** no points, timers or tools, and one big button on every screen. A hand shows the first moves, and shows them again after a mistake or a long pause.
- **One new idea at a time:** every job teaches one real thing about electricity ([the list](#the-twenty-jobs)).
- **Then try it:** some boards have a part to press once the power is on: a switch, the TEST button, the red stop button, the changeover handle. A yellow frame shows where. The job is done only if it does what it should.
- **Mistakes are part of the fun:** boom, zap, trip, too hot, pop, too weak, backwards, it runs on, nothing: fifteen in all. The circuit solver decides which. Then the power goes off and only the wrong wires come out.
- **Reward:** the machine runs, with its own sound. After each finished idea the first screen shows the house with one more bulb burning. The name of the idea and one short sentence say what the job showed, such as "Series. One after the other, the lamps share the 230 volts." Under it stands the sum everybody in the trade needs, with the numbers of this machine: 230 V × 8.7 A = 2000 W.
- **Repair calls:** when three places are wired, people call. They are a separate button under the levels; two of them are also steps of the path. The boards arrive already wired, with one line from the customer: "It gives a shock. Find the mistake." The player finds the wrong wire and moves it. The solver tries every possible wiring and names what each one does, so the complaint is always true. Calls come only from places the player has finished, each place once before one comes back, and the kinds of mistake change. They never end. After the path, the yellow button gives a repair and three guesses in turn, without end.
- **See the current:** when the power is on, light runs along the wires that really carry current, and only those. In a fault it runs where the fault current goes.
- **Always know where you are:** every step has a number from 1 to 40. It stands on the yellow button, above each step and on the Next button. The Levels page shows all of them, idea by idea. Each one shows its picture, its name, what it is about and its stars. The level to play now has a yellow frame. Later ones are already visible, but locked.
- **For those who want more:** three stars for a clean job, one less for each mistake. A finished level can be played again for better stars. Settings has sound, voice, language and starting from the beginning.
- **Look:** every place is a picture that looks like a photograph, first in the dusk of the power cut and then lit up. The wires, lever, switch, sparks and smoke move in front of it. Wires lie on top of each other where they cross and never pass through each other. Nobody is seen: the hands are the player's. Wires carry a white sleeve with L, N or E, so colour is never the only sign. A wire that is left over gets an insulating cap before the power comes on.
- **Lettering:** big, slanted, heavy. This is the only playful part. Many people set their phone to large text, so words are measured and must fit in all three languages with text 30% larger than normal.

### The path

| Idea | Try it | Do it | Then | Do it again |
|---|---|---|---|---|
| The circle | First light | Big bulb | Guess | Fan |
| Open and closed | What lets it through? | Cricket TV | Doorbell | Street light |
| Shock | Birds on the wire | Washing machine | Five dangers | Water pump |
| Sharing | Two lamps | Festival stars | Guess | Temple lights |
| Too much | The fuse | Sound system | Repair | AC |
| Hungry machines | Who eats the most? | Tea shop | Guess | Giant wheel |
| Find the fault | The hidden break | Farm pump | Repair | Staircase |
| Making power | Your own power | Lorry | Guess | Clinic |
| Control | Magnet with a switch | Hot water | Two hands | Biscuit factory |
| Motors | The bucket | Rice mill | Guess | Stadium |

### The experiments

Six of them stand on a **practice board**: four cells of 1.5 V, brass posts, and wires that the player draws with a finger from post to post. A tap takes a wire away. Everything reacts at once, because six volts from a battery cannot hurt anybody. The other seven have their own place and their own gesture.

| Experiment | What the hand does | What it shows |
|---|---|---|
| First light | Draws two wires, taps one away, closes the circle again | A circuit is a circle |
| What lets it through? | Puts eight things from a pocket between two clips | Metal conducts; glass, plastic, dry wood and rubber do not |
| Doorbell | Wires a push button into the circle | Closed only while pressed |
| Birds on the wire | Chases away the birds that will get a shock, then switches on | One wire is no way out for a bird. Two wires, or a wire and the iron pole, are |
| Five dangers | Taps five dangers in a room; each one is put right | Bare wires, wet clothes, too many plugs, a heating rod, an open joint |
| Two lamps | Makes both glow, then both bright, then takes one out | Series shares the voltage, parallel does not |
| The fuse | Makes a short circuit on purpose and sees the fuse melt | What a fuse is for. The cause goes first, then the new fuse |
| Who eats the most? | Switches six machines on and watches the disc in the meter | Whatever makes heat takes the most |
| The hidden break | Touches posts with a tester, then tapes the broken piece | Half, half, and half again |
| Your own power | Turns a wheel with a finger; with three lamps it becomes heavy | More lamps take more work |
| Magnet with a switch | Carries the iron from a scrap heap into a box | A coil pulls iron, not copper or plastic |
| Two hands | Wires two buttons so that both are needed | One after the other means "and" |
| The bucket | Pulls a bucket up, then changes the wires to let it down | Plus and minus changed, the motor turns the other way |

- **Nothing is scripted.** The practice board is solved again after every change. So a different wiring that works is accepted, and a wrong one shows what it really does: a wire straight from plus to minus gets hot, smokes and comes off.
- **At the end** stand one sentence about the idea and one about where it is met in real life.
- **Guessing:** somebody else did the wiring. What will happen? Three cards with a sign and a few words, then the power comes on and shows it. One of the three boards works; the other two fail in different ways. A wrong guess costs a star and nothing else.
- **My bench** is the practice board without a task: seven parts, four places, and as many wires as the player likes. Twelve things can be discovered on it, such as "One-way street" (an LED) or "One is enough" (two switches side by side). Their names are in a list, as a hint. It opens after the first experiment.

**Simplified on purpose:**

- Lamps, bell and motor are plain resistances. The values of the practice board and the hand dynamo are game assumptions, marked as such in `packages/circuit/parameters.json`.
- The birds are sorted by one rule, the voltage between the two places they touch. Real birds are also hit through the air on high voltage lines.
- The disc in the meter turns in proportion to the watts, but much faster than a real one.
- In the danger room the player only points; nobody touches anything that is live.

### The twenty jobs


| | Place | Teaches | The right wiring, and what the wrong ones do |
|---|---|---|---|
| 1 | Big bulb | Live wire | Red to red |
| 2 | Fan | There and back | Red out, black back. Swapped: it runs, but can give a shock |
| 3 | Cricket TV | L and N | The terminals changed places; read the letters |
| 4 | Street light | Switch | The switch goes in the red wire. Past it: the lamp never turns off |
| 5 | Washing machine | Earth wire | Green on the metal body. Red there: shock |
| 6 | Festival stars | Parallel | Each star has its own red and black |
| 7 | Sound system | Wire size | 2000 W burns the thin wire |
| 8 | Water pump | Switch and earth | Two ideas together |
| 9 | AC | Big load | 1800 W: thick wire, and green |
| 10 | Giant wheel | All together | Switch, thick wire, green |
| 11 | Temple lights | Series | Two rows made for 115 V share 230 V. One row alone: the lamps burn out |
| 12 | Farm pump | Voltage drop | 300 m of thin wire leave the pump 82% of the voltage; it only drips. Thick wire leaves 96% |
| 13 | Staircase | Two-way switch | Both switches must work from every position |
| 14 | Tea shop | Overload | Four machines on two 10 A breakers. Kettle and oven on one: it trips after a moment |
| 15 | Lorry | Batteries | 12 + 12 = 24 V. Other ways: nothing, or a bang |
| 16 | Hot water | Safety switch | TEST must cut the power. If the power goes past the safety switch, TEST does nothing |
| 17 | Clinic | Changeover | The street goes off, the player turns to the generator, the medicine stays cold |
| 18 | Biscuit factory | Stop buttons | One after the other; each red button alone must stop the belt |
| 19 | Rice mill | Three phase | The order of the three live wires decides which way the motor turns |
| 20 | Stadium | 230 and 400 volts | Black on the middle point. Red there: some lamps get almost 400 V and burn out |

The numbers here are those of the jobs in `src/levels.ts`; their place on the path is in the table above.

Numbers such as 82% are results of the solver. Tests compare them with sums done by hand.

**Simplified, and worth knowing:**

- A changeover board in real life usually switches the black wire too. Here black is fixed and only red is changed. An electrician should say whether to show both.
- The big motor and the stadium lamps are counted as plain resistance. Starting current and power factor are left out.
- Time is compressed. In the tea shop the breaker trips after a second and a half; at 1.6 times its rating a real one can take minutes.
- The pump that gets too little voltage only drips. A real motor would also get hot.
- Lamps burn out at once from 30% too much voltage, and a machine is "too weak" below 90%. Both are game assumptions, marked as such in `packages/circuit/parameters.json`.

Everything below describes the **realistic practice** in the work app.


## The idea

Minnal has two halves:

- **Play:** a wiring game. Anyone can pick it up, connect wires, switch on the power and see what happens. They learn by trying and failing.
- **Plan:** the serious tool for homeowners, engineers and workers. It draws a real house and works out material and cost.

Play is not a set of lessons with a quiz. If it is not fun without the teaching, it has failed.

## Core loop

1. **Get a job.** "Mrs. Rani's bedroom light does not work. Fix it."
2. **Wire it.** Drag wires between terminals and place parts from a small toolbox.
3. **Turn on the power.** The light glows, or the breaker trips, or nothing happens.
4. **See why.** Slow motion shows where the current went.
5. **Improve it.** Earn stars and unlock parts and harder jobs.

Failure should be quick, funny and useful. A wrong connection gives a spark, a "click" from the breaker and a one-line reason. Restarting takes one tap.

## What makes it fun

| Feature | Why |
|---|---|
| Visible current moving along wires | Makes an invisible thing visible |
| Parts that react: bulbs glow, fans spin, breakers snap | Instant reward |
| Mystery faults to find with a virtual tester | Detective play |
| Limited wire or budget | Turns a wiring task into a puzzle |
| Free-play sandbox | Lets players ask "what if?" |
| Career: helper → wireman → supervisor → factory engineer | A reason to continue |
| Daily puzzle and shareable result | Brings players back |

## Levels

| World | Jobs | What the player learns |
|---|---|---|
| 1. First light (**built**) | One bulb; add a switch; find the hidden danger; two lights; a safe socket | Complete circuit, phase and neutral, switching the phase, parallel, earth and RCCB |
| 2. The room (**fan and two-way switch built**) | Fan, socket, earth wire, staircase two-way switch | Earthing, conductor counts |
| 3. The board | Split circuits, overloaded kitchen, earth leak, choose the breaker | MCB, RCCB, overload |
| 4. The house | Wire a 1BHK on a budget; thick or thin wire; long run to a pump | Cable size, voltage drop, cost |
| 5. Fault finder | Broken neutral, swapped wires, missing earth | Diagnosis |
| 6. The workshop | Three phases, balance loads, start a motor, star-delta, emergency stop | Factory basics |
| Later: Water world | Tank height, weak shower, blocked drain | Plumbing |

Marks reward finishing the job, doing it without a trip, and using little wire. A job is not finished until the wiring is also safe by that level's checks. The first three jobs use no formulas or technical words.

### Example job: "The kitchen keeps tripping"

A 10 A breaker feeds a 2,000 W kettle and a 1,000 W iron at 230 V. The kettle alone draws 8.7 A and works. Both together draw 13.0 A, so the breaker trips after a delay. The player must split the load across two circuits. Swapping in a 20 A breaker keeps the power on, but the wire then glows red: **the breaker protects the wire, not the appliance**.

## The physics must be right

A game may simplify, but it must not teach something false.

- Current comes from solving the actual circuit the player built, not from scripted answers. Unexpected solutions that work are accepted.
- An MCB reacts to current: a delayed trip for overload, a fast one for a short circuit.
- An RCCB reacts to the difference between outgoing and returning current. It does not react to overload.
- Time is compressed, and the game says so.
- Where behaviour is simplified, a "How real is this?" note explains it.
- Ratings and thresholds come from the same sourced parameter data as Plan mode.

## Where Play and Plan meet

- A player can open a finished level in Plan mode and see its material list.
- A planner can press **Try it** on their own house, flip switches and create faults.
- A warning in Plan mode can link to the level that teaches it.

"Try it" is a teaching view. It does not show that a real design is safe.

## Safety

Real mains wiring can kill, and a game can create false confidence.

- Show a short message at first launch and at the start of each world: this is a game; do not touch real wiring; call a licensed electrician.
- The power is always off while the player is wiring. Trying to open a part with the power on is stopped with a serious warning.
- Only the tester may touch a live screw. Electric shock is never a joke.
- No level gives step-by-step instructions for a real installation.
- If children may play, review data and advertising rules before launch. Play should not need an account.

## Technology

The game runs entirely in the browser so it reacts instantly and works on a weak connection. It uses a realistic 3D room and a small circuit solver in TypeScript. See decisions D11 and D13, and the [code](../apps/pro/README.md).

It is designed for phones first. Wires are connected by tapping one screw and then another; dragging is hard on small screens, so it is not needed anywhere.

## For people who rarely use apps

- The first screen is only three buttons: தமிழ், हिन्दी, English.
- Every instruction is read aloud by the phone, if it has a voice for that language, and can be repeated.
- No typing, no account, no menus inside a job.
- Tap a part and the camera moves there. Nobody has to steer a 3D view.
- The first job shows exactly where to tap. Later jobs offer help only when asked.
- Mistakes are explained in one or two plain sentences, using the words electricians use.

## First playable version

**Built.** Every screw is tightened by hand, and a loose one flickers, heats and burns (D16). World 1 has six jobs and free practice with two lights, two switches and two sockets. It shows short circuits, overload, earth leakage and a live appliance body.

**Done:** the solver gives hand-checked answers for open, short, overloaded and leaking circuits, and every job is played automatically or solved in tests.

**Still needed before it is called ready:**

- It runs smoothly on a low-cost Android phone.
- Five people who know nothing about wiring finish World 1 without help.
- Most of them choose to play on.
- They can say afterwards why the switch goes in the phase wire.
- The founder's uncle or his son has checked that nothing teaches a bad habit.
