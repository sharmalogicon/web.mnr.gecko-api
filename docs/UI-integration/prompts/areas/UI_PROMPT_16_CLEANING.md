# UI prompt 16 — Cleaning: board, job, new job, bays (wire to the Repair API)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the three cleaning pages work against the real Repair API (and the mock
answers the same), plus a new "Cleaning bays" settings page.
Order: area batch "cleaning / PTI" — run this one first, then prompt 17 (PTI).
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (copies the latest `repair-api.json` / `platform-api.json` and runs
`npm run api:types`). Prompts 02–10 are the backend notes this prompt builds on; if one of them already built a row below, keep it and finish it.

Contract: `docs/UI-integration/openapi/repair-api.json` (readable: `repair-api.digest.md`, section "Repair — cleaning"). Gap rows:
`docs/UI-integration/gaps/06-cleaning.md` (G-M06-nn; written 2026-11-28, several are closed since: `q`, paging, prefix `containerNo`,
`stepsTotal` / `stepsDone`, `operatorName`, `materialName`, `GET /cleaning/types`, photos, 404 / 409 / 422 documented). Owner decisions:
`PHASE_C_DECISIONS.md` #28, #29 and batch 8 (prompt 09 rows 6–8).

Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json`, the lock file; follow `CLAUDE.md` (page shells, gecko classes, no
new inline styles); **the OpenAPI wins over this prompt** — say so in the result file; never invent a route, field or status; do not commit.

## 1. Scope

| Page | Today | After this prompt |
|---|---|---|
| `src/app/cleaning/page.tsx` (+ `Cleaning.module.css`) | Kanban from `cleaningRepo.list()` (seed), 4 hard-coded bay tiles, client search, list toggle that renders the kanban | Board + list from `GET /cleaning/jobs`, bay tiles from `GET /cleaning/bays`, `q` search, real list table, depot from `useDepot()` |
| `src/app/cleaning/[id]/page.tsx` (+ `CleaningDetail.module.css`) | Seed record by reference, hard-coded tank details, log, chemicals, operator; Edit / Print / Pause / "Complete & Certify" do nothing | Route `/cleaning/{cleaningJobId}` (guid). All facts from `GET /cleaning/jobs/{id}`; every action of §3.2; tabs Steps · Chemicals · Photos · History |
| `src/app/cleaning/new/page.tsx` | Static form, saves nothing | Box picker (visit or case), type from `GET /cleaning/types` with its standard steps, cargo, requester, schedule; `POST /cleaning/jobs` then optional `/assign` |
| **new** `src/app/settings/cleaning-bays/page.tsx` | — | Bay list + add / edit dialog (decision #29: bays under Settings). Add the entry to `src/app/settings/layout.tsx` and the route table of `src/lib/auth/nav.ts` |
| `src/lib/repos/cleaning.ts` | sync seed repo | Replace with async `src/lib/repos/http/cleaning.ts` (pattern of `http/cases.ts`); remove `cleaningRepo` from the LEGACY list in `repos/index.ts`. `/dashboard` still calls `cleaningRepo.list()`: switch that one call to `GET /cleaning/jobs?open=true&includeTotal=true&pageSize=1` (`totalCount`) or leave a `// LATER dashboard batch` and keep the seed import only there |

