# 13. Risks and open questions

## Risks

| # | Risk | Likelihood | Impact | Response |
|---|---|---|---|---|
| 1 | Users treat estimates as approved designs, and someone is hurt | Medium | Severe | Clear wording, visible unverified values, professional review, no "safe" label, legal advice |
| 2 | Quantities differ from site practice | High | High | Electrician review at the Phase 0 gate; compare with real houses |
| 3 | Prices go stale or are sparse | High | High | One city first, visible dates, user overrides, no invented prices |
| 4 | Standards misread or outdated | Medium | Severe | Register, clause-level citations, second reviewer |
| 5 | The editor takes much longer than expected | High | High | Trial first; limit to straight walls; leave curves for later |
| 6 | Scope grows (3D, marketplace) before accuracy is proven | High | High | Phase gates |
| 7 | Drawing a full house feels like too much work | Medium | High | Sample house, typed sizes, suggested points and routes |
| 8 | Scanned plans have the wrong scale | Medium | High | Two-direction calibration check |
| 9 | BIS copyright limits use of tables | Medium | Medium | Legal advice; store only required values |
| 10 | GST treatment is wrong | Medium | Medium | Dated rates and an accountant's review |
| 11 | Suppliers influence recommendations | Low now | High | Engineering checks come first; label sponsored items |
| 12 | House layouts leak | Low | High | Access checks, short-lived links, minimal address data |

## Questions for the founder

Work can begin on the proposed defaults. Changing them later has the cost shown.

| # | Question | Proposed default | Cost of changing later |
|---|---|---|---|
| 1 | Who is the first paying customer: homeowner or electrician? | Homeowner first | Medium: changes onboarding and reports |
| 2 | Pilot city? | Coimbatore | Low |
| 3 | Is electrical-only acceptable for the first public release? | Yes | Low |
| 4 | Who will do the engineering review? | Must be found | **Blocks public release** |
| 5 | How many developers, and what budget? | Unknown | Decides dates and parallel work |
| 6 | Must it work without internet on site? | No; read-only report instead | High: affects where calculations run |
| 7 | Is "GharSim" free to use as a trademark and domain? | Not checked | Medium, and rising |

## Engineering questions for the reviewers

1. Do local electricians loop neutral at the switchboard or join at ceiling boxes?
2. What wastage do they really see for wire, conduit and pipe?
3. What tail length do they leave at boxes and at the distribution board?
4. Which conductor colours are used in practice for neutral and switched live?
5. What does a "point" include in local labour rates?
6. How deep are bathroom slabs usually sunk?
7. Which demand factors would they sign off on?
