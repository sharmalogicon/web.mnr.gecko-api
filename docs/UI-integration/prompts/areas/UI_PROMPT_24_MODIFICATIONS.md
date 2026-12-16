# UI prompt 24 — Modifications (register, detail, new)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`).
**Goal:** wire the three modification pages to `/api/repair/modifications/*` and follow the API's flow (proposal → estimate → class →
approve → work order → complete → certify).
**Order:** area prompt 24 of 12–27 (see `UI_PROMPT_11_AREA_WIRING_INDEX.md`). Run after 23, before 25.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10 as listed there). Prompt 12 (cases, estimates)
and 13 (work orders) should be done: this area links to their pages.

Same rules as prompt 11 §2. Contract: `openapi/repair-api.json` (digest: section "Repair — modifications", schemas `ModificationDto`,
`CreateModificationRequest`, `UpdateModificationRequest`, `ModificationActionRequest`, `CaseNoteDto`, `AddNoteRequest`, `AttachmentDto`).
Gap rows: `gaps/07-modification.md` (written 2026-11-28; several rows are closed since — this prompt is the current state).
Owner decision: `PHASE_C_DECISIONS.md` #30 (notes like incidents, the case's priority, attachments owner type `MODIFICATION`, certificate
PDF, no early cost). Batch notes folded in: prompt 03 rows 5, 6, 11; prompt 04 row 5; prompt 05 row 13; prompt 09 row 5.

## 1. Scope

### Pages to change
| Existing path | File(s) | What changes |
|---|---|---|
| `/modification` | `src/app/modification/page.tsx` | Paged server list (`GET /modifications`), API statuses, search `q`, filters, depot scope, stats from the API |
| `/modification/[id]` | `src/app/modification/[id]/page.tsx`, `ModificationDetail.module.css` | `[id]` = `modificationId` (guid). Real fields, action bar per status, Edit, notes, attachments, history, certificate PDF |
| `/modification/new` | `src/app/modification/new/page.tsx` | Real create form: case or box-in-depot picker, type from code list, title, class, `clientRef` |

### Files to add / remove
- Add `src/lib/repos/http/modifications.ts` (async, typed from the schema, like `http/cases.ts`): `list`, `get`, `create`, `update`,
  the 9 actions, `notes`, `addNote`, `audit`, `certificatePdf`.
- Remove `src/lib/repos/modification.ts`, `src/lib/types/modification.ts` (and their exports in `repos/index.ts`, `types/index.ts`) once
  no page uses them. `src/components/dashboard/pending-approvals.tsx` still reads seed data: leave it for prompt 27, do not break it.
- Drop the "Did you mean" suggestion (`nearestReference`) on the detail page (G-M07-16, UI-only).

### Features to drop
| Feature | Why |
|---|---|
| "Estimated Cost ($)" on the new form | #30 "no early cost": the cost is the MODIFICATION estimate, priced later (G-M07-43) |
| Priority radios on the new form | #30: a modification uses its **case's** priority (G-M07-44) |
| Row actions "Edit" / "Approve" in the list | Act on the detail page only (G-M07-13); approval needs the estimate and class checks |
| Hard-coded "high" priority pill, "Requested By", "Business Justification", timeline, 2 fake attachments, "Post Comment" | Replaced by API fields, notes and history below |
| The 5 UI statuses (`pending`, `approved`, …) and 7 hard-coded types | API `status` enum and code list `MODIFICATION_TYPE` |

## 2. `/modification` — register

### Data
`GET /api/repair/modifications` → `PagedResultOfModificationDto`. Query:
| Param | From |
|---|---|
| `branchId` | `useDepot().branchId` (omit for "All depots") |
| `q` | search box: modification no., title words, owner code or container prefix (hint "Mod no., title, owner or container") |
| `status` | status filter (one value of the enum) |
| `open=true` | "Open only" toggle (= PROPOSED … COMPLETED); default ON |
| `containerNo` | not needed (q covers it). It is a prefix match |
| `page`, `pageSize`, `includeTotal` | `usePaged` (total on page 1 only) |
| `sort` | one column: `modificationNo`, `caseNo`, `containerNo`, `ownerPartyCode`, `modificationTypeCode`, `title`, `status`, `approvedAt`, `completedAt` (`-` = descending). No sort = latest first |

