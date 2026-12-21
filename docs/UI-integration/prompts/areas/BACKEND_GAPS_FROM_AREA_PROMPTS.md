# Backend gaps found while writing the area prompts (2026-12-16)

The area prompts 12–27 were written against the 2026-12-16 contract (Repair D8 export, Platform batch 8). Each prompt lists its gaps
at the end with the UI's stop-gap; this is the backend's to-do list, grouped by priority. Ids are the prompt's own.

**Status 2026-12-21** (feat/repair-p0; UI: `../UI_PROMPT_28_BACKEND_BATCHES_9_10.md`, `../UI_PROMPT_29_BACKEND_BATCH_11.md`, `../UI_PROMPT_30_BACKEND_BATCH_12.md`)

- P1: DONE in batch 9 (`3d63ba6`): G-M13-01, 16-1 / 17-5, 27-1 / 21-7. 20-3 was already open in the code and is now tested. 26-1 (API keys) is after go-live (owner).
- P2 Repair / WO (12–13): DONE in batch 10 (`e3267a6`): G-M02-50 … 53, G-M13-02 (technician name) … 06. Left: the overtime flag of G-M13-02 (needs a column).
- P2 Survey / equipment (14–15): DONE in batch 11 (`fc67eb9`): G-M03-47 … 49, G-M05-15 / 16, G-M04-42 … 44; also the `equipmentCategory` filter on `/intake/visits` of 16–17.
  CSC date (44), my default, owner may change it: the latest CSC_PERIODIC test decides, the registry only when there is none or it has no due date.
- P2 Cleaning / PTI (16–17): DONE in batch 12 (`5e6df90`): certificate 422 `NO_CERTIFICATE`, bays `isActive`, `/pti/jobs` `q` + `from` / `to`
  (completed), PTI `technicianName`, PTI record `preCool` (its item). `equipmentCategory` was batch 11; technician list for cleaning / PTI users batch 9.
- Batch 12 also: a checklist's required photo angle must be a code a photo can carry (letters, digits, `_`, at most 20), else 400 (found in batch 11).
- P2 Parts / purchasing (18–19): DONE in batch 13 (`3da1dba`, UI `../UI_PROMPT_31_BACKEND_BATCH_13.md`): 18-1 … 18-4, 19-1 … 19-5 (19-3 was already in the contract).
- P2 Billing (20): DONE in batch 14 (`8093f3d`, UI `../UI_PROMPT_32_BACKEND_BATCH_14.md`): 20-1, 20-2, 20-4 … 20-6 (20-3 batch 9). Owner question on open / overdue still open.
- P2 Tariff (21–23): DONE in batch 15 (UI `../UI_PROMPT_33_BACKEND_BATCH_15.md`): 21-1 … 21-6, 21-8, 21-9 (labour cost read; the price check
  still takes no cost), 22-1 … 22-4, 23-1 … 23-3. 22-5 kept as is (422 STATE in Repair, 409 in Revenue). 21-7 was batch 9.
- Owner answers 2026-12-21: (1) open / overdue shown (UI only), (2) recent activity opened to every Repair view right (batch 15), (3)–(5) no change.
- P2 Modification (24): DONE in batch 16a (UI `../UI_PROMPT_34_BACKEND_BATCH_16.md`): 24-1 … 24-5 (`/modifications/summary` counts, `createdAt` sort,
  `workOrderStatus`, 400 / 409 NO_SERIES declared, `AttachmentDto.ownerType` enum = also 25-6). Upload form / query `ownerType` still plain strings.
- P2 Emergency (25): DONE in batch 16b (UI `../UI_PROMPT_34_BACKEND_BATCH_16.md`): 25-1 … 25-5 (closed-day filter + `/incidents/summary`, `POST /incidents/{id}/lead`,
  `alertQueued` / `alertRecipientCount`, 400 / 409 NO_SERIES declared, `currentResponders`). 25-6 in the modifications part.
- P2 Settings / dashboard (26–27): DONE in batch 17 (UI `../UI_PROMPT_35_BACKEND_BATCH_17.md`): 26-2 (`updatedAt` check on user update, Identity),
  26-3 (by design: `includeBranchCode` = `countPerBranch`, documented), 26-4 (provider catalogue typed, Notification), 26-5 (`allowEmpty` / `isTimeOfDay` /
  `isRoleList`), 27-2 (`estimateId` on APPROVAL_AGING, column type `id` left out of files), 27-3 (event types as `options`), 27-4 (date defaults as
  dates + `defaultHint`), 27-5 (`containerNo` on recent activity). 26-1 after go-live.
- G-M13-02 overtime flag: DONE in batch 18 (UI `../UI_PROMPT_36_BACKEND_BATCH_18.md`): `overtimeHours` / `isOvertime` on labour entries (column `work.wo_labour.ot_hours`, REPAIR_RUN 077).
- P2: all area gaps closed. Left: 26-1 API keys (after go-live), upload form / query `ownerType` as enum.

## P1 — blocks a flow or is a regression

