# UI prompt 17 — PTI (reefer pre-trip inspection): three new screens + "Order PTI" buttons

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: build the PTI screens the M&R UI does not have yet (`/pti`, `/pti/new`,
`/pti/[id]` with a tablet results grid) against the Repair API, the mock answering the same, and "Order PTI" on the equipment and repair pages.
Order: area batch "cleaning / PTI" — run after prompt 16 (cleaning).
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules). Prompts 02–10 are the backend notes this builds on (prompt 05 row 17
"Order PTI", prompt 06 row 6 billing warning, prompt 09 row 9 ATP + pre-cool, prompt 10 access per depot). If one of them already built a row
below, keep it and finish it.

Contract: `docs/UI-integration/openapi/repair-api.json` (readable: `repair-api.digest.md`, section "Repair — PTI"). Gap rows:
`docs/UI-integration/gaps/13-pti.md` (G-M13P-nn, 2026-11-28; closed since: paging, prefix `containerNo`, 404 / 409 / 422 documented, order from
case / unit, ATP level). Owner decisions: `PHASE_C_DECISIONS.md` #25 (PTI certificate is the PTI job's PDF) and #40 (build all three screens,
tablet results grid, "Order PTI" buttons, **free-text fault codes**, PTI charge = the tenant's standard charge code of kind PTI for now;
pre-cool / ATP gaps accepted — since closed by batch 8: ATP 36 months, pre-cool billed as a second item).

Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json`, the lock file; follow `CLAUDE.md`; **the OpenAPI wins over this
prompt** — say so in the result file; never invent a route, field or status; do not commit.

## 1. Scope

| Page | Change |
|---|---|
| **new** `src/app/pti/page.tsx` | Board + list of PTI jobs (pattern and CSS module of `src/app/cleaning/page.tsx` after prompt 16) |
| **new** `src/app/pti/new/page.tsx` | Order a PTI (reefer picker or case) |
| **new** `src/app/pti/[id]/page.tsx` | PTI detail: header, status actions, **results grid (tablet)**, complete dialog, certificate, billing, follow-up estimate, history |
| `src/lib/auth/nav.ts` | New NAV group "PTI" (icon `thermometer` or the nearest existing icon): "PTI Register" `/pti` → `repair.pti.view`; "New PTI" `/pti/new` → `repair.pti.manage`. Route table rows for the three routes (`/pti/[id]` inherits the register's) |
| `src/app/equipment/[id]/page.tsx` | "Order PTI" button (REEFER units only) → dialog → `POST /units/{unitProfileId}/pti`; a "PTI" line in the facts (`lastPtiAt`, `lastPtiResult`, `atpValidUntil`) and a link "PTIs of this box" → `/pti?containerNo=` |
| `src/app/repair/[id]/page.tsx` (the case page) | "Order PTI" button → same dialog → `POST /cases/{caseId}/pti`; small "PTI" panel: `GET /pti/jobs?containerNo=<case box>&pageSize=5` |
| **new** `src/lib/repos/http/pti.ts` | Async repo (pattern of `http/cases.ts`) |

The equipment and repair pages are wired to the API by their own area prompts. If a page still uses its seed repo (no `unitProfileId` /
`caseId` guid at hand), add the button behind a `// LATER` and say so in the result file; do not invent ids.