Columns:
| Column | Field(s) |
|---|---|
| Mod no. (link to detail) | `modificationNo` → `/modification/{modificationId}` |
| Container | `containerNo` |
| Case | `caseNo` (link to the case page of prompt 12, `/repair/{repairCaseId}`) |
| Owner | `ownerPartyCode` + name from Platform `GET /api/master/parties/{partyCode}` (one query per distinct code, cached; code alone on 404) |
| Type | label of `modificationTypeCode` from `GET /api/master/code-lists/MODIFICATION_TYPE` (raw code when unknown) |
| Title | `title` |
| Priority | `PriorityBadge` case map (`NORMAL` / `URGENT` / `EXPRESS`) from `priority`; nothing when null |
| Estimate | `estimateNo` + `estimateStatus` badge; amount = `approvedAmount ?? estimateTotal` in `currencyCode` (money formatter); "—" when no estimate |
| Status | `StatusBadge recordType="modification"` with the 8 API values |
| Requested | `createdAt` (depot time zone) + `createdByName` (not sortable: not in the sort list) |
| Depot | branch code from `useDepot().branches` — only when "All depots" is picked |

Stats cards: computed **from the loaded page only**, say so in a small hint ("on this page"): Pending = PROPOSED + CLASS_REVIEW;
In progress = APPROVED + IN_PROGRESS; Done = COMPLETED + CERTIFIED; Value = sum of `approvedAmount ?? estimateTotal` **per currency**
(one line per currency, never added across currencies). `// GAP 24-1` (no summary route).

### Actions
- Row action "View" only. "New modification" button → `/modification/new`, shown when `can('repair.modification.manage')`.
- Remove `modificationRepo.list()` at module scope (today it runs at import).

## 3. `/modification/[id]` — detail

### Data
- `GET /api/repair/modifications/{modificationId}` → `ModificationDto`. 404 → not-found state "Not found or not in your depots".
- `useShellTitle(modificationNo)`; never show the guid.
- Notes: `GET /api/repair/modifications/{modificationId}/notes` → `CaseNoteDto[]` (oldest first).
- Attachments: `GET /api/repair/attachments?ownerType=MODIFICATION&ownerId={modificationId}` → `AttachmentDto[]`.
- History tab: `GET /api/repair/modifications/{modificationId}/audit` → `RepairAuditResponse` (`entries[]`: `at`, `actorName`, `action`,
  `summary`, `reason`, `changes[]`). Load when the tab opens.

### Layout
- Header: `title`; pills: type label, status badge, priority badge (`priority`, from the case; link "Change on the case" →
  `/repair/{repairCaseId}`; the case page owns `PUT /cases/{caseId}/priority`).
- Sub-title: `containerNo` · owner (code + name) · `caseNo` link.
- Metrics: Estimate (`estimateNo` link + `estimateStatus` + amount as in the list) · Requested (`createdAt`, `createdByName`) ·
  Work order (`woNo` link → `/work-orders/{workOrderId}` of prompt 13; "—" when null).
- Details card: `description`, `justification`, `remarks`.
- Class card (only when `classRequired`): `classSocietyCode` (label from code list `CLASS_SOCIETY`), `classSubmittedAt`, `classApprovalRef`,
  `classApprovedAt`.
- Outcome card (when any is set): `approvedAt`, `startedAt`, `completedAt`, `certifiedAt`, `certificateNo`, `dataPlateUpdated` (Yes / No),
  `closeReason` (REJECTED / CANCELLED).
- Progress line from the dates (Proposed `createdAt` → Class submitted → Class approved → Approved → Started → Completed → Certified); skip
  class steps when `classRequired` is false.
- Tabs: Notes · Attachments · History.

### Statuses and actions (from `RepairModifications`; the API answers 422 `STATE` when refused)
| Status | Actions offered |
|---|---|
| `PROPOSED` | Edit (all fields incl. class) · Create estimate (when `estimateId` is null) · Send to class (when `classRequired`) · Approve (when `classRequired` is false) · Reject · Cancel |
| `CLASS_REVIEW` | Edit (class fields locked) · Create estimate (when `estimateId` is null) · Record class approval (when `classApprovedAt` is null) · Approve (when `classApprovedAt` is set) · Reject · Cancel |
| `APPROVED` | Edit (class fields locked) · Start · Cancel |
| `IN_PROGRESS` | Complete · Cancel |
| `COMPLETED` | Certify · Print certificate |
| `CERTIFIED` | Print certificate |
| `REJECTED`, `CANCELLED` | none (read-only; notes still allowed) |

