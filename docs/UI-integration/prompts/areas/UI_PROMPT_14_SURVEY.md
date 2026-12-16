# UI prompt 14 — Survey area on the real API (surveys, checklist, damage lines, damage map, photos, PDF, billing)

Goal: the four survey pages read and write the Repair API's survey record (DRAFT → COMPLETED), not the in-memory `surveyRepo`.
Order: area batch "survey", after the repair + work-order prompts, before prompt 15 (equipment / in depot).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules). Prompts 02–10 are already in the code (enums, sort, `q`, names,
`rowVersion` on items / damages, `PHOTOS_MISSING`, `SURVEY_CHARGE_CODE`, previous cargo, access per depot).

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json`
and the lock file; follow `CLAUDE.md`; the OpenAPI (`docs/UI-integration/openapi/repair-api.json`, readable `repair-api.digest.md`) wins
over this prompt; never invent a route, field or status; do not commit. Gap rows: `docs/UI-integration/gaps/03-survey.md` (some are
outdated: this prompt is newer). Owner decisions: `PHASE_C_DECISIONS.md` (Part 2 "owner answers 2026-12-02" override the recommendations).

## 1. Scope

### Pages to change
| Path | What changes |
|---|---|
| `src/app/survey/page.tsx` | Register on `GET /api/repair/surveys` (paged, server sort, filters). Status and outcome are two columns. Row actions by status (§3.1) |
| `src/app/survey/[id]/page.tsx` | Loads `GET /surveys/{surveyId}` by guid. Read view for every status; on a DRAFT it is also the working page (answers, damage lines, map, photos, complete, cancel) |
| `src/app/survey/new/page.tsx` | Becomes step 1 only: header → `POST /surveys` (DRAFT) → redirect to `/survey/{surveyId}` to work the checklist. No single-submit finished survey |
| `src/app/survey/[id]/SurveyDetail.module.css` | Keep; add classes for the new cards (no inline styles) |
| `src/lib/repos/survey.ts` | Delete the sync repo once nothing imports it (`LEGACY until its batch` in `repos/index.ts`) |

### Pages / files to add
| New | What |
|---|---|
| `src/lib/repos/http/surveys.ts` | Async repo, one function per route of §3 (follow `src/lib/repos/http/cases.ts`) |
| `src/lib/repos/http/attachments.ts` | List / upload (multipart) / content / hide / unhide / delete. Shared later by estimates, cleaning, modification, incident: keep it generic (`ownerType`, `ownerId`) |
| `src/lib/repos/http/damage-marks.ts` | List / place / delete marks + `GET /standards/container-models/for-iso/{isoCode}` |
| `src/lib/repos/http/standards.ts` | `GET /standards/checklists`, `GET /standards/checklists/{id}`, `GET /standards/vocabulary` (read only here) |
| `src/components/survey/` | `SurveyChecklist`, `SurveyDamageLines`, `SurveyPhotos`, `CompleteSurveyDialog`, `CancelSurveyDialog`, `PreviousCargoBlock`, `SurveyStatusPills` |
| `src/components/damage/` | `DamageMap` (2D faces of the container model, marks as points / rects / polygons) and `CedexPickers` (location, component, damage, repair). If the repair-batch prompt already built them, reuse them; do not build a second copy |

### Pages / features to drop
| What | Why |
|---|---|
| `src/app/survey/[id]/certificate/` (page + `Certificate.module.css`) | #25: the PTI certificate is the PTI job's server PDF (`GET /api/repair/pti/jobs/{ptiJobId}/certificate`). PTI is not a survey type. Remove the route from the route table and its test row |
| "PTI" as a survey type, `isPti` checklists | #25 and G-M03-35: survey types come from code list SURVEY_TYPE. Where the old form offered PTI, show a link "Order a PTI" → the PTI page (prompt of the cleaning / PTI batch). No PTI form here |
| "Conditional" / `pass_with_notes` outcome | #26: NO_DAMAGE (or CLEANING_ONLY) + remarks / pre-existing damage lines is enough |
| Surveyor picker (seed surveyors), depot picker (seed depots) | G-M03-36/37: the surveyor is the caller; depot = the current header depot |
| "Cost (THB)" field on the form | #23 is answered **build**, but the price is not keyed: the server bills a completed survey from the REPAIR tariff's SERVICE rate (§3.4). Drop the field |
| `nextReference` preview, Levenshtein "did you mean" on 404 | `surveyNo` is issued at create; a guid either exists or is a plain 404 |
| Browser IICL rule (`getIicl6Verdict`, `src/lib/cedex/iicl6`) and the local checklist files (`getChecklist`) | The server computes `iiclVerdict` and copies the checklist into the draft. Delete them when no page imports them |

## 2. API model (from the contract)

- **Survey** `SurveyDto` (number `surveyNo`, REPAIR_SUR series). `status`: `DRAFT` → `COMPLETED`; `DRAFT` → `CANCELLED`; a `COMPLETED` one is
  corrected by `POST /surveys/{id}/supersede` (a new DRAFT copy; the old one becomes `SUPERSEDED` when the copy is completed).
- `SurveyDetailDto` = `{ survey, items[], damages[], dimensionUnit }`. `dimensionUnit` is the depot's `CM` or `INCH`: label every size
  field with it. Damage sizes come back as `lengthCm`, `widthCm`, `depthCm` but are **sent** as `length`, `width`, `depth` in the depot unit.
- Type `surveyTypeCode`: Platform `GET /api/master/code-lists/SURVEY_TYPE` (labels `descriptionEn` / `descriptionLocal`). Values today:
  GATE_IN, GATE_OUT, ON_HIRE, OFF_HIRE, PERIODIC, PRE_TRIP, POST_REPAIR. Never hard-code the list.
- `source`: `REPAIR` (keyed here) or `YARD_SYSTEM` (came from TOS / a connector, `sourceSurveyRef`): a YARD_SYSTEM survey is read-only here
  whatever its status; show a "From the yard system" chip.
- Outcome at complete only: `NO_DAMAGE`, `DAMAGED`, `CLEANING_ONLY`, `TOTAL_LOSS`, `INCONCLUSIVE` + `isServiceable` + optional
  `proposedConditionCode` / `proposedGradeCode` (Platform `GET /api/master/container-conditions`, `GET /api/master/container-grades`) +
  `performedAt` (default now). Complete sets the visit's condition / grade and **may open the damage case**: always re-read after complete.
- Item answers: `result` `PASS` / `FAIL` / `NA` / null (= not answered), `measurementValue` in `measurementUomCode` when `requiresMeasurement`,
  `notes`. The server returns `iiclVerdict` `ACCEPTABLE` / `MUST_REPAIR` / `NO_THRESHOLD` / null.
- Damage line `SurveyDamageDto`: CEDEX `damageLocationCode`, `componentCode`, `damageCode`, `proposedRepairCode` **or** a free
  `damageDescription`; `quantity`, `isPreExisting`, `responsibility` (`OWNER USER DEPOT THIRD_PARTY INSURANCE WARRANTY`), optional
  `surveyItemId` (the FAIL item it comes from), `remarks`, server `iiclVerdict`.
- Names: `surveyorName` (fallback `thirdPartySurveyor`, then "–"), `ownerPartyCode`, `caseNo`, `billing`, `billableItemId`,
  `previousCargo` (`unNo`, `name`, `hazardous`, `foodGrade`, `recordedAt`).

## 3. Per page

### 3.1 `/survey` — register

Data: `GET /api/repair/surveys` → `PagedResultOfSurveyDto`.
Query: `page`, `pageSize` (20/50/100/200), `includeTotal=true` on page 1, `sort` (one of `surveyNo containerNo surveyTypeCode performedAt
outcome status completedAt`, `-` = descending; default = the API's order, latest first), `q` (survey no. or container prefix),
`branchId` (from `useDepot()`; omit for "All depots"), `status`, `surveyTypeCode`, `outcome`, `from` / `to` (`yyyy-MM-dd`, the depot's local
day of `performedAt`; a DRAFT is left out once a date is asked — say so under the date picker), `repairCaseId`, `equipmentVisitId`
(used by links from the case and the In-depot page: read them from the URL `?caseId=` / `?visitId=` and show a removable chip).

| Column | Field |
|---|---|
| Survey no. (link `/survey/{surveyId}`) | `surveyNo` |
| Container | `containerNo` + small `isoCode` |
| Category | `equipmentCategory` |
| Type | label of `surveyTypeCode` from SURVEY_TYPE |
| Owner | `ownerPartyCode` |
| Case | `caseNo` (link `/repair/{repairCaseId}` or the case page the repair batch built) |
| Status | `StatusBadge recordType="survey"` on `status` |
| Outcome | `outcome` + "Not serviceable" mark when `isServiceable === false`; empty on DRAFT |
| Surveyor | `surveyorName ?? thirdPartySurveyor ?? "–"` |
| Performed | `performedAt` in the depot zone ("not done" on DRAFT) |

Stats cards (click = filter): Draft, Completed, Cancelled. Each count = `totalCount` of the same query with that `status`, `pageSize=1`,
`includeTotal=true` (three small calls, same filters). No "In progress" card: the API has no such status.

Row actions by status (also on the detail toolbar):

| Status | Actions |
|---|---|
| DRAFT (source REPAIR) | Continue (open detail), Cancel (reason) |
| COMPLETED | PDF, Correct (supersede), Open repair case (only when `repairCaseId` is null and `equipmentVisitId` is set), New cleaning job (`/cleaning/new?visitId=` or `?caseId=`; suggest it when `outcome` is CLEANING_ONLY) |
| SUPERSEDED, CANCELLED | PDF |
| any, source YARD_SYSTEM | PDF only |

### 3.2 `/survey/new` — start a draft

Preset from the URL: `?visitId=` (from In-depot / equipment), `?caseId=` (from a case). With neither, the user picks a box in the depot:
`GET /api/repair/intake/visits?status=IN_DEPOT&branchId=&containerNo=<prefix>&pageSize=20` (show container, ISO, owner, in since).
A depot must be chosen in the header (a create needs one `branchId`); with "All depots" show "Pick a depot first" and disable Save.

Fields → `CreateSurveyRequest`:
| Field | Body | Notes |
|---|---|---|
| Depot | `branchId` | `useDepot().branchId`, read-only text |
| Box | `equipmentVisitId` / `repairCaseId` | one of them; `containerNo` only if neither is known (not offered in the UI) |
| Survey type | `surveyTypeCode` | SURVEY_TYPE code list, required |
| Checklist | `checklistTemplateId` | `GET /standards/checklists?surveyTypeCode=&equipmentCategory=<visit's>&status=ACTIVE`. 0 → send no `checklistTemplateId` and say "No active checklist for this type: the server picks one or answers 400". 1 → preselect, read-only. >1 → picker (`nameEn`, `templateVersion`, `ownerPartyCode`, `itemCount`) |
| Outside surveyor | `thirdPartySurveyor` | optional text |
| Owner's surveyor | `ownerSurveyorName` | optional text |
| Remarks | `remarks` | optional |
| Previous cargo (TANK only) | `previousCargo { unNo, name, hazardous, foodGrade }` | shown only when the box's `equipmentCategory` is TANK; prefill from the unit's `previousCargo` (`GET /units/by-container/{no}`, 404 = none) |
| — | `clientRef` | a new uuid per form open; a double submit returns the same draft |

