# 03 survey — gap analysis (Phase B, group B)

Container surveys: the list, one survey, the printable PTI certificate and the "new survey" form. Pages: `/survey`, `/survey/[id]`,
`/survey/[id]/certificate`, `/survey/new`. Date 2026-11-28.

## The API model the pages must follow

- **Survey** (`SurveyDto`, `surveyNo` from REPAIR_SUR): `status` DRAFT → COMPLETED (or CANCELLED from DRAFT); a COMPLETED survey is corrected by
  `POST /surveys/{id}/supersede` (new DRAFT; the old one becomes SUPERSEDED when the copy completes).
- **Type** = `surveyTypeCode` from the Platform code list SURVEY_TYPE: GATE_IN, GATE_OUT, ON_HIRE, OFF_HIRE, PERIODIC, PRE_TRIP, POST_REPAIR.
  A reefer **PTI is its own module** (`/api/repair/pti/jobs`, certificate there), not a survey with a "pti" type.
- **Outcome** (set at complete, not at create): NO_DAMAGE, DAMAGED, CLEANING_ONLY, TOTAL_LOSS, INCONCLUSIVE + `isServiceable` +
  `proposedConditionCode` / `proposedGradeCode` (they set the visit; DAMAGED may open the damage case).
- **Flow**: `POST /surveys` (DRAFT, checklist questions copied in) → `PUT /surveys/{id}/answers` (per item PASS / FAIL / NA + measurement; server
  computes `iiclVerdict` ACCEPTABLE / MUST_REPAIR / NO_THRESHOLD) → `POST /surveys/{id}/damages` (CEDEX lines) → photos (`POST /attachments`,
  ownerType SURVEY / SURVEY_ITEM / SURVEY_DAMAGE) → `POST /surveys/{id}/complete`.
- The surveyor is the caller (`surveyorUserId`); an outside surveyor is `thirdPartySurveyor`, the owner's is `ownerSurveyorName`.

## UI outcome → API

| UI outcome / status | API |
|---|---|
| pass | outcome NO_DAMAGE, `isServiceable` true |
| pass_with_notes ("conditional") | NO_DAMAGE or CLEANING_ONLY with remarks / pre-existing damage lines (`isPreExisting`), serviceable |
| must_repair | DAMAGED, `isServiceable` false (opens / feeds the damage case) |
| reject | TOTAL_LOSS (or DAMAGED + not serviceable) |
| "pending" / "in_progress" (list status) | `status` DRAFT (no outcome yet) |
| "passed / failed / conditional" (list status) | `status` COMPLETED + `outcome` — status and outcome are two columns |

