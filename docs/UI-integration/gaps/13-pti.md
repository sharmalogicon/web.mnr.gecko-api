# 13 (PTI) — Pre-trip inspection: API with no screen

Reefer pre-trip inspections (REPAIR_PTI): ordered for a reefer in the depot, scheduled to a REEFER_TECH technician, worked through the tenant's ACTIVE
PRE_TRIP checklist (readings against expected ranges), completed PASS (certificate, billed) or FAIL (follow-up repair estimate). No M&R page today:
every row below is `MISSING-SCREEN` (the API has it, no page uses it). Phase B, group C — 2026-11-28. Flow from `RepairPti` (doc 03 P9b).

**API state machine (`status`)**: `REQUESTED` → `/schedule` (technician + time) → `SCHEDULED` → `/start` → `IN_PROGRESS` ⇄ `/hold`·`/resume` `ON_HOLD`;
`PUT /results` while IN_PROGRESS → `/complete` `outcome` PASS (no PENDING / FAIL line; certificate `<ptiNo>-C`) or FAIL (`failureReason`) → `COMPLETED`.
`/cancel` (reason) before COMPLETED → `CANCELLED`. After FAIL: `/estimate` (DRAFT repair estimate on the PTI's case; a PTI case is opened when none).
`?open=true` = REQUESTED, SCHEDULED, IN_PROGRESS, ON_HOLD. One open PTI per visit. Fixed values (C# `AllowedValues`, not in the OpenAPI): `ptiLevel`
PTI_1 / PTI_2 / PTI_3 / FULL / SHORT; `requestSource` MANUAL / CUSTOMER / BOOKING / CASE; `priority` NORMAL / URGENT / EXPRESS; result `result` PENDING /
PASS / FAIL (fault code or remarks) / NA; result `category` SETUP, CONTROLLER, PULL_DOWN, DEFROST, T_CYCLE, INSPECTION, ATP, OTHER; `outcome` PASS / FAIL;
`powerSessionSource` GECKO_TOS / CONNECTOR / MANUAL. Permissions: `repair.pti.view`, `repair.pti.manage`; `/estimate` needs `repair.estimate.manage`.

## Proposed screens
1. **`/pti` — PTI board / list**: depot picker; board by status (Requested · Scheduled · In progress / On hold · Completed today) or table; filters
   status, outcome, technician, container; "New PTI".
2. **`/pti/new` — order a PTI**: reefer picker (visits IN_DEPOT, category REEFER) or a case; level, set point, pre-cool, requester, priority, schedule,
   billable, remarks.
3. **`/pti/[id]` — PTI detail and recording**: header (box, reefer make / model / controller / refrigerant, level, set point), status actions, the
   checklist results grid (record readings line by line, add own lines), complete dialog (outcome, labour, material, other cost, controller download,
   power session), certificate, billing, follow-up estimate, history. Should work on a tablet at the reefer rack.

| Id | Proposed page | What the page needs | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M13P-01 | `/pti` | List / board of PTIs | `GET /api/repair/pti/jobs` · `PtiJobDto[]` (filters `status`, `branchId`, `containerNo` exact, `technicianId`, `outcome`, `open`; newest first, at most 500) | MISSING-SCREEN | Board from `?open=true&branchId=`; completed column from `?status=COMPLETED` | Bare array capped at 500, not `PagedResult`; no date filter ("completed today"); `containerNo` exact | M |
| G-M13P-02 | `/pti` | Card / row fields | `ptiNo`, `containerNo`, `ptiLevel`, `priority`, `status`, `holdReason`, `scheduledAt`, `technicianId`, `outcome`, `setPointC`, `preCoolRequired`, `requestedByPartyCode`, `caseNo` | MISSING-SCREEN | Show these; technician name from `GET /api/repair/technicians/{technicianId}` (`displayName`) | Add `technicianName` to `PtiJobDto` (avoid a call per row) | S |
| G-M13P-03 | `/pti` | Depot picker, buttons by permission | `GET /api/repair/access` (`repair.pti.view` / `.manage`) | MISSING-SCREEN | Same pattern as the other areas | — | S |
| G-M13P-04 | `/pti/new` | Pick the reefer | `CreatePtiJobRequest.equipmentVisitId` (visit IN_DEPOT, REEFER: `GET /api/repair/intake/visits?status=IN_DEPOT&containerNo=`) or `repairCaseId` | MISSING-SCREEN | Visit picker filtered to `equipmentCategory` REEFER; or "from case" | `GET /intake/visits` has no `equipmentCategory` filter | S |
| G-M13P-05 | `/pti/new` | PTI details | `ptiLevel`, `setPointC`, `preCoolRequired`, `preCoolSetPointC`, `requestSource`, `requestedByPartyCode` (party search), `customerRef`, `priority`, `scheduledAt`, `isBillable`, `remarks`, `clientRef` | MISSING-SCREEN | Form with these fields; `clientRef` for safe retry | — | S |
| G-M13P-06 | `/pti/new` | Save | `POST /api/repair/pti/jobs` → `PtiJobDetailDto` (the ACTIVE PRE_TRIP checklist becomes the result lines); 400 field, 422 `STATE` (not in depot / open PTI exists), `NO_SERIES` | MISSING-SCREEN | Post, open `/pti/{job.ptiJobId}` | — | S |
| G-M13P-07 | `/pti/[id]` | Header | `GET /api/repair/pti/jobs/{ptiJobId}` · `PtiJobDetailDto { job, results, billing }`; `job.reeferMakeCode`, `reeferModel`, `controllerSoftware`, `refrigerant`, `templateCode`, `templateVersion`, `startedAt`, `endedAt` | MISSING-SCREEN | Header + facts card | 404 undocumented | S |
| G-M13P-08 | `/pti/[id]` | Schedule a technician | `POST …/schedule` · `SchedulePtiRequest { rowVersion, technicianId, scheduledAt }` (ACTIVE technician with REEFER_TECH; REQUESTED / SCHEDULED) | MISSING-SCREEN | Technician picker `GET /api/repair/technicians?branchId=&tradeCode=REEFER_TECH&status=ACTIVE` | — | S |
| G-M13P-09 | `/pti/[id]` | Start / hold / resume / cancel | `POST …/start` (SCHEDULED), `…/hold` (reason; IN_PROGRESS), `…/resume` (ON_HOLD), `…/cancel` (reason) · `PtiActionRequest { rowVersion, reason }` | MISSING-SCREEN | Buttons by status | — | S |
| G-M13P-10 | `/pti/[id]` | Checklist results grid | `results[]` · `PtiResultDto` (`itemNo`, `itemCode`, `category`, `label`, `readingValue`, `readingText`, `readingUom`, `expectedMin`, `expectedMax`, `result`, `faultCode`, `remarks`, `recordedAt`) | MISSING-SCREEN | Grid grouped by `category`; out-of-range readings flagged (a reading outside the range cannot PASS) | — | M |
| G-M13P-11 | `/pti/[id]` | Record readings / add own lines | `PUT …/results` · `SavePtiResultsRequest { rowVersion, results: PtiResultInput[] }` (by `itemNo`; or `itemCode` + `label` (+ `category`) for a new line); IN_PROGRESS only | MISSING-SCREEN | Save as the technician goes (row or batch); FAIL needs `faultCode` or `remarks` | Fault-code list for `faultCode` not exposed (free text today) — Ask the owner | M |
| G-M13P-12 | `/pti/[id]` | Complete | `POST …/complete` · `CompletePtiRequest` (`rowVersion`, `outcome`, `failureReason`, `labourHours`, `materialCost`, `otherCost`, `controllerDownloadRef`, `controllerSoftware`, `refrigerant`, `powerSessionSource`, `powerSessionRef`) | MISSING-SCREEN | Complete dialog; PASS disabled while a line is PENDING / FAIL | — | S |
| G-M13P-13 | `/pti/[id]` | Costs | `labourHours`, `labourCost`, `materialCost`, `otherCost`, `totalCost`, `currencyCode` | MISSING-SCREEN | Cost card | — | S |
| G-M13P-14 | `/pti/[id]` | Certificate | `certificateNo`, `certificateIssuedAt`; `GET …/certificate` (PDF, PASS only) | MISSING-SCREEN | "Certificate" button when PASSED | Response has no content type in the OpenAPI; 404 / 422 undocumented | S |
| G-M13P-15 | `/pti/[id]` | Billing | `isBillable`, `chargeCode`, `billableItemId`, `billing` (note); `POST …/bill` (COMPLETED, not billed) | MISSING-SCREEN | Billing card, "Bill now" | `PTI_CHARGE_CODE` default PTI does not exist for SCT / KORAKIT (P9b open) | S |
| G-M13P-16 | `/pti/[id]` | Follow-up repair after FAIL | `POST …/estimate` (`repair.estimate.manage`) → `followUpEstimateId`; `repairCaseId` / `caseNo` | MISSING-SCREEN | "Create repair estimate" when FAIL and no `followUpEstimateId`; link to estimate / case | — | S |
| G-M13P-17 | `/pti/[id]` | History | `GET /api/repair/pti/jobs/{ptiJobId}/audit` · `RepairAuditResponse` | MISSING-SCREEN | History tab | — | S |
| G-M13P-18 | `/pti/[id]` | Errors | problem+json 400, 403, 404, 409 (`rowVersion`), 422 `STATE` | MISSING-SCREEN | Show the problem title; reload on 409 | Only 400 documented on the writes | S |
| G-M13P-19 | elsewhere | Entry points | `openPtiJobs` on `GET /api/repair/dashboard/kpis`; `GET /api/repair/reports/PTI_DAILY`; unit's last PTI on `/units` (area 04); `GET /api/repair/pti/jobs?containerNo=` on the case / equipment pages | MISSING-SCREEN | Dashboard tile + PTI tab on equipment and case pages link here | — | S |

## API with no screen
All PTI routes: `GET/POST /api/repair/pti/jobs`, `GET /api/repair/pti/jobs/{ptiJobId}`, `/certificate`, `/schedule`, `/start`, `/hold`, `/resume`,
`/cancel`, `PUT /results`, `/complete`, `/estimate`, `/bill`, `/audit`. The checklist the PTI uses is maintained on
`/api/repair/standards/checklists` (survey type PRE_TRIP; settings area 12).

## Ask the owner
1. Build the three PTI screens (`/pti`, `/pti/new`, `/pti/[id]`) in this UI, and is the results grid a tablet flow at the reefer rack?
2. Should PTIs also be ordered from the equipment / case pages (a "Order PTI" button) rather than only from `/pti/new`?
3. Fault codes on a FAIL line: free text, or a code list (e.g. maker alarm codes)?
4. `PTI_CHARGE_CODE` (default `PTI`) is missing as a charge code for SCT / KORAKIT — set the setting or add the code before PTIs are billed.
5. Pre-cool is not billed separately and a PTI writes no ATP unit test (P9b open items) — acceptable for go-live?
