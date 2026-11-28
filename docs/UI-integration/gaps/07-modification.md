# 07 — Modification: UI ↔ Repair API gaps

Container modifications (REPAIR_MOD): a change to the box's build (conversion, door, floor, lining, marking, vent …), priced by its own MODIFICATION
estimate, optionally class-approved, done by a MODIFICATION work order, then certified. Pages: `/modification`, `/modification/[id]`, `/modification/new`.
API: `/api/repair/modifications/*`. Phase B, group C — 2026-11-28. Contract = `openapi/repair-api.json`; flow from `RepairModifications` (doc 03 P10c).

**API state machine (`status`)**: `PROPOSED` → `/estimate` (DRAFT MODIFICATION estimate on the case: priced, sent and owner-approved on the estimate
screens) → [`classRequired`] `/class-submit` (`classSocietyCode`) → `CLASS_REVIEW` → `/class-approve` (`classApprovalRef`) → `/approve` (estimate
APPROVED / PARTIALLY_APPROVED, class passed when required) → `APPROVED` → `/start` (MODIFICATION work order, `qcRequired` default true) → `IN_PROGRESS`
→ `/complete` (work order COMPLETED) → `COMPLETED` → `/certify` (`certificateNo`, `dataPlateUpdated`) → `CERTIFIED`. `/reject` (reason) from PROPOSED /
CLASS_REVIEW → `REJECTED`; `/cancel` (reason) from PROPOSED … IN_PROGRESS → `CANCELLED`. The UI's `pending | approved | in_progress | completed | rejected`
(and the seed's 5 statuses) are replaced by these. A modification always sits on a **repair case**: name `repairCaseId`, or `equipmentVisitId` and a
MODIFICATION case is opened.

Code lists (Platform `GET /api/master/code-lists/{categoryCode}`): `MODIFICATION_TYPE` (CONVERSION, DOOR, FLOOR, LINING, MARKING, VENT …),
`CLASS_SOCIETY`. Permissions (`GET /api/repair/access`): `repair.modification.view`, `repair.modification.manage`.

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M07-01 | `/modification` | Table from `modificationRepo.list()` (seed) | `GET /api/repair/modifications` · `ModificationDto[]` (filters `status`, `branchId`, `containerNo` exact, `repairCaseId`; newest first, at most 500) | RESHAPE | Async load per depot | Bare array capped at 500, not `PagedResult` — page it or document the cap | M |
| G-M07-02 | `/modification` | Reference `MOD-2026-…` as route id | `modificationNo` · `modificationId` (guid) | RESHAPE | Show `modificationNo`; route `/modification/{modificationId}` | — | S |
| G-M07-03 | `/modification` | Equipment | `containerNo` | EXISTS | — | — | S |
| G-M07-04 | `/modification` | Customer (seed customer code) | `ownerPartyCode` (the box owner, from the case unless sent) | RESHAPE | Column "Owner", name via `GET /api/master/parties/{partyCode}` | — | S |
| G-M07-05 | `/modification` | Type (5 seed labels) | `modificationTypeCode` · `MODIFICATION_TYPE`; plus `title` | RESHAPE | Type label from the code list; show `title` as the main text | — | S |
| G-M07-06 | `/modification` | "Est. Cost" column | Not on `ModificationDto`; the linked estimate has `totalAmount`, `approvedAmount`, `currencyCode` (`GET /api/repair/estimates/{estimateId}` one call per row) | MISSING | Show the estimate amount and currency | Add `estimateStatus`, `estimateTotal`, `approvedAmount`, `currencyCode` to `ModificationDto` | S |
| G-M07-07 | `/modification` | Status badge (pending / approved / in_progress / completed / rejected) | `status` PROPOSED, CLASS_REVIEW, APPROVED, IN_PROGRESS, COMPLETED, CERTIFIED, REJECTED, CANCELLED | RESHAPE | Badge per API status (no more folding PROPOSED + CLASS_REVIEW into "pending") | Enum not in the OpenAPI | S |
| G-M07-08 | `/modification` | "Requested" date | Not on the DTO (entity has `CreatedAt`) | MISSING | Show the created date | Add `createdAt` (and `createdBy`) to `ModificationDto` | S |
| G-M07-09 | `/modification` | Status filter (5 UI values) | `?status=` | RESHAPE | Options = API statuses (+ "open" = PROPOSED … COMPLETED) | Add `open=true` like cleaning / incidents | S |
| G-M07-10 | `/modification` | Search over reference, equipment, customer | `containerNo` (exact) only | RESHAPE | Client-side filter on loaded rows | `containerNo` prefix + `q` (modificationNo, title, owner) | S |
| G-M07-11 | `/modification` | Stats: Pending approval / In progress / Completed / Total value | Counts from the list; value needs G-M07-06 | RESHAPE | Pending = PROPOSED + CLASS_REVIEW, In progress = APPROVED + IN_PROGRESS, Done = COMPLETED + CERTIFIED; value once G-M07-06 exists | — | S |
| G-M07-12 | `/modification` | Row action "Edit" (no-op) | No update route | MISSING | Edit title / description / justification / class / remarks while PROPOSED | `PUT /api/repair/modifications/{modificationId}` (`rowVersion`; PROPOSED only) | S |
| G-M07-13 | `/modification` | Row action "Approve" (no-op) | `POST …/{modificationId}/approve` — refused (422) until the estimate is owner-approved and class passed | RESHAPE | Remove from the row menu; approve on the detail when allowed (G-M07-27) | — | S |
| G-M07-14 | `/modification` | Pagination (fixed page 1) | Not paged (G-M07-01) | RESHAPE | Client paging until the API pages | see G-M07-01 | S |
| G-M07-15 | `/modification` | "New Request" button always shown; no depot picker | `repair.modification.manage` per branch in `GET /api/repair/access`; `?branchId=` | RESHAPE | Depot picker; show New only with manage permission | — | S |
| G-M07-16 | `/modification/[id]` | Detail by reference; "Did you mean" nearest reference | `GET /api/repair/modifications/{modificationId}` · `ModificationDto` | RESHAPE | Load by guid; drop the suggestion (UI-ONLY) | 404 not documented | S |
| G-M07-17 | `/modification/[id]` | Title = type, subtitle container · customer | `title`, `modificationTypeCode`, `containerNo`, `ownerPartyCode` | RESHAPE | Title = `title`; type pill; container · owner | — | S |
| G-M07-18 | `/modification/[id]` | Priority pill "high" (hard-coded) | None on a modification; the case has `priority` (`GET /api/repair/cases/{repairCaseId}`) | UI-ONLY | Drop, or show the case's priority | Ask the owner | S |
| G-M07-19 | `/modification/[id]` | Metrics: Estimated Cost / Opened / Estimator | Cost → G-M07-06; Opened → G-M07-08; estimator = `EstimateDto.estimatorUserId` | RESHAPE | Metrics: estimate total (status), created, estimate no. (`estimateNo` link) | see G-M07-06 / 08 | S |
| G-M07-20 | `/modification/[id]` | Details: equipment, customer, opened, completed, type, class society, cost | `containerNo`, `ownerPartyCode`, `completedAt`, `modificationTypeCode`, `classRequired`, `classSocietyCode`, `classSubmittedAt`, `classApprovalRef`, `classApprovedAt` | RESHAPE | Add a "Class" block (required?, society, submitted, approval ref, approved) | — | S |
| G-M07-21 | `/modification/[id]` | Description; "Business Justification" (hard-coded) | `description`, `justification` | EXISTS | From the API | — | S |
| G-M07-22 | `/modification/[id]` | (nothing) links to case, estimate, work order | `repairCaseId` / `caseNo`, `estimateId` / `estimateNo`, `workOrderId` / `woNo` | EXISTS | Links to the case, the estimate (to price / send / record the owner's approval) and the work order | — | S |
| G-M07-23 | `/modification/[id]` | (nothing) outcome facts | `approvedAt`, `startedAt`, `completedAt`, `certifiedAt`, `certificateNo`, `dataPlateUpdated`, `closeReason`, `remarks` | EXISTS | Show them | — | S |
| G-M07-24 | `/modification/[id]` | "Comments & Discussion" + "Post Comment" | No comments on a modification | UI-ONLY | Drop, or keep notes in `remarks` | Ask the owner | S |
| G-M07-25 | `/modification/[id]` | "Requested By" (hard-coded) | Not on the DTO | MISSING | Show who proposed it | `createdBy` + name on `ModificationDto` (with G-M07-08) | S |
| G-M07-26 | `/modification/[id]` | "Timeline" (3 hard-coded events) | No timeline / audit route; dates on the DTO; case milestones in `GET /api/repair/cases/{caseId}` and `GET /api/repair/cases/{caseId}/audit` | RESHAPE | Timeline from the DTO dates (proposed, class submitted / approved, approved, started, completed, certified) | Add `GET /api/repair/modifications/{modificationId}/audit` like cleaning / PTI | S |
| G-M07-27 | `/modification/[id]` | "Approve" (PROPOSED / CLASS_REVIEW) | `POST …/approve` · `ModificationActionRequest { rowVersion }`; 422 until estimate approved and class passed | RESHAPE | Enabled only when the estimate is APPROVED / PARTIALLY_APPROVED and (`!classRequired` or `classApprovedAt`); otherwise say what is missing | needs `estimateStatus` (G-M07-06) | S |
| G-M07-28 | `/modification/[id]` | "Reject" | `POST …/reject` · `{ rowVersion, reason }` (PROPOSED / CLASS_REVIEW) | EXISTS | Reason dialog | — | S |
| G-M07-29 | `/modification/[id]` | "Edit" button | No update route | MISSING | as G-M07-12 | `PUT /api/repair/modifications/{modificationId}` | S |
| G-M07-30 | `/modification/[id]` | (no action) raise the estimate | `POST …/estimate` → `estimateId`, `estimateNo` (PROPOSED / CLASS_REVIEW, once) | EXISTS | "Create estimate" then open the estimate editor (area 02) | — | S |
| G-M07-31 | `/modification/[id]` | (no action) class society steps | `POST …/class-submit` (`classSocietyCode`), `POST …/class-approve` (`classApprovalRef`) | EXISTS | Buttons when `classRequired` | — | S |
| G-M07-32 | `/modification/[id]` | (no action) start the work | `POST …/start` (`qcRequired`, default true) → `workOrderId`, `woNo` | EXISTS | "Start" (APPROVED) with a QC checkbox; link to the work order | — | S |
| G-M07-33 | `/modification/[id]` | (no action) complete and certify | `POST …/complete` (work order COMPLETED), `POST …/certify` (`certificateNo`, `dataPlateUpdated`) | EXISTS | "Complete" (IN_PROGRESS), "Certify" dialog (COMPLETED) | — | S |
| G-M07-34 | `/modification/[id]` | (no action) cancel | `POST …/cancel` (reason; PROPOSED … IN_PROGRESS) | EXISTS | Cancel with reason | — | S |
| G-M07-35 | `/modification/[id]` | "Attachments" (2 hard-coded files) | Attachments accept `REPAIR_CASE`, `ESTIMATE`, … — not `MODIFICATION`: `GET /api/repair/attachments?ownerType=REPAIR_CASE&ownerId={repairCaseId}` | RESHAPE | Show / add the case's files | Or add owner type `MODIFICATION` (Ask the owner) | S |
| G-M07-36 | `/modification/[id]` | Errors | problem+json 400, 403, 404, 409 (`rowVersion`), 422 `STATE` | RESHAPE | Show the problem title; reload on 409 | Only 400 documented; add 403 / 404 / 409 / 422 | S |
| G-M07-37 | `/modification/new` | "Equipment Number" free text | `equipmentVisitId` (box IN_DEPOT, opens a MODIFICATION case) or `repairCaseId` (existing open case) | RESHAPE | Picker: visits `GET /api/repair/intake/visits?status=IN_DEPOT&containerNo=` or cases `GET /api/repair/cases?containerNo=&status=OPEN_ALL` | — | S |
| G-M07-38 | `/modification/new` | "Customer" (5 hard-coded liners, required) | `ownerPartyCode` optional (default = the case's owner) | RESHAPE | Optional owner override via party search `GET /api/master/parties`, prefilled from the visit / case | — | S |
| G-M07-39 | `/modification/new` | Type radios (7 hard-coded: heating, valve, …, other) | `modificationTypeCode` · `MODIFICATION_TYPE` | RESHAPE | Radios from the code list | — | S |
| G-M07-40 | `/modification/new` | (missing) title | `title` (required) | RESHAPE | Add a title field | — | S |
| G-M07-41 | `/modification/new` | Description (required), Business Justification | `description` (optional), `justification` | EXISTS | — | — | S |
| G-M07-42 | `/modification/new` | (missing) class approval | `classRequired`, `classSocietyCode` (`CLASS_SOCIETY`) | RESHAPE | "Class approval required" + society picker | — | S |
| G-M07-43 | `/modification/new` | "Estimated Cost ($)" input | No field: the cost is the MODIFICATION estimate (priced from the REPAIR tariff) | UI-ONLY | Drop; price on the estimate after `/estimate` | — | S |
| G-M07-44 | `/modification/new` | Priority normal / high / urgent | None on a modification | UI-ONLY | Drop (or set the case priority) | Ask the owner | S |
| G-M07-45 | `/modification/new` | (missing) remarks | `remarks` | RESHAPE | Add | — | S |
| G-M07-46 | `/modification/new` | Attachments drag & drop | `POST /api/repair/attachments` (multipart) — owner type `REPAIR_CASE` after create | RESHAPE | Upload after the create returns `repairCaseId` | see G-M07-35 | S |
| G-M07-47 | `/modification/new` | "Submit Request" saves nothing; summary sidebar with cost / priority | `POST /api/repair/modifications` · `CreateModificationRequest` → `ModificationDto`; 400 field errors, 422 (case closed), `NO_SERIES` | RESHAPE | Post, then open `/modification/{modificationId}`; sidebar without cost / priority | No `clientRef`: a retried create makes a second modification (cleaning / PTI / incidents have one) | S |

## API with no screen
- `POST /api/repair/modifications/{modificationId}/estimate`, `/class-submit`, `/class-approve`, `/start`, `/complete`, `/certify`, `/cancel` — every
  step after "proposed" has no button today (G-M07-30 … 34 add them).
- The MODIFICATION estimate and work order themselves live on the estimate / work-order routes (areas 02 and 13): the modification page links there.
- `GET /api/repair/modifications?repairCaseId=` — modifications of a case: a tab on the case page (area 02).

## Ask the owner
1. **Comments & discussion** (G-M07-24): drop, or should modifications (and estimates?) get a notes timeline like incidents (`/notes`)?
2. **Priority** (G-M07-18/44): drop, or use the case's priority?
3. **Attachments** (G-M07-35): keep them on the case, or add owner type `MODIFICATION`?
4. **Modification certificate PDF**: not printed today (P10c open item). Needed, like the cleaning / PTI certificates?
5. **Estimated cost at request time** (G-M07-43): enough to show the estimate amount once priced, or a rough figure on the proposal too?