Notes and attachments: every status.

**Approve** is enabled only when `estimateStatus` is `APPROVED` or `PARTIALLY_APPROVED` and (`classRequired` is false or `classApprovedAt`
is set). Otherwise keep it visible but disabled with the reason: "The owner approves the estimate first (estimate is {estimateStatus})" or
"Class approval comes first". The API still decides: show its 422 title.

**Complete** needs the work order COMPLETED; the DTO does not carry the work-order status — keep the button enabled and show the 422 title
("Work order WO-… is IN_PROGRESS: complete it first") with a link to the work order.

### Action calls
All actions: `POST /api/repair/modifications/{modificationId}/<action>` with `ModificationActionRequest`; the answer is the new
`ModificationDto` → replace the cached record (and its `rowVersion`). Disable the button while the call runs; no auto-retry.
| Button | Route | Body (besides `rowVersion`) | Dialog |
|---|---|---|---|
| Create estimate | `/estimate` | — | Confirm "Create the DRAFT modification estimate?" then offer "Open estimate" (`/estimates/{estimateId}`, prompt 12's estimate page; price, send and record the owner's decision there) |
| Send to class | `/class-submit` | `classSocietyCode` (prefilled from the record; picker = code list `CLASS_SOCIETY`) | yes |
| Record class approval | `/class-approve` | `classApprovalRef` (required) | yes |
| Approve | `/approve` | — | confirm |
| Start | `/start` | `qcRequired` (checkbox, default ticked) | yes; then show `woNo` link |
| Complete | `/complete` | — | confirm |
| Certify | `/certify` | `certificateNo` (required), `dataPlateUpdated` (checkbox) | yes |
| Reject | `/reject` | `reason` (required, ≤ 500) | yes |
| Cancel | `/cancel` | `reason` (required, ≤ 500) | yes |

**Edit** (`PUT /api/repair/modifications/{modificationId}`, `UpdateModificationRequest`): `rowVersion`, `title` (required), `description`,
`justification`, `classRequired`, `classSocietyCode`, `remarks`. Allowed while PROPOSED, CLASS_REVIEW, APPROVED. After PROPOSED send the
class fields unchanged (inputs read-only): a change answers 422 `STATE`. Open as a dialog or inline form on the detail page; no separate route.

**Print certificate**: `GET /api/repair/modifications/{modificationId}/certificate` (`application/pdf`; 422 when not COMPLETED / CERTIFIED).
Open in a new tab (blob URL, file name from `Content-Disposition`). Hide the button in other statuses.

