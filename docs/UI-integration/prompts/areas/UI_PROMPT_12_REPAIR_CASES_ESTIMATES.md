# UI prompt 12 — Repair: board, cases, case notes, estimates

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the `/repair` pages show real cases and their estimates from the
Repair API, in the API's model (case → estimate → work order), and the in-memory `repairRepo` is gone from them.

Order: first area batch (repair + work orders), part 1 of 2. Part 2 = prompt 13 (work orders, my tasks, technicians).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules). Prompts 02–10 are already in the code; this prompt assumes their
contract (`docs/UI-integration/openapi/repair-api.json` + `repair-api.digest.md`) and the permission switch of prompt 10 are in place.

Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json` and the lock file; follow `CLAUDE.md`; **the OpenAPI wins over
this prompt** (write any difference in the result file); never invent a route, field or status; do not commit.

Read first: `gaps/02-repair.md` (rows G-M02-xx; some are outdated, see "Gap rows now closed" below), `PHASE_C_DECISIONS.md` #5, #6, #7,
#21, #22 (Part 2 owner answers 2026-12-02 win), `FUTURE_PERMISSIONS.md`, prompts 03 row 4/5/14, 04 row 1, 05 rows 2/8/9, 06 row 2,
07 rows 1–2, 08 row 1, 09 rows 1/12/13, 10.

## Gap rows now closed by the backend (do not build workarounds)

| Row | Now |
|---|---|
| G-M02-05/06/07/08 card summary | `CaseDto.summary` (`CaseSummaryDto`) on list and get; `null` in write answers → read the case again |
| G-M02-10/11 search, owner filter | `GET /cases?q=&ownerPartyCode=` |
| G-M02-12 paging | `PagedResultOfCaseDto`, `PagedResultOfEstimateDto`; `sort=` |
| G-M02-26 names | `EstimateDto.estimatorName`, `InternalApprovalDto.decidedByName` |
| G-M02-29 "Add entry" | `GET` / `POST /cases/{caseId}/notes` (#21) |
| G-M02-31 overhead + margin | **#22 owner 2026-12-02: build.** `EstimateDetailDto.margin` (`JobMarginDto`); settings `OVERHEAD_PCT` (default 0), `MARGIN_TARGET_PCT` (default 25). The gap row's "drop overhead" is void |
| G-M02-45 IICL verdict | `iiclVerdict` on every line (also keyed lines) |
| G-M02-15 404 | documented |

## 1. Scope

| Existing path | What changes |
|---|---|
| `src/app/repair/page.tsx` + `src/components/repair/repair-card.tsx` | Board of five columns (#5) + a list view (paged table) on the same page; data from `GET /api/repair/cases` |
| `src/app/repair/[id]/page.tsx` | Case detail with tabs **Case · Estimate · Work order · Notes · History**. `[id]` = `repairCaseId` (guid) |
| `src/app/repair/new/page.tsx` | Open a case (or go to the box's open case), then create the estimate and go to the case's Estimate tab |
| `src/lib/repos/repair.ts` | Delete once no page imports it. New async repos: `src/lib/repos/http/cases.ts` (extend), `src/lib/repos/http/estimates.ts` (new) |
| `src/lib/auth/nav.ts` | "Repair Register" `repair.case.view`, "New Repair" `repair.case.manage`; add "Estimates" `/repair/estimates` (`repair.estimate.view`) |
| `src/components/layout/container-search.tsx` | Case results now link to `/repair/{repairCaseId}` (remove `// LATER batch 02`) |

| New route | What |
|---|---|
| `/repair/estimates` | Paged estimate queue ("to send", "awaiting owner", "pending depot approval"), row → the case's Estimate tab with that revision |

