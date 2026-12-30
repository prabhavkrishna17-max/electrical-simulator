# Minnal, the work app: start here in a new chat

Everything a new chat needs to continue the app for homeowners, electricians and engineers. Written on 30 December 2026. Until that day the project was called GharSim.

## In one minute

A person draws a home on a phone. Minnal then works out the wiring and the plumbing: how much wire, pipe and which fittings to buy, what it costs with their own prices, and what looks wrong. It speaks Tamil, Hindi and English.

It is for homeowners who want to know if a quote is fair, and for electricians, plumbers and engineers who want a quick quotation and buying list. Most of them do not use apps or AI much, so **ease comes before features**.

It is a separate app from **Current!**, the simple wiring game for anyone in `apps/game`. The game is being worked on in another chat. **Leave `apps/game` alone.**

## What already works

| Part | What it does |
|---|---|
| Drawing | Rectangular rooms, drawn or from a ready 2-bedroom house. Tap to add and drag lights, fans, sockets, taps, geysers, tank and pump. Undo. Saved on the phone |
| Wiring | Suggested routes, circuits, wire size, breakers, conduit, checks |
| Water | Cold, hot and drain pipes with sizes, tank size, water pressure, pump and its pipe |
| Money | The user types prices and the charge per point. GST, whole coils and whole pipe lengths are handled. One bill for the whole house |
| Trust | Tap any line to see why, and where it is on the plan. A missing price shows as missing |
| Practice | Realistic 3D wiring practice: nine jobs, and endless service calls with a hidden fault |

It runs in the browser with no account and no server. House plans never leave the phone.

## What is missing

In the order suggested to the founder, who has not yet said yes to it:

1. **"My shop rates."** A 2-bedroom house needs about 90 prices, which is too many to type. Save rates once and use them for every house.
2. **Prices from a photo of a shop bill,** which the person confirms before use.
3. **Share on WhatsApp:** a picture or PDF of the plan, list and total.
4. **Doors, windows, L-shaped rooms, upper floors.**
5. Two-way switches and circuits on the screen. The calculator already handles both.
6. "Try your own house": wire the planned home in the 3D practice.

More ideas: [idea bank](14-idea-bank.md). The best are the quote checker, the before-you-pour checklist and the buying list by stage.

## What the founder has asked for

- A tool that is useful to homeowners, to engineers and workers, and to students.
- As easy as possible for people who are not used to gadgets.
- Never a screen that looks like generic AI design. Controls look like real fittings: switch plates, breakers, a distribution board ([D17](decisions.md)).
- Plumbing as well as electrical work, material and real cost, for India.
- Do not contact the family reviewers yet. A licensed person can be arranged later.

## Rules that must not be broken

They are in [CLAUDE.md](../CLAUDE.md). The most important:

- Never invent an engineering value, a standard's clause or a price. Say when something is not verified.
- Prices, tax and limits live in `data/`, with source and date, never in code.
- Calculations are pure Python in `packages/core`. Money and quantities are decimals; lengths are whole millimetres.
- A missing price is missing, never zero. A check that could not run is never a pass.
- Never call a design safe, certified or compliant.
- New words need Tamil, Hindi and English. New formulas need a test worked by hand.

## Be honest about this

- **No engineer, electrician or plumber has checked any value.** Many limits come from old editions of Indian Standards ([register](10-standards-register.md)).
- Tamil and Hindi are first drafts.
- It has not been tested on a real low-cost phone. The calculator downloads about 6 MB the first time.
- Weakest assumptions: the parts list at the pump, how electricians share conduit ([D21](decisions.md)), and looping neutral at the switchboard ([D8](decisions.md)).
- The name Minnal has not been checked for trademark.

## Where things are

| Path | Holds |
|---|---|
| `apps/pro` | The app. The planner's screens are in `src/plan`, the 3D practice in `src/scene` and `src/game` |
| `packages/core` | All calculations, in Python |
| `packages/circuit` | Circuit solver shared with the game. Changing it affects both apps |
| `data` | Limits, parts list, tax, sample house |
| `docs` | Start with [roadmap](12-roadmap.md), [decisions](decisions.md) and [worked example](15-worked-example.md) |

```bash
cd packages/core && python -m pytest          # 210 tests
cd apps/pro && npm install && npm test && npm run build && npm run e2e
```

## Still to decide

- Should the realistic practice stay inside Minnal, or move to the game?
- Which city's prices come first? Coimbatore is only a proposal.
- Is this free for homeowners and paid for contractors? Nothing is decided.
