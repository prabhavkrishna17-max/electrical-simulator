# 6. Electrical engine

> Planning calculations. A licensed electrical professional must verify them. Values marked † are planning defaults or come from secondary sources and must be checked against the standard before release. See the [standards register](10-standards-register.md).

## 6.1 Load

**ELEC-01 Connected load:** `P = Σ (quantity × rated input power)`

**ELEC-02 Demand load:** `P_demand = Σ (group load × demand factor)`

Demand factors are editable per load group and always shown. The search for this document found no confirmed Indian residential table, so there is **no built-in default**. Until one is sourced and reviewed, the demand factor is 1.0 and the interface says so.

**ELEC-03 Current:**

- Single phase: `I = P ÷ (V × PF)`
- Balanced three phase: `I = P ÷ (√3 × V_line × PF)`

Check for the brief's 6,094 W example on 230 V: 26.5 A at PF 1.0, or 29.4 A at PF 0.9.

Loads with different power factors must be added as real and reactive power, not by adding currents:
`P = ΣPᵢ`, `Q = Σ Pᵢ·tan φᵢ`, `S = √(P² + Q²)`, `I = S ÷ V`.

**Motors** (pump, non-inverter AC, fridge): `I_start = starting multiple × rated current`. The multiple comes from the nameplate or is entered by the user. It is used to check the breaker curve and dip in voltage, not to size the cable for continuous load.

## 6.2 Supply recommendation

Compare demand with the user's sanctioned load and the state's phase rule. These rules differ by state and distribution company, so the MVP asks for the limit instead of guessing it.

For three phase, give the largest circuits first, each to the least-loaded phase, then report:

`imbalance % = (largest deviation from average ÷ average) × 100`

## 6.3 Circuits

