# 10. Standards register

Checked on 28 December 2026. The texts marked **Read** came from the [Public.Resource.Org archive](https://law.resource.org/pub/in/bis/). Most are older editions, and none was read by a licensed engineer. Other links come from search summaries whose pages were not opened, so confirm each one before relying on it.

## Status meanings

| Status | Meaning | May the engine use it? |
|---|---|---|
| Verified | A named reviewer read the clause in the current edition | Yes |
| Read | The text was read while writing these documents, but the edition may not be current and no engineer has checked it | Only with a visible "to be verified" label |
| Secondary | Reported by other sources | Only with a visible "to be verified" label |
| Unconfirmed | Listed from general knowledge or conflicting sources | Not as a compliance limit |

**No entry is Verified today.**

## Law and regulation

| Reference | Covers | Status | Notes |
|---|---|---|---|
| CEA (Measures relating to Safety and Electric Supply) Regulations, 2023 | Safety, RCD, earthing | Secondary | The [official PDF](https://cea.nic.in/wp-content/uploads/page/2025/09/Central_Electricity_Authority_Measures_relating_to_Safety_and_Electric_Supply_Regulations_2023.pdf) contains the 30 mA domestic RCD requirement; the number, Regulation 44, comes from secondary sources |
| CEA Amendment Regulations, 2026 | Amends the above | Secondary | Reported as mainly [battery storage](https://pwrnxt.in/blog/cea-bess-safety-regulations-2026). Confirm that Regulation 44 is unchanged |
| State building rules, DISCOM supply code | Phase limits, sanctioned load, approvals | Unconfirmed | Differs by state; start with the pilot state |
| GST Notification 9/2025-Central Tax (Rate) and amendments | Tax rates | Secondary | See [cost engine](08-cost-engine.md) |

## Electrical standards

| Reference | Covers | Status |
|---|---|---|
| IS 732:2019 | Wiring installations, cable selection, voltage drop | Secondary for edition; voltage-drop limits conflict between sources |
| SP 30:2023, National Electrical Code of India | Overall residential guidance | [Secondary](https://www.studiomatrx.org/guides/residential-electrical-systems-guide-india) |
| IS 732:1989 | Previous edition: conduit capacity, saddle spacing | [Read](https://law.resource.org/pub/in/bis/S05/is.732.1989.pdf), superseded by 2019 |
| IS 3043:1987 | Earthing; 30 mA RCD for socket circuits without earthing | [Read in part](https://law.resource.org/pub/in/bis/S05/is.3043.1987.pdf); check for a newer edition |
| IS 3961 Part 5:1968 | Current ratings, ambient and grouping factors | [Read](https://law.resource.org/pub/in/bis/S05/is.3961.5.1968.pdf); check whether still current |
| IS 8130:1984 | Conductor resistance | [Read](https://law.resource.org/pub/in/bis/S05/is.8130.1984.pdf); a newer edition may exist |
| IS 694:2010 | PVC insulated wire. Contains no current ratings | [Read](https://law.resource.org/pub/in/bis/S05/is.694.2010.pdf) |
| IS/IEC 60898 | MCBs | Unconfirmed edition |
| IS 12640 | RCCBs and RCBOs | Unconfirmed edition |
| IS 9537 | Conduits | Unconfirmed edition |
| IS 3854, IS 1293 | Switches; plugs and sockets | Unconfirmed edition |

## Plumbing standards

| Reference | Covers | Status |
|---|---|---|
| **SP 7:2026** | Building code, including water supply and drainage | [Secondary](https://www.agileregulatory.com/latest-updates/bis-update-2026-national-building-code-2016-replaced-by-sp-7-2026): reported to replace SP 7:2016 on 30 April 2026 |
| SP 7:2016 (NBC 2016) | Previous edition | Reported withdrawn. Do not use for new parameters |
| IS 2065:1983 | Water supply in buildings | [Searched](https://law.resource.org/pub/in/bis/S03/is.2065.1983.pdf): no fixture-unit table or velocity limit found. [Listed by BIS in 2022](https://www.bis.gov.in/wp-content/uploads/2022/05/IS-in-Important-Govt-Dept_compressed.pdf) |
| IS 12183 (Part 1):1987 | Plumbing in multi-storied buildings: flows, fixture units, simultaneous use, velocity | [Read in part](https://law.resource.org/pub/in/bis/S03/is.12183.1.1987.pdf); old edition, confirm still current |
| IS 5329:1983 | Soil and waste pipes above ground: branch slopes, trap sizes | [Read in part](https://law.resource.org/pub/in/bis/S03/is.5329.1983.pdf); old edition, confirm still current |
| IS 1742:1983 | Building drainage: slopes and velocities | [Read in part](https://law.resource.org/pub/in/bis/S03/is.1742.1983.pdf); listed by BIS in 2022 |
| IS 1172:1993 | Water supply and sanitation needs | [Read in part](https://law.resource.org/pub/in/bis/S03/is.1172.1993.pdf); confirm still current |
| IS 15778:2007 | CPVC hot and cold water pipe | [Dimensions read](https://law.resource.org/pub/in/bis/S03/is.15778.2007.pdf) |
| IS 4985 | uPVC potable water pipe | 2000 edition used for dimensions; current edition unconfirmed |
| IS 13592:2013 | uPVC soil and waste pipe | Not read; dimensions in use come from the 1992 edition |
| IS 17650 Parts 1 and 2:2021 | Water-efficient fixtures | Secondary |
| IS 12701 | Plastic water tanks | Unconfirmed edition |
| IS 2470 | Septic tanks | Unconfirmed edition |

SP 7:2026 is described as [voluntary](https://aliftechsecure.in/nbcs-2026-fire-safety-what-changed/); state building rules are what bind a project. Reports should therefore say "checked against" a document, never "compliant with the law".

## Values to verify first

These block release, because they decide safety or change many results:

1. Current-carrying capacity tables, their reference ambient and correction factors.
2. IS 732 voltage-drop limits.
3. IS 732 conductor colours.
4. Points and watts per circuit.
5. Conduit fill table.
6. Bathroom electrical zones.
7. Fixture units and simultaneous-demand curve from SP 7:2026.
8. Drain slopes, sizes and vent rules from SP 7:2026.
9. Per-person water demand from SP 7:2026.
10. Residential demand factors.

## How a value becomes verified

1. Obtain the official text from BIS and record edition and amendments.
2. A reviewer records the value, unit, clause and any conditions.
3. A second person checks the entry.
4. Tests that depend on it are updated.
5. The parameter dataset gets a new version. Old estimates keep the old one.

Standards are copyrighted. Store only the values needed, with citations. Do not commit PDFs or full tables, and ask a lawyer about reproducing table data in a commercial product. Recheck every status twice a year and before each release.
