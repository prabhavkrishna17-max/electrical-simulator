# 2. Review of the brief

The [brief](00-original-brief.md) is a strong foundation. This review records what it gets right, what must change before coding, and what it leaves out. Section numbers (§) refer to the brief.

## 2.1 Arithmetic check

All worked totals in the brief are correct: 6,094 W connected load, ₹13,785 electrical, ₹11,930 plumbing, 675 L/day, 28 conduit lengths. They become the first automated tests.

## 2.2 Corrections

### C1. The sample wire rates are below the value of the copper (§5.2)

The brief labels its rates as illustrative. They are still too low to use even as demo data:

| Wire | Copper per metre (area × 8.96 g/cm³) | Copper value at ₹1,145/kg | Brief's rate |
|---|---|---|---|
| 1.5 mm² | 13.4 g | ₹15.4 | ₹12 |
| 2.5 mm² | 22.4 g | ₹25.6 | ₹19 |
| 4 mm² | 35.8 g | ₹41.0 | ₹30 |

₹1,145/kg is the approximate MCX price of the copper futures contract expiring 31 December 2026, as [reported in market news](https://www.thehawk.in/news/economy-and-business/zinc-and-lead-rally-on-mcx-as-copper-retreats-cardamom-surges-nearly-4-electricity-futures-slide). Retail wire also carries insulation, manufacturing, margin and GST.

**Decision:** keep the brief's rates only in tests, tagged `sample`. Add a catalogue check that flags any copper wire priced below its copper content. It catches typing errors and stale prices.

### C2. "Route length × number of conductors" is wrong for a whole circuit (§3.4)

The number of conductors changes along the route. The supply run carries three wires; the drop to a switchboard may carry eight. In the [worked example](15-worked-example.md), one bedroom needs **60.4 m** of wire, while 15.8 m of route × 3 gives **47.4 m**: 22% too little.

The brief's 20 m × 3 example also counts phase, neutral and switched return but **no earth conductor**.

**Decision:** calculate each conductor separately along the segments it actually occupies. See [geometry to quantities](05-geometry-to-quantity.md).

### C3. Wire must be rounded up per size *and colour* (§5.4)

Phase, neutral and earth are different colours, so different coils. 63 m of 1.5 mm² wire is not one 90 m coil; it is part of at least three. Rounding happens once per product over the whole project, never per room or circuit.

### C4. The conduit example leaves out wastage (§5.4, §5.5)

83 m needs 28 lengths only at zero wastage. With 5% wastage it is 87.15 m, or 30 lengths. Both answers are valid; the interface must show which was used.

### C5. Three quantity levels are really four (§5.4)

*Theoretical → installation → required (with wastage) → purchase.* Wastage needs its own step, or it will be applied twice.

### C6. Ordinary floating-point arithmetic gives wrong purchase quantities

`100 × 1.1` in floating point is `110.00000000000001`, which rounds up to 111 m. That is the brief's own wastage example. **Decision:** decimal arithmetic for quantities and money, integer millimetres for geometry.

### C7. NBC 2016 appears to have been replaced

Several secondary sources report that BIS withdrew SP 7:2016 and established **SP 7:2026** on [30 April 2026](https://www.agileregulatory.com/latest-updates/bis-update-2026-national-building-code-2016-replaced-by-sp-7-2026). Much online guidance still cites the 2016 edition. Plumbing values must come from the 2026 text. See the [standards register](10-standards-register.md).

### C8. 135 litres per person per day is not a universal default (§4.3)

[IS 1172:1993](https://law.resource.org/pub/in/bis/S03/is.1172.1993.pdf) gives 150–200 L/person/day, of which 45 L is for flushing. It allows 135 L for lower-income and economically weaker housing, depending on conditions. **Decision:** the user picks a profile, with the source shown.

### C9. Validation cannot wait until Phase 6 (§12)

Phase 2 already selects cables. A cable suggestion without an overload and voltage-drop check would break the brief's own principle 13. **Decision:** each engine ships with the checks that protect its own outputs. See the [roadmap](12-roadmap.md).

### C10. An air conditioner's "1500 W" is ambiguous (§3.3)

Cooling capacity (tonnes or kW) and electrical input are different numbers. **Decision:** store rated input power or current from the nameplate, and never derive it silently from tonnage.

## 2.3 Missing requirements

### Electrical

| Gap | Why it matters | Planned |
|---|---|---|
| Earth conductor and earth electrode | Safety and quantity | MVP |
| 30 mA residual-current protection | Required for domestic installations by the [CEA regulations](https://cea.nic.in/wp-content/uploads/page/2025/09/Central_Electricity_Authority_Measures_relating_to_Safety_and_Electric_Supply_Regulations_2023.pdf) | MVP |
| Two-way switching (stairs, bedrooms) | Changes conductor count | MVP |
| Inverter/UPS circuits | Common in India; needs separate circuits and neutral | MVP: circuit tag |
| Surge protection | Protects electronics | After MVP |
| EV charger, rooftop solar | Large loads; future-proofing | Load entry in MVP; design later |
| Bathroom zones | Where sockets and switches may go | Validation phase |
| Low-voltage: data, TV, CCTV, doorbell | Shares walls and conduit planning | After MVP |
| Sanctioned load and DISCOM phase rules | Decides single or three phase; varies by state | User-entered limit in MVP |

### Plumbing

| Gap | Why it matters | Planned |
|---|---|---|
| Low pressure on the floor below the overhead tank | A very common complaint; often needs a pressure pump | MVP check |
| Intermittent municipal supply, borewell, tanker | Drives sump size more than daily demand does | MVP |
| Pipe bore is not nominal size | Flow depends on true internal diameter | MVP catalogue field |
| Sunken slab depth in bathrooms | Limits drain fall | MVP check |
| Trap seals and venting | Smell and siphoning | Warning in MVP |
| Septic tank or sewer connection | Decides where the drain ends | MVP: end-point type |
| Water-heater safety valve, tank overflow | Safety | Checklist warning |
| Backflow into the potable supply | Health | Validation phase |

### Cost

| Gap | Why it matters | Planned |
|---|---|---|
| Who buys the materials | Owner-supplied and with-material contracts are taxed and priced differently | MVP setting |
| Wall chasing and making good | A real cost, often in dispute | Labour activity |
| GST on labour | Depends on the contractor's registration and contract type | Explicit setting; needs an accountant's review |
| What contingency is a percentage of | Pre-tax and post-tax bases give different totals | Explicit setting |
| Scrap or return value of leftovers | Affects net cost | Later |

### Construction sequence

In a reinforced-concrete house, ceiling conduit and slab sleeves go in **before the slab is cast**. A missed conduit means chasing or surface wiring. A "before you pour the slab" checklist per floor costs little to generate from existing data and is highly useful. It is planned straight after the MVP.

## 2.4 Items needing a qualified person

Several standards were read, but mostly older editions; the current IS 732, SP 30 and SP 7:2026 were not. No licensed engineer has reviewed these documents. Before public release:

- A licensed electrical engineer reviews [the electrical engine](06-electrical-engine.md).
- A plumbing or public-health engineer reviews [the plumbing engine](07-plumbing-engine.md).
- A chartered accountant reviews the GST treatment in [the cost engine](08-cost-engine.md).
- A lawyer reviews the disclaimer and the reuse of BIS table values.
