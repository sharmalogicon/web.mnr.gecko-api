# UI prompt 05 — backend Repair batch 7 (2026-12-02)

Written 2026-12-02 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 04. Backend: platform branch `feat/repair-p0` (commit `3f0b793`), local only,
not deployed. Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.batch7.json`. Same rules as prompts 01–04 (only `src/`, `scripts/`, `package.json`,
the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over this prompt; role-based access stays off; do not commit).
Owner decisions behind these rows: `docs/UI-integration/PHASE_C_DECISIONS.md`, section "Part 2 — owner answers 2026-12-02" (they replace the Part 2 recommendations).

## Task

1. **Contract.** Copy `repair-api.batch7.json` over `docs/UI-integration/openapi/repair-api.json`, run `npm run api:types`, repair what no longer compiles.
2. **Mock.** Same answers as the real API for every row below (new routes, fields, 422 / 409 codes); the contract tests check them.
3. Wire the rows below where the page exists; where the owner answer creates a page that does not exist yet (dashboard tiles, box history, report viewer), build it in
   the area's existing layout and patterns. All changes are additive.

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Survey complete | Setting `PHOTO_ANGLES_ENFORCED` ON: completing refuses with 422 `PHOTOS_MISSING` + `missingAngles` (photos on the survey, its damages or answers count; hidden ones do not) | Show the missing angles list and link to the photo step; nothing when the setting is off |
| 2 | Estimate approval | Hand-priced amounts go through the depot's `PRICE_OVERRIDE` policy when one exists (reasons joined) | Show the extra approval level / reason as the API returns it; no client-side rule |
| 3 | Billing → releases | A release that reaches the `CHARGE_RELEASE` policy stays DRAFT, items HELD, answer `approvalNeeded: true`; `POST /charges/releases/{id}/approve`, `POST …/reject` (reason, items back to READY); Unhold refuses items waiting for approval | "Waiting for approval" badge; Approve / Reject (reason dialog) on DRAFT releases; explain the Unhold refusal |
| 4 | Setup → settings, work order labour | Settings `WORK_DAY_START`, `WORK_DAY_END`, `OVERTIME_ON_SUNDAY`, `OVERTIME_ON_HOLIDAYS`; manual labour takes `overtime` (true / false / not sent = by the clock); entry cost rate = blended rate | Settings fields; "Overtime" tri-state on manual labour; show the cost rate returned |
| 5 | Dashboard | `?equipmentCategory=` filter + per-category donut data; `?from=&to=` (default this month, max one year): survey counts, money per currency (approved, billed, invoiced) | Equipment-type donut + filter, period picker, survey and money tiles |
| 6 | Dashboard | `GET /dashboard/activity?branchId=&take=` (1–100, default 20), all Repair view users, newest first, actor names only | "Recent activity" list on the dashboard for everyone |
| 7 | Reports | `GET /reports` lists each report's `parameters` (key, type, required, options); party filter also as `customerPartyCode` | One generic report viewer: build the form from `parameters`, then show the table (prompt 04 `columnDetails`), Excel / PDF download |
| 8 | Case detail | `GET` / `POST /cases/{id}/notes` | Notes panel ("Add entry") |
| 9 | Work order, estimate detail | `margin` (sell, cost, overhead from `OVERHEAD_PCT`, margin vs `MARGIN_TARGET_PCT`, default 25 %) | Margin card: sell vs cost, overhead, margin % against the target (colour when below) |
| 10 | Survey | Setting `SURVEY_CHARGE_CODE` (empty = not billed); a billed survey shows `billableItemId` and `billing` | Billing line on the survey when present; settings field |
| 11 | Equipment → unit | `GET /units/{id}/history` (paged, newest first; `kind` = 9 record kinds) | "History" tab with kind icon + link to the record |
| 12 | Cleaning | `GET /cleaning/types` (bay capability, standard steps); attachments on CLEANING_JOB; certified job with box still CL: `offerConditionAvailable` + `POST /cleaning/jobs/{id}/condition-available` | Type picker shows standard steps; photos tab; "Make AV" confirm after certify |
| 13 | Modification | notes (also shown on the case), attachments, `priority` from the case | Notes panel, attachments tab, priority badge |
| 14 | Emergency / incident | attachments on INCIDENT; `ownerPartyCode` (from the visit at report time) | Photos tab; owner shown on the incident |
| 15 | Parts → material | `description` | Description field on the material form and detail |
| 16 | Vendor bills | `GET /vendor-bills/billable` (done sublets + posted receipt lines not on a live bill) | Line picker on a new vendor bill fed from this list |
| 17 | PTI | `POST /cases/{id}/pti`, `POST /units/{id}/pti` (422 when the state refuses) | "Order PTI" buttons on the case and the unit; fault codes stay free text |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_05_BACKEND_BATCH7.md`: per row what changed, commands with output, what was not done, new backend gaps.