Dropped (say so on the page only where text referred to them):
- "Did you mean …" nearest reference (G-M06-18) — needs every job no. in the browser. 404 shows the not-found state.
- Estimated duration and price on the new-job form (G-M06-46/47, decision #28): no price on the form. The price is shown on the job before
  certify (§3.2 "Price preview", batch 8).
- A per-job ETA on cards (decision #28): cards show scheduled / started time and step progress. Bay-level "free at" is shown (batch 8 C3, §3.1).
- Job sheet print before certification (decision #29: later). The only print is the certificate PDF.

## 2. Shared data

- Types: `R<'CleaningJobDto'>`, `R<'CleaningJobDetailDto'>`, `R<'CleaningStepDto'>`, `R<'ChemicalUsageDto'>`, `R<'BayDto'>`, `R<'CleaningTypeDto'>`,
  `R<'CleaningPricePreviewDto'>`. No hand-written DTOs.
- Labels: cleaning type = `GET /api/repair/cleaning/types` → `cleaningTypeCode` + `description` (fallback: the code). Step codes (`SWEEP`,
  `PRE_RINSE`, `CAUSTIC`, `DETERGENT`, `RINSE`, `ACID`, `STEAM`, `FINAL_RINSE`, `DEODORISE`, `DRY`, `INSPECTION`, `OTHER`) get UI labels in one
  map (`OTHER` shows the step's `description`). Bay capabilities: Platform `GET /api/master/code-lists/CLEANING_BAY_CAPABILITY`.
- Badges (`StatusBadge recordType="cleaning"`): `QUEUED ASSIGNED STARTED PAUSED COMPLETED CERTIFIED CANCELLED`. COMPLETED shows a second line:
  "Awaiting inspection" when `inspectionResult` is null, "Ready to certify" when `PASS`. Bay `state`: `AVAILABLE OCCUPIED MAINTENANCE OFFLINE`.
  Priority: `PriorityBadge` NORMAL / URGENT / EXPRESS.
- Money in the job's `currencyCode` (never a fixed ฿ / $). Times in the depot zone (`useDepot().timeZone`).
- `slaDueAt` (may be null): show "SLA hh:mm dd/MM"; red when past and the job is not CERTIFIED / CANCELLED.
- Names: `operatorName ?? '–'` (job and step). Requester: `requestedByPartyCode`; name via Platform `GET /api/master/parties/{partyCode}`
  (react-query cached per code; on 404 show the code).
- Depot: lists send `branchId` from `useDepot()` when a depot is chosen. Do **not** send `X-Branch-Id` yourself unless prompt 10 built the header
  switcher that way; follow what prompt 10 did. Another depot's job by id = 404 (D8) → not-found state.
- Permissions (seam of prompt 10): read `can('repair.cleaning.view')`; every write button `can('repair.cleaning.manage')`; "Book chemical" with
  STOCK also needs `can('repair.stock.issue')` (else offer DIRECT only). Bays page: `can('repair.cleaning.manage')` to edit (the bay routes are
  per depot, not tenant-wide). The server still decides: show 403 as prompt 01 says.

## 3. Pages

### 3.1 `/cleaning` — board and list

Data
- Board: `GET /api/repair/cleaning/jobs?open=true&branchId=&q=&pageSize=200` (paged; `open=true` = QUEUED, ASSIGNED, STARTED, PAUSED, COMPLETED).
  If `hasMore`, show "Showing 200 of N — narrow the search" (no client paging on the board).
- "Certified today" column: second call `GET /cleaning/jobs?status=CERTIFIED&from=<today>&to=<today>&branchId=` — `from` / `to` are the depot's
  local day `yyyy-MM-dd` of `certificateIssuedAt` (prompt 03 row 9). Toggle "Certified from / to" range in list mode.
- Columns (decision #28 / G-M06-07): Queue (QUEUED) · Assigned (ASSIGNED) · In bay (STARTED, PAUSED — PAUSED shows `pauseReason`) · Inspection /
  certify (COMPLETED) · Certified today.
- Card: `jobNo`, `containerNo`, `equipmentCategory`, type label, `PriorityBadge`, `bayCode`, requester, `scheduledAt` (QUEUED / ASSIGNED) or
  `startedAt` (STARTED / PAUSED), progress bar `stepsDone / stepsTotal` (hide when `stepsTotal` = 0), `slaDueAt`, `recleanCount` > 0 → "Re-clean ×N",
  `requestSource = GATE_CONDITION` → small "Auto (gate CL)" tag (jobs opened by the gate, setting `AUTO_OPEN_CLEANING_ON_CL`). Click →
  `/cleaning/{cleaningJobId}`.
- List mode (the toggle): `DataTable` server paging on the same route without `open` (filters: status select, `q`, `containerNo` "starts with",
  certified from / to, bay select from the bays list → `bayId`). Columns: jobNo, caseNo, containerNo, type, priority, bayCode, scheduledAt, status,
  startedAt, completedAt, totalCost, createdAt. Click-to-sort on one column: `sort=jobNo|caseNo|containerNo|cleaningTypeCode|priority|bayCode|
  scheduledAt|status|startedAt|completedAt|totalCost|createdAt` (`-` = descending).
- Search box: sends `q` (job no., container prefix or requesting party code). Remove the client-side filter.
- Bay tiles: `GET /api/repair/cleaning/bays?branchId=` (array, sorted by `sortOrder`). Show only `isActive` bays. Hidden when "All depots" is
  chosen (bays are per depot: show "Pick a depot to see its bays"). Tile: `bayCode` / `bayName`, state badge (+ `stateReason` tooltip),
  `currentJobNo` (link via `currentCleaningJobId`; container from the loaded board rows when present), capability chips, hazmat / food-grade
  icons, queue `queuedJobs` jobs / `queueMinutes` min, "free at hh:mm" from `etaFreeAt`, and "N without standard time" when
  `queueJobsWithoutStandard` > 0.
- Buttons: "New cleaning job" (manage) → `/cleaning/new`; "Bays" link (manage) → `/settings/cleaning-bays`. Refresh refetches both calls.

States: loading skeleton, `ErrorState` with the `ApiError`, empty per column.

### 3.2 `/cleaning/[id]` — job detail and work

Data: `GET /api/repair/cleaning/jobs/{cleaningJobId}` → `{ job, steps, chemicals, billing }`. 404 → not-found state. `useShellTitle(job.jobNo)`.
Every write answers the same `CleaningJobDetailDto`: replace the cache with it (no extra GET). Keep `job.rowVersion` from the last answer.

Header: `containerNo`, type label, status badge, `PriorityBadge`, `bayCode`, `operatorName`, SLA. Link to the case when `repairCaseId`
(`caseNo` → the repair page of that case once it is wired; else plain text).

Cards
- **Box & cargo** (title "Tank details" only when `equipmentCategory = TANK`): `jobNo`, `containerNo`, `equipmentCategory`, depot name (branch
  of `branchId`), previous cargo `prevCargoName` / `prevCargoUnNo` + "Hazardous" when `prevCargoHazardous` + "Food grade" when
  `prevCargoFoodGrade`, next cargo `nextCargoName` / `nextCargoUnNo`, "Food-grade bay required" when `foodGradeRequired`.
- **Job**: `requestSource`, requester, `customerRef`, `scheduledAt`, `createdAt`, `startedAt`, `completedAt`, `remarks`, `cancelReason`.
- **Progress**: `stepsDone / stepsTotal`, started, scheduled. No ETA.
- **Costs**: `labourHours`, `labourCost`, `chemicalCost`, `otherCost`, `totalCost` in `currencyCode`.
- **Inspection & certificate**: `inspectionResult`, `inspectedAt`, `inspectionRemarks`, `recleanCount`, `certificateNo`, `certificateIssuedAt`.
- **Billing**: `isBillable`, `chargeCode`, `billableItemId` ("Billed" + link to billing when present), and the `billing` text exactly as sent
  (certify / bill also return it — it can name a missing rate or several charge codes; prompt 06 row 6).

Steps tab: `steps[]` ordered by `stepNo`: label, `description`, status, `plannedMinutes`, `durationMinutes`, `temperatureC`, `pressureBar`,
`waterL`, `operatorName`, `startedAt`, `doneAt`, `skipReason`, `remarks`.

Chemicals tab: `chemicals[]`: `materialName ?? materialCode`, `quantity` + `uomCode`, `batchNo`, `supplySource`, `stockDocumentNo`, `unitCost`,
`costAmount` (`currencyCode`), `reason`, `createdAt`. `entryKind = REVERSAL` rows are shown indented under the row named by
`reversesChemicalUsageId` with a minus amount. Footer total = `job.chemicalCost`.

Photos tab (decision #29): `GET /api/repair/attachments?ownerType=CLEANING_JOB&ownerId={cleaningJobId}`; upload `POST /api/repair/attachments`
(multipart: `file`, `ownerType=CLEANING_JOB`, `ownerId`, `kind=PHOTO`, `stage` BEFORE / DURING / AFTER, `caption`, `takenAt`, `clientRef`);
thumbnails from `contentUrl` through the API client (it needs the token). Hide `POST /attachments/{id}/hide` (reason) / unhide
`POST …/unhide?rowVersion=`. Delete `DELETE /attachments/{id}?rowVersion=` — the server refuses (422) once the record is no longer a draft:
show its title and offer Hide. Reuse the survey / incident photo component if one exists.

History tab: `GET /api/repair/cleaning/jobs/{cleaningJobId}/audit` → `RepairAuditResponse.entries` (same timeline component as the other areas).

Actions (all `POST /api/repair/cleaning/jobs/{cleaningJobId}/<action>` unless said; body has the job `rowVersion`):

| Button | Shown when `status` is | Route / body | Notes |
|---|---|---|---|
| Edit | QUEUED, ASSIGNED, STARTED, PAUSED, COMPLETED | `PUT /cleaning/jobs/{id}` `UpdateCleaningJobRequest` { rowVersion, priority, scheduledAt, customerRef, nextCargoUnNo, nextCargoName, foodGradeRequired, isBillable, otherCost, remarks } | Type, box and previous cargo are fixed. `isBillable` cannot be turned off once `billableItemId` is set (422) |
| Assign bay | QUEUED, ASSIGNED | `/assign` `AssignBayRequest` { rowVersion, bayId, operatorUserId?, scheduledAt? } | Bay picker = `GET /cleaning/bays?branchId={job.branchId}` active bays, AVAILABLE first; others shown disabled with state. Show queue + "free at". Operator picker: `GET /api/repair/technicians?branchId=&tradeCode=CLEANER&status=ACTIVE` → send the technician's `userId`. A bay that does not fit (capability, reefer, hazmat, food grade) answers **400 `errors.bayId`**: show it under the picker |
| Start | ASSIGNED | `/start` { rowVersion } | Bay becomes OCCUPIED. 422 when the bay runs another job |
| Pause | STARTED | `/pause` { rowVersion, reason } | Reason dialog |
| Resume | PAUSED | `/resume` { rowVersion } | |
| Complete | STARTED, PAUSED | `/complete` { rowVersion } | Disabled with hint while any step is PENDING / IN_PROGRESS (the server refuses with 422 too) |
| Inspect PASS / FAIL | COMPLETED and `inspectionResult` null | `/inspect` `InspectCleaningRequest` { rowVersion, result: PASS \| FAIL, remarks } | FAIL needs remarks (400 `errors.remarks`) and sends the job back to ASSIGNED (`recleanCount` + 1): say so in the dialog |
| Price preview | COMPLETED | `GET /cleaning/jobs/{id}/price-preview` | Panel before Certify (batch 8): `wouldBill`, `chargeCode`, `billToPartyCode`, `amount` `currencyCode`, and when the tariff is in another currency `tariffAmount tariffCurrencyCode @ tariffFxRate`; always show `note`. Nothing is written |
| Certify | COMPLETED and `inspectionResult = PASS` | `/certify` `CertifyCleaningRequest` { rowVersion, certificateNo? } | Certificate no. field optional (empty = `<jobNo>-C`); a number on another job = 400 `errors.certificateNo`. After success show the returned `billing` text |
| Make AV (condition) | CERTIFIED and `job.offerConditionAvailable` | `/condition-available` { rowVersion } | Decision #29: after certify, if the answer has `offerConditionAvailable = true`, open a confirm "Box {containerNo} is still CL. Make it AV?" (Yes / Not now). The button stays on the page while the flag is true. 422 `YARD_OWNS_CONDITION` (GECKO_TOS depot) → show the title; the flag is false there, so normally never offered |
| Bill now | CERTIFIED, `isBillable`, `billableItemId` null | `/bill` { rowVersion } | Show the returned `billing` |
| Certificate | CERTIFIED | `GET /cleaning/jobs/{id}/certificate` (`application/pdf`) | Open in a new tab via the client's download helper. 422 otherwise (has no `code`: show title) |
| Cancel | QUEUED, ASSIGNED, STARTED, PAUSED, COMPLETED | `/cancel` { rowVersion, reason } | Reason required. Frees the bay |
| Add step | QUEUED, ASSIGNED, STARTED, PAUSED | `POST /cleaning/jobs/{id}/steps` `AddCleaningStepRequest` { stepCode, description (required for OTHER), temperatureC, pressureBar, plannedMinutes } | No rowVersion on this route |
| Step: Start | job STARTED / PAUSED, step PENDING | `POST …/steps/{cleaningStepId}/start` `CleaningStepActionRequest` { rowVersion **of the step** } | |
| Step: Done | job STARTED / PAUSED, step PENDING / IN_PROGRESS | `…/done` { rowVersion (step), durationMinutes, temperatureC, pressureBar, waterL, remarks } | Readings form |
| Step: Skip | job QUEUED / ASSIGNED / STARTED / PAUSED, step PENDING / IN_PROGRESS | `…/skip` { rowVersion (step), reason, remarks } | Reason required |
| Book chemical | ASSIGNED, STARTED, PAUSED, COMPLETED | `POST …/chemicals` `AddChemicalRequest` { materialId, quantity, supplySource STOCK \| DIRECT, uomCode?, storeId?, binId?, cleaningStepId?, batchNo?, unitCost + reason (DIRECT), clientRef } | Material picker `GET /api/repair/parts/materials` (paged, `q`), UoM from `GET /api/repair/parts/uoms`, store `GET /api/repair/parts/stores?branchId=` (empty = depot default store). New `clientRef` (uuid) per dialog open. STOCK short → 422 `SHORT` (show title). No rowVersion |
| Reverse | a USAGE row not yet reversed | `POST …/chemicals/{chemicalUsageId}/reverse` `ReverseChemicalRequest` { reason } | Hidden on REVERSAL rows (server: 422) |

Errors on every action (prompt 01 step 3): 400 field errors beside the field (`reason`, `bayId`, `remarks`, `certificateNo`, `unitCost`,
`storeId`, `materialId`, `cleaningStepId`); 409 `concurrency_conflict` → Reload keeping the dialog input; other 409 codes (`NO_PROFILE`, a
duplicate client ref) → show title; 422 `STATE` / `SHORT` / `YARD_OWNS_CONDITION` → title; 404 → not-found.

### 3.3 `/cleaning/new` — order a cleaning

Fields → `CreateCleaningJobRequest`:
- **Box**: picker over `GET /api/repair/intake/visits?status=IN_DEPOT&containerNo=<prefix>&branchId=` (paged, label "Container"; any category) →
  `equipmentVisitId`. Or "From a repair case": `GET /api/repair/cases?status=OPEN_ALL&containerNo=<prefix>&branchId=` → `repairCaseId` (then
  `requestSource = CASE`). Pre-fill from `?visitId=` / `?caseId=` query so the case and in-depot pages can link here.
- **Box info** (read-only, from the visit): `isoCode`, `equipmentCategory`, `ownerPartyCode`, `conditionCode`, `inAt`; last cleaning =
  `GET /cleaning/jobs?containerNo=<exact no>&status=CERTIFIED&pageSize=1` → `jobNo`, `certificateIssuedAt`.
- **Type**: radios from `GET /cleaning/types`; each shows `description`, needed bay capability (`bayCapability`) and the standard steps
  (`standardSteps`, decision #28). Hide `TANK_CLEAN` unless the box is TANK (server: 400 `errors.cleaningTypeCode`).
- **Custom steps** (collapsed "Advanced"): start from the type's `standardSteps`; reorder / remove / add → `steps[]`
  (`AddCleaningStepRequest`). Untouched = send nothing (the server uses the standard steps).
- **Previous cargo**: `prevCargoName`, `prevCargoUnNo` (4 digits), `prevCargoHazardous`, `prevCargoFoodGrade`. Pre-fill from the unit when it has
  one: `GET /api/repair/units?containerNo=<exact>` → `previousCargo` (`unNo`, `name`, `hazardous`, `foodGrade`). If the user leaves all of it
  empty the server copies the unit's record itself (batch 8 C6) — say "From the unit's record" under the block. Hazardous needs a UN no.
  (400 `errors.prevCargoUnNo`).
- **Next cargo**: `nextCargoName`, `nextCargoUnNo`, `foodGradeRequired` (checkbox; default from `previousCargo.foodGrade`).
- **Requester**: `requestSource` MANUAL / CUSTOMER (CASE set by the case picker), `requestedByPartyCode` (Platform `GET /api/master/parties?search=`),
  `customerRef`, `isBillable` (default on).
- **Priority** NORMAL / URGENT / EXPRESS; **Scheduled at** (depot time); **Remarks** ("Special instructions").
- **Bay now?** optional bay picker (as Assign bay, §3.2).
- Not on the form: price, duration (decision #28). Text: "Billed at certification at the depot's cleaning rate."

Save: `POST /api/repair/cleaning/jobs` with a `clientRef` (uuid made when the form opens; a retry with the same key returns the same job).
On 200: if a bay was chosen call `POST /cleaning/jobs/{job.cleaningJobId}/assign` with `job.rowVersion`; if that fails, still open the job and
show the assign error there. Navigate to `/cleaning/{cleaningJobId}`.
Errors: 400 beside the field (`cleaningTypeCode`, `equipmentVisitId`, `repairCaseId`, `requestedByPartyCode`, `prevCargoUnNo`); 422 `STATE`
("not in the depot", "already has an open WATER_WASH job", case closed) → above the form; 409 `NO_SERIES` / `NO_PROFILE` → above the form
("The depot has no cleaning number series / profile: ask the administrator").

### 3.4 `/settings/cleaning-bays` — bays (new)

- Depot select (required: bays are per depot; default `useDepot().branchId`). `GET /api/repair/cleaning/bays?branchId=` → table: `sortOrder`,
  `bayCode`, `bayName`, capabilities, hazmat, food grade, `state` (+ `stateReason`), `isActive`, `currentJobNo`, queue, `remarks`.
- Add: `POST /api/repair/cleaning/bays` `SaveBayRequest` { branchId, bayCode, bayName, capabilityCodes[], hazmatApproved, foodGrade,
  state AVAILABLE \| MAINTENANCE \| OFFLINE, stateReason, sortOrder, isActive, remarks }. Edit: `PUT /cleaning/bays/{bayId}` same body + `rowVersion`.
- Rules shown in the form (the server checks them): code = letters, digits, `-`, `_`; MAINTENANCE / OFFLINE need `stateReason`; an inactive bay
  is not AVAILABLE; a bay stays at its depot; OCCUPIED cannot be chosen (set only by a running job) and an OCCUPIED bay cannot be edited
  (409, no code: show title). Duplicate code → 409 `duplicate`. Capabilities = multi-select from `CLEANING_BAY_CAPABILITY`.
- Permission: page `can('repair.cleaning.view')`, Add / Edit `can('repair.cleaning.manage')`. NAV / route table: `/settings/cleaning-bays` →
  `repair.cleaning.view`; settings sidebar entry "Cleaning bays" in the configuration group.

## 4. Mock

Add to `src/lib/api/mock/` (fixtures + handlers; same shapes and codes as the API, checked by the contract test):
- Fixtures: per active mock depot 4 bays (one MAINTENANCE with reason, one OCCUPIED by a STARTED job, one hazmat + TANK, one food-grade);
  30 jobs over all statuses incl. PAUSED, COMPLETED with and without `inspectionResult`, CERTIFIED today and earlier, CANCELLED, one
  `recleanCount` 1, one `GATE_CONDITION`, one TANK with hazardous previous cargo; steps per type from the standard-step table below; chemicals
  incl. one reversal pair; `CLEANING_TYPE` and `CLEANING_BAY_CAPABILITY` code lists; 4 materials, 1 store, uoms.
- Standard steps (same as `RepairCleaning.StandardSteps`): SWEEP → SWEEP, INSPECTION · WATER_WASH → SWEEP, PRE_RINSE, RINSE, DRY, INSPECTION ·
  DETERGENT_WASH → SWEEP, PRE_RINSE, DETERGENT, RINSE, DRY, INSPECTION · STEAM → SWEEP, STEAM, DRY, INSPECTION · CHEMICAL → SWEEP, PRE_RINSE,
  CAUSTIC, RINSE, ACID, FINAL_RINSE, DRY, INSPECTION · DEODORISE → SWEEP, DEODORISE, DRY, INSPECTION · TANK_CLEAN → PRE_RINSE, CAUSTIC, RINSE,
  ACID, FINAL_RINSE, STEAM, DRY, INSPECTION · others → INSPECTION. Capability: WATER_WASH / DETERGENT_WASH → WATER, STEAM → STEAM,
  CHEMICAL / DEODORISE / FUMIGATION → CHEMICAL, TANK_CLEAN → TANK, others null.
- Routes: every route of §3 (`/cleaning/types`, `/cleaning/bays` GET/POST/PUT, `/cleaning/jobs` GET (paged, `q`, `status`, `branchId`,
  `containerNo` prefix, `bayId`, `repairCaseId`, `open`, `from`/`to`, `sort`), POST, GET/PUT `{id}`, `price-preview`, `certificate` (a small
  PDF blob, `application/pdf`), `assign`, `start`, `pause`, `resume`, `complete`, `cancel`, `inspect`, `certify`, `bill`, `condition-available`,
  `steps`, `steps/{id}/{start|done|skip}`, `chemicals`, `chemicals/{id}/reverse`, `audit`; attachments for `CLEANING_JOB`).
- The state machine exactly as §3.2 (wrong state → 422 `STATE` with a title like the API's); step `rowVersion` checked separately from the
  job's; bay fit → 400 `errors.bayId`; FAIL without remarks → 400; STOCK chemical over the fixture stock → 422 `SHORT`; same `clientRef` →
  the same job; one depot marked GECKO_TOS → `offerConditionAvailable` false and 422 `YARD_OWNS_CONDITION`; a second depot not GECKO_TOS
  where certify of a CL box sets `offerConditionAvailable` true.
- Bay queue fields: `queuedJobs` / `queueMinutes` from the fixture's ASSIGNED / STARTED / PAUSED jobs, `etaFreeAt` = now + minutes.
- Remove `src/data/seed/cleaning` use from the pages (keep the file only if the dashboard still imports it).

## 5. Tests

- Contract (existing `conforms()` check): every new mock answer conforms to its schema (`PagedResultOfCleaningJobDto`, `CleaningJobDetailDto`,
  `BayDto[]`, `CleaningTypeDto[]`, `CleaningPricePreviewDto`, problem bodies).
- Unit: action visibility per status (one table test from §3.2 for all 7 statuses + `inspectionResult` + `offerConditionAvailable`);
  progress `stepsDone / stepsTotal`; SLA red only when past and open; board column mapping (PAUSED → In bay, COMPLETED → Inspection / certify).
- Mock state machine: QUEUED → assign → start → steps done → complete → inspect FAIL (back to ASSIGNED, recleanCount 1) → start → complete →
  inspect PASS → certify → condition-available; stale job rowVersion → 409 `concurrency_conflict`; stale step rowVersion → 409.
- New page `/settings/cleaning-bays` has a row in the route table (the foundation test fails otherwise).

## 6. Acceptance

Mock mode (`NEXT_PUBLIC_REPAIR_API_MOCK=1`, user `owner`):
1. `/cleaning`, pick a depot: bay tiles show state, queue and "free at"; columns hold the fixture jobs; search a job no. prefix → one card.
2. Toggle list: table pages (20 / 50), sort by `scheduledAt`, filter CERTIFIED + today.
3. "New cleaning job": pick a box in the depot, choose DETERGENT_WASH (standard steps shown), set a bay, save → lands on the job, status ASSIGNED.
4. Start; Start / Done each step with readings; Complete is enabled only after the last step; Complete.
5. Inspect FAIL with remarks → ASSIGNED, "Re-clean ×1". Start, finish steps, Complete, Inspect PASS.
6. Price preview shows the amount and note; Certify → billing text; "Make AV" confirm appears (non-TOS depot); confirm → flag gone.
7. Certificate opens a PDF. Book a STOCK chemical over stock → `SHORT` message; book DIRECT with price + reason; Reverse it.
8. Photos: add a BEFORE photo, hide it, unhide it. History lists the actions.
9. Open the same job in two tabs, pause in one, pause in the other → "changed by someone else" with Reload.
10. `/settings/cleaning-bays`: add a bay with a duplicate code → duplicate message; set MAINTENANCE without reason → field error.
11. As `depotmgr` (one depot): only that depot's jobs; another depot's job URL → not found.

Real API (local Platform 5100 + Repair 5500, tenant **SCT-TEST**, a login `@sct-test.example` from prompt 01 / RESULT_01 — ask the owner for the
password; never a real customer's login): steps 1–8 on one SCT-TEST depot. If the APIs are not running, write "real API not checked".
Write `docs/UI-integration/prompts/RESULT_16_CLEANING.md`: what changed per page, commands with output (`tsc`, `npm test`, `lint` new
findings only, `build` mock 1 and 0), what was not done, new backend gaps.

## 7. Out of scope / later

- Job sheet print before certification (decision #29: later).
- Price on the new-job form (decision #28: later; batch 8 gave the per-job preview only).
- Cleaning reports `GET /reports/CLEANING_DAILY` (report viewer batch) and `openCleaningJobs` on the dashboard (dashboard batch).
- Previous-cargo edit on the unit (`PUT /units/{id}/previous-cargo`): equipment area.

## 8. Backend gaps found

1. **No cleaning operator list for cleaning-only users.** The operator picker uses `GET /api/repair/technicians` (trade CLEANER), which needs
   `repair.work_order.view`. A user with only `repair.cleaning.*` gets 403 → the page hides the operator field and shows "Operator: ask a
   supervisor". Proposal: open the technicians list also for `repair.cleaning.manage` / `repair.pti.manage`, or a `GET /cleaning/operators`.
2. **Certificate 422 has no `code`** (`GET /cleaning/jobs/{id}/certificate` when not CERTIFIED). Other refusals carry `STATE`. Page shows the title.
3. **`GET /cleaning/bays` has no `isActive` filter**; the page filters client side (small list, fine for now).
