# 04 equipment — gap analysis (Phase B, group B)

The equipment register: list, one unit, edit and register. Pages: `/equipment`, `/equipment/[id]`, `/equipment/[id]/edit`, `/equipment/new`.
Date 2026-11-28. One UI `EquipmentRecord` is three API records: the **container registry** (Platform `/api/master/containers`: number, ISO,
owner, tare / max gross, CSC / ACEP, next examination, manufacturer, reefer unit, lifecycle status), the **unit profile** (Repair `/api/repair/units`:
technical data, ATP, last PTI) with its **tests** (`/units/{id}/tests`, `/units/expiring`), and the **depot visit** (Repair `/api/repair/intake/visits`:
in depot or not, where, condition, grade, holds).

## Where each UI status comes from

| UI `status` | API |
|---|---|
| available | visit `status` IN_DEPOT, no open case, no active hold, condition sound |
| in_service | no IN_DEPOT visit (the box is out); registry `status` IN_SERVICE |
| repair | open case (`GET /cases?containerNo=&status=OPEN_ALL`) — `UnitProfileDto.repairStatus` / `openRepairCaseId` are meant for this but are never written (see G-M04-07) |
| cleaning | open cleaning job (`GET /cleaning/jobs?containerNo=&open=true`) |
| storage | IN_DEPOT with nothing open (same as available: the API has no separate "storage") |
| off_hire | registry `status` OFF_HIRED (lifecycle: IN_SERVICE, OFF_HIRED, SOLD, TOTAL_LOSS, SCRAPPED) |