| Id | Gap | Proposed fix |
|---|---|---|
| 20-3 | **D8 regression:** `GET /setup/depot-profiles` is tenant-wide only, so a depot-only user cannot read the billing mode that decides the billing tabs | Read open to any repair view right at the depot (like codes read); writes stay tenant-wide |
| G-M13-01 | `GET /work-orders/my-tasks` → `WoTaskDto` has no `workOrderId` / `woNo` / `containerNo`; clock-on / done from `/my-tasks` needs the work-order id | Add the three fields |
| 16-1 / 17-5 | `GET /technicians` needs `repair.work_order.view`: cleaning-only and PTI-only users get 403 (operator / technician pickers) | Also allow `repair.cleaning.*` / `repair.pti.*` view |
| 26-1 | API keys by the tenant admin (#39): no route in the contract issues a client secret (Identity `/api/api-tokens` not exported; Repair API acceptance of such a token unconfirmed) | Export + confirm, or decide |
| 27-1 / 21-7 | Audit search filters (`from`, `to`, `module`, `action`, `entityType`, `ref`, `q`, `branchId`) and export params not declared in the OpenAPI; results untyped | Declare them |

## P2 — names, filters and fields the pages need (UI works around today)

| Area | Gaps |
|---|---|
| Repair / WO (12–13) | `priority` filter on `/cases` (G-M02-50); estimate line `unpricedCode` / `unpricedReason` (51); PDF_EMAIL addresses before send (52); `createdBy` names on case events / estimate status (53); labour `technicianName` + overtime flag (G-M13-02); WO `caseNo`, `supervisorName` (03); QC `checkedBy` name, `failedTasks` as a list (04); `technicianId` / `q` filters on `/work-orders` (05); `rowVersion` on reverse labour (06) |
| Survey / equipment (14–15) | checklist category label (G-M03-47); `ownerPartyCode` filter on `/surveys` (48); photo-angle code list (49); visit row open case / cleaning / repair status + `hasOpenCase` filter (G-M05-15); 409 `code` on gate actions at non-STANDALONE depots (16); test certificates checked on `repair.survey.*` instead of unit / intake rights (G-M04-42); `/units/expiring` filter by unit (43); registry vs CSC test next-due rule (44) |
| Cleaning / PTI (16–17) | 422 `code` on certificate refusals; bays `isActive` filter; `/pti/jobs` date filter and `q`; `equipmentCategory` filter on `/intake/visits`; `technicianName` on PTI job; pre-cool charge shown on the PTI record |
| Parts / purchasing (18–19) | `MATERIAL_CATEGORY` code list + typed doc type / ADJ reasons (18-1, 18-2); supplier / vendor names and store code on offers, POs, receipts, reorder, bills (18-3, 19-1); out-of-stock count / stock value (18-4); list of past export batches (19-2); SAP_B1 export documented as zip (19-3); who may approve a PO (19-4); `approvedBy` names (19-5) |
| Billing (20) | FX rate + THB amounts on M&R invoice / credit note responses (20-1); credit-note PDF outside the release route + release id (20-2); `approvalNeeded` as boolean (20-4); invoice PDF content type + 404 documented (20-5); `invoiceId` on release lines (20-6) |
| Tariff (21–23) | Revenue tariff list filters `branchId`, lifecycle, party kind (21-1, 21-2); Revenue tariff enums in the OpenAPI (21-3); REPAIR schedule number series (21-4); maker / approver names (21-5); new `rowVersion` returned by rates / surcharges / discounts saves (21-6); 404 / 409 documented, library DELETE 204 + rowVersion (21-8); labour cost rates read for the simulator at depot level (21-9); vendor card copy / revise, delete DRAFT, EXPIRED never set, 201 on create, 422 vs 409 on wrong state (22-1…5); owner profile audit route, 201, kind / search filters (23-1…3) |
| Modification / emergency (24–25) | modification summary counts (24-1); `createdAt` sort (24-2); WO status on `ModificationDto` (24-3); 400 / 409 `NO_SERIES` documented (24-4, 25-4); attachment `ownerType` as enum (24-5); incident closed-date filter + summary (25-1); change lead responder (25-2); CRITICAL e-mail queued flag (25-3); current responders on `IncidentDto` (25-5) |
| Settings / dashboard (26–27) | `rowVersion` on user update (26-2); `includeBranchCode` on number series writes (26-3); provider catalogue response type (26-4); setting value kinds in the catalogue (26-5); estimate submitted-at + `estimateId` on APPROVAL_AGING (27-2); CASE_ACTIVITY_DAILY event types listed (27-3); report date defaults as dates (27-4); `containerNo` on recent activity (27-5) |

## Owner questions raised by the prompts (all answered 2026-12-21: show 1, widen 2, 3 fine)

1. **Overdue on billing (#9 dropped it):** batch 8 now returns `open` / `overdue` and `openAmount`. Show them now? (Prompt 20 hides them.)
2. **Recent activity "visible to all" (#19):** the route needs a reports / cases / surveys / estimates / work-orders view right; cleaning-only or
   parts-only users get 403. Widen the route, or hide the panel for them (prompt 27 hides it)?
3. **CRITICAL incident alert (#31):** it is an e-mail to the depot setting `INCIDENT_ALERT_EMAILS`, not an in-app notification. Fine for go-live?
