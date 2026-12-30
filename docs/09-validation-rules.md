# 9. Validation rules

## Severity

| Level | Meaning | Effect |
|---|---|---|
| Information | Worth knowing | None |
| Warning | Likely problem or unverified assumption | Listed in the report |
| Critical | Likely unsafe or cannot work | Report is marked "Unresolved critical issues" |

Users may acknowledge a critical issue with a reason; it stays in the report. The tool never says "safe" or "compliant". With no issues, it says **"No issues found by the checks performed"** and lists the checks that were not performed.

## Each warning has four parts

> **What:** The bedroom AC cable can carry 13.9 A, but its breaker allows 16 A.
> **Why it matters:** The wire could overheat before the breaker trips.
> **Where:** Circuit C4, shared conduit from distribution board to bedroom.
> **Professional review:** Confirm cable size and grouping. Options to consider: 4 mm² wire or a separate conduit.

## Electrical rules

| ID | Triggers when | Level |
|---|---|---|
| E-CON-01 | A component has no circuit, or its circuit has no route to the board | Critical |
| E-CON-02 | A switch controls nothing, or a light has no switch | Warning |
| E-CAB-01 | `Ib > In` or `In > Iz` | Critical |
| E-CAB-02 | Voltage drop over the configured limit | Warning |
| E-CAB-03 | Short-circuit withstand fails | Critical |
| E-CAB-04 | Fault level missing, so the check was not performed | Information |
| E-PRO-01 | No RCD of 30 mA or less protects a circuit | Critical |
| E-PRO-02 | RCCB with no overcurrent protection | Critical |
| E-PRO-03 | Breaker may trip on starting current | Warning |
| E-EAR-01 | No earth conductor on a circuit, or no earth electrode in the design | Critical |
| E-EAR-02 | Earth resistance not measured | Information |
| E-CIR-01 | Circuit exceeds the configured points or watts | Warning |
| E-CIR-02 | Large appliance shares a circuit | Warning |
| E-CIR-03 | Inverter and mains circuits share a neutral | Critical |
| E-PHA-01 | Phase imbalance above the configured limit | Warning |
| E-SUP-01 | Demand exceeds the sanctioned load | Warning |
| E-CND-01 | Conduit fill over the limit | Warning |
| E-LOC-01 | Socket or switch within the configured distance of a shower, bath or sink | Critical |

Added by the engine, not yet reviewed:

| ID | Triggers when | Level |
|---|---|---|
| PLAN-RCD-01 | Total current is above every listed RCCB | Warning |
| PLAN-RCD-02 | One RCCB protects the whole house | Information |
| PLAN-DB-01 | Board needs more ways than any listed box | Warning |
| PLAN-ACC-01 | Item draws more than its socket or switch rating | Critical |
| PLAN-ROOM-01 | Room has no light | Warning |
| PLAN-GEO-01, 02 | Rooms overlap; item outside its room | Warning |
| PLAN-GEO-03 | Point is switched from another floor | Information |

`E-LOC-01` only checks whether an item is inside a bathroom, because no sourced distance is on record. `E-EAR-01` cannot run yet, so earthing is reported as not checked.

## Plumbing rules

| ID | Triggers when | Level |
|---|---|---|
| P-CON-01 | Fixture has no supply or no drain | Critical |
| PLAN-DRN-01 | No listed drain pipe is large enough (not yet reviewed) | Warning |
| PLAN-PMP-01 | There is a pump but no roof tank to fill (not yet reviewed) | Critical |
| PLAN-PMP-02 | The flow and height the pump must give, to match with the maker's chart (not yet reviewed) | Information |
| P-CON-02 | Supply and drainage are joined | Critical |
| P-CON-03 | Materials or sizes joined without a suitable adapter | Warning |
| P-SUP-01 | Pressure at a fixture below its minimum | Warning |
| P-SUP-02 | Velocity above the configured limit | Warning |
| P-SUP-03 | Hot water in a pipe not rated for it | Critical |
| P-SUP-04 | No isolation valve for a bathroom or kitchen | Warning |
| P-HTR-01 | Storage heater with no pressure-relief provision recorded | Critical |
| P-DRN-01 | Slope or velocity outside the configured range, or uphill | Warning; Critical if uphill |
| P-DRN-02 | Pipe gets smaller downstream | Critical |
| P-DRN-03 | Fall does not fit the slab depth | Critical |
| P-DRN-04 | Trap or vent missing | Warning |
| P-DRN-05 | No access point at a direction change or stack base | Warning |
| P-DRN-06 | Drain has no valid end point | Critical |
| P-TNK-01 | Storage smaller than the calculated need | Warning |
| P-TNK-02 | Tank weight needs structural review | Information |

## Shared rules

| ID | Triggers when | Level |
|---|---|---|
| X-GEO-01 | Route passes through a door, window or column | Warning |
| X-GEO-02 | Electrical and water routes closer than the configured clearance | Warning |
| X-CAL-01 | Imported plan not calibrated | Critical, no quantities shown |
| X-PRI-01 | Price missing | Warning, total incomplete |
| X-PRI-02 | Price old, or below copper value | Warning |
| X-STD-01 | A result depends on an unverified parameter | Information |

## Rule design

- Each rule is a function of the design and results. It returns affected element IDs, inputs, threshold and the parameter's source.
- Every rule has at least three tests: passes, fails, and cannot be evaluated.
- "Cannot be evaluated" is never treated as a pass.
- Thresholds live in the parameter data, never in rule code.