## Rows

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size |
|---|---|---|---|---|---|---|---|
| G-M04-01 | `/equipment` | Table of all equipment (seed) | Platform `GET /api/master/containers` (paged: `page`, `pageSize`, `search`, `equipmentTypeId`, `ownerPartyId`, `status`) → `PagedResult<ContainerResponse>`; Repair `GET /api/repair/units` (`containerNo` prefix, `equipmentCategory`, `repairStatus`; at most 200, not paged) | RESHAPE | List = the registry (paged, server search); join the unit profile only on the detail | Make `GET /api/repair/units` paged, or add an "M&R equipment" list that returns registry + profile + current visit in one row | M |
| G-M04-02 | `/equipment` | Column "Equipment #" | `ContainerResponse.containerNo` (`isCheckDigitValid`) | EXISTS | Route `/equipment/{containerNo}` (the registry key; the unit profile by `GET /units/by-container/{containerNo}`) | — | S |
| G-M04-03 | `/equipment` | Column "Type" (ISO code, badge Tank / Dry / Reefer / Genset / Chassis) | `ContainerResponse.isoCode`, `typeCode`; category via Platform `GET /api/master/iso-codes/{isoCode}` (`isTank`, `isReefer`, `groupCode`) or `UnitProfileDto.equipmentCategory` | RESHAPE | Badge from the ISO group / unit category (DRY, REEFER, TANK, FLAT, OPEN_TOP, BULK, VENTILATED, OTHER) | — | S |
| G-M04-04 | `/equipment` | Column "Owner" (owner name) | `ContainerResponse.ownerCode` / `ownerPartyId`, `lessorCode` | RESHAPE | Owner code + name from parties (cached) | Add `ownerName` to `ContainerResponse` (Platform) | S |
| G-M04-05 | `/equipment` | Column "Status" available / in_service / repair / cleaning / storage | See the table above; registry `status` is the lifecycle only | RESHAPE | Show two things: lifecycle (registry) and "in depot / under repair / cleaning" (visit + case + cleaning) | (G-M04-01 combined list, or G-M04-07) | M |
| G-M04-06 | `/equipment` | Column "Location" (depot code) | Current visit `VisitDto.branchId`, `yardLocation` (`GET /intake/visits?containerNo=&status=IN_DEPOT`) | RESHAPE | Depot + yard location of the IN_DEPOT visit; "out" otherwise | (combined list G-M04-01) | S |
| G-M04-07 | `/equipment` | Status filter / repair state per unit | `UnitProfileDto.repairStatus`, `openRepairCaseId` — always "NONE" / null: no code writes them (UnitEndpoints says "projections written by later phases") | MISSING | Rely on the projection once it is kept | Keep `unit_profile.repair_status` (NONE / OPEN / IN_REPAIR … mirroring the open case) and `open_repair_case_id` up to date on case open / status / close | M |
| G-M04-08 | `/equipment` | Column "Last Survey" | `GET /surveys?containerNo=` (latest `performedAt`) — not on any list row | MISSING | Show last survey date | Add `lastSurveyAt` to `UnitProfileDto` (projection, like `lastPtiAt`) | S |
| G-M04-09 | `/equipment` | Stats cards Total / ISO tanks / Dry / Reefers (click = filter) | Platform `GET /api/master/equipment-types/container-counts` (per equipment type); filter `equipmentTypeId` | RESHAPE | Cards from the counts route; filter by equipment type | — | S |
| G-M04-10 | `/equipment` | Type filter incl. Gensets and Chassis | Containers only; gensets / chassis are not container units in Repair | UI-ONLY | Drop Genset / Chassis (or ask owner, PHASE2) **Owner 2026-11-30: containers only.** | — | S |
| G-M04-11 | `/equipment` | Search (number, owner) | `GET /api/master/containers?search=` | EXISTS | Server search | — | S |
| G-M04-12 | `/equipment` | Row action "Edit" (no-op), "View History" (no-op) | Edit → `/equipment/{no}/edit`; history → Platform `GET /api/master/containers/{containerNo}/history` + G-M04-25 | RESHAPE | Wire both | — | S |
| G-M04-13 | `/equipment` | Row action "Delete" | Platform `DELETE /api/master/containers/{containerNo}?rowVersion=` (registry soft-delete, master-data permission); no delete of a unit profile | UI-ONLY | Drop from M&R (registry admin is master data); lifecycle change via registry `status` | — | S |
| G-M04-14 | `/equipment/[id]` | Loads by id; not-found with Levenshtein suggestion | `GET /api/master/containers/{containerNo}` (404) + `GET /api/repair/units/by-container/{containerNo}` | RESHAPE | Two calls (registry + profile); no profile yet → offer "Create unit profile" (`POST /units`) | Document 404 on `GET /units/by-container/{containerNo}` and `GET /units/{id}` | S |
| G-M04-15 | `/equipment/[id]` | Pills: category + status | G-M04-03 / G-M04-05 | RESHAPE | As list | — | S |
| G-M04-16 | `/equipment/[id]` | Metrics: ISO size/type, tare, max gross, depot | `ContainerResponse.isoCode`, `tareWeightKg`, `maxGrossKg`; depot from the visit | EXISTS | — | — | S |
| G-M04-17 | `/equipment/[id]` | Details: capacity (mock), owner (mock), manufacturer (mock), year built (mock), location | `UnitProfileDto.tankCapacityL` / `cubeM3`; `ContainerResponse.ownerCode`, `manufacturer`, `manufactureDate`; visit | EXISTS | Real values (year = `manufactureDate`) | — | S |
| G-M04-18 | `/equipment/[id]` | Specs tab: ISO, category, tare, max gross, payload, cube, internal L×W×H, door opening, floor type | Registry `isoCode`, `tareWeightKg`, `maxGrossKg`; profile `equipmentCategory`, `cubeM3`, `internalLengthM/WidthM/HeightM`, `doorOpeningWidthM/HeightM`, `floorType`; payload = max gross − tare | EXISTS | — | — | S |
| G-M04-19 | `/equipment/[id]` | Certifications tab: CSC plate id, ACEP registration, next periodic examination | Registry `cscPlateRef`, `acepRef`, `nextExaminationDate`; tests `GET /units/{id}/tests` (CSC_PERIODIC / CSC_ACEP `nextDueDate`) | RESHAPE | Plate / ACEP refs from the registry; due dates from the latest test of each type (`/units/expiring` for the badge) | Say which wins when registry `nextExaminationDate` and the CSC_PERIODIC test disagree (one source) | S |
| G-M04-20 | `/equipment/[id]` | 5-year structural / 2.5-year intermediate test dates | `UnitTestDto` with `testTypeCode` TANK_5Y / TANK_2_5Y (`testDate`, `result`, `certificateNo`, `nextDueDate`, `testPressureBar`, `inspectorName`, `classSocietyCode`) | RESHAPE | A tests list (latest per type) with result and next due — not two date fields | — | S |
| G-M04-21 | `/equipment/[id]` | ATP plate validity (reefer) + valid / expiring badge (computed in the browser) | `UnitProfileDto.atpValidUntil` (set by a passed ATP test); `GET /units/expiring?withinDays=` (`daysLeft`, `overdue`) | EXISTS | Badge from `daysLeft` / `overdue` of `/units/expiring` | — | S |
| G-M04-22 | `/equipment/[id]` | Tank specs: shell material, pressure, capacity, IMO class | `tankShellMaterial`, `tankTestPressureBar`, `tankCapacityL`, `tankImoType` | EXISTS | Rename IMO class → IMO / UN portable tank type | — | S |
| G-M04-23 | `/equipment/[id]` | Reefer specs: refrigerant, unit model, setpoint range, ATP | `reeferRefrigerant`, `reeferSetpointMinC/MaxC`, `atpValidUntil`; registry `reeferUnitMake`, `reeferUnitModel`; `lastPtiAt`, `lastPtiResult` | EXISTS | Add make + last PTI | — | S |
| G-M04-24 | `/equipment/[id]` | "Specs detail" mock: working pressure, insulation, cladding | none | UI-ONLY | Drop | — | S |
| G-M04-25 | `/equipment/[id]` | Service history (survey / cleaning / repair rows, mock) + "Full History" button | Per container: `GET /surveys?containerNo=`, `GET /cleaning/jobs?containerNo=`, `GET /cases?containerNo=`, `GET /intake/visits?containerNo=`, `GET /pti/jobs?containerNo=` | MISSING | One merged timeline per box | Add `GET /api/repair/units/by-container/{containerNo}/history` (visits, surveys, cases, estimates, work orders, cleaning, PTI, tests, newest first, paged) — composing 5 capped lists in the browser is fragile | M |
| G-M04-26 | `/equipment/[id]` | Quick actions New Survey / New Cleaning Job / New Repair Job (no-ops) | `POST /surveys`, `POST /cleaning/jobs`, `POST /cases` — each needs the box IN_DEPOT (`equipmentVisitId`) | RESHAPE | Enabled only when an IN_DEPOT visit exists; pass `visitId` to the forms; disabled reason "not in the depot" | — | S |
| G-M04-27 | `/equipment/[id]` | Service summary: last survey, last cleaning, next inspection (mock) | last survey (G-M04-08), last cleaning `GET /cleaning/jobs?containerNo=`, next inspection = soonest `nextDueDate` (`/units/expiring` / tests) | RESHAPE | Real values | (G-M04-08) | S |
| G-M04-28 | `/equipment/[id]` | (not shown) current visit, condition, grade, holds | `GET /intake/visits/{visitId}` → `VisitDetailDto` (`visit.conditionCode`, `gradeCode`, `yardLocation`, `inAt`, `activeHolds`, `events[]`, `holds[]`) | MISSING (UI) | A "In depot" card: since, where, condition / grade, active holds (place / release, G-M04-40…) | — | S |
| G-M04-29 | `/equipment/[id]` | (not shown) documents / certificates as files | `GET /attachments?ownerType=UNIT_TEST&ownerId=` (certificate per test) or EQUIPMENT_VISIT | EXISTS | Certificate file on each test row | No owner type for the unit itself (UNIT_PROFILE) — add if plates / drawings must be kept per unit | S |
| G-M04-30 | `/equipment/[id]/edit` | One form edits everything | Two writes: Platform `PUT /api/master/containers/{containerNo}` (`UpdateContainerRequest`, `rowVersion`) + Repair `PUT /api/repair/units/{unitProfileId}` (`UpdateUnitRequest`, `rowVersion`) | RESHAPE | Two sections ("Registry" and "M&R technical data"), each saved with its own `rowVersion`; 409 → reload **Owner 2026-11-30: registry part read-only in M&R; only the M&R technical data is edited here.** | — | M |
| G-M04-31 | `/equipment/[id]/edit` | Owner prefix + category id + serial + check digit (split number) | Number is immutable (`PUT` has no number); renumber is a registry operation | UI-ONLY | Number read-only on edit **Owner 2026-11-30: check digit warns, never blocks.** | — | S |
| G-M04-32 | `/equipment/[id]/edit` | Owner name (free text) | `UpdateContainerRequest.ownerPartyId`, `lessorPartyId` | RESHAPE | Party pickers (Platform `GET /api/master/parties?role=`) | — | S |
| G-M04-33 | `/equipment/[id]/edit` | ISO size/type picker (seed list) grouped by category; category auto-set from the ISO letter | Platform `GET /api/master/iso-codes` (paged, `groupCode`, `isReefer`); registry `isoCode` / `equipmentTypeId`; profile `isoCode`, `equipmentCategory`, `sizeFt` | RESHAPE | ISO list from Platform; category from the ISO code / `GET /equipment-types/resolve/{isoCode}` | Two copies of `isoCode` (registry and profile): state that the profile follows the registry, or drop it from `UpdateUnitRequest` | S |
| G-M04-34 | `/equipment/[id]/edit` | Tare, max gross, cube | Registry `tareWeightKg`, `maxGrossKg`; profile `cubeM3` | EXISTS | — | — | S |
| G-M04-35 | `/equipment/[id]/edit` | Depot, status, last survey date (editable) | Derived: depot from the visit, status from registry / visit / case, last survey from surveys | UI-ONLY | Remove from the form; registry lifecycle `status` (IN_SERVICE, OFF_HIRED, SOLD, TOTAL_LOSS, SCRAPPED) editable by master-data users only | — | S |
| G-M04-36 | `/equipment/[id]/edit` | Internal dims, door opening, floor type, tank + reefer extensions | `UpdateUnitRequest` (all profile fields) | EXISTS | — | — | S |
| G-M04-37 | `/equipment/[id]/edit` | CSC plate id, ACEP registration, next periodic exam, 5-year / 2.5-year test dates, ATP validity (date fields) | Registry `cscPlateRef`, `acepRef`, `nextExaminationDate`; test dates = `POST /units/{id}/tests` (`SaveUnitTestRequest`); ATP = an ATP test (sets `atpValidUntil`) | RESHAPE | Refs in the registry section; dates are recorded as tests ("Record test" dialog: type, date, result, certificate no., next due, pressure, inspector, class society) | — | M |
| G-M04-38 | `/equipment/new` | Register: owner prefix + U/J/Z + serial + check digit (BIC validated in the browser) | Platform `GET /api/master/containers/validate/{containerNo}` (`isWellFormed`, `isCheckDigitValid`, `expectedCheckDigit`, `prefixIsRegistered`, `isKnown`, `wouldBeAcceptedAtGate`) | RESHAPE | One number field; validation from the server (shows the expected check digit); a known number → go to it | — | S |
| G-M04-39 | `/equipment/new` | Save creates the full record | `POST /api/master/containers` (`CreateContainerRequest`: `containerNo`, `ownershipType`, `isoCode`, `ownerPartyId`, …) then `POST /api/repair/units` (`CreateUnitRequest`) — or, at a STANDALONE depot, `POST /intake/gate-in` registers it | RESHAPE | Two steps (registry if new, then profile); in a STANDALONE depot "register" is normally a gate-in | Document 409 on `POST /units` (one profile per container) | M |
| G-M04-40 | (no page) | — | `POST /intake/visits/{visitId}/holds` (`holdCode`, `reason`), `POST /intake/holds/{holdId}/release` (`rowVersion`, `releaseRef`) | MISSING (UI) | Hold / release buttons on the "In depot" card (G-M04-28) | — | S |
| G-M04-41 | (no page) | — | `GET /units/expiring` (`withinDays`, `branchId`, `testTypeCode`, `overdueOnly`) → `UnitDueDto[]` | MISSING (UI) | An "Expiring tests" list (or a dashboard tile) | — | S |

