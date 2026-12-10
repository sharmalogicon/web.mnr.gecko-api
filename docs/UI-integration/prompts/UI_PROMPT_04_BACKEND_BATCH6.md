# UI prompt 04 — backend Repair batch 6 (2026-12-02)

Written 2026-12-02 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 03. Backend: platform branch `feat/repair-p0` (batch 6 commit), local only,
not deployed. Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.batch6.json`. Same rules as prompts 01–03 (only `src/`, `scripts/`, `package.json`,
the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over this prompt; role-based access stays off; do not commit).

## Task

1. **Contract.** Copy `repair-api.batch6.json` over `docs/UI-integration/openapi/repair-api.json`, run `npm run api:types`, repair what no longer compiles.
2. **Mock.** Same answers as the real API for every row below (new fields, routes, 409 on a stale rowVersion); the contract tests check them.
3. Wire the rows below only where the page already exists; otherwise add the row to that area's gap file reading list and build nothing.

All changes are additive: new optional fields and new routes, nothing removed.

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Estimate, internal approval, survey, work-order task, cleaning job / step, incident + updates, vendor rate card, modification | Names beside the ids: `estimatorName`, `decidedByName`, `surveyorName`, `technicianName`, `operatorName`, `reportedByName`, `leadResponderName`, `createdByName` (incident update, card, modification), `approvedByName` (card; also `createdBy` / `approvedBy` ids) | Show the name; fall back to the id (or "–") when the name is null |
| 2 | Unit profile | `UnitProfileDto.lastSurveyAt` (latest performed survey, cancelled ones left out) | "Last surveyed" field |
| 3 | In depot | `GET /intake/visits/summary` (`branchId`, `containerNo`, `ownerPartyCode`, same as the list) → `VisitSummaryDto` (counts + by condition) | Count tiles and a by-condition list above the In-depot list, using the list's filters |
| 4 | Cleaning list + job | `stepsTotal`, `stepsDone` (DONE + SKIPPED); chemicals `materialName` | Progress bar "done / total"; chemical name column |
| 5 | Modification detail | `createdAt`, `createdBy(Name)`, `estimateStatus`, `estimateTotal`, `approvedAmount`, `currencyCode` (latest revision); `PUT /modifications/{id}` while PROPOSED / CLASS_REVIEW / APPROVED (class fields only while PROPOSED, else 422; stale `rowVersion` → 409); `GET /modifications/{id}/audit`; `clientRef` on create (same key again = same modification) | Edit form while not started, class fields locked after PROPOSED; estimate status + amounts; History tab; send a new `clientRef` (uuid) per create form |
| 6 | Incident detail | `billing` filled on every read once CLOSED, `billableItemId`; `GET /incidents/{id}/audit` | Billing line after close (link to the billable item); History tab |
| 7 | Vendor rate card | `GET /vendor-rate-cards/{id}/audit` | History tab |
| 8 | Parts | Material list `standardCost` + `currencyCode`; with `?storeId=` also `reorderPoint`, `qtyAvailable`, `belowReorder`; `MaterialStoreDto.defaultBinCode`; stock ledger `workOrderNo`, `caseNo`, `containerNo`; goods receipt lines `vendorBillId`, `billNo`; new `GET /parts/uoms` (code, name) | Cost column; "Below reorder" badge when a store is picked; default bin; ledger links to work order / case; "Billed on <billNo>" on receipt lines; UoM picker from `/parts/uoms` |
| 9 | Reports | `ReportData.columnDetails[]`: `key`, `type`, `label`, `labelTh` | Format cells by `type` (date, number, money, text); Thai header when the UI language is Thai and `labelTh` is not null, else `label` |
| 10 | Survey | `rowVersion` on `SurveyItemDto` and `SurveyDamageDto`; send it on an answer, a damage change and as `?rowVersion=` on a damage delete (stale → 409 `concurrency_conflict`; not sent = accepted as before); `PUT /surveys/{id}` changes remarks, DRAFT only | Always send the rowVersion you read; on 409 re-read the survey and keep what was typed; remarks editor on a DRAFT survey |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_04_BACKEND_BATCH6.md`: per row what changed, commands with output, what was not done, new backend gaps.