## Rows

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size |
|---|---|---|---|---|---|---|---|
| G-M03-01 | `/survey` | Table of surveys from the seed | `GET /api/repair/surveys` (`repairCaseId`, `equipmentVisitId`, `containerNo` prefix, `status`) → `SurveyDto[]`, at most 200 | RESHAPE | Load from the API; real paging | Make `GET /surveys` paged (`PagedResult<SurveyDto>`, `page`, `pageSize`, `totalCount`) and add `branchId`, `surveyTypeCode`, `outcome`, date-range filters | M |
| G-M03-02 | `/survey` | Column "Survey #" `SUR-2026-0001`, row → `/survey/SUR-…` | `SurveyDto.surveyNo`, `surveyId` | RESHAPE | Show `surveyNo`, route by `surveyId` (guid); drop `nextReference` | — | S |
| G-M03-03 | `/survey` | Column "Equipment" | `SurveyDto.containerNo`, `isoCode`, `equipmentCategory` | EXISTS | — | — | S |
| G-M03-04 | `/survey` | Column "Customer" (actually shows the container type) | Not on `SurveyDto` (owner is on the visit / case) | MISSING | Show the box owner | Add `ownerPartyCode` (from the visit / case) to `SurveyDto` | S |
| G-M03-05 | `/survey` | Column "Type" (DRY / TANK / REEFER) | `SurveyDto.surveyTypeCode` (labels: Platform `GET /api/master/code-lists/SURVEY_TYPE`); category = `equipmentCategory` | RESHAPE | "Type" = survey type; category as a second small column | — | S |
| G-M03-06 | `/survey` | Status pending / in_progress / passed / failed / conditional | `SurveyDto.status` DRAFT / COMPLETED / CANCELLED / SUPERSEDED + `outcome` + `isServiceable` | RESHAPE | Two columns: Status and Outcome (table above); filter by `status` | Enums in OpenAPI | S |
| G-M03-07 | `/survey` | Column "Surveyor" (`SRV-001`) | `SurveyDto.surveyorUserId` (guid), `thirdPartySurveyor`, `ownerSurveyorName` | MISSING | Show the surveyor's name, or the third-party name | Add `surveyorName` to `SurveyDto` | S |
| G-M03-08 | `/survey` | Column "Date" | `SurveyDto.performedAt`, `completedAt` | EXISTS | Show `performedAt` (draft: created / "not done") | — | S |
| G-M03-09 | `/survey` | Stats cards Total / Pending / In progress / Completed (click = filter) | Counts only from the capped list | RESHAPE | Two cards: Draft, Completed (+ Cancelled); counts from `totalCount` once paged | (G-M03-01 `totalCount` per status filter) | S |
| G-M03-10 | `/survey` | Search box (reference, equipment, customer) | `containerNo` prefix only | MISSING | One search sent to the API | Add `q` (surveyNo or containerNo) to `GET /surveys` | S |
| G-M03-11 | `/survey` | Row action "Edit Survey" → `/survey/{id}/edit` (page does not exist) | DRAFT: `PUT /surveys/{id}/answers`, `POST/PUT/DELETE /surveys/{id}/damages`; COMPLETED: `POST /surveys/{id}/supersede` | RESHAPE | "Continue" on DRAFT opens the survey form on the existing draft; "Correct" on COMPLETED calls supersede and opens the new draft | — | M |
| G-M03-12 | `/survey` | Row action "Generate Report" | `GET /api/repair/surveys/{surveyId}/pdf` | EXISTS | Open the PDF | Type the PDF response in the OpenAPI | S |
| G-M03-13 | `/survey` | Row action "Create Cleaning Job" | `POST /api/repair/cleaning/jobs` (`CreateCleaningJobRequest` with `equipmentVisitId` or `repairCaseId`) | EXISTS | Pass the survey's `equipmentVisitId` / `repairCaseId`; outcome CLEANING_ONLY suggests it | — | S |
| G-M03-14 | `/survey` | Row action "Create Repair Job" | `POST /surveys/{id}/complete` with DAMAGED may open the case itself; else `POST /cases` (`equipmentVisitId`) then `POST /estimates` with `surveyId` | RESHAPE | Show "Open repair case" only when the survey is COMPLETED and has no `repairCaseId`; estimate starts from the survey (damage lines copied) | — | S |
| G-M03-15 | `/survey` | Row action "Delete" | `POST /surveys/{id}/cancel` (`reason`, `rowVersion`) — DRAFT only; no delete | RESHAPE | "Cancel" with a reason, DRAFT only | — | S |
| G-M03-16 | `/survey/[id]` | Loads by reference; not-found with Levenshtein suggestion | `GET /api/repair/surveys/{surveyId}` → `SurveyDetailDto` (`survey`, `items`, `damages`, `dimensionUnit`) | RESHAPE | Load by guid; plain 404 | Document 404 on `GET /surveys/{surveyId}` | S |
| G-M03-17 | `/survey/[id]` | Title = type, pill = outcome PASSED / CONDITIONAL / MUST REPAIR / REJECTED | `surveyTypeCode`, `status`, `outcome`, `isServiceable` | RESHAPE | Title = type label; pills = status + outcome + serviceable | — | S |
| G-M03-18 | `/survey/[id]` | Toolbar "Edit" | DRAFT answers / damages; COMPLETED → `supersede` | RESHAPE | As G-M03-11 | — | S |
| G-M03-19 | `/survey/[id]` | Toolbar "Print Report" + "Download PDF" | `GET /surveys/{id}/pdf` (depot's document language) | EXISTS | One "PDF" button (print from the PDF) | (typed PDF response) | S |
| G-M03-20 | `/survey/[id]` | Metrics: outcome, surveyor id, depot code | `outcome`; surveyor (G-M03-07); `SurveyDto.branchId` → Platform `GET /api/branches/{branchId}` (code / name) | RESHAPE | Depot = branch name (cache branches once) | — | S |
| G-M03-21 | `/survey/[id]` | "Tank Details": survey #, container, container type, depot | `surveyNo`, `containerNo`, `isoCode`, `equipmentCategory`, `branchId` | EXISTS | Rename the card "Container" (not only tanks) | — | S |
| G-M03-22 | `/survey/[id]` | Previous cargo "Methanol" / next cargo "Palm Oil" (mock) | Next cargo: cleaning job `nextCargoName` / `nextCargoUnNo` (`GET /cleaning/jobs?repairCaseId=`); previous cargo: nowhere | UI-ONLY / PHASE2 | Drop from the survey; show next cargo on the cleaning job. Previous (last) cargo of a tank → ask the owner | Possibly `lastCargoName` / `lastCargoUnNo` on the visit or survey (owner) | S |
| G-M03-23 | `/survey/[id]` | Survey result: type, surveyor, date | `surveyTypeCode`, surveyor, `performedAt`, `completedAt`, `remarks`, `proposedConditionCode`, `proposedGradeCode` | EXISTS | Add condition / grade proposed | — | S |
| G-M03-24 | `/survey/[id]` | Checklist results grouped external / internal / valves / testing, pass / fail / n.a., notes, x/y per group (mock) | `SurveyDetailDto.items[]`: `categoryCode`, `sequenceNo`, `labelEn`, `result` (PASS / FAIL / NA / null), `measurementValue`, `measurementUomCode`, `iiclVerdict`, `notes`, `isMandatory` | EXISTS | Group by `categoryCode`, summary per group from `result`; unanswered (null) shown as "not answered" | Category labels: `categoryCode` has no label — add `categoryLabelEn` or a code list name | S |
| G-M03-25 | `/survey/[id]` | (not shown) damage lines | `SurveyDetailDto.damages[]`: `damageLocationCode`, `componentCode`, `damageCode`, `proposedRepairCode`, `lengthCm/widthCm/depthCm`, `quantity`, `isPreExisting`, `responsibility`, `iiclVerdict` | MISSING (UI) | Add a "Damage lines" card (CEDEX + sizes in `dimensionUnit` + verdict) | — | S |
| G-M03-26 | `/survey/[id]` | Photos (5 labels, mock) | `GET /attachments?ownerType=SURVEY&ownerId=` (+ SURVEY_ITEM / SURVEY_DAMAGE), `photoAngle`, `contentUrl` | EXISTS | Real photos by angle; show missing required angles (checklist `requiredPhotoAngles`) | — | S |
| G-M03-27 | `/survey/[id]` | Linked jobs (REP-001234 repair, CLN-001234 cleaning — mock) | `SurveyDto.repairCaseId` → `GET /cases/{id}`; `GET /cleaning/jobs?repairCaseId=`; `GET /estimates?repairCaseId=` | RESHAPE | Linked = the case (caseNo, status) + its estimates / cleaning jobs; link by guid | Add `caseNo` to `SurveyDto` (avoid a call to show the link) | S |
| G-M03-28 | `/survey/[id]` | (not shown) complete / cancel a DRAFT | `POST /surveys/{id}/complete` (`CompleteSurveyRequest`), `POST /surveys/{id}/cancel` | MISSING (UI) | Buttons on a DRAFT survey | — | S |
| G-M03-29 | `/survey/[id]/certificate` | Print-friendly "Pre-Trip Inspection Certificate" built in the browser for a survey with type `pti` + outcome `pass` | `GET /api/repair/pti/jobs/{ptiJobId}/certificate` (PDF, PASSED PTIs only) — PTI is its own record | RESHAPE | Move under PTI (`/pti/[id]` → certificate PDF from the server); remove the browser-built certificate from surveys | Type the certificate PDF response | M |
| G-M03-30 | `/survey/[id]/certificate` | Certificate fields: ISO size-type, owner, refrigeration unit, refrigerant, setpoint range, ATP validity, depot, notes, surveyor signature, depot stamp | Server PDF; data from `UnitProfileDto` (`reeferRefrigerant`, `reeferSetpointMinC/MaxC`, `atpValidUntil`), container `reeferUnitModel`, PTI job | UI-ONLY | The PDF holds these; the page only opens it | — | S |
| G-M03-31 | `/survey/[id]/certificate` | Guard "only for pti + pass" | PTI certificate only for PASSED jobs (server) | RESHAPE | Show the button only on a PASSED PTI job | — | S |
| G-M03-32 | `/survey/new` | One form creates a finished survey (header + checklist + outcome) in one submit | `POST /surveys` (DRAFT) → `PUT /surveys/{id}/answers` → damages → photos → `POST /surveys/{id}/complete` | RESHAPE | Step 1 header creates the DRAFT (`clientRef`); the checklist is the server's copy (`items[]`); answers saved as the surveyor goes (autosave); "Complete" with outcome last | — | M |
| G-M03-33 | `/survey/new` | "New reference SUR-2026-00xx" | `surveyNo` at create | UI-ONLY | Drop the preview | — | S |
| G-M03-34 | `/survey/new` | Equipment picker over all equipment; `?equipmentId=` preset | `CreateSurveyRequest.equipmentVisitId` / `repairCaseId` / `containerNo`; boxes in depot `GET /intake/visits?status=IN_DEPOT&branchId=` | RESHAPE | Pick an in-depot visit (or the case); preset by `?visitId=` / `?caseId=` | — | S |
| G-M03-35 | `/survey/new` | Survey type on_hire / off_hire / periodic / pti | `surveyTypeCode` from `GET /api/master/code-lists/SURVEY_TYPE` | RESHAPE | Options from the code list; PTI is not a survey → link to "Order PTI" (`POST /pti/jobs`) | — | S |
| G-M03-36 | `/survey/new` | Surveyor picker (seed surveyors) | `surveyorUserId` = caller; `thirdPartySurveyor`, `ownerSurveyorName` | RESHAPE | Drop the picker; two optional text fields for an outside / owner surveyor | — | S |
| G-M03-37 | `/survey/new` | Depot picker (seed depots) | `CreateSurveyRequest.branchId`; allowed branches `GET /api/repair/access` | RESHAPE | Depot = the current branch (shell branch picker), not a free list | — | S |
| G-M03-38 | `/survey/new` | Performed date | `CompleteSurveyRequest.performedAt` | EXISTS | Send at complete (default now) | — | S |
| G-M03-39 | `/survey/new` | Cost (THB) per survey | No field; surveys are not billed (cleaning / PTI are, at SERVICE rates) | UI-ONLY | Drop (ask owner whether surveys are billed) | If yes: survey charge at a SURVEY_CHARGE_CODE SERVICE rate, like cleaning / PTI | M |
| G-M03-40 | `/survey/new` | Outcome picker in the header | `CompleteSurveyRequest.outcome` (NO_DAMAGE, DAMAGED, CLEANING_ONLY, TOTAL_LOSS, INCONCLUSIVE), `isServiceable`, `proposedConditionCode`, `proposedGradeCode` | RESHAPE | Outcome chosen at "Complete", after the checklist; plus serviceable + condition / grade | Enum in OpenAPI | S |
| G-M03-41 | `/survey/new` | Checklist from a local file by container type (`getChecklist(DRY/TANK/REEFER, isPti)`) | `GET /standards/checklists?surveyTypeCode=&equipmentCategory=&status=ACTIVE` → `GET /standards/checklists/{id}` (`items[]`, `requiredPhotoAngles[]`); the survey copies it (`SurveyDetailDto.items[]`) | RESHAPE | Optional checklist choice when more than one ACTIVE fits (`checklistTemplateId`), else the server picks; render `items` from the draft | — | S |
| G-M03-42 | `/survey/new` | Per item pass / fail / na radio, notes required on fail, dimension (cm) | `SurveyAnswerRequest` (`checklistItemId`, `result` PASS / FAIL / NA, `measurementValue`, `notes`) | EXISTS | Save per item; measurement in `measurementUomCode` | `SaveAnswersRequest` has no `rowVersion` (last write wins) — add, or confirm on purpose | S |
| G-M03-43 | `/survey/new` | IICL-6 verdict computed in the browser for off-hire measurements | `SurveyItemDto.iiclVerdict` / `SurveyDamageDto.iiclVerdict` computed by the server on save | RESHAPE | Show the server verdict after each save; drop `getIicl6Verdict` | — | S |
| G-M03-44 | `/survey/new` | (not in UI) CEDEX damage lines | `POST /surveys/{id}/damages` (`SaveDamageRequest`: CEDEX codes or description, `length/width/depth`, `quantity`, `isPreExisting`, `responsibility`, `surveyItemId`) | MISSING (UI) | A damage-line editor (same pickers as the estimate, G-M02-41), a FAIL item can add a line | `SaveDamageRequest` has no `rowVersion` either | M |
| G-M03-45 | `/survey/new` | Photo angles from the local checklist, "(upload placeholder)" | `ChecklistDto.requiredPhotoAngles[]`; `POST /attachments` (`ownerType` SURVEY, `kind` PHOTO, `photoAngle`, `takenAt`, `latitude`, `longitude`, `clientRef`) | RESHAPE | Real upload per required angle (camera on tablet) | — | S |
| G-M03-46 | `/survey/new` | Surveyor notes | `CreateSurveyRequest.remarks` | EXISTS | — | No route to change remarks after create (no `PUT /surveys/{id}`) — add, or remarks only at create | S |

## API with no screen (this area)

- `POST /surveys/{id}/supersede` (correct a completed survey), `POST /surveys/{id}/cancel`, `PUT/DELETE /surveys/{id}/damages/{surveyDamageId}`.
- Damage map on a survey: `GET/POST/DELETE /damage-marks?surveyId=` + `GET /standards/container-models/for-iso/{isoCode}`.
- Checklist administration (settings area): `POST/PUT/DELETE /standards/checklists`, `copy`, `activate`, `retire`; IICL thresholds
  `GET/POST/PUT/DELETE /standards/iicl-thresholds`; location ↔ component and component ↔ repair pairs; `POST /standards/initialize`.
- GATE_IN / GATE_OUT / POST_REPAIR survey types (POST_REPAIR is the work-order QC survey); surveys from the yard system (`source`, `sourceSurveyRef`).
- PTI jobs (`/pti/jobs/*`) — group C.

## Ask the owner

1. **Survey fee**: the UI keys a cost per survey; the API does not bill surveys. Drop, or bill at a SURVEY SERVICE rate like cleaning / PTI?
2. **Previous (last) cargo** of a tank on the survey: needed (cleaning choice, food grade)? Today only the cleaning job has the *next* cargo.
3. **PTI certificate**: OK to move it from surveys to the PTI job (server PDF), and drop the browser-printed certificate?
4. **"Conditional" outcome**: the API has no PASS_WITH_NOTES; is NO_DAMAGE + remarks / pre-existing damage enough?

## Contract defects found (this area)

- `GET /surveys` not paged; `GET /surveys/{id}` documents no 404; writes document only 400 (no 404 / 409 / 422, no `code`).
- `GET /surveys/{id}/pdf` untyped; `DELETE /surveys/{id}/damages/{id}` returns the detail (fine) but documents no 4xx.
- `SaveAnswersRequest` and `SaveDamageRequest` carry no `rowVersion`; no way to change a survey's header / remarks after create.
- `GET /standards/checklists*` document no 4xx; `components` / `damageCodes` in the vocabulary are bare strings.