**Notes** (#30): `POST /api/repair/modifications/{modificationId}/notes` with `AddNoteRequest { note }` — **no rowVersion**; the answer is
the full `CaseNoteDto[]`: replace the list. Show `note`, `createdByName` (fallback "—"), `occurredAt`. The same note shows on the case
timeline (`sourceType` MODIFICATION) — nothing to do here. 400 → error under the box.

**Attachments** (#30): upload with `POST /api/repair/attachments` (multipart: `file`, `ownerType=MODIFICATION`, `ownerId={modificationId}`,
`kind` = `PHOTO` or `DOCUMENT` (or `CERTIFICATE` for the class certificate), optional `stage` BEFORE / DURING / AFTER, `caption`,
`clientRef` uuid per file). Thumbnails from `GET /api/repair/attachments/{attachmentId}/content`. Hide / unhide
(`POST …/{attachmentId}/hide` with reason; `POST …/unhide?rowVersion=`). Delete (`DELETE …/{attachmentId}?rowVersion=`) only shown for a
file the user just added; a 422 says the record is past draft — show it. Hidden files are flagged (`hiddenAt`, `hiddenReason`).

### Errors to handle
| Answer | Where | What the page does |
|---|---|---|
| 400 (`errors`) | create, edit, actions (`reason`, `certificateNo`, `classApprovalRef`, `classSocietyCode`, `modificationTypeCode`, `repairCaseId`) | message under the field; others above the form |
| 404 | GET, actions | not-found state (other depot = 404 under D8) |
| 409 `concurrency_conflict` | edit, actions | "Someone changed this", Reload, keep what was typed |
| 409 `NO_SERIES` | create, `/estimate`, `/start` | show the title ("set up the number series") |
| 422 `STATE` | actions, edit, certificate PDF | title beside the action |
| 403 | any | "You do not have permission for this" (a write naming another depot also 403) |

### Permissions (seam)
`can('repair.modification.view')`: pages, notes list, attachments list, history, certificate PDF.
`can('repair.modification.manage')`: New, Edit, every action button, add note, upload / hide / delete files.
The estimate link opens even without `repair.estimate.*`; the estimate page handles its own 403.

## 4. `/modification/new` — propose

### Form (`CreateModificationRequest`)
| Field | Input | Rule |
|---|---|---|
| Source | Toggle "Open case" / "Box in depot" | one of `repairCaseId` / `equipmentVisitId` is required (400 on `repairCaseId` otherwise) |
| `repairCaseId` | Case picker: `GET /api/repair/cases?status=OPEN_ALL&q=<typed>&branchId=<depot>&pageSize=20` (show `caseNo`, `containerNo`, `caseKind`, `status`, owner) | case must be open (422 `STATE` if closed) |
| `equipmentVisitId` | Visit picker: `GET /api/repair/intake/visits?status=IN_DEPOT&containerNo=<prefix>&branchId=<depot>&pageSize=20` (show `containerNo`, `isoCode`, `ownerPartyCode`, `inAt`) | the server opens a MODIFICATION case for the visit; when the box already has an open case, the picker says "Box has case CASE-… open: use it" (check with the case list for that container) |
| `modificationTypeCode` | Radio chips from code list `MODIFICATION_TYPE` | required |
| `title` | text | required |
| `description`, `justification`, `remarks` | text areas | optional |
| `classRequired` | checkbox | — |
| `classSocietyCode` | picker from code list `CLASS_SOCIETY`, shown when `classRequired` | optional at create; required at `class-submit` |
| `ownerPartyCode` | prefilled (read-only text) from the picked case / visit; "Change" opens party search `GET /api/master/parties?Search=` | optional; empty = the case's owner |
| `clientRef` | `crypto.randomUUID()` made **once per form open** | same key again = same modification (safe retry) |

No cost, no priority (#30). Depot: the record's depot comes from the case / visit; the pickers list the header depot only (all the user's
depots when "All depots" is picked; then show a Depot column).
Attachments on the form: keep the drop zone, hold the files in the browser and upload them **after** create answers (owner type
MODIFICATION, the new `modificationId`). If an upload fails, open the detail anyway and show "n files not uploaded — add them on the
Attachments tab".
Submit: `POST /api/repair/modifications` → `ModificationDto` → `router.replace('/modification/{modificationId}')`. Sidebar summary shows
type, title, container, case / "new case", class — no cost.

## 5. Mock

In `src/lib/api/mock/` (same shapes as the contract; `scripts/contract-check.ts` covers each):
- Fixtures: ≥ 40 modifications over 2 active depots, every status present, some with `classRequired`, some with an estimate in each of
  DRAFT / SENT / APPROVED / PARTIALLY_APPROVED, some with a work order; `priority` copied from the mock case; `createdByName` filled;
  amounts in THB and a few in USD. Link them to existing mock cases (`repairCaseId`, `caseNo`, `containerNo`).
- Routes: `GET /modifications` (q, status, open, branchId, containerNo prefix, repairCaseId, paging, the 9 sort fields, 400 on an unknown
  sort), `GET /modifications/{id}` (404), `POST /modifications` (400 field errors as above; `clientRef` replay returns the first record;
  a visit makes a new MODIFICATION case in the mock), `PUT /modifications/{id}` (status + class-field rule → 422 `STATE`; stale →
  409 `concurrency_conflict`; missing `rowVersion` → 400), all 9 actions with the transition table of §3 and the same 422 titles,
  `/approve` checking estimate status and class, `/start` setting `workOrderId` / `woNo`, `/complete` refusing until the mock work order is
  COMPLETED (toolbar or fixture flag), `GET/POST …/notes` (POST answers the whole list), `GET …/audit` (entries per action),
  `GET …/certificate` (a small valid PDF, `application/pdf`; 422 unless COMPLETED / CERTIFIED).
- Attachments routes for owner type `MODIFICATION` (shared with other areas: extend, do not fork).
- Code lists `MODIFICATION_TYPE` (CONVERSION, DOOR, FLOOR, LINING, MARKING, VENT) and `CLASS_SOCIETY` (3 values) in the Platform shape.
- D8 rules as prompt 10: `depotmgr` sees one depot's modifications; another depot's id → 404.

## 6. Tests

1. Repo: `http/modifications.ts` builds the right query (q, open, sort) and sends `rowVersion` on PUT and every action, none on notes.
2. Action matrix: for each of the 8 statuses the detail offers exactly the buttons of §3 (pure function `modificationActions(dto)`; test it).
3. Approve guard: disabled with the right text for estimate DRAFT / SENT, class not approved; enabled for APPROVED and PARTIALLY_APPROVED.
4. Money: list value sums per currency, never across currencies.
5. Create: one `clientRef` per form open; a resubmit after a network error reuses it.
6. Contract-check: every new mock answer conforms to `ModificationDto`, `PagedResultOfModificationDto`, `CaseNoteDto[]`,
   `RepairAuditResponse`, `AttachmentDto`.
7. Permission: `surveyor` (no modification rights) sees no Modification menu; `manager` sees New and the action bar.

### Acceptance — mock mode (user `owner`, then `manager`, then `depotmgr`)
1. `/modification`: paged list, "Open only" on; type `MSKU` → rows narrow; sort by Mod no. both ways; status filter CERTIFIED shows
   certified rows; switching the depot refetches.
2. New → "Box in depot" → pick a box → type DOOR, title "Add lockbox", class required, society picked → Submit → detail opens with
   status PROPOSED and a new case number.
3. Create estimate → link opens the estimate page. In the mock, set that estimate to APPROVED (toolbar or fixture) → reload.
4. Send to class → CLASS_REVIEW; Approve is disabled ("Class approval comes first") → Record class approval (ref "BV-123") → Approve →
   APPROVED.
5. Edit: change the title → saved; the class fields are read-only. Open the same record in a second tab, save there, then save here →
   "Someone changed this" with Reload, typed text kept.
6. Start (QC ticked) → IN_PROGRESS with a WO link. Complete → 422 text about the work order. Mark the mock WO COMPLETED → Complete →
   COMPLETED. Print certificate opens a PDF. Certify (no. "MC-0001", data plate ticked) → CERTIFIED.
7. Notes: add two notes → shown oldest first with the author. Attachments: upload a photo (stage AFTER) → thumbnail; hide it with a reason.
8. History tab lists the actions above in order.
9. Another record: Reject with an empty reason → error under the field; with a reason → REJECTED, read-only.
10. `depotmgr`: only its depot's rows; another depot's modification by URL → not-found state.

### Acceptance — real API (local backend, SCT-TEST tenant, logins `@sct-test.example` as in RESULT_01)
Steps 1–9 with a box in depot at an SCT-TEST depot. The estimate is approved on the estimate page (prompt 12: send, record the owner's
approval); the work order is completed on the work-order page (prompt 13). If a step cannot be done (no number series, no box in depot),
write it in the RESULT file — never use a real customer's login.

## 7. Out of scope / later
- Changing the priority here: done on the case page (#30 uses the case's priority).
- Estimate pricing, sending and the owner's decision: estimate pages (prompt 12). Work order labour / QC: prompt 13.
- Dashboard "pending approvals" card using modifications: prompt 27.
- Early / rough cost on the proposal: dropped (#30).

## 8. Backend gaps found
| Id | What | Page meanwhile |
|---|---|---|
| 24-1 | No counts / value summary for modifications (`GET /modifications/summary` like `/intake/visits/summary`): the stats cards can only count the loaded page | Stats "on this page" |
| 24-2 | `createdAt` is not a sort field of `GET /modifications` (list is latest first, but "Requested" cannot be sorted) | Column not sortable |
| 24-3 | `ModificationDto` has no `workOrderStatus`: the page cannot tell when "Complete" will be accepted | Button enabled; 422 text shown |
| 24-4 | The contract documents no 400 on the modification writes (the server sends 400 field errors: `INVALID` → `errors`), and no 409 `NO_SERIES` code on create | Handle 400 / 409 as §3 anyway |
| 24-5 | `POST /attachments` `ownerType` is a plain string in the contract (the server accepts `MODIFICATION`, `INCIDENT`, `CLEANING_JOB`, …): no enum to type it | Constant `"MODIFICATION"` in the repo |
