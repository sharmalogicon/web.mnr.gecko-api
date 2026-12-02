# UI prompt 03 — backend Repair batch 5 (2026-12-02)

Written 2026-12-02 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 02. Backend: platform branch `feat/repair-p0` (batch 5 commit), local only,
not deployed. Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.batch5.json`. Same rules as prompts 01–02 (only `src/`, `scripts/`, `package.json`,
the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over this prompt; role-based access stays off; do not commit).

## Task

1. **Contract.** Copy `repair-api.batch5.json` over `docs/UI-integration/openapi/repair-api.json`, run `npm run api:types`, repair what no longer compiles.
2. **Mock.** Same answers as the real API for every row below (new fields, new filters); the contract tests check them.
3. Wire the rows below only where the page already exists; otherwise add the row to that area's gap file reading list and build nothing.

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Setup → depot profile | `SaveDepotProfileRequest.chargeExportConnectorId` (connector OUT or BOTH, same depot, not DISABLED) and `clearChargeExportConnector` (bool). A save without the field KEEPS the stored connector | Connector picker shown when billing mode is CHARGE_EXPORT; "Remove" sends `clearChargeExportConnector: true` (never both: 400 on `chargeExportConnectorId`) |
| 2 | Units | `repairStatus` / `openRepairCaseId` are now real (kept by the case flow): AWAITING_SURVEY, AWAITING_ESTIMATE, AWAITING_APPROVAL, AWAITING_REPAIR, IN_REPAIR, IN_CLEANING, IN_PTI, COMPLETED, NONE. `?repairStatus=` finds the box | Status badge on the unit list / detail; link to the open case from `openRepairCaseId` |
| 3 | Setup → settings | `COSTING_METHOD` is no longer in the catalogue (stored rows come back with `isKnown = false`) | Drop it from any hand-written list; unknown settings shown read-only as today |
| 4 | Case board / case list, case detail | `CaseDto.summary` (`CaseSummaryDto`) on `GET /cases` and `GET /cases/{id}`: `damageCount, damageSummary, estimateId, estimateNo, estimateStatus, estimateTotal, approvedAmount, currencyCode, workOrderId, woNo, workOrderStatus, tasksDone, tasksTotal`. Null in the answer of writes | Card shows damage summary, estimate no. + status + total (approved amount once decided), work-order status and "tasks done / total". No call per card; after a write read the case again |
| 5 | Lists: cases, surveys, cleaning, incidents, modifications | `q=` search. Cases: case no. or container prefix; surveys: survey no. or container prefix; cleaning: job no., container prefix or requesting party code; incidents: incident no., summary / place words or container prefix; modifications: mod no., title words, owner code or container prefix. Cases also `ownerPartyCode=` | One search box per list sends `q`; owner filter on the case list |
| 6 | Lists: cleaning, incidents, modifications, PTI | `containerNo=` is now a PREFIX match (was exact) | Nothing to change; say "starts with" in the field hint |
| 7 | Estimates list | `branchId=` | Depot filter |
| 8 | Surveys list | `branchId=`, `surveyTypeCode=`, `outcome=`, `from=` / `to=` (depot days of `performedAt`, `yyyy-MM-dd`; a DRAFT survey is left out once a day is asked) | Depot, type, outcome filters and a date range |
| 9 | Cleaning list | `from=` / `to=` = depot days of `certificateIssuedAt` (not certified jobs left out) | "Certified from / to" range; a "Certified today" quick filter sends today's depot date to both |
| 10 | Incidents list | `from=` / `to=` = depot days of `reportedAt` | Date range |
| 11 | Modifications list | `open=true` = PROPOSED .. COMPLETED | "Open only" toggle |
| 12 | Purchase orders list | `materialId=` (orders with a line of that material) | Material filter; link "Purchase orders of this material" from the material page |
| 13 | Surveys list + detail | `SurveyDto.ownerPartyCode` (the case's, else the visit's) and `caseNo` | Owner and case no. columns; case no. links to the case |
| 14 | Estimate lines | `iiclVerdict` is now set on lines keyed without a survey too (same IICL rule as surveys) | Show the verdict badge on every line, not only survey-copied ones |

Dates sent in `from` / `to` are the depot's local day (the depot profile's time zone), never the UTC day.

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_03_BACKEND_BATCH5.md`: per row what changed, commands with output, what was not done, new backend gaps.