| Suggested grouping | Status |
|---|---|
| Lights, fans and 6 A sockets: up to 10 points or 800 W, whichever is less | † [Secondary source](https://www.studiomatrx.org/guides/home-electrical-planning-guide-india); [another](https://home-run.co/guides/electrical-layout-for-home) says no fixed number |
| Power sockets: up to 2 outlets and 3,000 W | † Secondary sources |
| AC, water heater, induction hob, EV charger, pump: one circuit each | Planning default |
| Inverter-backed loads: separate circuits, neutrals never shared with mains circuits | Planning default |

## 6.4 Cable sizing

Choose the smallest size that passes **every** test. Report which test decided it.

**ELEC-10 Overload:** `Ib ≤ In ≤ Iz`, where

- `Ib` = design current
- `In` = breaker rating
- `Iz = It × Ca × Cg × Ci`: tabulated capacity × ambient × grouping × thermal insulation

**ELEC-11 Ambient correction** when no table applies, for 70 °C PVC insulation:
`Ca = √((70 − ambient) ÷ (70 − table ambient))`

**ELEC-12 Voltage drop:**

- Single phase: `ΔV = 2 × Ib × L × (R·cos φ + X·sin φ)`
- Three phase: `ΔV = √3 × Ib × L × (R·cos φ + X·sin φ)`
- `R = R₂₀ × (1 + 0.00393 × (θ − 20))`, which is 1.1965 × R₂₀ at 70 °C
- `X` can be ignored for the small sizes used here; `L` is one-way route length

Limits †: 3% for lighting and 5% for other uses, taken from the IEC 60364 recommendation. Sources **disagree** on whether IS 732:2019 adopts this split or a single 5%. Check its voltage-drop annex. The 1989 edition, clause 8.2.2, sets no number; it only asks for a drop that suits the equipment.

**ELEC-13 Short circuit:** `S ≥ √(I²t) ÷ k`, with `k = 115` for copper with PVC insulation. For breakers, use the maker's let-through energy: `I²t ≤ (k·S)²`. For 2.5 mm² that limit is 82,656 A²s. The supply fault level is an input; if unknown, the check reports "not evaluated", never "passed".

**ELEC-14 Earth fault:** `Zs × Ia ≤ U₀` for breaker disconnection. Where the earth relies on a local electrode: `RA × IΔn ≤ 50 V`. A 30 mA device then gives a theoretical maximum of 1,667 Ω. Real electrodes must be far lower and stable, and must be **measured on site**.

### Starting conductor data

| Size | Max resistance at 20 °C, Ω/km | Capacity in conduit, makers' data, A † | Capacity in conduit, IS 3961-5:1968, A † |
|---|---|---|---|
| 1.5 mm² | 12.1 | 14 | 13 |
| 2.5 mm² | 7.41 | 19 | 18 |
| 4 mm² | 4.61 | 26 | 24 |
| 6 mm² | 3.08 | 31–37, makers differ | 31 |
| 10 mm² | 1.83 | Not found | 42 |

Resistances are for plain copper, solid or stranded, read from [IS 8130:1984](https://law.resource.org/pub/in/bis/S05/is.8130.1984.pdf), the edition that [IS 694:2010](https://law.resource.org/pub/in/bis/S05/is.694.2010.pdf) refers to. Flexible (class 5) wire is higher: 13.3 for 1.5 mm². [IS 3961-5:1968](https://law.resource.org/pub/in/bis/S05/is.3961.5.1968.pdf) values are for two single-core cables, one single-phase circuit, 40 °C ambient and 70 °C conductor, with *coarse* overload protection. It allows a 1.23 multiplier for *close* protection; an engineer must decide whether modern MCBs qualify. Maker capacities come from ([REX](https://www.rpcil.com/images/pdf/1651222703.pdf), [APAR](https://aparwiresandcables.com/house-wires-and-cables/apar-shakti-fr-lsh/), [Cybele](https://www.cybele.in/flexiblecable-singlecore-FR%E2%80%93IS:694.html)). The engine uses the **chosen product's** data and falls back to the most cautious published value.

### Example: why grouping matters

A 1,500 W AC at PF 0.9 draws 7.2 A on a 16 A breaker, 20 m away. Assume 45 °C ambient, tables based on 40 °C.

| Case | 2.5 mm² | 4 mm² |
|---|---|---|
| Alone in conduit | 19 × 0.913 = 17.3 A: passes 16 A | |
| Two circuits together, Cg = 0.80 | 13.9 A: **fails** | 26 × 0.913 × 0.80 = 19.0 A: passes |
| Voltage drop | 1.01% | 0.63% |

The 0.80 grouping factor and the 45 °C correction (0.91) both appear in Table 8 of IS 3961-5:1968, which also confirms formula ELEC-11.

The result depends on the capacity source. Using that standard's 18 A with the 1.23 multiplier gives 18 × 1.23 × 0.91 × 0.80 = 16.1 A, which only just passes; without the multiplier it is 13.1 A and fails. The engine must therefore always show which table it used.

The same AC needs a different cable depending on the route. That is why size cannot depend on appliance or room alone.

## 6.5 Protection

- **MCB:** satisfies `Ib ≤ In ≤ Iz`; its breaking capacity must be at least the fault level; its curve must tolerate starting current.
- **RCD (RCCB or RCBO):** domestic installations must use a device of 30 mA or less, under what secondary sources cite as Regulation 44 of the CEA safety regulations 2023. The [official text](https://cea.nic.in/wp-content/uploads/page/2025/09/Central_Electricity_Authority_Measures_relating_to_Safety_and_Electric_Supply_Regulations_2023.pdf) carries the 30 mA wording. Recommend several RCDs so that one fault does not black out the house.
- An RCCB gives no overload protection. Never offer it as a substitute for an MCB.
- **Coordination:** upstream devices should not trip first. This needs maker tables; without them, report "not evaluated".

## 6.6 Conduit

`fill % = Σ(outer area of each cable) ÷ inner area of conduit × 100`

Prefer the counting table. These are the maximum numbers of single-core cables in rigid non-metallic conduit from Table 7 of [IS 732:1989](https://law.resource.org/pub/in/bis/S05/is.732.1989.pdf) †, to be checked against the 2019 edition:

| Wire | 16 mm | 20 mm | 25 mm | 32 mm |
|---|---|---|---|---|
| 1.5 mm² | 4 | 6 | 10 | 14 |
| 2.5 mm² | 3 | 5 | 10 | 14 |
| 4 mm² | 2 | 3 | 6 | 10 |
| 6 mm² | – | 2 | 5 | 9 |

For mixed sizes, fall back to the fill formula with a 40% † limit and the product's real outer diameter. If a segment is over the limit, suggest a larger or second conduit, and update quantities only once the user accepts.

## 6.7 Distribution board

`ways needed = Σ(module widths of all devices) + spare ways`

Default spare †: 20%, rounded up. Each circuit row shows: name, type, connected load, design current, cable, length, breaker, poles, RCD group, phase, voltage drop, the deciding test, and any checks not evaluated.

## 6.8 Colours

Phase, neutral and earth are separate purchase lines. The default is red/yellow/blue for phases, black for neutral and green for earth †. Confirm against the current IS 732, because international practice uses blue for neutral, which is a dangerous mix-up.