Save → `POST /api/repair/surveys` → 200 `SurveyDetailDto` → `router.replace('/survey/' + survey.surveyId)`.
Errors: 400 beside fields (`surveyTypeCode`, `checklistTemplateId` "not an ACTIVE version", `equipmentVisitId`, `repairCaseId`, `branchId`);
422 `code` STATE (the case is closed) → title above the form; 409 `NO_SERIES` ("Set up the … number series first") → title; 403 / 404 as the foundation.

### 3.3 `/survey/[id]` — read and work

Data: `GET /api/repair/surveys/{surveyId}` → `SurveyDetailDto`. `useShellTitle(survey.surveyNo)`. 404 → not-found state.
Also: `GET /api/repair/attachments?ownerType=SURVEY&ownerId={surveyId}`; `GET /api/repair/damage-marks?surveyId={surveyId}`;
when there is a checklist: `GET /standards/checklists/{checklistTemplateId}` (only for `requiredPhotoAngles[]`).

Header: title = SURVEY_TYPE label; `SurveyStatusPills` = status + outcome + serviceable + "From the yard system" when `source` is
YARD_SYSTEM; metrics: surveyor, performed, completed, depot (branch name from the session's branches), owner, case no. (link).
Cards:
1. **Container**: `containerNo`, `isoCode`, `equipmentCategory`, depot; link "Unit" → `/equipment/{containerNo}` (prompt 15).
2. **Result** (COMPLETED / SUPERSEDED): outcome, serviceable, `proposedConditionCode`, `proposedGradeCode`, `remarks`; `supersedesSurveyId` →
   "Corrects survey …" link.
3. **Billing** (#23): when `billing` is not null show its text ("Billed 350 THB to … (SURVEY)"); with `billableItemId`, link to the billing
   page's item when that page exists. Null = nothing (not billed, or no SURVEY_CHARGE_CODE). Never compute a price.
4. **Previous cargo** (TANK only): `previousCargo` (UN no., name, hazardous, food grade, recorded). DRAFT: Edit → `PUT /surveys/{id}`
   (`rowVersion` = `survey.rowVersion`, `remarks` unchanged, `previousCargo`). Not on other categories.
5. **Checklist** (`items[]`): grouped by `categoryCode` (show the code as the group title; no label exists — see Backend gaps), ordered by
   `sequenceNo`; per group "x / y answered, n FAIL". Each row: `labelEn`, mandatory mark, PASS / FAIL / NA, measurement + UoM when
   `requiresMeasurement`, notes, IICL verdict badge. DRAFT: editable; answers saved per row on change (debounced 600 ms) with
   `PUT /surveys/{id}/answers` `{ answers: [{ checklistItemId, result, measurementValue, notes, rowVersion }] }` — always send the item's
   `rowVersion` as read. The answer is the whole `SurveyDetailDto`: replace the state from it (new rowVersions, verdicts). Notes are required
   in the UI on FAIL before the row saves. A FAIL row offers "Add damage line" (prefills `surveyItemId`, and the component from
   `cedexComponentCode` of the checklist item when known).
6. **Damage lines** (`damages[]`): `lineNo`, CEDEX codes (with names from `GET /standards/vocabulary`), description, sizes in
   `dimensionUnit`, quantity, pre-existing, responsibility, verdict. DRAFT: add `POST /surveys/{id}/damages`, change
   `PUT /surveys/{id}/damages/{surveyDamageId}` (`rowVersion` in the body), remove `DELETE …/damages/{surveyDamageId}?rowVersion=` — this
   DELETE answers **200 with the survey**, not 204. Pickers: location from `vocabulary.locations`, component filtered by
   `GET /standards/location-components?equipmentCategory=&damageLocationCode=`, repair by `GET /standards/component-repairs?componentCode=&equipmentCategory=`.
   Either CEDEX codes or `damageDescription` (a description-only line is allowed).
7. **Damage map**: model `GET /standards/container-models/for-iso/{isoCode}` (404 or null `isoCode` → hide the map, show "No damage map for
   this size-type"). Draw the model's faces (2D). Marks from `GET /damage-marks?surveyId=`. DRAFT: place a mark on a damage line or a
   checklist item: `POST /damage-marks` `{ ownerType: "SURVEY_DAMAGE" | "SURVEY_ITEM", ownerId, faceCode, shape, x, y, width?, height?,
   pointsJson?, isInterior, inputMode: "2D", containerModelId, clientRef }` (x / y / width / height in 0..1 of the face); the answer carries
   `derivedLocationCode` and `labelNo` — offer to copy `derivedLocationCode` into the line's location. Remove: `DELETE /damage-marks/{id}`
   (204). Not DRAFT → 422 STATE: show the title. The survey PDF prints the map.
8. **Photos**: list `AttachmentDto[]` for `SURVEY`, plus per damage line `SURVEY_DAMAGE` and per item `SURVEY_ITEM` (load those lists lazily
   when a line / item is opened). Thumbnails from `contentUrl` through the API client (it needs the bearer token: fetch as blob, object URL).
   "Required angles" strip from the checklist's `requiredPhotoAngles[]`: each angle ticked when a non-hidden photo with that `photoAngle`
   exists on the survey, an item or a damage line; missing ones in amber.
   Upload: `POST /attachments` multipart `file`, `ownerType`, `ownerId`, `kind=PHOTO`, `photoAngle` (one of the required angles or empty),
   `stage` (`BEFORE` / `DURING` / `AFTER`, optional), `caption`, `takenAt` (now), `latitude` / `longitude` when the browser gives them,
   `clientRef` (uuid per file). On a tablet use `<input type="file" accept="image/*" capture="environment">`. Hide (COMPLETED): `POST
   /attachments/{id}/hide` `{ reason (3–200), rowVersion }`; unhide `POST …/unhide?rowVersion=`; delete only on a DRAFT survey
   `DELETE /attachments/{id}?rowVersion=` (204; 422 when the record is not a draft).
9. **Linked**: the case (`caseNo`, link), and "Estimates of this case" / "Cleaning jobs" links to those registers filtered by `repairCaseId`
   (no extra calls here).

Actions (toolbar):
| Action | When | Call | Answers to handle |
|---|---|---|---|
| Edit remarks | DRAFT | `PUT /surveys/{id}` `{ rowVersion, remarks, previousCargo }` | 422 STATE (not DRAFT), 409 `concurrency_conflict` |
| Complete | DRAFT, source REPAIR | `CompleteSurveyDialog` → `POST /surveys/{id}/complete` `{ outcome, isServiceable, rowVersion, proposedConditionCode?, proposedGradeCode?, performedAt? }` | 422 `PHOTOS_MISSING` + `missingAngles[]` (A1: list them, button "Go to photos" scrolls to card 8; nothing when the setting is off); 422 STATE; 400 `errors.answers` ("Answer the mandatory questions first: 3, 7" → highlight those rows), 400 `errors.outcome` ("A DAMAGED survey has at least one damage line"), 400 on condition / grade; 409 by code |
| Cancel | DRAFT | `CancelSurveyDialog` → `POST /surveys/{id}/cancel` `{ reason, rowVersion }` | 422 STATE, 409 |
| Correct | COMPLETED | confirm "A new draft copy is made; this survey becomes SUPERSEDED when the copy is completed" → `POST /surveys/{id}/supersede` (no body) → go to the new `survey.surveyId` | 422 STATE (already being corrected / not COMPLETED), 409 |
| PDF | any | `GET /surveys/{id}/pdf` (`application/pdf`, the depot's document language), open in a new tab | 404 |
| Open repair case | COMPLETED, `repairCaseId` null, `equipmentVisitId` set | `POST /api/repair/cases` with this `equipmentVisitId` (body `OpenCaseRequest`, as the repair batch does it) → go to the case | 409 with the service's code when the visit already has an open case: show the title and a link to that case (search `GET /cases?containerNo=&status=OPEN_ALL`) |
| New cleaning job | COMPLETED | link `/cleaning/new?visitId={equipmentVisitId}` (or `?caseId=`) | — |

`CompleteSurveyDialog`: outcome radio (5 values, labels: No damage, Damaged, Cleaning only, Total loss, Inconclusive); serviceable
toggle — default true for NO_DAMAGE / CLEANING_ONLY, false for DAMAGED / TOTAL_LOSS (the user can change it); condition and grade pickers
(active values only); performed at (default now, depot zone, not in the future). Hint under DAMAGED: "Completing may open a repair case
for this box." After 200: re-read; if `survey.caseNo` is now set, show a toast with the link.

Optimistic concurrency: every write sends the `rowVersion` it read (survey, item or damage). On 409 `concurrency_conflict` keep what the
user typed, re-read the survey, show "Changed by someone else" with Reload (foundation behaviour).

### 3.4 Survey billing (#23 — build, surveys billed)

Server rule (contract + `SURVEY_CHARGE_CODE` setting, prompts 05 row 10 and 06 row 6): a COMPLETED survey is billed as a SERVICE from the
REPAIR tariff to the box owner (else the line) when `SURVEY_CHARGE_CODE` is set or the tenant has exactly one active charge code of kind
SURVEY; otherwise not billed. The UI only shows `billing` / `billableItemId` (card 3) and any warning text the complete answer returns.
The setting itself is edited on the settings page (settings batch), not here.

### 3.5 Permissions (seam, `can()` from prompt 10) and depot scope

| UI | Permission |
|---|---|
| Register, detail, PDF, photos list, marks list | `repair.survey.view` |
| New survey, answers, damages, marks, photos upload / hide / delete, complete, cancel, correct, remarks, previous cargo | `repair.survey.manage` |
| Open repair case | `repair.case.manage` |
| New cleaning job link | `repair.cleaning.manage` |
| Conditions / grades / SURVEY_TYPE pickers | none (Platform master reads) |

Depot: lists send `branchId` from `useDepot()` (and the client's `X-Branch-Id` behaviour of prompt 10 stays as built). A record of another
depot answers 404; a create naming another depot answers 403 "That branch is outside your access." — show it above the form.

## 4. Mock (`src/lib/api/mock/`)

Add to the router, same shapes and codes as the API (contract-checked):
- Fixtures: 40 surveys over the 2 active mock depots — all 4 statuses, all 5 outcomes, 2 `source: YARD_SYSTEM`, 3 TANK with
  `previousCargo`, 2 billed (`billing`, `billableItemId`), 1 SUPERSEDED pair (`supersedesSurveyId`). Each with 8–15 items in 3–4
  `categoryCode` groups (some `requiresMeasurement`), 0–4 damages, `dimensionUnit` CM (one depot INCH).
- `GET /surveys` (paged, `sort`, every filter above, `from`/`to` leave DRAFT out), `POST /surveys` (`clientRef` idempotent; 400 on unknown
  `surveyTypeCode`), `GET/PUT /surveys/{id}`, `PUT …/answers` (computes a fake `iiclVerdict`: FAIL + measurement > 10 → MUST_REPAIR,
  measurement without threshold → NO_THRESHOLD), damages POST / PUT / DELETE (DELETE 200 with the detail), `complete`, `cancel`,
  `supersede`, `GET …/pdf` (a 1-page PDF blob, `application/pdf`).
- State rules: writes on a non-DRAFT → 422 `{ code: "STATE" }`; stale `rowVersion` → 409 `concurrency_conflict`; complete with the mock
  setting `PHOTO_ANGLES_ENFORCED` on and a required angle missing → 422 `{ code: "PHOTOS_MISSING", missingAngles: [...] }` (toolbar toggle);
  complete with DAMAGED and no case → sets `repairCaseId` + `caseNo` on a new mock case.
- `GET /standards/checklists`, `GET /standards/checklists/{id}` (with `requiredPhotoAngles` e.g. `DOOR_END`, `LEFT_SIDE`, `RIGHT_SIDE`,
  `FRONT_END`, `ROOF`, `INTERIOR`), `GET /standards/vocabulary`, `GET /standards/location-components`, `GET /standards/component-repairs`,
  `GET /standards/container-models/for-iso/{isoCode}` (one 20' and one 40' model; 404 for others).
- `GET/POST /damage-marks`, `DELETE /damage-marks/{id}` (204; 422 STATE when the survey is not DRAFT).
- `GET/POST /attachments`, `GET /attachments/{id}/content` (a small JPEG), `hide`, `unhide`, `DELETE` (422 when the owner is not DRAFT).
- Platform: `GET /api/master/code-lists/SURVEY_TYPE`, `GET /api/master/container-conditions`, `GET /api/master/container-grades`.
- `GET /api/repair/intake/visits` for the box picker if prompt 15 has not added it yet (same handler prompt 15 uses).

## 5. Tests and acceptance

Tests (vitest, inside `npm test`):
1. Contract: every new mock answer conforms to its OpenAPI schema (extend `scripts/contract-check.ts` / the contract test list).
2. Actions table: a pure `surveyActions(survey)` returns exactly the actions of §3.1 for each status × source (table-driven test).
3. Missing angles: `missingAngles(required, attachments)` ignores hidden photos and counts photos on items and damage lines.
4. Answer save: sends the item's `rowVersion`; on 409 `concurrency_conflict` the typed notes stay.
5. Damage size fields send `length/width/depth` (not `…Cm`) and label with `dimensionUnit`.
6. Route table: `/survey/[id]/certificate` is gone; `/survey/new` needs `repair.survey.manage`.

Acceptance — mock mode, user `owner`, depot 1 picked:
1. `/survey`: 20 rows, paging, sort by Performed, filter Status = COMPLETED + Outcome = DAMAGED; cards show three counts; search a container prefix.
2. "New Survey" with "All depots" → Save disabled. Pick depot 1, pick a box, type OFF_HIRE, one active checklist preselected → Save → lands on the draft.
3. Answer five items (one FAIL with notes and a measurement) → verdict badges appear; reload: answers kept.
4. Add a damage line from the FAIL item (CEDEX pickers), place a RECT mark on the DOOR face, copy its location; upload two photos with angles.
5. Turn on `PHOTO_ANGLES_ENFORCED` in the toolbar, Complete as DAMAGED → 422 list of missing angles → add them → Complete → status COMPLETED, case link appears.
6. Correct → new DRAFT opens; the old one still COMPLETED until the copy completes, then SUPERSEDED.
7. A YARD_SYSTEM survey shows PDF only; a TANK draft shows Previous cargo and saves it; a billed survey shows its billing line.
8. Toolbar "next call 409" on an answer → "Changed by someone else" + Reload, typed text kept.

Acceptance — real API (local, SCT-TEST tenant, its owner login as in prompt 01 / RESULT_01; never a real customer's login):
repeat 1–6 on an SCT-TEST depot with a box in the depot (`GET /intake/visits?status=IN_DEPOT`); open the PDF; with a SURVEY charge code set
for SCT-TEST check the billing line after complete; as a depot-only user (prompt 10) another depot's survey URL shows not-found.

## 6. Out of scope / later

- Checklist administration (`POST/PUT/DELETE /standards/checklists`, copy, activate, retire), IICL thresholds, CEDEX pairs, container
  models: settings / standards batch.
- PTI and its certificate (#25, #40): PTI batch. Survey type PRE_TRIP stays a normal survey type if the code list has it.
- 3D damage map (`inputMode: "3D"`): later.
- POST_REPAIR surveys are made by the work-order QC flow (repair batch); they appear in this register like any other.
- Survey counts on the dashboard (#18): dashboard batch (`SurveyCountsDto`).

## 7. Backend gaps found

| Proposed id | Route / field | What is missing | Page meanwhile |
|---|---|---|---|
| G-M03-47 | `SurveyItemDto.categoryCode`, `ChecklistItemDto.categoryCode` | No label for the checklist category (only the code); no code list is named for it | Show the code as the group title |
| G-M03-48 | `GET /api/repair/surveys` | No `ownerPartyCode` filter (the column exists since batch 5) | No owner filter on the register |
| G-M03-49 | Photo angles (`ChecklistDto.requiredPhotoAngles[]`, `AttachmentDto.photoAngle`) | Free strings: no code list / labels for angles, so the upload picker can only offer the checklist's own values | Offer the required angles + "Other" (empty angle) |
