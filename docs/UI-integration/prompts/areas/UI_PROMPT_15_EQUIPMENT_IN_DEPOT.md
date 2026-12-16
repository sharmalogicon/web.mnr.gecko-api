# UI prompt 15 — Equipment (read-only registry, M&R unit, tests, history, holds) and "In depot" (replaces /storage)

Goal: the equipment pages show the box from three API records — the Platform **container registry** (read-only here), the Repair **unit
profile** (M&R technical data, tests, history) and the Repair **depot visit** (in depot, condition, grade, location, holds) — and `/storage`
becomes the **"In depot"** list of visits.
Order: area batch "equipment / in depot", after prompt 14 (survey).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules). Prompts 02–10 are already in the code (enums, sort, unit `repairStatus`,
`lastSurveyAt`, `/units/{id}/history`, visit summary, previous cargo, ATP tests from PTI, access per depot).

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json`
and the lock file; follow `CLAUDE.md`; the OpenAPI (`docs/UI-integration/openapi/repair-api.json` + `platform-api.json`, readable digests)
wins over this prompt; never invent a route, field or status; do not commit. Gap rows: `gaps/04-equipment.md`, `gaps/05-storage.md` (some
outdated: this prompt is newer). Owner decisions: #8, #15, #16, #27 (`PHASE_C_DECISIONS.md`).

## 1. Scope

### Pages to change
| Path | What changes |
|---|---|
| `src/app/equipment/page.tsx` | Two tabs: **M&R units** (`GET /api/repair/units`, default) and **Registry** (`GET /api/master/containers`). Server paging / sort / search |
| `src/app/equipment/[id]/page.tsx` | `[id]` = container number. Registry card (read-only), unit profile, "In depot" card with holds, tests, history, previous cargo, quick actions |
| `src/app/equipment/[id]/edit/page.tsx` | Edits **only** the unit profile (`PUT /api/repair/units/{unitProfileId}`); registry values shown read-only (#16) |
| `src/app/equipment/new/page.tsx` | "New M&R unit": validate the number, then `POST /api/repair/units` for a container that is already in the registry. No registry create (#16) |
| `src/components/equipment/EquipmentForm.tsx` | Split: `UnitProfileForm` (the `CreateUnitRequest` / `UpdateUnitRequest` fields) + `RegistrySummary` (read-only). Remove owner / ISO / tare / CSC / status / depot / last-survey inputs and the split BIC number fields |
| `src/app/storage/page.tsx` | Replaced by `/in-depot` (below). Keep `/storage` only as a redirect to `/in-depot` (old links); delete `Storage.module.css`, `storageRepo` and its seed |
| `src/lib/auth/nav.ts` + route table | Equipment: "All equipment" `/equipment`, "Tests due" `/equipment/tests-due`. "Storage Register" → **"In depot"** `/in-depot`. Permissions in §3.7 |
| `src/lib/repos/equipment.ts`, `storage.ts` | Delete when nothing imports them; the dashboard keeps its own batch |

### Pages / files to add
| New | What |
|---|---|
| `src/app/equipment/tests-due/page.tsx` | Tests and certificates due / overdue (`GET /api/repair/units/expiring`) |
| `src/app/in-depot/page.tsx` | "In depot" list + summary tiles (+ STANDALONE gate-in) |
| `src/app/in-depot/[visitId]/page.tsx` | One visit: events, holds, STANDALONE gate-out / condition / grade / location |
| `src/lib/repos/http/units.ts` | Units, tests, expiring, history, previous cargo (extend the `unitsRepo` already in `http/cases.ts`: move it here) |
| `src/lib/repos/http/intake.ts` | Visits list / summary / detail, gate-in, gate-out, condition, grade, location, holds |
| `src/lib/repos/http/registry.ts` | Platform containers list / get / validate / history, equipment types + counts, conditions, grades, hold types, code lists |
| `src/components/equipment/` | `UnitTestsCard`, `RecordTestDialog`, `UnitHistoryList`, `InDepotCard`, `HoldsList`, `PlaceHoldDialog`, `ReleaseHoldDialog`, `PreviousCargoBlock` (reuse prompt 14's if it is generic) |
| `src/components/in-depot/` | `GateInDialog`, `GateOutDialog`, `VisitEventsList`, `VisitSummaryTiles` |

### Dropped (with the decision)
| What | Why |
|---|---|
| Gensets and chassis (type filter, badges, form options) | #15: containers only |
| Registry edit / delete / register from M&R (owner, ISO, tare, max gross, CSC / ACEP refs, next exam, lifecycle status, number) | #16: master-data users only; M&R shows the registry read-only |
| Blocking check digit | #15: **warn** only (`isCheckDigitValid` false → amber "Check digit should be N"), never block |
| Slot map, zones, legend, map / grid toggle, "Assign tank", per-diem storage records (`STO-…`, THB/day) | #8: "In depot" list; per-diem is billed by the yard system; no structured yard location |
| "Specs detail" mock (working pressure, insulation, cladding) | G-M04-24: no API field |
| Depot / status / last-survey as form fields | Derived: visit, registry, `lastSurveyAt` |
| Levenshtein "did you mean" | Plain not-found |

## 2. API model (from the contract)

- **Registry** (Platform, `ContainerResponse`): `containerNo`, `prefix`, `isoCode`, `typeCode`, `ownerCode` / `ownerName`, `lessorCode` /
  `lessorName`, `ownershipType`, `material`, `manufacturer`, `manufactureDate`, `cscPlateRef`, `acepRef`, `nextExaminationDate`,
  `tareWeightKg`, `maxGrossKg`, `reeferUnitMake`, `reeferUnitModel`, lifecycle `status` (IN_SERVICE, OFF_HIRED, SOLD, TOTAL_LOSS, SCRAPPED),
  `isCheckDigitValid`, `remarks`, `updatedAt` / `updatedByName`.
- **Unit profile** (Repair, `UnitProfileDto`): technical data (`sizeFt`, internal L/W/H, door opening, `cubeM3`, `floorType`, tank
  `tankShellMaterial` / `tankTestPressureBar` / `tankCapacityL` / `tankImoType`, reefer `reeferRefrigerant` / `reeferSetpointMinC` /
  `reeferSetpointMaxC`), `atpValidUntil`, `lastPtiAt`, `lastPtiResult`, `lastSurveyAt`, `repairStatus` (NONE, AWAITING_SURVEY,
  AWAITING_ESTIMATE, AWAITING_APPROVAL, AWAITING_REPAIR, IN_REPAIR, IN_CLEANING, IN_PTI, COMPLETED), `openRepairCaseId`, `previousCargo`
  (TANK), `rowVersion`. One profile per container (`POST /units` again → 409).
- **Tests** (`UnitTestDto`): `testTypeCode` from Platform code list `UNIT_TEST_TYPE` (`GET /api/master/code-lists/UNIT_TEST_TYPE`; e.g.
  TANK_2_5Y, TANK_5Y, TANK_EXCEPTIONAL, CSC_PERIODIC, CSC_ACEP, ATP), `testDate`, `result` PASS / FAIL / CONDITIONAL, `inspectorName`,
  `classSocietyCode`, `certificateNo`, `nextDueDate`, `testPressureBar`, `sourceType` (PTI_JOB, REPAIR_CASE, MANUAL, IMPORT), `remarks`.
  A passed ATP test sets `atpValidUntil` (a PTI at level ATP writes such a row itself, valid `ATP_VALID_MONTHS`, default 36).
- **Expiry holds**: a nightly job holds every IN_DEPOT box whose latest test of a type in `EXPIRED_TEST_HOLD_TYPES` (default ALL) is past
  `nextDueDate` (depot day) or FAIL, with hold code `EXPIRED_TEST_HOLD_CODE` (default CSC_EXP), when `EXPIRED_TEST_HOLD` is on (default true).
  It is an ordinary Repair hold: a user releases it (no automatic release), and a released hold is not placed again for the same test.
- **Visit** (`VisitDto`): `status` IN_DEPOT / OUT / CANCELLED, `source` (GECKO_TOS, CONNECTOR, PORTHUB, STANDALONE, MANUAL), `gateInNo`,
  `inAt`, `inMode`, `outAt`, `outMode`, `fullEmpty` F / E, `conditionCode`, `gradeCode`, `yardLocation` (free text), `releaseRef`,
  `ownerPartyCode`, `linePartyCode`, `activeHolds`, `rowVersion`. `VisitDetailDto` adds `events[]` (oldest first; `isApplied` false = recorded
  but older than what the visit already showed) and `holds[]` (`DepotHoldDto`: `holdCode`, `origin` REPAIR / YARD, `status` ACTIVE /
  RELEASED, `reason`, `placedAt`, `releasedAt`, `releaseRef`, `mirrorStatus` NOT_NEEDED / REQUESTED / CONFIRMED / FAILED).
- **Yard source** per depot: `GET /api/repair/setup/depot-profiles` (any signed-in user) → `yardSource` GECKO_TOS / CONNECTOR / STANDALONE.
  Gate-in, gate-out, condition, grade and location are for **STANDALONE** depots only (and only on visits whose `source` is STANDALONE);
  elsewhere the yard system owns those facts and the page is read-only for them. Holds work at every depot (mirrored to the yard system at
  CONNECTOR / GECKO_TOS: show `mirrorStatus`).

## 3. Per page

### 3.1 `/equipment` — list

Tab **M&R units** (default): `GET /api/repair/units` — `containerNo` (prefix, from the search box, upper-case, no spaces), `equipmentCategory`,
`repairStatus`, `page`, `pageSize`, `includeTotal`, `sort` (`containerNo isoCode equipmentCategory repairStatus lastPtiAt atpValidUntil`).
Columns: container (link `/equipment/{containerNo}`), ISO, category badge, repair status badge (`StatusBadge recordType="unitRepair"`;
NONE grey), open case (link from `openRepairCaseId` to the case page), last survey `lastSurveyAt`, last PTI `lastPtiAt` + `lastPtiResult`,
ATP valid until (reefers). Filters: category (the 9 enum values, containers only), repair status.

Tab **Registry**: Platform `GET /api/master/containers` — `page`, `pageSize`, `search`, `includeTotal`, `equipmentTypeId`, `status`.
Columns: container (link), ISO / type code, owner (`ownerCode` + `ownerName`), lessor, lifecycle status, check digit (amber mark when
`isCheckDigitValid` false). No row actions except View (no edit / delete, #16).
Stats cards above the Registry tab: `GET /api/master/equipment-types/container-counts` (`equipmentTypeId`, `containers`) labelled from
`GET /api/master/equipment-types` (read every page once); click = `equipmentTypeId` filter. (The equipment-type donut, #17, is the dashboard's.)
Depot: neither list is per depot (a unit and a registry row have no depot); `useDepot()` does not filter them.

### 3.2 `/equipment/[containerNo]` — one box

Calls (parallel): Platform `GET /api/master/containers/{containerNo}` (404 → "Not in the container registry"); Repair
`GET /units/by-container/{containerNo}` (404 → no M&R profile: show "Create M&R unit" → `/equipment/new?containerNo=`); Repair
`GET /intake/visits?containerNo={no}&status=IN_DEPOT&pageSize=5` (prefix match: keep only rows whose `containerNo` equals the number) → if
one, `GET /intake/visits/{equipmentVisitId}`. `useShellTitle(containerNo)`.

Header pills: category, `repairStatus`, lifecycle `status`, "In depot <branch>" or "Out".
Cards / tabs:
1. **Registry** (read-only): the registry fields of §2, payload = `maxGrossKg − tareWeightKg`; footer "Changed in master data by
   `updatedByName`, `updatedAt`". No edit button.
2. **Technical data** (unit profile): all profile fields; tank and reefer blocks only for TANK / REEFER; reefer also `reeferUnitMake` /
   `reeferUnitModel` (registry), `lastPtiAt`, `lastPtiResult`, `atpValidUntil`. "Edit" → `/equipment/{no}/edit`.
3. **In depot** (`InDepotCard`, when an IN_DEPOT visit exists): depot, since `inAt` + days in depot (depot's today − `inAt` local day), `yardLocation`,
   condition, grade, full / empty, owner / line, `gateInNo`, source; holds list (§3.6); link "Open visit" → `/in-depot/{visitId}`.
   No visit: "Not in a depot" and the quick actions disabled with that reason.
4. **Tests** (`UnitTestsCard`): `GET /units/{unitProfileId}/tests` (latest first). Show the latest per `testTypeCode` on top with result, next
   due and a badge: overdue (red) when `nextDueDate` < the depot's today, due ≤ 30 days (amber), else green; FAIL is red whatever the date
   (same rule as `/units/expiring`). Older rows under "All tests". When the visit has an ACTIVE hold with the expiry hold code, show
   "Held: <holdCode>" beside the overdue test. Row actions (unit.manage): Correct (`PUT …/tests/{unitTestId}`, `rowVersion`), Delete
   (`DELETE …/tests/{unitTestId}?rowVersion=` → 204) — rows with `sourceType` PTI_JOB are read-only (made by the PTI).
   "Record test" → `RecordTestDialog` → `POST /units/{unitProfileId}/tests` (`SaveUnitTestRequest`: `testTypeCode`, `testDate`, `result`,
   `inspectorName`, `classSocietyCode`, `certificateNo`, `nextDueDate`, `testPressureBar` (tank tests), `branchId` = the visit's depot or
   null, `remarks`). 409 `duplicate` = "A <type> test on <date> is already recorded" (show it on the form). Certificate file per row: `GET /attachments?ownerType=UNIT_TEST&ownerId={unitTestId}`, upload with `kind=CERTIFICATE`
   (see Backend gaps: these calls need `repair.survey.*`).
   Registry `cscPlateRef` / `acepRef` / `nextExaminationDate` stay in card 1 as registry facts; the test rows are the M&R record (G-M04-19:
   both shown, labelled by source; no merge).
5. **History** (#27, `UnitHistoryList`): `GET /units/{unitProfileId}/history?page=&pageSize=` (newest first; no sort, no filter). Row: kind icon
   (SURVEY, CASE, ESTIMATE, WORK_ORDER, CLEANING, PTI, INCIDENT, MODIFICATION, HOLD), `ref`, `status`, `at` (depot zone), depot from `branchId`,
   `caseNo`, `summary`. Link by kind + `id` to that record's page where it exists (survey `/survey/{id}`, case, cleaning, PTI, incident,
   modification, work order, estimate); HOLD → the visit page is not known from the row: no link. Sub-tab **Registry changes**: Platform
   `GET /api/master/containers/{containerNo}/history` (`at`, `kind`, `byName`, `changes[] { field, from, to }`, `reason`).
6. **Previous cargo** (TANK only): `previousCargo`; Edit (unit.manage) → `PUT /units/{unitProfileId}/previous-cargo` `{ rowVersion, unNo,
   name, hazardous, foodGrade }`; all empty clears it. A new cleaning job of the box defaults its food-grade flag from it (server).
Quick actions (only with an IN_DEPOT visit): New survey `/survey/new?visitId=`, New cleaning job `/cleaning/new?visitId=`, Open repair case
(the repair batch's create with `equipmentVisitId`; disabled when `openRepairCaseId` is set: show "Open case" link instead), Order PTI
(REEFER: the dialog built for prompt 05 row 17, `POST /units/{unitProfileId}/pti`; 422 = no visit in the depot / state: show the title).

### 3.3 `/equipment/[containerNo]/edit` — M&R technical data only

`GET /units/by-container/{no}` → form `UnitProfileForm` with every `UpdateUnitRequest` field + `rowVersion`. `isoCode` / `equipmentCategory` /
`sizeFt` are editable here (profile copy); show the registry ISO beside it and warn (amber, not blocking) when they differ.
ISO picker: Platform `GET /api/master/iso-codes` (paged, search); category suggestion from `GET /api/master/equipment-types/resolve/{isoCode}`.
Save → `PUT /units/{unitProfileId}` → 200 → back to the detail. 409 `concurrency_conflict` → Reload, keep the typed values; 400 per field.
The registry block above the form is read-only text with the note "Registry data is kept in Master data".

### 3.4 `/equipment/new` — new M&R unit

1. One number field (upper-case, strip spaces / dashes, 4–11 letters or digits). On blur: Platform
   `GET /api/master/containers/validate/{containerNo}?branchId=` → show `isWellFormed`, check digit (warn with `expectedCheckDigit`),
   `prefixOwnerCode`, `isKnown`, `note`.
2. `isKnown` false → stop: "Not in the container registry. A master-data user registers it, or a STANDALONE depot gates it in (In depot →
   Gate in)." No create.
3. `isKnown` true → `GET /units/by-container/{no}`: 200 → "Already an M&R unit" + link; 404 → form `CreateUnitRequest` (`containerNo`,
   `isoCode` prefilled from the registry, `equipmentCategory`, `sizeFt`, technical fields) → `POST /api/repair/units` → detail page.
   409 (`duplicate`) → link to the existing unit.
Preset `?containerNo=` from the detail page's "Create M&R unit".

### 3.5 `/equipment/tests-due` — tests and certificates due

`GET /api/repair/units/expiring`: `withinDays` (0–365, default 30; picker 7 / 30 / 60 / 90), `branchId` (from `useDepot()`: boxes in that
depot now; omit for all), `testTypeCode` (UNIT_TEST_TYPE), `overdueOnly`, `page`, `pageSize`, `includeTotal`, `sort`
(`containerNo equipmentCategory testTypeCode lastTestDate nextDueDate`; default soonest first). Columns: container (link), category, test
type, last test date, last result, certificate no., next due, days left (`daysLeft`; red "Overdue" when `overdue`), in depot
(`inDepotBranchId` → branch name, link to `/in-depot/{equipmentVisitId}` when set). Row action "Record test" opens `RecordTestDialog` for
`unitProfileId`.

### 3.6 Holds (equipment card and visit page)

List from `VisitDetailDto.holds` (ACTIVE first): `holdCode` + description from Platform `GET /api/master/holds` (`descriptionEn`,
`displayColorHex`), origin, reason, placed / released, `releaseRef`, `mirrorStatus` badge (FAILED red: "Not written to the yard system").
- **Place** (intake.gate): `PlaceHoldDialog` → `POST /intake/visits/{visitId}/holds` `{ holdCode, reason? }` (no rowVersion). Hold codes:
  active hold types of `GET /api/master/holds`. 400 `errors.holdCode` (not an active hold type); 409 `HOLD_EXISTS` (already active);
  409 `NOT_IN_DEPOT`.
- **Release** (intake.gate, ACTIVE + origin REPAIR only): `ReleaseHoldDialog` → `POST /intake/holds/{holdId}/release` `{ rowVersion,
  releaseRef? }`. A YARD hold shows "Release it in the yard system" and no button (409 `YARD_HOLD` if tried). After either, re-read the visit.

### 3.7 `/in-depot` — the "In depot" list (#8)

Data: `GET /api/repair/intake/visits` — `status` (default IN_DEPOT; selector IN_DEPOT / OUT / CANCELLED), `containerNo` (prefix search),
`branchId` (`useDepot()`), `ownerPartyCode`, `conditionCode`, `hasHolds` (All / On hold / No hold), `page`, `pageSize`, `includeTotal`,
`sort` (`containerNo isoCode equipmentCategory ownerPartyCode linePartyCode inAt outAt conditionCode gradeCode yardLocation status`;
default latest gate-in first).
Tiles: `GET /intake/visits/summary` with the same `branchId`, `containerNo`, `ownerPartyCode` → In depot (`inDepot`), With open case
(`withOpenCase`), In cleaning (`inCleaning`), On hold (`onHold`, click = `hasHolds=true`), and a "By condition" strip from `byCondition[]`
(`conditionCode` null = "No condition"; click = `conditionCode` filter). `out` / `cancelled` as small counts beside the status selector.
Columns: container (link `/in-depot/{equipmentVisitId}`), ISO + category, owner, line, F / E, in at, days in depot (IN_DEPOT only),
location, condition, grade, holds (`activeHolds` badge), source, gate-in no.; OUT rows add out at / out mode / release ref.
Row actions: Open visit, Equipment (`/equipment/{containerNo}`), New survey (`/survey/new?visitId=`), and on STANDALONE visits Gate out.
**Gate in** button (intake.gate) only when a single depot is picked and its profile's `yardSource` is STANDALONE: `GateInDialog` →
`POST /intake/gate-in` (`GateInRequest`: `branchId`, `containerNo` (validated as §3.4 step 1, warn only), `isoCode`, `equipmentTypeCode`
(used only when the box is new to the registry), `fullEmpty` (default E), `inAt` (default now, depot zone), `inMode` (default TRUCK),
`conditionCode`, `gradeCode`, `ownerPartyCode`, `linePartyCode` (party pickers `GET /api/master/parties`), `yardLocation`, `remarks`,
`clientRef` = new uuid per dialog). Errors: 409 `ALREADY_IN_DEPOT` / `duplicate` ("already in a depot") → title + link to the visit
(search by number); 409 with no code = depot not STANDALONE → title; 409 `NO_SERIES`; 400 per field (`containerNo`, `isoCode`,
`ownerPartyCode` "not in master data", `conditionCode`, `gradeCode`).

### 3.8 `/in-depot/[visitId]` — one visit

`GET /intake/visits/{visitId}` (404 → not found). `useShellTitle(containerNo)`. Header: container, status, depot, source, in / out.
Cards: Visit facts (all `VisitDto` fields), Holds (§3.6), Events (`VisitEventsList`: `eventType`, `occurredAt`, `source`, `sourceEventRef`;
`isApplied` false shown grey with "older than the visit's state"; `payloadJson` behind a "Details" toggle, pretty-printed), links to the
equipment page and to surveys / cases of this visit (`/survey?visitId=`, cases list filtered by container).
STANDALONE actions (intake.gate; only when `visit.source` is STANDALONE and status IN_DEPOT):
| Action | Call | Notes |
|---|---|---|
| Set condition | `PUT /intake/visits/{id}/condition` `{ conditionCode, at?, rowVersion }` | codes `GET /api/master/container-conditions` (active) |
| Set grade | `PUT …/grade` `{ gradeCode, at?, rowVersion }` | `GET /api/master/container-grades` (active) |
| Set location | `PUT …/location` `{ yardLocation (≤ 40), at?, rowVersion }` | free text; 409 `NOT_IN_DEPOT` |
| Gate out | `GateOutDialog` → `POST …/gate-out` `{ rowVersion, outAt?, outMode?, releaseRef? }` | 409 `HOLD_ACTIVE` ("on hold (CSC_EXP). Release the hold first") → show it with the holds card; 400 `errors.outAt` (before gate-in) |
Always send the visit's `rowVersion` (optional in the contract, but send it); 409 `concurrency_conflict` → Reload.
At GECKO_TOS / CONNECTOR visits these four are hidden; show "Condition, grade, location and gate moves come from the yard system".
A survey's completion also sets condition / grade (prompt 14).

### 3.9 Permissions (seam, prompt 10) and depot scope

| UI | Permission |
|---|---|
| `/equipment`, detail, history, tests list, `/equipment/tests-due` | `repair.unit.view` (Registry tab: Platform reads, no extra code) |
| Edit, new unit, record / correct / delete test, previous cargo | `repair.unit.manage` |
| Test certificate files | `repair.survey.view` / `repair.survey.manage` (what the attachment routes check today — see gaps) |
| `/in-depot`, visit page, summary, In depot card | `repair.intake.view` |
| Gate in / out, condition, grade, location, place / release hold | `repair.intake.gate` |
| Quick actions | `repair.survey.manage`, `repair.cleaning.manage`, `repair.case.manage`, `repair.pti.manage` |
Visits and expiring lists are per depot: send `branchId` from `useDepot()`; another depot's visit → 404; a gate-in naming another depot → 403
("That branch is outside your access."). Unit and registry pages are tenant-wide reads.

## 4. Mock (`src/lib/api/mock/`)

Same shapes and codes as the API, contract-checked:
- Registry: the 32 mock units' containers + 20 registry-only rows (`ownerName`, `lessorName`, 3 with `isCheckDigitValid` false, 2 OFF_HIRED);
  `GET /api/master/containers` (paged, `search`, `equipmentTypeId`, `status`), `/{no}` (404), `/{no}/history`, `/validate/{no}`,
  `GET /api/master/equipment-types` (+ `container-counts`, `resolve/{iso}`), `GET /api/master/iso-codes`, conditions, grades, holds
  (CSC_EXP, DMG, OWNER, CUSTOMS), code lists `UNIT_TEST_TYPE`.
- Units: `GET /units` (paged, filters, sort), `/{id}`, `/by-container/{no}` (404), `POST` (409 `duplicate` on a second profile), `PUT`
  (rowVersion), `PUT /{id}/previous-cargo`, `/{id}/history` (paged, 9 kinds), tests GET / POST / PUT / DELETE (204), `/units/expiring`
  (paged; `daysLeft`, `overdue` computed from the mock "today"), `POST /units/{id}/pti` (422 when no IN_DEPOT visit).
- Visits: 60 over 2 depots (one depot STANDALONE in `GET /setup/depot-profiles`, the other GECKO_TOS), all statuses, some with holds (one
  YARD origin, one `mirrorStatus` FAILED, one CSC_EXP on a box with an overdue test). `GET /intake/visits` (paged, filters, sort),
  `/summary`, `/{id}` (events incl. one `isApplied: false`), gate-in (409 `ALREADY_IN_DEPOT`; 409 no code at the GECKO_TOS depot), gate-out
  (409 `HOLD_ACTIVE` while a hold is ACTIVE), condition / grade / location (409 no code on a non-STANDALONE visit), holds place (409
  `HOLD_EXISTS`) / release (409 `YARD_HOLD` for YARD origin). Stale `rowVersion` → 409 `concurrency_conflict`.
- Attachments `UNIT_TEST` (reuse prompt 14's handler).

## 5. Tests and acceptance

Tests (vitest):
1. Contract: every new mock answer conforms to the OpenAPI (Repair and Platform).
2. `testBadge(latestTest, depotToday)`: FAIL → red; past due → red; ≤ 30 days → amber; else green (table test).
3. `latestPerType(tests)` keeps the newest `testDate` per `testTypeCode`.
4. `canGate(profile, visit)`: true only for yardSource STANDALONE + visit source STANDALONE + IN_DEPOT.
5. `daysInDepot(inAt, depotTz, today)` counts depot days, not UTC days.
6. Route table: `/storage` redirects to `/in-depot`; `/in-depot`, `/in-depot/[visitId]`, `/equipment/tests-due` have rows with the codes of §3.9;
   no page in `src/app` imports `storageRepo` or `equipmentRepo`.
7. The edit page sends only `UpdateUnitRequest` fields (no registry field) — a schema conformance check on the request body.

Acceptance — mock mode, user `owner`:
1. `/equipment` M&R units: filter IN_REPAIR, sort by container; click a row → detail shows registry (read-only), technical data, open case link.
2. Registry tab: search a prefix, cards per equipment type filter the list; a bad check digit shows amber, nothing blocks.
3. Detail of a box with an overdue CSC test: red badge, "Held: CSC_EXP" beside it; record a new PASS test → badge green; release the hold
   from the In depot card.
4. History tab: newest first, paging, links open the survey and case; Registry changes sub-tab lists field changes.
5. TANK box: edit previous cargo, clear it.
6. `/equipment/new`: unknown number → stop message; known number without a profile → create → detail.
7. `/in-depot` on the STANDALONE depot: tiles and by-condition chips filter the list; Gate in a new box; set location / condition; place a
   hold; Gate out → 409 `HOLD_ACTIVE` shown; release, Gate out → status OUT.
8. Switch to the GECKO_TOS depot: no Gate in, visit page read-only for facts, holds still placeable with `mirrorStatus`.
9. `/storage` opens `/in-depot`. `/equipment/tests-due` with 60 days and "Overdue only".

Acceptance — real API (local, SCT-TEST tenant, owner login as in prompt 01 / RESULT_01; never a real customer's login): repeat 1, 3 (record a
test on an SCT-TEST unit), 4, 7–8 against the depot profiles SCT-TEST really has (if none is STANDALONE, check that Gate in is hidden and
note it in the result), 9. As the depot-only mock user (prompt 10), another depot's visit URL shows not-found.

## 6. Out of scope / later

- Registry editing, renumbering, lifecycle changes: master-data UI (#16).
- Equipment-type donut / filter on the dashboard (#17): dashboard batch.
- Yard map / structured location (block-row-bay-tier), per-diem storage (#8, G-M05-03): later, only if the owner asks.
- Settings `EXPIRED_TEST_HOLD*`, `ATP_VALID_MONTHS`, test-due alert mail (prompt 09 row 14): settings batch.
- PTI job pages (#40): PTI batch (this prompt only keeps the "Order PTI" button).
- Gensets and chassis (#15).

## 7. Backend gaps found

| Proposed id | Route / field | What is missing | Page meanwhile |
|---|---|---|---|
| G-M05-15 | `VisitDto` / `GET /intake/visits` | No open case / cleaning / repair status per visit row, and no `hasOpenCase` filter: the summary counts "with open case" and "in cleaning" but the list cannot show or filter which boxes | Tiles show the counts (not clickable); the row has no case column; the equipment page shows the case |
| G-M05-16 | `POST /intake/gate-in`, `gate-out`, `condition`, `grade`, `location` | The "depot is not STANDALONE" refusal is 409 **without a `code`** | Hide the actions by `yardSource` / `visit.source`; show the title if it still comes |
| G-M04-42 | `/attachments` with `ownerType` `UNIT_TEST` / `EQUIPMENT_VISIT` | Checked against `repair.survey.view / manage`, not `repair.unit.*` / `repair.intake.*`: a unit manager without survey rights cannot see or add a test certificate | Show the certificate column only when `can('repair.survey.view')`; upload when `can('repair.survey.manage')` |
| G-M04-43 | `GET /units/expiring` | No `containerNo` / `unitProfileId` filter: the detail page computes the due badge itself from `/units/{id}/tests` | Same rule in `testBadge()` (FAIL or past due = red) |
| G-M04-44 | Registry `nextExaminationDate` vs the latest CSC_PERIODIC test `nextDueDate` | Two sources for the next CSC examination; no rule which wins (open since G-M04-19) | Show both, labelled "Registry" and "Last test" |
