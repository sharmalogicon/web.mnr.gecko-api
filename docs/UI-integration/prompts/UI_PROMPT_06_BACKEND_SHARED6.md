# UI prompt 06 — backend shared batch 6 + final contract (2026-12-02)

Written 2026-12-02 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 05. Backend: platform commit `edb443a` (all backend work of 2 Dec merged),
local only, not deployed. Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.final.json` (the final Repair contract; it contains prompts 03–05 too).
Same rules as prompts 01–05 (only `src/`, `scripts/`, `package.json`, the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over this prompt;
role-based access stays off; do not commit). The tariff, invoice, profile and charge-code screens of the Platform are NOT in this repo: they are in the Platform UI prompt.

## Task

1. **Contract.** Copy `repair-api.final.json` over `docs/UI-integration/openapi/repair-api.json`, run `npm run api:types`, repair what no longer compiles.
2. **Mock.** Same answers as the real API for every row below; the contract tests check them.
3. Wire the rows where the page exists. All changes are additive.

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Billing → to bill, releases | `creditedAmount` on billable items and release lines (credit notes issued in Revenue) | "Credited" column; open = amount − credited |
| 2 | Estimate pricing | each unpriced line carries `unpricedCode` (`NO_TARIFF`, `NO_CODES`, `NO_RATE`, `NOT_FOR_EQUIPMENT`) and `unpricedReason`; the price check returns `discounts[]` of a CONTRACT tariff | Reason beside the unpriced line; discounts shown under the totals |
| 3 | Cleaning job (certified, box still CL) | at a depot integrated with GECKO_TOS `offerConditionAvailable` is always false and `POST …/condition-available` answers 422 `YARD_OWNS_CONDITION` (the yard system owns the box condition) | Hide "Make AV" there; show the 422 message if it comes |
| 4 | Setup → settings | new `AFTER_HOURS_START`, `AFTER_HOURS_END`, `AFTER_HOURS_ON_SATURDAY`, `AFTER_HOURS_ON_SUNDAY`, `AFTER_HOURS_ON_HOLIDAYS`; `GET /setup/after-hours` (the depot's resolved window). `PTI_CHARGE_CODE`, `CALLOUT_CHARGE_CODE`, `SURVEY_CHARGE_CODE`, cleaning charge code may now be empty | Time inputs + toggles; hint under each charge-code setting: "Empty = the tenant's charge code of this kind (MasterData)" |
| 5 | Emergency / incident close | with no call-out code (setting empty and no single code of kind EMERGENCY_CALLOUT) the incident still closes, not billed; the answer carries the warning and the timeline gets a note saying why | Show the warning after close; the note shows in the timeline as any other |
| 6 | PTI, survey, cleaning billing | same rule: setting wins; empty = the one active code of kind PTI / SURVEY / CLEANING; none or several = not billed + warning naming the codes | Show the warning text the API returns |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_06_BACKEND_SHARED6.md`: per row what changed, commands with output, what was not done, new backend gaps.