Nothing is dropped: the UI has no PTI screen today. The survey PTI certificate (decision #25) is this page's certificate.

## 2. Shared data

- Types: `R<'PtiJobDto'>`, `R<'PtiJobDetailDto'>`, `R<'PtiResultDto'>`, `R<'PtiResultInput'>`, `R<'CreatePtiJobRequest'>`, `R<'OrderPtiRequest'>`,
  `R<'CompletePtiRequest'>`, `R<'TechnicianDto'>`.
- Enums (from the contract): `status` REQUESTED · SCHEDULED · IN_PROGRESS · ON_HOLD · COMPLETED · CANCELLED. `ptiLevel` PTI_1 · PTI_2 · PTI_3 ·
  FULL · SHORT · ATP. `priority` NORMAL · URGENT · EXPRESS. `requestSource` MANUAL · CUSTOMER · BOOKING · CASE (create sends MANUAL / CUSTOMER;
  CASE comes from a case; BOOKING is shown, never sent by this UI). Result `result` PENDING · PASS · FAIL · NA. `category` SETUP · CONTROLLER ·
  PULL_DOWN · DEFROST · T_CYCLE · INSPECTION · ATP · OTHER. `powerSessionSource` GECKO_TOS · CONNECTOR · MANUAL. `outcome` on the job is a plain
  string (PASS / FAIL / null); on complete it is the enum PASS · FAIL.
- `StatusBadge recordType="pti"` with the six statuses; COMPLETED shows the outcome ("Passed" green / "Failed" red).
- Technician names: `PtiJobDto` has only `technicianId`. Load once per depot `GET /api/repair/technicians?branchId=&tradeCode=REEFER_TECH`
  (array; all statuses, so old names resolve) and map `technicianId → displayName`; unknown → "–". Never one call per row.
- Requester name: Platform `GET /api/master/parties/{partyCode}` (cached), else the code.
- Money in `currencyCode`; times in the depot zone; set points in °C with one decimal.
- Depot: lists send `branchId` from `useDepot()`; another depot's PTI by id = 404 → not-found state (D8).
- Permissions (prompt 10 seam): pages `can('repair.pti.view')`; every write `can('repair.pti.manage')`; "Create repair estimate"
  `can('repair.estimate.manage')`. The API still decides.

## 3. Pages

### 3.1 `/pti` — board and list

- Board: `GET /api/repair/pti/jobs?open=true&branchId=&containerNo=&technicianId=&pageSize=200` (paged; `open=true` = REQUESTED, SCHEDULED,
  IN_PROGRESS, ON_HOLD). Columns: Requested · Scheduled · In progress (IN_PROGRESS + ON_HOLD, ON_HOLD shows `holdReason`) · Completed today.
- "Completed today": `GET /pti/jobs?status=COMPLETED&branchId=&sort=-endedAt&pageSize=50`, then keep rows whose `endedAt` is today in the depot
  zone (the list has no date filter — backend gap 1).
- Card: `ptiNo`, `containerNo`, `ptiLevel`, `PriorityBadge`, `setPointC`, "Pre-cool" chip when `preCoolRequired` (+ `preCoolSetPointC`),
  technician name, `scheduledAt`, `caseNo`, requester, outcome badge on completed. Click → `/pti/{ptiJobId}`.
- List mode: `DataTable` server paging, filters status, outcome (PASS / FAIL), technician (from the technician list), container "starts with"
  (`containerNo`; read `?containerNo=` from the URL so the equipment page can link here). Columns: ptiNo, caseNo, containerNo, ptiLevel, priority,
  scheduledAt, technician, status, outcome, startedAt, endedAt, totalCost, createdAt. Sort one column:
  `sort=ptiNo|caseNo|containerNo|ptiLevel|priority|scheduledAt|status|outcome|startedAt|endedAt|totalCost|createdAt`.
- No free-text `q` on this list (backend gap 2): the search box is the container prefix.
- Buttons: "New PTI" (manage). Refresh.

### 3.2 `/pti/new` — order a PTI

- **Reefer**: picker over `GET /api/repair/intake/visits?status=IN_DEPOT&containerNo=<prefix>&branchId=` keeping only `equipmentCategory =
  REEFER` client side (the visits list has no category filter — backend gap 3; ask for `pageSize=50` and say "showing reefers of the first 50
  matches" when more). → `equipmentVisitId`. Or "From a repair case": `GET /api/repair/cases?status=OPEN_ALL&containerNo=<prefix>&branchId=` →
  `repairCaseId` (`requestSource = CASE`). Pre-fill from `?visitId=` / `?caseId=`.
- Box info from the visit (`isoCode`, `ownerPartyCode`, `inAt`, `conditionCode`) and, when found, the unit (`GET /api/repair/units?containerNo=<exact>`:
  `reeferRefrigerant`, `reeferSetpointMinC` / `reeferSetpointMaxC`, `lastPtiAt`, `lastPtiResult`, `atpValidUntil`; make / model are not on the
  unit — they appear on the PTI job once ordered).
- Fields → `CreatePtiJobRequest`: `ptiLevel` (radios incl. **ATP**: hint "writes an ATP test on the unit, valid 36 months by default"),
  `setPointC`, `preCoolRequired` + `preCoolSetPointC` (only when pre-cool is ticked; else 400 `errors.preCoolSetPointC`; hint "a pre-cool is
  billed as its own charge"), `requestSource` MANUAL / CUSTOMER, `requestedByPartyCode` (Platform `GET /api/master/parties?search=`),
  `customerRef`, `priority`, `scheduledAt`, `isBillable` (default on), `remarks`, `clientRef` (uuid made when the form opens).
- Save `POST /api/repair/pti/jobs` → `PtiJobDetailDto` → `/pti/{job.ptiJobId}`. The active PRE_TRIP checklist becomes the result lines; if
  `results` is empty show on the detail: "No active PRE_TRIP checklist: add lines by hand or ask the administrator (Standards → checklists)".
- Errors: 400 beside `equipmentVisitId` ("not a reefer unit"), `repairCaseId`, `requestedByPartyCode`, `preCoolSetPointC`; 422 `STATE` ("not in the
  depot", "already has an open PTI", case closed) above the form with a link to the open PTI when the user can find it
  (`GET /pti/jobs?open=true&containerNo=`); 409 `NO_SERIES` / `NO_PROFILE` above the form.

### 3.3 "Order PTI" dialog (equipment and case pages)

One component `OrderPtiDialog` used by both. Body `OrderPtiRequest` { ptiLevel, setPointC, preCoolRequired, preCoolSetPointC,
requestedByPartyCode, customerRef, priority, scheduledAt, isBillable, remarks, clientRef } (no visit, no source: the route sets them).
- Unit: `POST /api/repair/units/{unitProfileId}/pti` — show the button only when `equipmentCategory = REEFER`. 422 `STATE` "not in the depot" /
  "already has an open PTI" → show title. Pre-fill `setPointC` from the unit's set point range when min = max.
- Case: `POST /api/repair/cases/{caseId}/pti` — 422 when the case is closed or the box is not a reefer / not in the depot.
- Success → toast with `ptiNo` and a link to `/pti/{ptiJobId}`.

### 3.4 `/pti/[id]` — detail and recording

Data: `GET /api/repair/pti/jobs/{ptiJobId}` → `{ job, results, billing }`. 404 → not-found. `useShellTitle(job.ptiNo)`. Every write answers
`PtiJobDetailDto`: replace the cache; keep `job.rowVersion` from the last answer (results have no own rowVersion — every save uses the job's).

Header: `containerNo`, `ptiLevel`, status badge, outcome, `PriorityBadge`, technician, `scheduledAt`, `caseNo` (link to the case page when wired).
Facts card: `reeferMakeCode`, `reeferModel`, `controllerSoftware`, `refrigerant`, `setPointC`, pre-cool (`preCoolRequired`, `preCoolSetPointC`),
`templateCode` v`templateVersion`, `requestSource`, requester, `customerRef`, `startedAt`, `endedAt`, `holdReason`, `failureReason`, `cancelReason`,
`remarks`. Costs card: `labourHours`, `labourCost`, `materialCost`, `otherCost`, `totalCost` (`currencyCode`). Certificate card: `certificateNo`,
`certificateIssuedAt`. Power / controller: `controllerDownloadRef`, `powerSessionSource`, `powerSessionRef`.
Billing card: `isBillable`, `chargeCode`, `billableItemId` ("Billed"), and the `billing` text exactly as sent (it can say no rate / no or several
PTI charge codes — prompt 06 row 6). Note under it when `preCoolRequired`: "Pre-cool is billed as a separate charge on the case."
Follow-up: `followUpEstimateId` → link to the estimate page when it exists (else show "Estimate raised").

Actions (`POST /api/repair/pti/jobs/{ptiJobId}/<action>`, body `PtiActionRequest` { rowVersion, reason } unless said):

| Button | Shown when `status` is | Route / body | Notes |
|---|---|---|---|
| Schedule / Reschedule | REQUESTED, SCHEDULED | `/schedule` `SchedulePtiRequest` { rowVersion, technicianId, scheduledAt? } | Technician picker: `GET /technicians?branchId={job.branchId}&tradeCode=REEFER_TECH&status=ACTIVE`. Inactive / no REEFER_TECH → 400 `errors.technicianId` |
| Start | SCHEDULED | `/start` | REQUESTED shows "Schedule a technician first" |
| Hold | IN_PROGRESS | `/hold` { reason } | Reason required (parts, power, owner …) → 400 `errors.reason` |
| Resume | ON_HOLD | `/resume` | |
| Complete | IN_PROGRESS | `/complete` `CompletePtiRequest` (dialog below) | |
| Certificate | COMPLETED and `outcome = PASS` | `GET /pti/jobs/{id}/certificate` (`application/pdf`) | Open in a new tab via the download helper. 422 otherwise |
| Create repair estimate | COMPLETED, `outcome = FAIL`, `followUpEstimateId` null | `/estimate` | `can('repair.estimate.manage')`. Confirm text: "A DRAFT repair estimate is made on the PTI's case (a PTI case is opened when it has none)". Then show the case / estimate links |
| Bill now | COMPLETED, `isBillable`, `billableItemId` null | `/bill` | Show the returned `billing` |
| Cancel | REQUESTED, SCHEDULED, IN_PROGRESS, ON_HOLD | `/cancel` { reason } | Reason required |

Complete dialog → `CompletePtiRequest` { rowVersion, outcome PASS \| FAIL, failureReason, labourHours, materialCost, otherCost,
controllerDownloadRef, controllerSoftware, refrigerant, powerSessionSource, powerSessionRef }:
- PASS is disabled (with the reason) when there is no line, any line is PENDING, or any line is FAIL — the server refuses the same with 422
  `STATE` ("Line 4 (…) has no result.", "… failed: the PTI cannot pass.", "There is no checklist line").
- FAIL needs `failureReason` (400). `labourHours`, `materialCost`, `otherCost` are required numbers (default 0; labour cost is computed by the
  server from the REEFER_TECH rate). `refrigerant` like R134A (400 `errors.refrigerant`). Power session: source and reference together or neither
  (400 `errors.powerSessionRef`). Pre-fill controller software and refrigerant from the job.
- After success show `billing`; for `ptiLevel = ATP` and PASS add "ATP test recorded on the unit".

#### Results grid (tablet, decision #40)

- Source: `results[]`, grouped by `category` in the enum order, ordered by `itemNo`. Each row: `itemNo`, `label`, `itemCode` (small), expected
  range `expectedMin`–`expectedMax` `readingUom`, reading input (`readingValue` number, or `readingText` when the line has no range), result
  buttons **PASS / FAIL / N/A** (large tap targets, ≥ 44 px, no hover-only affordances), fault code (free text, upper-cased by the server),
  remarks, `recordedAt`.
- Editable only while IN_PROGRESS; otherwise read-only with the values.
- Out of range: when the typed reading is outside the range, mark the row red and disable PASS (the server answers 400 `errors["results[i]"]`
  "… is outside …: it cannot pass").
- FAIL opens the fault code + remarks inputs; one of them is required (400 otherwise).
- A reading needs a unit: send `readingUom` (the line's, else a UoM input) — 400 "A reading has its unit".
- Save per row: on result tap (and on blur of a reading) `PUT /api/repair/pti/jobs/{id}/results` `SavePtiResultsRequest` { rowVersion,
  results: [ { itemNo, result, readingValue, readingText, readingUom, faultCode, remarks } ] }. A reading typed before a result is chosen is sent
  with `result: "PENDING"`. Disable the row while its save runs; take the new `job.rowVersion` from the answer. Saves are queued one at a time
  (each needs the previous rowVersion). 409 `concurrency_conflict` (someone else saved): reload the PTI, keep the unsaved row values on screen,
  ask to tap again.
- "Add line": `itemCode` (letters, digits, `_`), `label`, `category` (default OTHER), optional `expectedMin` / `expectedMax` / `readingUom`, result
  → same PUT with no `itemNo`. A code already on the checklist → 400 "send its item no.".
- Progress strip at the top: PASS / FAIL / NA / PENDING counts; "Next pending" button scrolls to the first PENDING line.
- Layout: single column under 900 px; sticky category headers; works with the on-screen keyboard (numeric `inputMode` for readings).

History tab: `GET /api/repair/pti/jobs/{ptiJobId}/audit` → `RepairAuditResponse.entries`.

Errors everywhere as prompt 01: 400 beside fields (`results[i]` on the row), 409 `concurrency_conflict` → Reload keeping input, other 409 codes
(`NO_SERIES`, `NO_PROFILE`) → title, 422 `STATE` → title, 404 → not-found.

## 4. Mock

Add fixtures + handlers in `src/lib/api/mock/` (contract-checked):
- A PRE_TRIP checklist template (`templateCode` "PRE_TRIP", version 1) of ~12 lines over all categories, e.g. SETUP set point check, CONTROLLER
  self-test, PULL_DOWN to 0 °C within range (`expectedMin`/`expectedMax`, `readingUom` "C"), DEFROST cycle, T_CYCLE supply / return,
  INSPECTION condenser / evaporator / cables, ATP line.
- 3 REEFER_TECH technicians per depot (one INACTIVE), reefer visits IN_DEPOT (and one DRY visit for the "not a reefer" error), unit profiles
  with reefer data, 25 PTI jobs across all statuses incl. ON_HOLD, COMPLETED PASS today and earlier, COMPLETED FAIL with and without
  `followUpEstimateId`, CANCELLED, one ATP level, one pre-cool.
- Routes: `GET/POST /pti/jobs` (paged; `status`, `branchId`, `containerNo` prefix, `technicianId`, `outcome`, `open`, `sort`), `GET /pti/jobs/{id}`,
  `certificate` (PDF blob), `schedule`, `start`, `hold`, `resume`, `cancel`, `PUT results`, `complete`, `estimate`, `bill`, `audit`,
  `POST /cases/{id}/pti`, `POST /units/{id}/pti`, `GET /technicians` (if not mocked yet).
- Same rules as §3: state machine (wrong state → 422 `STATE`), one open PTI per visit, out-of-range PASS → 400, FAIL without fault/remarks →
  400, PASS with PENDING / FAIL lines → 422, stale rowVersion → 409 `concurrency_conflict`, same `clientRef` → same PTI. Complete PASS sets
  `certificateNo = <ptiNo>-C`; billing text "Billed." or the not-billed text; ATP + PASS adds an ATP unit test in the unit fixture.

## 5. Tests

- Contract: every new mock answer conforms (`PagedResultOfPtiJobDto`, `PtiJobDetailDto`, `TechnicianDto[]`, problems).
- Unit: action visibility per status + outcome + `followUpEstimateId` (table test); PASS-enabled rule of the complete dialog; out-of-range rule;
  board column mapping; "completed today" filter in the depot zone; save queue sends rowVersions in order.
- Mock flow: order → schedule → start → record all lines (one FAIL) → PASS refused (422) → complete FAIL → estimate → second call 422.
- Route table: `/pti`, `/pti/new`, `/pti/[id]` have rows.

## 6. Acceptance

Mock mode (`owner`):
1. NAV shows "PTI". `/pti`: columns filled; filter by technician; list mode sorts by `scheduledAt`.
2. `/pti/new`: search a DRY box → not offered; pick a reefer, level PTI_2, pre-cool with set point, save → detail REQUESTED with checklist lines.
3. Schedule a technician (the INACTIVE one → field error), Start.
4. On a 768 px wide window (tablet): record readings; type one outside the range → PASS disabled; mark it FAIL with fault code "AL56"; add an own
   line. Reload the page: values are kept.
5. Complete: PASS disabled with the reason; FAIL with reason and 1.5 labour hours → COMPLETED Failed, billing text shown.
6. Create repair estimate → links appear; the button disappears.
7. Another PTI: all PASS → certificate opens; for level ATP, the unit page shows the ATP test.
8. `/equipment/{reefer}` → Order PTI → toast link opens the new PTI. Ordering again → "already has an open PTI".
9. Two tabs on the same PTI: save a line in each → the second gets "changed by someone else", keeps its value.
10. As `depotmgr`: only its depot's PTIs; another depot's PTI URL → not found.

Real API (local Platform 5100 + Repair 5500, tenant **SCT-TEST**, a login `@sct-test.example` from prompt 01 / RESULT_01; never a real customer's
login): steps 1–7 on one depot. SCT-TEST needs an ACTIVE PRE_TRIP checklist and a REEFER_TECH technician; if missing, note it (do not create master
data from this UI task). If the APIs are not running, write "real API not checked".
Write `docs/UI-integration/prompts/RESULT_17_PTI.md`: per page what was built, commands with output (`tsc`, `npm test`, `lint` new findings,
`build` mock 1 and 0), what was not done, new backend gaps.

## 7. Out of scope / later

- PTI photos: attachments take no PTI owner type (owner types: SURVEY…, CLEANING_JOB, MODIFICATION, INCIDENT). Not asked by #40; later if wanted.
- Fault code list (maker alarm codes): free text by decision #40.
- Checklist maintenance (`/standards/checklists`, PRE_TRIP): settings / standards batch.
- Reports `PTI_DAILY` (report viewer) and `openPtiJobs` on the dashboard (dashboard batch).
- Pre-cool charge line: shown under the case's charges / billing (billing batch); the PTI DTO does not name it.
- Unit tests list with the ATP due date: equipment batch.

## 8. Backend gaps found

1. **`GET /pti/jobs` has no date filter** (`from` / `to` on `endedAt`, like cleaning's `certificateIssuedAt`). "Completed today" is filtered
   client side from the latest 50 COMPLETED. (Was G-M13P-01, still open.)
2. **`GET /pti/jobs` has no `q`** (PTI no., container, requester) — cleaning, cases, surveys, incidents, modifications have it. Search = container prefix.
3. **`GET /intake/visits` has no `equipmentCategory` filter** — the reefer picker filters client side. (G-M13P-04, still open.)
4. **`PtiJobDto` has no `technicianName`** (cleaning has `operatorName`, work orders `technicianName`). The page maps names from one technician
   list call. (G-M13P-02, still open.)
5. **Technician list needs `repair.work_order.view`.** A PTI-only role (`repair.pti.manage`) gets 403 on `GET /technicians`, so it cannot schedule
   or see names. Page fallback: hide the picker, show the id-less "–" and the 403 message. Proposal: also allow `repair.pti.view` / `.manage`.
6. **Pre-cool billing is invisible on the PTI** — batch 8 bills it as a second item, but `PtiJobDto` / `billing` do not name it (no
   `preCoolBillableItemId` or note). The page only says where to look.
7. **Certificate 422 has no `code`** (`GET /pti/jobs/{id}/certificate` when not PASSED; same as cleaning). Page shows the title.
