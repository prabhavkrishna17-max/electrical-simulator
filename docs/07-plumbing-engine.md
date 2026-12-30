# 7. Plumbing engine

> Planning calculations. A plumbing professional must verify them. Values marked † are planning defaults or unverified against the current standard (SP 7:2026).

## 7.1 Demand and storage

**PLB-01 Daily demand:** `D = people × litres per person + other uses`

Example: 5 × 150 = 750 L/day. The per-person figure is shown on the screen, not a hidden constant. IS 1172:1993 gives 150–200 L, including 45 L for flushing, and allows 135 L for lower-income housing. The planner starts at 150 L ([D28](decisions.md)).

**PLB-02 Storage:** `V_total = D × (days between supplies + reserve days)`

Example: water every 2 days with half a day in reserve: 750 × 2.5 = 1,875 L in total.

**PLB-03 Split:** The user chooses how many days the overhead tank holds. The sump holds the rest, and at least half as much as the roof tank ([IS 12183 (Part 1):1987](https://law.resource.org/pub/in/bis/S03/is.12183.1.1987.pdf), clause 8.4). A tanker may need a larger sump; the tool does not ask about tankers yet. Round up to sizes in the catalogue. Also show the full weight: water alone is 1 kg per litre, so a 1,000 L tank needs a structural check by an engineer.

## 7.2 Pump

- **PLB-10 Flow:** `Q = tank volume ÷ filling time`
- **PLB-32 for the pump line:** pipe diameters for each elbow, the ball valve, non-return valve and foot valve
- **PLB-11 Head:** `H = vertical lift + pipe friction + fitting losses + outlet pressure`
- **PLB-12 Input power:** `P = ρ × g × Q × H ÷ efficiency`

Example: 1,000 L in 30 minutes is 0.556 L/s. With 17 m head and 40% overall efficiency †, input power is 232 W, about 0.31 hp. Choose a pump from the maker's curve at that flow and head, not from horsepower alone. The pump then becomes a load in the electrical engine.

**The pump line.** The engine draws the pipe from the lowest water in the sump, up the wall at the pump, across the roof and into the top of the tank. It uses the cold water product, in the smallest size that keeps water at or below 2.0 m/s and is not narrower than a 25 mm pipe, the opening shop listings give for small house pumps (from search summaries). Its pipe and joints are added to the same lines as the rest of the water pipe, so wastage and packs are still applied once.

**Parts at the pump and tank** are listed in `accessories.sump_pump` of the catalogue, in the order water meets them: foot valve, elbow, union, pump, union, non-return valve, ball valve, elbow, tank connector, with five threaded adapters. No published source gives this list, so a plumber must check it.

Hand-worked example (`test_tank_and_pump`): 1,000 L tank, 7.85 m lift, 12.05 m of 25 mm CPVC pipe with a 22.4 mm bore. The water moves at 1.41 m/s. Fittings count as 303 diameters, or 6.79 m of pipe. Friction is 0.101 × 18.84 = 1.90 m, and 10 kPa at the inlet is 1.02 m, so the head is **10.77 m**. The screen asks for 34 L a minute at 10.8 m, both rounded up.

The tool gives these two numbers and never picks a pump. Not included: the sump itself, the pump's base, a water level switch and the pipe from the street.

## 7.3 Pressure from an overhead tank

**PLB-20:** `static head at fixture = lowest water level − fixture height − pipe losses`, and `1 m of head = 9.81 kPa`.

Example, top-floor shower:

| | |
|---|---|
| Ceiling height + slab | 3.00 + 0.15 m |
| Tank outlet above slab | + 1.50 m |
| Shower height | − 2.10 m |
| **Head before losses** | **2.55 m = 25 kPa (0.25 bar)** |

Many mixers and rain showers need more. Each catalogue fixture stores the maker's minimum pressure; the tool compares, then suggests a higher tank or a pressure pump.

## 7.4 Supply pipe sizing

1. Give each fixture a flow or fixture-unit value.
2. Convert the total to probable simultaneous flow.
3. Pick a size, then check velocity.
4. Add pressure loss along the worst path.
5. Check the pressure left at every fixture.

**PLB-30 Velocity:** `v = 4Q ÷ (π × d²)`

**PLB-31 Friction (Hazen–Williams):** `h = 10.67 × L × Q^1.852 ÷ (C^1.852 × d^4.8704)`

Units: metres and m³/s. `C = 150` † for smooth plastic pipe. The formula is for cold water at normal velocities.

**PLB-32 Fittings:** equivalent length per fitting, from maker or standard tables.

`d` is the **true internal diameter** from the catalogue. At 0.2 L/s over 10 m:

| True bore | Velocity | Friction loss |
|---|---|---|
| 12.5 mm | 1.63 m/s | 2.61 m |
| 18.2 mm | 0.77 m/s | 0.42 m |
| 23.6 mm | 0.46 m/s | 0.12 m |

With only 2.55 m available, the smallest pipe would use up all the pressure. The bores here are only examples.

**Simultaneous demand:** [IS 12183 (Part 1):1987](https://law.resource.org/pub/in/bis/S03/is.12183.1.1987.pdf) gives flows and fixture units in Table 1, and in clause 4.4.4 the probable number in use as the **square root** of the number installed. The engine uses both: it rounds the root up and adds that many of the largest flows. Clause 7.7.2 limits velocity to 2.0 m/s because of noise. This edition is old, so confirm against SP 7:2026. Do not copy a foreign table silently.

**Weakest assumption, pressure at the tap:** the minimum pressures are planning defaults (10 kPa for most fixtures, 15 for a shower, 30 for a washing machine). A tank one floor up gives only about 25 kPa. A plumber must confirm what common Indian taps need.

## 7.5 Drainage

Drainage works by gravity and has its own rules. It shares no code path with pressure pipe sizing.

- **PLB-40 Fall:** `fall = length × slope`
- **PLB-41 Invert:** `invert at end = invert at start − fall`; the pipe must stay inside the available depth at every point
- **PLB-42 Capacity (Manning):** `v = (1/n) × R^(2/3) × S^(1/2)`, where `R = d/4` when full or half full

[IS 1742:1983](https://law.resource.org/pub/in/bis/S03/is.1742.1983.pdf), clause 4.6.1, uses n = 0.015 and asks for at least **0.75 m/s** flowing half full. Where that is impractical it allows no less than 0.61 m/s, and it advises against more than 2.4 m/s. For a 100 mm bore:

| Slope | Fall over 3 m | Velocity, n = 0.015 (IS 1742) | Velocity, n = 0.011 (smooth plastic †) |
|---|---|---|---|
| 1 in 40 | 75 mm | 0.90 m/s | 1.23 m/s |
| 1 in 57 | 53 mm | 0.75 m/s | 1.03 m/s |
| 1 in 100 | 30 mm | 0.57 m/s: **too slow** | 0.78 m/s |

The 0.75 m/s slopes it lists are 1 in 57 for 100 mm and 1 in 100 for 150 mm. Use n = 0.015 by default because it is the cautious choice; a smoother value needs a reviewer's approval. These rules are for building drains. For branches, [IS 5329:1983](https://law.resource.org/pub/in/bis/S03/is.5329.1983.pdf), clause 6.2.2, asks for no flatter than 1 in 50 and no steeper than 1 in 10. IS 1742 also warns that a larger pipe at a flatter slope does not fix slow flow.

Confirm all limits, and find fixture-unit limits, in SP 7:2026.

**Checks on every drain:** size never shrinks downstream; a toilet connects only to a soil pipe; every fixture has a trap; long branches have a vent; changes of direction and stack bases have access; the network reaches a sewer, septic tank or inspection chamber; the fall fits the sunken slab.

## 7.6 Hot water

Hot and cold are separate networks. The pipe product must be rated for hot water at working temperature and pressure; ordinary uPVC cold-water pipe must be rejected. Heating time: `t = m × 4186 × ΔT ÷ (P × efficiency)` in seconds.

## 7.7 Suggested sequence for a user

Place fixtures → set water source and supply frequency → place tank and sump → route cold → route hot → route drains → fix warnings. This follows how decisions depend on each other.