Dropped: severity (critical / high / medium / low) and its derivation from the total (#6, G-M02-40); the "New reference REP-…" preview
(G-M02-35); the estimator picker (G-M02-39: the caller is the estimator); the "Did you mean REP-…" suggestion (G-M02-15); the hard-coded
customer list (G-M02-11); `$` / `฿` constants; client-side IICL table (`getIicl6Verdict`); "material" free text on a line (G-M02-42, goes to
`remarks`).

## 2. Depot scope and permissions

- Every list sends `branchId` from `useDepot()` when a depot is picked; the API client sends `X-Branch-Id` as prompt 10 set it up. A depot
  user sees only its depots; another depot's case by id → **404** (plain not-found); a write naming another depot → **403**.
- The "Depot" field of the new-case form lists only depots where `can('repair.case.manage')` holds (prompt 10 step 4).
- Buttons use the seam, never `permissions[]`:

| Button / page | Permission |
|---|---|
| board, list, case detail, notes read, case History | `repair.case.view` |
| open case, change status / priority / remarks, reopen, add note | `repair.case.manage` |
| Estimate tab, `/repair/estimates`, PDF, estimate History | `repair.estimate.view` |
| create, save lines, revise, cancel estimate | `repair.estimate.manage` |
| Submit, Send to owner | `repair.estimate.submit` |
| Approve / Reject (depot) | `repair.estimate.approve` |
| Record owner decision | `repair.estimate.record_owner_approval` |
| "Key price" toggle on a line (MANUAL) | `repair.estimate.override_price` (server checks it at the depot on save) |
| EDI "Queue again" | `canTenantWide('repair.edi.resolve')` |
| "Bill now" (`POST /estimates/{id}/charges/ready` → `ReadyResult`) | `repair.charge.release` |

Business rules are not permissions: the estimator may not approve its own estimate (the API refuses; show its message).

## 3. Board `/repair` (#5, G-M02-01…14)

Data: `GET /api/repair/cases?status=OPEN_ALL&branchId=&q=&ownerPartyCode=&overdue=&caseKind=&pageSize=200&includeTotal=true`.
Group the answer in the browser (one call, no call per column):

| Column | `CaseDto.status` | Badge from `summary` |
|---|---|---|
| Assessment | OPEN, ESTIMATING | `estimateStatus` DRAFT / PENDING_INTERNAL / READY_TO_SEND; "No estimate" when `estimateId` null |
| Quoted | AWAITING_APPROVAL | `estimateStatus` SENT ("Awaiting owner"), REJECTED, EXPIRED |
| Approved | APPROVED | `estimateStatus` APPROVED / PARTIALLY_APPROVED; `workOrderStatus` PLANNED / RELEASED or "No work order" |
| In repair | IN_REPAIR | `workOrderStatus` IN_PROGRESS / ON_HOLD / AWAITING_QC |
| Completed | COMPLETED | — |

- Closed cases (CLOSED, DECLINED, AS_IS, SCRAP, CANCELLED) are **not** on the board. A "Closed" toggle switches to the list view with
  `status=<one of them>` (status picker).
- If `hasMore` is true at 200, show "Showing 200 of N — narrow by depot or search" above the board (no second page on a board).
- Card: `caseNo` (link `/repair/{repairCaseId}`), `containerNo`, `equipmentCategory` + `sizeFt` (never guessed from the prefix),
  `ownerPartyCode` (+ name from Platform `GET /api/master/parties/{partyCode}`, cached per code), `PriorityBadge` (NORMAL / URGENT /
  EXPRESS), `summary.damageSummary` (+ "+N more" from `damageCount`), `summary.estimateNo` + badge, money = `approvedAmount ?? estimateTotal`
  in `summary.currencyCode` (none → "–"), progress `tasksDone / tasksTotal` when `tasksTotal > 0`, due date = `slaEstimateDueAt` while
  status is OPEN / ESTIMATING / AWAITING_APPROVAL else `slaRepairDueAt`; red "Overdue" when `isOverdue`.
- Filters (sent to the API): search box → `q` (case no. or container prefix), owner → `ownerPartyCode` (party picker from Platform
  `GET /api/master/parties`), priority (counts from the loaded list; filter in the browser, the list has no `priority` parameter),
  "Overdue" → `overdue=true`, kind → `caseKind`.
- Card menu: View; Create estimate (only when `summary.estimateId` is null and status OPEN / ESTIMATING); Change priority; Cancel case
  (reason dialog → `POST /cases/{id}/status {status:"CANCELLED", reason, rowVersion}`).
- **List view** (toggle): `DataTable` server paging + sort, `sort=` one of `caseNo|containerNo|equipmentCategory|ownerPartyCode|caseKind|
  status|priority|slaEstimateDueAt|slaRepairDueAt|openedAt|completedAt|closedAt`. Columns: case no., container, category, owner, kind,
  status, priority, estimate no. + status, amount, WO no. + status, due, opened. Default: latest first (no `sort`).

## 4. New case `/repair/new` (G-M02-34…49)

1. **Box**: type-ahead over `GET /api/repair/intake/visits?status=IN_DEPOT&branchId=&containerNo=<prefix>&pageSize=20` → `equipmentVisitId`.
   Show owner, ISO, condition and active holds of the visit. `?visitId=` presets it (replaces `?equipmentId=`); `?containerNo=` fills the
   search. A container number with no visit is sent as `containerNo` only at a client depot (the API answers what is allowed).
2. **Header**: depot (from the visit; else the depot picker), `caseKind` (default DAMAGE), `priority` (default NORMAL), `remarks`. Send a new
   `clientRef` (uuid) per form; keep it on retry.
3. `POST /api/repair/cases` (`OpenCaseRequest`). 409 `OPEN_CASE_EXISTS` → "This box already has an open case" + button to open it (find it
   with `GET /cases?containerNo=<no>&status=OPEN_ALL&branchId=`). 409 `NO_SERIES` / 422 → show `title`.
4. **Estimate**: offer "From survey" when `GET /api/repair/surveys?repairCaseId=` (or `equipmentVisitId=`) has a COMPLETED survey →
   `POST /api/repair/estimates {repairCaseId, surveyId?, estimateKind:"REPAIR", clientRef}`. Then go to `/repair/{id}?tab=estimate`;
   line entry happens there (one editor, §6).

No customer picker (the owner comes from the visit; the user / lessee is chosen on the estimate). No number preview.

## 5. Case detail `/repair/[id]`

Data: `GET /api/repair/cases/{caseId}` → `CaseDetailDto { case, events, holds }`; `useShellTitle(case.caseNo)`; 404 → not-found state.

**Header**: `caseNo`, status badge (11 values), priority badge + "Change" (dialog → `PUT /cases/{id}/priority {priority, rowVersion}`; the
answer moves the SLA due times), `containerNo`, `isoCode`, `equipmentCategory`, `sizeFt`, owner / user party (codes + names), `caseKind`,
`openedBySource`, `sourceSurveyRef`, `openedAt`, SLA estimate / repair due + overdue, `completedAt`, `closedAt`, `closeReason`.
Active holds from `holds[]` (`holdCode`, `origin`, `reason`, `mirrorStatus`; FAILED mirror in red). Remarks inline edit →
`PUT /cases/{id}/remarks {remarks, rowVersion}`. Summary strip from `case.summary` (estimate, WO, tasks).

**Case actions** (`POST /cases/{id}/status`, body `ChangeCaseStatusRequest {status, rowVersion, reason?}`):

| Case status | Actions offered |
|---|---|
| OPEN, ESTIMATING | Create estimate (§6), Cancel (reason), Scrap (reason) |
| AWAITING_APPROVAL | Decline (reason), As-is (reason), Scrap (reason), Cancel (reason) — the case stays here after an owner REJECTED until a revision or one of these |
| APPROVED | Open work order (→ prompt 13), Supplementary estimate (`estimateKind: "SUPPLEMENTARY"`), As-is / Scrap / Cancel (reason) |
| IN_REPAIR | Supplementary estimate; link to the work order |
| COMPLETED | Close (`status: "CLOSED"`) |
| CLOSED, DECLINED, AS_IS, SCRAP, CANCELLED | Reopen (reason) → `POST /cases/{id}/reopen {reason, rowVersion}` |

The case moves by itself (ESTIMATING on the first estimate, AWAITING_APPROVAL on send, APPROVED on the owner's approval, IN_REPAIR at the
first clock-on, COMPLETED when the work order completes): never offer those as buttons. Errors: 422 `TRANSITION` / `STATE` → show `title`;
409 `concurrency_conflict` → Reload (keep the reason typed).

**Photos** (G-M02-28): `GET /api/repair/attachments?ownerType=REPAIR_CASE&ownerId=` (also the estimate's: `ownerType=ESTIMATE`), grouped
by `stage`; upload `POST /attachments` multipart (`kind` PHOTO, `stage`, `photoAngle`, `caption`, `clientRef`); "Hide" (reason) once the
record is not a draft.

**Damage** (G-M02-27): the source survey's outcome and damage lines (`GET /surveys?repairCaseId=`), link to the survey page.

**Work order tab**: `GET /api/repair/work-orders?repairCaseId=` → list (`woNo`, status, `totalCost`, `approvedSellAmount`); each row links
to `/work-orders/{workOrderId}` (prompt 13). "Open work order" when the case is APPROVED and no open one exists (prompt 13 §4).

**Notes tab** (#21): `GET /cases/{id}/notes` (oldest first; `note`, `createdByName ?? "–"`, `occurredAt`, `sourceType` MODIFICATION →
"from modification {sourceRef}"). "Add entry" → `POST /cases/{id}/notes {note}` (no rowVersion; the answer is the full list: replace it).

**History tab**: timeline = `events[]` (`eventType`, `fromStatus → toStatus`, `note`, `sourceRef`, `occurredAt`) merged with the work
orders' `statusLog[]` when loaded; "Full audit" loads `GET /cases/{id}/audit` (`RepairAuditResponse.entries`).

## 6. Estimate tab (and `/repair/estimates`)

**Revisions**: `GET /api/repair/estimates?repairCaseId={id}&pageSize=50&sort=-estimateNo` → every revision (`estimateNo` + `revisionNo`,
`estimateKind`, `status`, `totalAmount`). The live one = the newest not SUPERSEDED / CANCELLED; SUPERSEDED ones open read-only.
Detail: `GET /api/repair/estimates/{estimateId}` → `EstimateDetailDto`.

**Header**: `estimateNo` rev `revisionNo`, `estimateKind`, `status`, `internalApprovalStatus`, `estimatorName ?? "–"`, `estimateDate`,
`validUntil`, owner / user party, `ownerScheduleNo` / `userScheduleNo`, `approvalChannel`, `sentAt`, `decidedAt`, `authorisationNo`,
`isAutoApproved` ("Auto-approved"), totals `labourTotal`, `materialTotal`, `sundryTotal`, `totalAmount`, `ownerAmount`, `userAmount`,
`otherAmount`, `approvedAmount` — all in `currencyCode`. Multi-currency (prompt 09 row 1): `depotCurrencyCode`, `totalInDepotCurrency`,
`fxRateToDepot`, `fxRateType`, `fxRateDate`, read-only (frozen at submit).

**Lines** (`lines[]`, unit `dimensionUnit`): `lineNo`, CEDEX `damageLocationCode` / `componentCode` / `damageCode` / `repairCode` /
`repairModeCode`, `description`, `quantity` `uomCode`, `lengthCm` × `widthCm`, `labourHours` × `labourRate` = `labourAmount`,
`materialAmount`, `sundryAmount`, `lineTotal`, `responsibility`, `billToPartyCode`, `scheduleNo`, `priceSource`, `overrideReason`,
`iiclVerdict` badge, `lineStatus` + `approvedAmount` (after the owner decided), `remarks`.
- `isStandardPrice` → small "Standard" mark (contract had no row, priced from the PUBLIC tariff, #11).
- `needsPrice` → red "Not priced"; Submit is refused while any is left.
- `tariffAmount` / `tariffCurrencyCode` / `tariffFxRate` → note "THB 1,234.00 (USD 35.00 @ 35.26)".
- `priceSource` SURCHARGE and DISCOUNT lines are server-made: read-only, DISCOUNT in red with a minus; never counted as repair lines.

**Line editor** (DRAFT only; G-M02-41…47): `PUT /api/repair/estimates/{id}` `SaveEstimateRequest {lines[], rowVersion, userPartyCode?,
remarks?, triggers?}` — the list **replaces** all lines (`estimateLineId` null = new; send SURCHARGE / DISCOUNT lines? **No**: send only
TARIFF / MANUAL lines, the server remakes the others). The server re-prices on every save: show the answer, never compute totals.
- Pickers: `GET /api/repair/standards/vocabulary` once; narrow component by location (`GET /standards/location-components?
  equipmentCategory=&damageLocationCode=`), repair by component (`GET /standards/component-repairs?componentCode=&equipmentCategory=`).
- Dimensions `length` / `width` in `dimensionUnit`; `quantity`, `uomCode`, `repairModeCode`.
- `responsibility` OWNER / USER / DEPOT / THIRD_PARTY / INSURANCE / WARRANTY; `billToPartyCode` optional.
- "Key price" toggle → `priceSource: "MANUAL"` + `labourHours`, `labourRate`, `materialAmount`, `sundryAmount`, `overrideReason` (required).
  Hidden unless `can('repair.estimate.override_price')`. A keyed price goes through the depot's PRICE_OVERRIDE policy at submit (A2):
  the extra level shows in `steps[]`, nothing to compute.
- `triggers`: after-hours / weekend / holiday surcharges. Offer a multi-select pre-filled from `GET /api/repair/setup/after-hours?branchId=`
  (`triggers[]`); the user may clear it.
- User / lessee: `userPartyCode` (party picker). Damage map: keep the existing damage-map prompt (`docs/backend-analysis/
  UI_PROMPT_CONTAINER_DAMAGE_MAP.md`); marks on a DRAFT revision only.
- 422 `CEDEX_REQUIRED` / `INVALID` / `STATE`, 400 `errors["lines[0].quantity"]` → beside the field. 409 `concurrency_conflict` → Reload
  (keep the typed lines in memory and offer to re-apply them).

**Approval chain**: `steps[]` (`level`, `permission`, `why`, `decision`), `internalApprovals[]` (`approvalLevel`, `decision`,
`decidedByName ?? "–"`, `decidedAt`, `comment`), owner `approvals[]` (`partyCode`, `scope`, `channel`, `approverName`, `authorisationNo`,
`decision`, `approvedAmount`, `rejectReason`, attachment link), `history[]`, `ediMessages[]` (`status`, `attemptCount`, `errorText`).

**Margin card** (#22, prompt 05 row 9): from `margin` when not null: sell (`sell`), cost (`cost`), overhead `overheadPct` % = `overhead`,
`costWithOverhead`, `margin`, `marginPct` vs `targetMarginPct` (default 25 %, setting `MARGIN_TARGET_PCT`), `targetSell`; amber when
`belowTarget`. On an estimate the cost is 0 until a work order exists: show "Cost from the work order" then.

**Estimate actions by status** (all bodies carry `rowVersion`; `EstimateActionRequest {rowVersion, comment?}` unless said):

| `status` | Actions |
|---|---|
| DRAFT | Save lines; Submit (`/submit`) → PENDING_INTERNAL or READY_TO_SEND; Cancel (`/cancel`, `CancelEstimateRequest {reason, rowVersion}`) |
| PENDING_INTERNAL | Approve (depot) `/approve-internal` (next level of `steps[]`); Reject (depot) `/reject-internal` (comment required by UI) → DRAFT; Cancel |
| READY_TO_SEND | Send to owner `/send` → SENT (case AWAITING_APPROVAL); Revise; Cancel |
| SENT | Record owner decision (below); Revise; Cancel; EXPIRED comes by itself past `validUntil` |
| APPROVED, PARTIALLY_APPROVED | Revise (case work then follows the new revision); "Bill now" `POST /estimates/{id}/charges/ready`; Supplementary estimate on the case |
| REJECTED, EXPIRED | Revise (`/revise` → new DRAFT revision, this one SUPERSEDED); or decline the case (§5) |
| CANCELLED, SUPERSEDED | read-only |

- **Send**: confirm dialog says how it goes: `approvalChannel` EDI → "hand-off to the EDI service"; PDF_EMAIL → "the PDF is e-mailed to the
  owner" (prompt 02); PHONE / PORTAL → "record the answer when it comes". The answer may already be APPROVED (`isAutoApproved`, owner's
  auto-approve limit): say so.
- **Record owner decision** (`/record-approval`, `RecordApprovalRequest`): `scope` OWNER / USER / ALL, `channel` EMAIL / PHONE / PORTAL,
  `decision` APPROVED / PARTIAL / REJECTED, `approverName`, `authorisationNo`, `decidedAt` (default now, depot time), `rejectReason`
  (REJECTED), `attachmentId` (upload the proof first: `POST /attachments` ownerType ESTIMATE). PARTIAL → per line `lines[] {lineNo,
  decision, amount?}`; a DISCOUNT line gets approve / reject only (no amount box); after save show the `approvedAmount` the server
  returns per line (prompt 08 row 1), never compute it.
- **PDF**: `GET /estimates/{id}/pdf` in a new tab (blob). The copy sent = `pdfAttachmentId` (link to `/attachments/{id}/content`).
- **EDI**: an `ediMessages[]` row FAILED → "Queue again" `POST /estimates/{id}/edi/requeue` (tenant-wide right).
- **History**: `GET /estimates/{id}/audit` incl. `ESTIMATE_LINE_ADDED` / `_CHANGED` / `_REMOVED` with the line text (prompt 09 row 12).

**`/repair/estimates`**: `GET /api/repair/estimates?branchId=&status=&q=&ownerPartyCode=&page=&pageSize=&includeTotal=&sort=`
(sort fields `estimateNo|containerNo|ownerPartyCode|estimateKind|estimateDate|validUntil|totalAmount|approvedAmount|
internalApprovalStatus|status|sentAt|decidedAt`). Quick filters: "Pending depot approval" (`status=PENDING_INTERNAL`), "To send"
(`READY_TO_SEND`), "Awaiting owner" (`SENT`), "Rejected" (`REJECTED`). Columns: estimate no. + rev, container, owner, kind, status,
total, approved, valid until, sent. "Expire due now" button → `POST /estimates/expire-due` (shows `expired` count).

## 7. Priority and SLA (#6)

`PriorityBadge` case map NORMAL / URGENT / EXPRESS (a work order has its own map, prompt 13). SLA due times come from the server
(`SLA_ESTIMATE_HOURS` / `SLA_REPAIR_HOURS` per priority); never computed in the browser. Times in the depot's zone (`useDepot().timeZone`).

## 8. Mock

Extend `src/lib/api/mock/{handlers,fixtures}.ts` so mock mode answers like the API (every answer passes `conforms()`):

- Fixtures: the 72 cases get real `summary` objects, statuses across all 11, priorities, overdue ones, `holds`, `events`. For each case past
  OPEN at least one estimate with lines (TARIFF, MANUAL, one `isStandardPrice`, one `needsPrice` on a DRAFT, one SURCHARGE, one DISCOUNT,
  one converted USD line), `steps`, `internalApprovals`, `approvals`, `history`, `ediMessages` (one FAILED), `margin` (one `belowTarget`).
- Routes: `GET /cases` (filters `status` incl. `OPEN_ALL`, `q`, `containerNo`, `ownerPartyCode`, `branchId`, `caseKind`, `overdue`; paging;
  `sort`; unknown sort → 400), `GET/POST /cases`, `GET /cases/{id}`, `/status`, `/priority`, `/reopen`, `/remarks`, `GET/POST /notes`,
  `/audit`; `GET/POST /estimates`, `GET/PUT /estimates/{id}`, `/submit`, `/approve-internal`, `/reject-internal`, `/send`,
  `/record-approval`, `/revise`, `/cancel`, `/pdf` (`application/pdf`), `/edi/requeue`, `/audit`, `/expire-due`, `/charges/ready`;
  `GET /intake/visits` (IN_DEPOT), `GET /surveys?repairCaseId=`, `GET /standards/vocabulary`, `/location-components`,
  `/component-repairs`, `GET /setup/after-hours`, `GET /attachments`, `GET /work-orders?repairCaseId=`.
- Rules the mock enforces: the transition table of §5 / §6 (others → 422 `TRANSITION` or `STATE`); one open case per visit → 409
  `OPEN_CASE_EXISTS`; Submit with a `needsPrice` line → 422; `approve-internal` by the estimator (`owner` made it) → 422 (use `manager`);
  stale `rowVersion` → 409 `concurrency_conflict`; save re-prices (fixed mock price per repair code) and remakes SURCHARGE / DISCOUNT lines;
  `send` moves the case to AWAITING_APPROVAL; `record-approval` APPROVED moves it to APPROVED; REJECTED leaves it.
- Depot rules (prompt 10): `depotmgr` sees one depot's cases only; another depot's case → 404; create at another depot → 403.

## 9. Tests

1. Contract: every new mock answer conforms to the OpenAPI schema; `GET /cases` and `GET /estimates` answer `PagedResultOf…`.
2. Board grouping: each of the 11 statuses lands in the right column or in "Closed" (unit test of the grouping function).
3. Action tables: for each case and estimate status, the offered buttons equal §5 / §6 (pure function, table test).
4. Line save body: only TARIFF / MANUAL lines are sent; MANUAL without `overrideReason` is blocked in the form.
5. Due date picks `slaEstimateDueAt` before APPROVED, `slaRepairDueAt` from APPROVED on.
6. Permission seam: `surveyor` sees the board and can open a case but has no Submit / Approve; `depotmgr` gets one depot.
7. Source check: no `repairRepo` import left under `src/app/repair`; no `$` / `฿` literal in the repair pages.

## 10. Acceptance

Mock mode (`NEXT_PUBLIC_REPAIR_API_MOCK=1`):
1. `owner`: `/repair` shows five columns; counts add up to the `OPEN_ALL` total; "Closed" toggle lists a DECLINED case.
2. Search "MSKU" → only cases whose container starts with it; owner filter narrows; Overdue narrows.
3. `/repair/new`: pick an in-depot box, priority URGENT, create → case number shown, then "From survey" → estimate DRAFT opens.
4. Same box again → "already has an open case" with a link that opens it.
5. Add two lines, Save → totals change from the server answer; key a price without reason → blocked; with reason → MANUAL line.
6. Submit → PENDING_INTERNAL; Approve as `owner` → refused (estimator); switch to `manager` → READY_TO_SEND; Send → case moves to Quoted.
7. Record owner decision PARTIAL with one line rejected → line statuses + approved amounts from the answer; case → Approved column.
8. Add a note → it shows with the author's name; History shows the status changes.
9. Change priority → SLA due changes; stale tab Save → "changed by someone else" + Reload keeps the typed lines.
10. `depotmgr`: only its depot's cases; open another depot's case by URL → not-found.

Real API (SCT-TEST, local Platform 5100 + Repair 5500, logins as in prompt 01 / RESULT_01 — `@sct-test.example`, never a real tenant):
steps 1, 2, 3, 5, 6 and 8 against the real API; write what differed. If the APIs do not run, write "real API not checked".

Write `docs/UI-integration/prompts/RESULT_12_REPAIR_CASES_ESTIMATES.md`: files changed, commands (`npx tsc --noEmit`, `npm test`, `npm run
lint` new findings only, `npm run build` mock `1` and `0`) with output, what was not done, new backend gaps.

## 11. Out of scope / later

- Work order pages, my tasks, technicians → prompt 13.
- Damage map drawing → its own prompt (`UI_PROMPT_CONTAINER_DAMAGE_MAP.md`).
- PHOTO_ANGLES_ENFORCED (A1) → survey batch (422 `PHOTOS_MISSING` on survey complete; not on cases / estimates).
- CHARGE_RELEASE approval (A3) → billing batch. "Bill now" here only calls the route and shows the answer.
- Client-depot work requests (`POST /cases/work-requests`) → settings / client depots batch.
- Case kinds other than DAMAGE get no special form here (they open the same way; CLEANING / PTI / MODIFICATION have their own areas).
- Estimate e-mail addresses in the Send dialog: the contract has no route that returns them before sending (see gaps).

## 12. Backend gaps found

| Proposed id | Route / field | What is missing | What the page does meanwhile |
|---|---|---|---|
| G-M02-50 | `GET /api/repair/cases` | No `priority=` filter (sort exists) | Filters priority in the browser on the loaded board / page |
| G-M02-51 | `EstimateLineDto` | No `unpricedCode` / `unpricedReason` (only the Platform price check has them, prompt 06 row 2) | "Not priced" without a reason; the user may run the tariff simulator |
| G-M02-52 | `EstimateDto` / send | No field or route with the PDF_EMAIL addresses the send will use (prompt 02 asks to show them) | Dialog says "e-mailed to the owner's estimate address"; addresses not shown |
| G-M02-53 | `CaseEventDto`, `EstimateStatusDto` | `createdBy` guid only, no `createdByName` (notes have it) | Timeline shows the name for notes, "–" for other events |