## API with no screen (this area)

- **Unit tests**: `GET/POST /units/{id}/tests`, `PUT/DELETE /units/{id}/tests/{unitTestId}`; `GET /units/expiring` (the expiry hold job places holds
  for overdue / failed tests: `EXPIRED_TEST_HOLD` settings).
- **Intake** (STANDALONE depots — no yard system): `POST /intake/gate-in`, `POST /intake/visits/{id}/gate-out` (refused while a hold is active),
  `PUT /intake/visits/{id}/condition`, `/grade`, `/location`; `GET /intake/visits`, `GET /intake/visits/{id}` (events + holds); holds place / release.
- Platform: `GET /api/master/containers/{no}/history`, `GET /equipment-types/container-counts`, `GET /equipment-types/resolve/{isoCode}`.
- Attachments on `UNIT_TEST` / `EQUIPMENT_VISIT`.

## Ask the owner

1. **Gensets and chassis** in the M&R equipment list: in scope (they are not container units in Repair today) or drop?
2. **Check-digit rule**: the UI blocks a bad BIC check digit; TOS accepts any 4–11 letters / digits. Should M&R block, or warn (the registry keeps `isCheckDigitValid`)?
3. **Equipment history**: worth a backend `…/history` route (one merged, paged timeline per box) rather than 5 list calls?
4. **Who edits the registry** from M&R (owner, ISO, tare, CSC refs, lifecycle status) — M&R users, or master-data users only?

## Contract defects found (this area)

- `GET /units`, `GET /intake/visits` not paged (200 caps); `GET /units`, `/units/{id}`, `/units/by-container/{no}`, `/units/{id}/tests`,
  `/intake/visits`, `/intake/visits/{id}` document no 4xx (no 404).
- `DELETE /units/{id}/tests/{unitTestId}` answers 200 with no body (should be 204).
- `UnitProfileDto.repairStatus` / `openRepairCaseId` are documented but never maintained (always NONE / null).
- `SetConditionRequest` / `SetGradeRequest` / `SetLocationRequest` have an optional `rowVersion`; `PlaceHoldRequest` has none.
- Enums (registry status, test types, results, categories) are plain strings.
