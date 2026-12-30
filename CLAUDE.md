# Minnal: rules for contributors and coding agents

There are two apps. `apps/game` is Current!, a very simple wiring game for anyone. It must look like real life; only the lettering is playful (D32). `apps/pro` is Minnal, the work app: Plan, which designs and estimates residential electrical and plumbing work in India for homeowners and trade professionals. It also holds the realistic wiring practice (called Play in older documents). Factory wiring appears only in practice until Phase 9. In both app folders run `npm test`, `npm run build`, `npm run e2e`. They share the circuit solver in `packages/circuit`. Plan's screens are in `apps/pro/src/plan`, and its calculations are in `packages/core` (run `python -m pytest` there), with data in `data/`. Start with `README.md`, then `docs/12-roadmap.md`.

## Rules that must not be broken

- Never invent an engineering value, a standard's clause or a price. If unsure, record it as unverified and say so.
- Never hardcode prices, tax rates or engineering thresholds. They belong in catalogue or parameter data, with source and date.
- Plan calculations are pure Python: no database, network, clock or UI access. The game's circuit solver is pure TypeScript (D11).
- The game solves the real circuit; never script outcomes. Never reward working on live wiring.
- Use decimals for quantities and money, and integer millimetres for geometry. Never apply `ceil` to a float.
- Every result carries a trace: formula ID, inputs, parameters.
- Apply wastage once. Round to packs once per product per project.
- A missing price is missing, never zero. A check that could not run is never a pass.
- Design for people who rarely use apps: no typing, few words, big targets, everything spoken (D14). New text needs Tamil, Hindi and English.
- Never describe a design as safe, certified or compliant.
- Every formula needs a hand-worked test. `docs/15-worked-example.md` is the first golden test.

## Working practice

- When behaviour changes a documented formula or decision, update the document in the same change.
- New or changed decisions go in `docs/decisions.md`.
- `docs/00-original-brief.md` is a historical record. Do not edit it.
