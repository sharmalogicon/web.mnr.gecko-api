# UI prompt 09 — backend Repair batch 8 + shared batch 8 (2026-12-16)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 08. Backend: platform branch `release/azure-2026-12`
(Repair batch 8 `ff07a7e` + shared batch 8 `ccfd9b9`, merged with everything live), local only, not deployed.
Contracts:
- Repair: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.batch8.json` (replaces `repair-api.final2.json` of prompt 07; 381 routes)
- Platform: `D:\SHARMA\PROJECT\gecko\agent-work\repair\platform-api.batch8.json`

Same rules as prompts 01–08 (only `src/`, `scripts/`, `package.json`, the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over
this prompt; role-based access stays off; do not commit).
Owner rulings behind these rows (2026-12-05 / 2026-12-15): ATP valid 36 months; PRE_COOL is a charge kind; FX rate = MID only; test-due mails
go to the users of the roles in `TEST_DUE_ALERT_ROLES`; SAP B1 account / tax code stay empty until the owner gives the mapping; no logo on
documents yet; a buyer without a tax id prints "—"; a foreign-currency credit note keeps its invoice's rate (THB 2 dp).

## Task

1. **Contracts.** Copy `repair-api.batch8.json` over `docs/UI-integration/openapi/repair-api.json` and `platform-api.batch8.json` over
   `docs/UI-integration/openapi/platform-api.json`, run `python docs/UI-integration/openapi/_digest.py` and `npm run api:types`, repair what
   no longer compiles.
2. **Mock.** Same answers as the real API for every row below (new routes, fields, PDFs as `application/pdf`, 422 / 409 codes).
3. Wire the rows where the page exists; build a missing page in the area's existing layout and patterns. All changes are additive.

### Repair API

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Estimate (create / detail) | Multi-currency (R24): `EstimateDto` + `depotCurrencyCode`, `fxRateToDepot`, `fxRateType` (BOOKING / BANK_BOT / MANUAL), `fxRateDate`, `totalInDepotCurrency`. Rate taken at create and while DRAFT, **frozen at submit**; a revision takes a new one. Lines priced from a tariff in another currency carry `tariffAmount`, `tariffCurrencyCode`, `tariffFxRate` | Show the estimate currency, the depot-currency total and the rate (type + date) on the header; on a converted line a small "THB 1,234.00 (USD 35.00 @ 35.26)" note. Rate is read-only |
| 2 | Parts → goods receipt | `GoodsReceiptDto` + `fxRate`, `fxRateType`, `fxRateDate`, `proposedFxRate` (depot units per 1 receipt unit, kept at posting) | Show the proposed rate on a foreign-currency receipt; show the kept rate once posted |
| 3 | Setup → labels (NEW page) | `GET /setup/labels/keys` (every key a depot may relabel, with its English text), `GET /setup/labels?branchId=&prefix=`, `PUT /setup/labels` (tenant-wide, or one depot with `branchId`), `DELETE /setup/labels/{id}?rowVersion=` (back to the built-in text). The depot's label wins over the tenant's | A "Labels" setup page: key list with built-in English, tenant text, depot text; edit inline; Remove = back to default |
| 4 | Reports | `ReportColumnDto` + `depotLabel` (the depot's own heading when set) | Column heading = `depotLabel` ?? the current heading |
| 5 | Incident, modification, purchase order | New PDFs: `GET /incidents/{id}/pdf` (any status), `GET /modifications/{id}/certificate` (COMPLETED or CERTIFIED only, else 422), `GET /parts/purchase-orders/{id}/pdf` | "Print" buttons (open the PDF in a new tab); hide "Certificate" unless the modification is COMPLETED / CERTIFIED |
| 6 | Cleaning job | `CleaningJobDto` + `slaDueAt`, `prevCargoFoodGrade`; `GET /cleaning/jobs/{id}/price-preview` (the charge certifying would release: tariff, payer, currency; nothing is written) | SLA due time (red when past); a "Price preview" panel before Certify |
| 7 | Cleaning bays | `BayDto` + `queuedJobs`, `queueMinutes`, `queueJobsWithoutStandard`, `etaFreeAt` | On the bay list / picker: queue size, minutes, "free at hh:mm"; note jobs without a standard time |
| 8 | Survey + unit (TANK) | Previous cargo (C6): `previousCargo` on `CreateSurveyRequest` / `UpdateSurveyRequest` / `SurveyDto` / `UnitProfileDto` (UN no., name, hazardous, food grade; copied to a TANK unit); `PUT /units/{id}/previous-cargo` (all empty clears it). A new cleaning job defaults its food-grade flag from the unit | "Previous cargo" block on the survey form (TANK only) and on the unit page with Edit; food-grade defaulted on the new cleaning job |
| 9 | PTI | PTI level ATP (C4) writes an ATP test row on the unit (`ATP_VALID_MONTHS`, default 36); a pre-cool is billed as a 2nd item (charge kind PRE_COOL or setting `PRE_COOL_CHARGE_CODE`) | Offer ATP as a PTI level; show the ATP due date in the unit's tests; the pre-cool line appears under the case's charges |
| 10 | Vendor rate cards | Quantity bands (A9): `quantityBands` on `VendorRateLineInput` / `VendorRateLineDto`; `GET /vendor-rate-cards/lookup?quantity=` returns `quantity`, `quantityBands`, `unitCostForQuantity` | Band editor (from qty / unit cost) on the rate line; lookup shows the unit cost for the quantity entered |
| 11 | Vendor bills → export | `GET /vendor-bills/export/fields` (formats GENERIC / SAP_B1 / CUSTOM and the fields a CUSTOM layout may name); `GET /vendor-bills/exports/{batchRef}?format=` (SAP_B1 = a zip). Settings `VENDOR_BILL_EXPORT_LAYOUT`, `SAP_B1_ACCOUNT_CODE`, `SAP_B1_TAX_CODE` (empty by default) | Format picker on the export download; settings fields; the CUSTOM layout editor lists the allowed fields |
| 12 | Estimate audit | Draft line add / change / remove are audited (`ESTIMATE_LINE_ADDED` / `_CHANGED` / `_REMOVED`) on the record's audit route | Show the three actions in the audit timeline with the line's text |
| 13 | Estimates list | `GET /estimates?q=` (estimate / case no., container, owner) | Search box on the estimates list, like the other lists |
| 14 | Setup → depot profile / settings | Test-due alert mail (C12): hour of the day, language (EN / TH), roles (`TEST_DUE_ALERT_ROLES` = role codes; every active user of those roles at the depot or tenant-wide gets it) | Settings fields: hour (00–23), language, role multi-select (role list from Platform `GET /api/roles`) |

### Platform API (Revenue / Master data / Identity / TOS) used by M&R

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 15 | Billing → M&R invoices | `GET /invoices` + `q` (invoice no., payer code / name, a line's container, case, release or authorisation no.), `from`, `to` (issue day, UTC+7); `GET /invoices/summary` (same filter: totals per currency, open, overdue, voided count); `GET /invoices/{id}/pdf?language=EN|TH|BOTH`; `POST /invoices/{id}/send` `{ to: [1..10 e-mails], language }` → `status` SENT / FAILED / QUEUED + `notAccepted` | Search + date range on the list; summary tiles above it per currency; "PDF" and "Send" (dialog: addresses, language; show the status and any address not accepted) |
| 16 | Billing → M&R invoices (foreign currency) | An invoice in another currency carries its THB rate and base amounts; a credit note keeps the invoice's rate | Show the THB equivalent and the rate on invoice and credit note detail |
| 17 | Tariffs → repair tariff | Rates return `chargeName`, `componentName`, `repairName`, `damageName`, `damageLocationName`; a SERVICE rate must bill a REPAIR charge code (400 otherwise); a LABOUR rate's trade must be in code list REPAIR_TRADE (400); a save writes the price changes to the tariff audit (ADDED / REMOVED / CHANGED) | Names beside the codes in the rate grid; show the 400 messages on the field; show the price changes in the tariff history |
| 18 | Charge codes | `chargeKind` may be `PRE_COOL` | Add PRE_COOL to the charge-kind dropdown |
| 19 | Master data | `GET /api/master/uoms` (units of measure, read-only); container answers carry `ownerName`, `lessorName`; company carries address + contact | Use the UoM list in unit pickers (parts, rate lines); show owner / lessor names beside the codes |
| 20 | Users | `GET /api/users?roleId=` | Filter users by role where a role is picked (row 14) |
| 21 | TOS yard (read by Repair) | `GET /api/tos/yard/repair-summaries?containerNo=...` (up to 200; boxes without a repair state are left out) | Nothing on M&R pages; listed so the mock knows the route |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_09_BACKEND_BATCH8.md`: per row what changed, commands with output, what was not done, new backend gaps.
