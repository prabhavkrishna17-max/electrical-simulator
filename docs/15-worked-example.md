# 15. Worked example: one bedroom circuit

This follows one lighting circuit from drawing to purchase quantity. It is the first golden test: the engine must reproduce every figure exactly.

## The design

- Ceiling routes at 3.0 m. Distribution board at 1.8 m. Switchboard at 1.2 m.
- Two lights (12 W each) and one fan (75 W), each with its own switch.
- 1.5 mm² copper throughout. Neutral and earth loop through the switchboard.

```mermaid
flowchart LR
  DB["Distribution board"] -- "a: rise 1.2 m" --> T["Ceiling above board"]
  T -- "b: 6.0 m" --> S["Ceiling above switchboard"]
  S -- "c: drop 1.8 m" --> SB["Switchboard"]
  S -- "d: 2.0 m" --> L1["Light 1 + junction"]
  L1 -- "e: 1.8 m" --> F1["Fan"]
  L1 -- "f: 3.0 m" --> L2["Light 2"]
```

## Step 1: conduit

1.2 + 6.0 + 1.8 + 2.0 + 1.8 + 3.0 = **15.8 m**

## Step 2: wire, one conductor at a time

| Net | Segments | Length | Colour group | Ends |
|---|---|---|---|---|
| Live in | a b c | 9.0 m | Phase | 2 |
| Neutral in | a b c | 9.0 m | Neutral | 2 |
| Earth in | a b c | 9.0 m | Earth | 2 |
| Switched live, light 1 | c d | 3.8 m | Phase | 2 |
| Switched live, fan | c d e | 5.6 m | Phase | 2 |
| Switched live, light 2 | c d f | 6.8 m | Phase | 2 |
| Neutral out to 3 points | c d e f | 8.6 m | Neutral | 4 |
| Earth out to 3 points | c d e f | 8.6 m | Earth | 4 |
| **Total** | | **60.4 m** | | **20** |

The shortcut, 15.8 m × 3 conductors, gives 47.4 m. That is 22% too low.

"Ends" counts one per terminal reached. A looped neutral at a light has two physical tails, so the tail rule needs confirming with electricians; the test uses the simple count.

## Step 3: conductors in each segment

| a | b | c | d | e | f |
|---|---|---|---|---|---|
| 3 | 3 | **8** | 5 | 3 | 3 |

The drop to the switchboard carries eight wires, so it decides the conduit size. IS 732:1989 Table 7 allows six 1.5 mm² wires in 20 mm conduit and ten in 25 mm. The drop therefore needs **25 mm conduit or two 20 mm conduits**, while the other segments fit 20 mm. Confirm in the 2019 edition.

The purchase step below keeps one conduit size so the arithmetic is easy to follow. A real BOQ would list the 1.8 m of 25 mm separately.

## Step 4: allowances and wastage

Test settings: 0.15 m tail per end, 10% wire wastage, 5% conduit wastage. These are test inputs, not recommendations.

| Item | Theoretical | Installation | Required |
|---|---|---|---|
| Wire, phase group | 25.2 m | 26.4 m | 29.04 m |
| Wire, neutral | 17.6 m | 18.5 m | 20.35 m |
| Wire, earth | 17.6 m | 18.5 m | 20.35 m |
| **All wire** | **60.4 m** | **63.4 m** | **69.74 m** |
| Conduit | 15.8 m | 15.8 m | 16.59 m |

## Step 5: purchase

| Item | Pack | Buy | Leftover |
|---|---|---|---|
| Wire, phase group | 90 m coil | 1 coil | 60.96 m |
| Wire, neutral | 90 m coil | 1 coil | 69.65 m |
| Wire, earth | 90 m coil | 1 coil | 69.65 m |
| Conduit | 3 m length | 6 lengths (18 m) | 1.41 m |

Ignoring colour suggests one coil. In reality it is three, or loose wire by the metre. In a whole house the leftovers feed other rooms, which is why rounding happens once per project.

## Step 6: electrical check

- Connected load: 2 × 12 + 75 = **99 W**.
- Voltage drop is checked at the 800 W circuit planning limit, PF 0.9, with all load at the far end:
  - Current: 800 ÷ (230 × 0.9) = 3.86 A
  - One-way length, board to switchboard to light 2: 9.0 + 6.8 = 15.8 m
  - Resistance at 70 °C: 12.1 × 1.1965 = 14.48 Ω/km
  - Drop: 2 × 3.86 × 15.8 × 0.01448 × 0.9 = **1.59 V, or 0.69%**

The one-way length equals the conduit total here only by coincidence.

## What this example does not cover

Prices are left out on purpose, because no verified catalogue price exists yet.
