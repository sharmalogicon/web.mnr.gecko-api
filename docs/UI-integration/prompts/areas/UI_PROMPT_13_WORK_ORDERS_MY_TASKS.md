# UI prompt 13 — Work orders, My tasks, Technicians

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the workshop flow gets its own screens (#7): a work-order list and
detail (tasks, labour, parts, sublets, QC, complete, reopen), a tablet page for technicians (`/my-tasks`) and a technicians register.
Today 30+ API routes have no screen (`gaps/02-repair.md` "API with no screen").

Order: first area batch (repair + work orders), part 2 of 2. Run **after** prompt 12 (the case detail links here).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules). Prompts 02–10 are in the code (contract
`docs/UI-integration/openapi/repair-api.json` + `repair-api.digest.md`; permission switch ON from prompt 10).

Same rules as prompts 01–12: only `src/`, `scripts/`, `package.json`, the lock file; follow `CLAUDE.md`; **the OpenAPI wins over this
prompt**; never invent a route, field or status; do not commit.

Read first: `PHASE_C_DECISIONS.md` #7, #22, A7 (Part 2 owner answers 2026-12-02 win), prompts 02 (write-back retry), 04 row 1
(`technicianName`), 05 rows 4 (overtime) and 9 (margin), 07 row 3 / 08 row 2 (after-hours at work start), 10 (depot access).

## 1. Scope

