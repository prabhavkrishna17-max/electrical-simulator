# 8. Cost engine

## 8.1 Path from quantity to rupees

1. The engines ask for a **spec**: "1.5 mm² copper FR wire, green, 18.5 m".
2. The user's brand preference selects a **product** that meets the spec.
3. The market and date select a **price record**.
4. Quantity becomes whole packs.
5. Tax, transport, labour and contingency are added in a fixed, visible order.

## 8.2 Finding a price

For the chosen product, take the latest record not past its expiry, in this order:

1. The user's own price, with a reason.
2. The project's city.
3. The state.
4. National list price.
5. None: show **"Price needed"** and mark the total **incomplete**.

The screen shows which level was used, the source and its age. Prices older than 90 days † are flagged; copper wire after 30 days †, because it follows the metal price. Records of type `sample` are blocked from customer reports.

## 8.3 Formulas

| ID | Formula |
|---|---|
| COST-01 | `price ex tax = tax inclusive ? price ÷ (1 + GST) : price` |
| COST-02 | `line amount = packs × price per pack ex tax` |
| COST-03 | `taxable = line amount − share of discount` |
| COST-04 | `GST = taxable × GST rate`, calculated per rate and then summed |
| COST-05 | `material total = Σ taxable + Σ GST + transport and delivery` |
| COST-06 | `contingency = rate × chosen base` |
| COST-07 | `project total = materials + labour + equipment + transport + taxes + contingency` |
| COST-08 | `house total = Σ project total of each trade` |

**One bill for two trades (COST-08):** the house bill adds the figures each trade's bill already shows, so the parts always add up to the total. It never rounds packs or works out tax again, which is why a product may belong to only one trade's catalogue. An unknown amount stays unknown, and the total is marked incomplete with every missing price named.

Round money to the paisa per line and to the rupee only for display. Transport appears once: in COST-05 for the material-only view, and as its own line in COST-07.

## 8.4 Labour

One method per system per estimate, chosen by the user.

| Method | Formula | Watch for |
|---|---|---|
| A. Per point | `Σ (points × rate)` | What counts as a point, and what is included |
| B. Per metre | `Σ (metres × rate)` | Use installed length, not purchased length |
| C. Daily | `workers × daily rate × days` | Allow different rates for skilled workers and helpers |
| D. Percentage | `rate × material cost ex tax` | Weakest: a costlier brand raises labour for no reason |

Combining methods needs an explicit line per activity, so one activity cannot be charged twice. Every labour rate has a scope note, for example "includes chasing, excludes plaster repair".

## 8.5 GST

| Item | HSN | Rate found | Confidence |
|---|---|---|---|
| Insulated wire | 8544 | 18% | [Several secondary sources](https://busy.in/gst-rates/electrical-items/) |
| Switches, sockets, MCBs | 8536 | 18% | Several secondary sources |
| PVC pipe and fittings | 3917 | 18% | [One secondary source](https://accountune.com/hsn-code-electrical-items) |
| Sanitaryware | 6910 | Not found | Must be checked |

Rates changed on 22 September 2025 under Notification 9/2025-Central Tax (Rate), and [one tracker](https://taxclue.in/rate-chart/gst-rate-schedules) suggests later changes. Rates are stored per price record with a date, never in code.

**Procurement mode changes the tax treatment**, so it is a project setting:

1. The owner buys materials and pays labour separately.
2. The contractor supplies both under one contract.
3. The contractor buys on the owner's behalf.

An accountant must confirm the GST treatment of each mode, and of unregistered contractors, before the tool shows labour tax.

## 8.6 Contingency

It covers unknowns, not wastage. The user sets a percentage and a base. The proposed base is the full subtotal including tax, shown in words on the report.

## 8.7 Example total

Uses the brief's illustrative rates, treated as tax-exclusive. **This is an arithmetic test, not a price guide.**

| Line | Amount |
|---|---|
| Electrical materials | ₹13,785.00 |
| Plumbing materials | ₹11,930.00 |
| **Material subtotal** | **₹25,715.00** |
| GST at 18% | ₹4,628.70 |
| Labour, method D at 40% | ₹10,286.00 |
| Transport | ₹1,000.00 |
| **Subtotal** | **₹41,629.70** |
| Contingency at 10% | ₹4,162.97 |
| **Total** | **₹45,792.67** |

If the same rates were tax-inclusive, the GST row must be extracted, not added; the material cost to the buyer would stay ₹25,715.

## 8.8 Three views (§5.8)

| View | Includes |
|---|---|
| Material only | Materials, their GST, delivery |
| Installation | Material-only view + labour, equipment and installation charges, and labour tax where it applies |
| Complete project | Installation view + contingency |

## 8.9 Honest accuracy

Show how solid the total is, beside the total: percentage of value priced from recent sources, number of missing prices, and number of planning defaults used. Do not print a ± percentage until field data supports one.

## 8.10 Brand comparison

Compare **project totals**, because pack sizes differ. Only products that pass the engineering checks take part; others are shown greyed out with the reason. If a brand's lower current rating forces a larger cable, the comparison uses the larger cable.

## 8.11 Getting real prices

| Source | Good for | Watch for |
|---|---|---|
| Manufacturer price lists | National baseline, many products | Trade discount is often large, so list price overstates |
| Quotes from 3–5 shops in one city | Actual price paid | Needs regular collection; record the date |
| Users' own bills | Scale over time | Remove personal details; check outliers |
| Supplier APIs | Freshness | Agreements needed; later phase |

**Start with one city.** Coimbatore is first in the brief's list and is the proposed pilot. Cover the products that make up most of a typical bill, then expand. Do not scrape sites whose terms forbid it.

**Import checks:** unit and pack present, tax flag present, source and date present, jump of more than 25% † held for review, and copper wire priced above its copper content:

`minimum plausible price per metre = area (mm²) × 0.00896 kg × copper price per kg`

Nominal area slightly overstates the copper in some stranded wire, so a failure means "check this", not automatic rejection.
