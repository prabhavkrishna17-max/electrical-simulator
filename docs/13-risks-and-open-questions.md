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
| 13 | Serving homeowners, trades and students at once spreads effort too thin | High | High | One engine, one project type first; modes change only the display |
| 14 | Someone uses a factory level to wire a real factory | Medium | Severe | Levels are puzzles, give no BOQ or cable selection, and say so on screen |
| 15 | A player copies the game on real wiring | Medium | Severe | Safety message in every world; power is off while wiring; no live-work instructions |
| 16 | The game teaches something wrong | Medium | High | Real circuit solver, hand-checked tests, review by an electrician |
| 17 | The game is correct but not fun | Medium | High | Play-test World 1 before building more |

## Questions for the founder

Work can begin on the proposed defaults. Changing them later has the cost shown.

| # | Question | Proposed default | Cost of changing later |
|---|---|---|---|
| 1 | Who is the app for? | **Answered:** homeowners, electrical engineers and workers, and students | – |
| 2 | Pilot city? | Coimbatore | Low |
| 3 | Is electrical-only acceptable for the first public release? | Yes | Low |
| 4 | Who will do the engineering review? | **Partly answered:** the founder's uncle can review site practice; whether he holds a licence is unknown. His son, a fourth-year EEE student, can check formulas and levels and test the game as a student. **Still needed:** a licensed electrical professional to sign off, and a plumbing reviewer | **Blocks public release** |
| 8 | Is factory wiring only for the game, or also for designing real factories? | Game first; design is Phase 9 | High: factory design is close to a second product |
| 5 | How many developers, and what budget? | Unknown | Decides dates and parallel work |
| 6 | Must it work without internet on site? | No; read-only report instead | High: affects where calculations run |
| 7 | Is "Minnal" free to use as a trademark and domain? | A short web search found no app or electrical brand with this name. The trademark register, domains and app stores are **not checked** | Medium, and rising |

## Engineering questions for the reviewers

A version to print and fill in is the [field review sheet](17-field-review-sheet.md).

1. Do local electricians loop neutral at the switchboard or join at ceiling boxes?
2. What wastage do they really see for wire, conduit and pipe?
3. What tail length do they leave at boxes and at the distribution board?
4. Which conductor colours are used in practice for neutral and switched live?
5. What does a "point" include in local labour rates?
6. How deep are bathroom slabs usually sunk?
7. Which demand factors would they sign off on?