No work-order page exists today. Add (build in the app's existing layout, `PageHeader`, `DataTable`, `StatusBadge`, `Tabs`, `Dialog`):

| New route | What |
|---|---|
| `/work-orders` | Paged list of work orders |
| `/work-orders/[id]` | Work-order detail; `[id]` = `workOrderId` |
| `/my-tasks` | The signed-in technician's open tasks, tablet layout (big buttons, one column under 900 px) |
| `/work-orders/technicians` | Technicians register + create / edit dialog |

| Existing file | What changes |
|---|---|
| `src/lib/auth/nav.ts` | New "Workshop" group: Work Orders `/work-orders` (`repair.work_order.view`), My Tasks `/my-tasks` (`repair.labour.record`), Technicians `/work-orders/technicians` (`repair.work_order.view`); route-table rows for the detail page |
| `src/app/repair/[id]/page.tsx` (prompt 12) | Work-order tab rows link to `/work-orders/{id}`; "Open work order" dialog of §4 |
| `src/lib/repos/http/` | New `work-orders.ts`, `technicians.ts` |
| `src/components/shared/status-badge.tsx` | Add record types: work-order task, labour entry kind, reservation, sublet, QC, write-back (values below) |
| `PriorityBadge` | Work-order map `LOW NORMAL HIGH URGENT` (not the case map) |

Nothing is dropped in this batch.

## 2. Depot scope and permissions

- Lists send `branchId` from `useDepot()`; `X-Branch-Id` as prompt 10. Another depot's work order → **404**.
- `GET /technicians` takes `branchId`; the Technician dialog's depot list = depots where the user may act.

| Area / button | Permission |
|---|---|
| `/work-orders`, detail, technicians list / detail, History | `repair.work_order.view` |
| Open WO, edit plan, release, hold, resume, submit, cancel, reopen, sync tasks, add task, assign, cancel task, reserve / release, sublets | `repair.work_order.manage` |
| Clock on / off, manual labour, reverse labour, task done / not done, `/my-tasks` | `repair.labour.record` |
| QC pass / fail | `repair.qc.sign_off` |
| Complete, retry yard report | `repair.work_order.complete` |
| Issue / return parts (stock documents ISS / RTN) | `repair.part.view` (route) **and** `repair.stock.issue` (the service checks it at the depot) |
| Technician create / edit | `canTenantWide('repair.technician.manage')` (tenant-wide only, prompt 10) |

## 3. `/work-orders` list

`GET /api/repair/work-orders?branchId=&status=&open=&containerNo=&repairCaseId=&page=&pageSize=&includeTotal=&sort=`
(sort: `woNo|estimateNo|containerNo|priority|plannedStartAt|plannedEndAt|status|totalCost|completedAt`; default newest first).
- Quick filters: "Open" (`open=true`, default on), status picker (7 values), container prefix.
- Columns: `woNo` (link), `woKind`, `containerNo`, `estimateNo`, `repairSite` (+ `vendorPartyCode`), priority, status (+ `holdReason`
  tooltip on ON_HOLD), `plannedStartAt` → `plannedEndAt`, `actualStartAt`, `estimatedHours` / `actualHours`, `totalCost` vs
  `approvedSellAmount` in `currencyCode`, `qcStatus`, `completedAt`. Case link: `/repair/{repairCaseId}` (the list has no case no.: show
  "Case" as the link text).

## 4. Open a work order (from the case, prompt 12)

On an APPROVED case: dialog → `POST /api/repair/work-orders` `CreateWorkOrderRequest`: `repairCaseId`, `woKind` REPAIR (REWORK needs
`reworkOfWorkOrderId` = a COMPLETED work order of the case; MODIFICATION belongs to the modification area), `repairSite` IN_HOUSE /
VENDOR / MIXED (+ `vendorPartyCode` when not IN_HOUSE), `priority` (default NORMAL), `supervisorUserId` (user picker, Platform
`GET /api/users`), `workshopLocation`, `plannedStartAt`, `plannedEndAt`, `qcRequired` (default true), `remarks`, `clientRef` (new uuid
per form), optional extra depot-own `tasks[]`. The server makes one task per approved estimate line. 422 → `title` (case not APPROVED,
`NO_SERIES`, `NO_PROFILE`); 409 → by code. Then go to `/work-orders/{id}`.

## 5. Work-order detail `/work-orders/[id]`

`GET /api/repair/work-orders/{id}` → `WorkOrderDetailDto { workOrder, tasks, labour, materials, reservations, sublets, statusLog, qcChecks,
writeBacks, margin }`. `useShellTitle(woNo)`. 404 → not-found. **Every action answers the whole `WorkOrderDetailDto`: replace the page
data with it** (no second read). Every write sends the `rowVersion` named below; 409 `concurrency_conflict` → Reload.

**Header**: `woNo`, `woKind` (+ rework of …), status, priority, `repairSite` / `vendorPartyCode`, `containerNo`, case link, `estimateNo`
(link to the case's Estimate tab), supervisor (`supervisorUserId` → name from Platform `GET /api/users/{userId}`, "–" on 403),
`workshopLocation`, planned / actual start and end, `estimatedHours` / `actualHours`, `qcRequired` / `qcStatus`, `reopenCount`,
`holdReason`, `cancelReason`, `conditionCodeAfter` / `gradeCodeAfter`, `remarks`. Edit plan dialog (PLANNED, RELEASED, IN_PROGRESS,
ON_HOLD) → `PUT /work-orders/{id}` `UpdateWorkOrderRequest {rowVersion, priority, supervisorUserId, workshopLocation, plannedStartAt,
plannedEndAt, remarks}`.

**Cost + margin card** (#22, sell vs cost): `labourCost`, `materialCost`, `subletCost`, `totalCost` vs `approvedSellAmount` (`currencyCode`).
From `margin` (when not null): `overheadPct` % `overhead`, `costWithOverhead`, `sell`, `margin`, `marginPct` vs `targetMarginPct` (default
25 %, setting `MARGIN_TARGET_PCT`, configurable per depot in Settings), `targetSell`; amber when `belowTarget`. Never computed in the browser.

**Status actions** (`WorkOrderActionRequest {rowVersion: workOrder.rowVersion, reason?}`):

| `status` | Actions |
|---|---|
| PLANNED | Release `/release` → RELEASED; Cancel `/cancel` (reason); Edit plan |
| RELEASED | Hold `/hold` (reason); Cancel (reason); clock-on starts it (→ IN_PROGRESS by itself) |
| IN_PROGRESS | Hold (reason; clocked-on technicians are clocked off); Submit for QC `/submit` (only when no task is PENDING / ASSIGNED / IN_PROGRESS) → AWAITING_QC |
| ON_HOLD | Resume `/resume` → IN_PROGRESS |
| AWAITING_QC | QC (§5 QC); Complete (when `qcStatus` PASSED or NOT_REQUIRED) |
| COMPLETED | Reopen `/reopen` (reason) → IN_PROGRESS (QC again, yard report superseded); retry a FAILED yard report |
| CANCELLED | read-only |

Cancel of a work order "not under way": parts must be returned first (422 says so; link to the Parts tab). Show every 422 `title`.

**Tasks tab** (`tasks[]`): `taskNo`, `taskSource` (ESTIMATE_LINE / REWORK / INTERNAL), `estimateLineNo`, CEDEX codes, `description`,
`quantity` `uomCode`, `tradeCode`, `execution`, `technicianName ?? "–"`, `estimatedHours` / `actualHours`, status
(PENDING / ASSIGNED / IN_PROGRESS / DONE / NOT_DONE / CANCELLED), `notDoneReason`, started / completed. Task actions send the **task's**
`rowVersion`:

| Task status | Actions |
|---|---|
| PENDING, ASSIGNED | Assign `/tasks/{t}/assign` `AssignTaskRequest {rowVersion, technicianId (null = unassign), tradeCode?, execution?}` (technician picker = `GET /technicians?branchId=<wo branch>&status=ACTIVE&tradeCode=`); Clock on; Cancel task (reason) |
| IN_PROGRESS | Clock on another technician; Done `/done`; Not done `/not-done` (reason); Manual labour |
| DONE, NOT_DONE | Manual labour; Reverse labour |
| CANCELLED | — |

- "Sync tasks" `POST /tasks/sync` (no body): when a supplementary estimate or a revision added approved lines (show the button on
  RELEASED / IN_PROGRESS / ON_HOLD; the answer says what was added).
- "Add task" `POST /tasks` `AddTaskRequest {description, tradeCode?, estimatedHours, quantity, uomCode, execution}` — depot-own, not billed.
- Trade codes: Platform `GET /api/master/code-lists/REPAIR_TRADE`.

**Labour tab** (`labour[]`): `workDate`, technician (name from the technician list by `technicianId`; see gaps), task no. (by `woTaskId`),
`tradeCode`, `entryKind` CLOCK / MANUAL / REVERSAL, `startedAt` – `endedAt`, `hours`, `costRate` (blended rate when part is overtime),
`costAmount` `currencyCode`, `reason`; a reversed entry struck through (`reversesWoLabourId` on the REVERSAL row).
- **Clock on** `POST /tasks/{t}/clock-on` `ClockRequest {technicianId? (default: me), clientRef}` — the technician is clocked off any other
  task first; the first clock-on moves the WO to IN_PROGRESS and the case to IN_REPAIR. At an after-hours / weekend / holiday start the
  server bills the after-hours surcharge once (prompt 07 row 3; never for owners billed on completion, prompt 08 row 2): say so in a
  hint under the button, the UI computes nothing.
- **Clock off** `POST /work-orders/clock-off` `ClockRequest {technicianId?, clientRef}` (no work-order id in the path): time rounded up to
  `LABOUR_ROUNDING_MINUTES`.
- **Manual labour** `POST /tasks/{t}/labour` `ManualLabourRequest {technicianId, hours, workDate, reason, tradeCode?, clientRef, overtime?}`.
  **Overtime (A7)**: tri-state control "By the clock / Overtime / Normal time" → `overtime` not sent / `true` / `false`. Hint: "By the clock
  = outside WORK_DAY_START–WORK_DAY_END, Sundays (OVERTIME_ON_SUNDAY), holidays (OVERTIME_ON_HOLIDAYS)". After save, show the
  `costRate` the server returned.
- **Reverse** `POST /labour/{l}/reverse` `ReverseLabourRequest {reason}` (no rowVersion in the contract).

**Parts tab**:
- Reservations (`reservations[]`: `materialCode`, store, task, `qtyReserved`, `qtyIssued`, status OPEN / ISSUED / RELEASED). "Reserve"
  `POST /reservations` `ReserveRequest {materialId, storeId, qty, uomCode?, woTaskId?}` (material picker `GET /parts/materials?q=&storeId=`
  shows `qtyAvailable`; stores `GET /parts/stores?branchId=<wo branch>`). "Release" `POST /reservations/{r}/release {rowVersion}` (the
  reservation's).
- **Issue** = a stock document: `POST /api/repair/parts/stock-documents` `SaveStockDocumentRequest {docType:"ISS", storeId, workOrderId,
  lines[] {materialId, qty, uomCode?, binId?, woTaskId?, reservationId?}}` then `POST /parts/stock-documents/{id}/post`
  `PartsActionRequest`. **Return** = the same with `docType:"RTN"`. Prefill an ISS from the OPEN reservations. 422 `SHORT` → "not enough
  stock". Then read the work order again (the stock-document answer is not a `WorkOrderDetailDto`).
- Issued parts (`materials[]`): `postedAt`, `materialCode`, `movementType` (ISSUE / ISSUE_RETURN …), `qty`, `unitCost`, `amount`,
  `sourceDocNo`, task.

**Sublets tab** (`sublets[]`): `subletNo`, vendor, task, `description`, `quotedCost` / `actualCost` `currencyCode`, status, `vendorRef`,
`billMatchStatus` (NOT_BILLED / MATCHED / DISPUTED), `vendorBillId` link, `cancelReason`.
- "Request sublet" `POST /sublets` `RequestSubletRequest {vendorPartyCode, description, quantity, quotedCost?, currencyCode?, woTaskId?,
  vendorRef?, vendorRateLineId?}`; price help: `GET /vendor-rate-cards/lookup?vendorPartyCode=&branchId=&quantity=&…` →
  `unitCostForQuantity` (prompt 09 row 10). Approved at once unless a WORK_ORDER_SUBLET policy reaches the quote (then REQUESTED).
- Actions `POST /sublets/{s}/{action}` `SubletActionRequest {rowVersion (the sublet's), reason?, vendorRef?, actualCost?}`:

| Sublet status | Actions |
|---|---|
| REQUESTED | approve (the policy's approver; the maker gets the API's refusal), cancel (reason) |
| APPROVED | send (`vendorRef`), cancel (reason) |
| SENT | done (`actualCost`), cancel (reason) |
| DONE, CANCELLED | — |

**QC tab** (`qcChecks[]`: `attemptNo`, `result`, `checkedAt`, `postRepairSurveyId` link, failed tasks, `remarks`). On AWAITING_QC:
- PASS → `POST /qc` `QcCheckRequest {rowVersion, result:"PASS", postRepairSurveyId, remarks?}`: needs a COMPLETED POST_REPAIR survey
  (picker `GET /surveys?repairCaseId=&status=COMPLETED`; "Start post-repair survey" links to `/survey/new?…` of the survey batch).
- FAIL → `{result:"FAIL", failedTaskNos[], remarks}`: the named tasks go back to work.

**Complete** `POST /complete` `CompleteWorkOrderRequest {rowVersion, conditionCode, gradeCode?, remarks?}`; conditions from Platform
`GET /api/master/container-conditions`. The case becomes COMPLETED and the yard is told. **Yard reports** (`writeBacks[]`): `route`
(GECKO_TOS / CONNECTOR / STANDALONE), `conditionCode`, `status` (PENDING / SENT / CONFIRMED / FAILED / SUPERSEDED), `attemptCount`,
`lastError`; FAILED → "Retry" `POST /write-backs/{w}/retry` (no body; 422 `STATE` with the reason when the box left or its condition changed).

**History tab**: `statusLog[]` (`fromStatus → toStatus`, `isReopen`, `reason`, `occurredAt`) + "Full audit" `GET /work-orders/{id}/audit`.

## 6. `/my-tasks` (technician, tablet)

`GET /api/repair/work-orders/my-tasks` → `WoTaskDto[]` (PENDING / ASSIGNED / IN_PROGRESS tasks of the caller's technician record; an
empty list when the user is no technician: show "You are not set up as a technician — ask your supervisor").
- One card per task: `taskNo`, `description`, CEDEX codes, `quantity` `uomCode`, `tradeCode`, `estimatedHours` / `actualHours`, status.
  Refetch every 60 s and on focus.
- Buttons (48 px high): **Clock on** / **Clock off** (one clocked-on task at a time: clocking on another clocks off the first), **Done**,
  **Not done** (reason picker + text). Clock off = `POST /work-orders/clock-off {clientRef}`.
- **Blocker (gap G-M13-01)**: `WoTaskDto` has no `workOrderId`, `woNo` or `containerNo`, but clock-on / done / not-done need the work-order
  id in the path. Until the backend adds them: load `GET /work-orders?open=true&branchId=` (paged) and the details of those work orders,
  and map tasks by `woTaskId`; show container and WO no. from there. Mark the code `// GAP G-M13-01`. If the user lacks
  `repair.work_order.view` (the API answers 403), show the cards read-only with "Ask your supervisor to clock you on" and only Clock off.
- Which task is clocked on: the caller's `TechnicianDto.clockedOnWoTaskId` / `clockedOnAt` — find the own record with
  `GET /technicians?branchId=` by `userId` = `/auth/me` user id; show a running timer from `clockedOnAt`.
- No labour edit, no reverse, no prices on this page.

## 7. Technicians `/work-orders/technicians`

`GET /api/repair/technicians?branchId=&tradeCode=&status=` → `TechnicianDto[]` (plain array). Columns: `displayName`, `employeeNo`,
depot, `employmentKind` (IN_HOUSE / CONTRACTOR + `vendorPartyCode`), primary trade + skills (`tradeCode`, `skillLevel` TRAINEE /
QUALIFIED / SENIOR, certificate no. + expiry; red when expired), status ACTIVE / INACTIVE, clocked on (task + since).
- Create (tenant-wide right): `POST /technicians` `SaveTechnicianRequest {branchId, userId, employmentKind, vendorPartyCode?, employeeNo?,
  status, remarks?, skills[]}`; user picker from Platform `GET /api/users` (users of the tenant; one technician per person → 409
  `duplicate`). Edit: `PUT /technicians/{id}` with `rowVersion` (the user cannot change).
- Detail (row click): `GET /technicians/{id}` in a side panel.

## 8. Mock

Extend `src/lib/api/mock/{handlers,fixtures}.ts`; every answer passes `conforms()`:
- Fixtures: one work order per APPROVED / IN_REPAIR / COMPLETED case of prompt 12, all 7 statuses, tasks of every status, labour (CLOCK,
  MANUAL, one REVERSAL), reservations, issued materials, sublets of every status, QC attempts (one FAIL then PASS), write-backs (one FAILED),
  `margin` (one `belowTarget`). 6 technicians over 2 depots (one CONTRACTOR, one INACTIVE, one with an expired certificate); mock user
  `technician` has a technician record with 3 open tasks.
- Routes: all work-order routes of the digest section "Repair — work orders", `GET /work-orders/{id}/audit`, `POST/GET
  /parts/stock-documents` + `/post` for ISS / RTN with `workOrderId`, `GET /parts/stores`, `GET /parts/materials?storeId=`,
  `GET /vendor-rate-cards/lookup`, `GET /surveys?repairCaseId=&status=COMPLETED`, Platform `GET /api/users`, `/api/users/{id}`,
  `/api/master/code-lists/REPAIR_TRADE`, `/api/master/container-conditions`.
- Rules: the status tables above (else 422 `STATE` / `TRANSITION`); clock-on moves RELEASED → IN_PROGRESS and the case → IN_REPAIR; one
  clocked-on task per technician; submit refused with open tasks; complete refused before QC PASS when `qcRequired`; QC PASS without a
  completed post-repair survey → 422; issue more than available → 422 `SHORT`; cancel with issued parts → 422; manual labour `overtime`
  true → `costRate` = the mock OT rate; stale `rowVersion` (work order, task, reservation, sublet) → 409 `concurrency_conflict`;
  `depotmgr` → other depot's WO 404, technician create 403.

## 9. Tests

1. Contract: mock answers conform; `GET /work-orders` is `PagedResultOfWorkOrderDto`; `/technicians` and `/my-tasks` are arrays.
2. Action tables: work-order, task and sublet statuses → offered buttons (pure functions).
3. Each action sends the right `rowVersion` (work order vs task vs reservation vs sublet) — unit test of the body builders.
4. Overtime tri-state: "By the clock" sends no `overtime` key.
5. `/my-tasks` task → work-order mapping (G-M13-01 workaround) is one function with a test.
6. Permission seam per mock user: `technician` sees My Tasks, no Release / QC / Complete; `store` sees Parts actions only; `depotmgr` cannot
   create a technician.

## 10. Acceptance

Mock mode:
1. `owner`: Workshop menu shows Work Orders, My Tasks, Technicians. `/work-orders` lists open ones; sort by planned start works.
2. From an APPROVED case (prompt 12) open a work order → tasks match the approved lines; Release; assign a technician.
3. Clock on → WO IN_PROGRESS, case IN_REPAIR (check `/repair`); Clock off → labour row with rounded hours.
4. Manual labour 2 h "Overtime" → cost rate higher than a normal entry; Reverse it → struck through, cost back.
5. Reserve a material, issue it (ISS), return half (RTN) → materials list and costs update.
6. Request a sublet → approve / send / done with actual cost → sublet cost in the cost card; margin card shows target 25 %.
7. All tasks done → Submit → QC FAIL task 1 → task back to work → done → Submit → QC PASS with a post-repair survey → Complete with
   condition AV → case COMPLETED; a FAILED yard report → Retry.
8. Reopen (reason) → IN_PROGRESS, `reopenCount` 1.
9. Sign in as `technician` on a 800 px window: `/my-tasks` cards, Clock on / off / Done work; no prices shown.
10. Stale tab: assign a task in two tabs → second gets "changed by someone else" + Reload.

Real API (SCT-TEST, Platform 5100 + Repair 5500, logins as in prompt 01 / RESULT_01, never a real tenant): steps 1–4 and 7 if a work order
can be made from an approved SCT-TEST case; otherwise write what blocked it. If the APIs do not run: "real API not checked".

Write `docs/UI-integration/prompts/RESULT_13_WORK_ORDERS_MY_TASKS.md`: files changed, commands (`npx tsc --noEmit`, `npm test`, `npm run
lint` new findings only, `npm run build` mock `1` and `0`) with output, what was not done, new backend gaps.

## 11. Out of scope / later

- Work-order PDF / job sheet: no route in the contract.
- Stock-document screens (adjust, transfer, count) → parts batch; here only ISS / RTN tied to a work order.
- Vendor bills matching (`billMatchStatus`) → procurement batch; shown read-only here.
- Labour cost rates and the overtime settings screen (`/setup/labor-cost-rates`, `WORK_DAY_START` …) → settings batch.
- Modification work orders (`woKind` MODIFICATION) → modification batch.

## 12. Backend gaps found

| Proposed id | Route / field | What is missing | What the page does meanwhile |
|---|---|---|---|
| G-M13-01 | `GET /work-orders/my-tasks` → `WoTaskDto` | No `workOrderId`, `woNo`, `containerNo` (the task actions need the work-order id in the path) | Maps tasks via open work-order details (§6); read-only for users without `repair.work_order.view` |
| G-M13-02 | `WoLabourDto` | No `technicianName` and no overtime share / flag (only the blended `costRate`) | Name from the technicians list; no "OT" mark on the entry |
| G-M13-03 | `WorkOrderDto` | No `caseNo`, `supervisorName` | Case link text "Case"; supervisor name from Platform `/api/users/{id}` (needs `admin.user.*`; else "–") |
| G-M13-04 | `QcCheckDto` | `checkedBy` guid only, no name; `failedTasksJson` is a JSON string, not a list | Shows "–" for the checker; parses the JSON for task numbers |
| G-M13-05 | `GET /work-orders` | No `technicianId=` or `q=` filter (other lists have `q`) | Container prefix filter only |
| G-M13-06 | `ReverseLabourRequest` | No `rowVersion` (a double reverse is refused by the server rule only) | Disable the button after the first click; show the 422 if it comes |
