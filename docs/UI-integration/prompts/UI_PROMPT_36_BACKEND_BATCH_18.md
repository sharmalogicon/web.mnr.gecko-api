# UI prompt 36 — backend batch 18: labour overtime flag (G-M13-02) (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): run database file `REPAIR_RUN 077` (gecko_repair, adds
`work.wo_labour.ot_hours`), then rebuild and restart the Repair API. Everything is additive: nothing the UI sends today is refused.
**The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
`openapi/repair-api.json` is refreshed for this batch. Goes with area prompt 13 (work orders, my tasks).

| Gap | Backend change | What the UI does |
|---|---|---|
| G-M13-02 (rest) | `WoLabourDto` (work order detail `labour[]`) has `overtimeHours` (the part of `hours` costed at the overtime rate, 2 dp; 0 = none; negative on a REVERSAL, like `hours`) and `isOvertime` (`overtimeHours` is not 0). `costRate` stays the blended rate | Show an **OT** badge on entries with `isOvertime`; when `overtimeHours` < `hours`, show "OT 0.50 of 2.00 h". Remove the `// GAP 13-…` mark for the OT flag. The tooltip on the cost rate: "Blended: part of this time is overtime" when `isOvertime` and `overtimeHours` ≠ `hours` |

How the share is decided (unchanged, A7): manual entry `overtime` true / false decides; else a Sunday / public holiday the depot counts as overtime
(`OVERTIME_ON_SUNDAY`, `OVERTIME_ON_HOLIDAYS`) is all overtime; else, for clocked time, the minutes outside `WORK_DAY_START` .. `WORK_DAY_END`.
Entries recorded before run 077 were worked out from their blended rate; entries whose rate had no overtime price show 0.

Mock: give `overtimeHours` / `isOvertime` on every labour entry of the mock work orders (one all-overtime, one partly, the rest 0 / false);
a reversal mirrors its entry with negative `overtimeHours`. Add both fields to `scripts/contract-check.ts`.

Done means: as index §4 (prompt 11). Result: `RESULT_36_BACKEND_BATCH_18.md`.
